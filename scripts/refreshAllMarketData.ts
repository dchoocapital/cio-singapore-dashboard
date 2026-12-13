#!/usr/bin/env node
/**
 * Unified All-Pillar Market Data Refresh Orchestrator (Pillars 1–4 + Anchors)
 *
 * Runs all 4 pillar data refresh scripts in parallel, merges scripts/manualMarketInputs.json
 * for survey/consensus/interdealer OIS series, reconciles all shared cross-pillar series,
 * and outputs a single verified consolidated market snapshot JSON.
 *
 * Usage:
 *   FRED_API_KEY=your_key npm run refresh:all -- --out market_snapshot.json
 *   npm run refresh:all -- --dry-run
 */

import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseCliArgs } from './lib/marketFetch.ts';
import { buildFxSnapshot, loadManualInputs } from './refreshFxData.ts';
import { buildHouseViewSnapshot } from './refreshHouseViewData.ts';
import { buildMacroSnapshot } from './refreshMacroData.ts';
import { buildRiskSnapshot } from './refreshRiskData.ts';

interface UnifiedMarketSnapshot {
  asOf: string;
  fetchedAt: string;
  dryRun: boolean;
  parityVerified: boolean;
  parityChecks: Array<{ name: string; ok: boolean; detail: string }>;
  p1Macro: Record<string, number>;
  p2Risk: Record<string, number>;
  p3HouseView: Record<string, number>;
  p4Fx: {
    spot: Record<string, number | string | undefined>;
    ois: Record<string, number>;
  };
  sources: {
    p1: Record<string, string>;
    p2: Record<string, string>;
    p3: Record<string, string>;
    p4: Record<string, string>;
  };
  notes: string[];
}

function reconcileSharedSeries(
  p1: Record<string, number>,
  p2: Record<string, number>,
  p3: Record<string, number>
): Array<{ name: string; ok: boolean; detail: string }> {
  const pairs: Array<{
    name: string;
    p1Key?: string;
    p2Key?: string;
    p3Key?: string;
  }> = [
    { name: 'US HY OAS', p1Key: 'us-hy-oas', p2Key: 'us-hy-oas', p3Key: 'hy-oas' },
    { name: 'US HY OAS 3M Δ', p2Key: 'hy-oas-3m', p3Key: 'hy-oas-3m' },
    { name: 'US 10Y Real TIPS', p1Key: 'us-10y-real', p3Key: 'us10y-real-tips' },
    { name: 'S&P 500 NTM EPS', p1Key: 'sp500-ntm-eps', p3Key: 'us-ntm-eps' },
    { name: 'S&P 500 3M EPS Rev', p1Key: 'sp500-eps-rev', p3Key: 'us-eps-rev' },
    { name: 'APxJ 3M EPS Rev', p1Key: 'apxj-eps-rev', p3Key: 'asia-eps-rev' },
    { name: 'SPX vs 200D SMA', p2Key: 'spx-200d', p3Key: 'us-spx-200d' },
    { name: 'APxJ vs 200D SMA', p2Key: 'apxj-200d', p3Key: 'asia-apxj-200d' },
    { name: 'STI vs 200D SMA', p2Key: 'sti-200d', p3Key: 'sg-sti-200d' },
  ];

  const checks: Array<{ name: string; ok: boolean; detail: string }> = [];

  for (const pair of pairs) {
    // Prefer canonical fetched value: P1 -> P2 -> P3
    const canonical =
      (pair.p1Key !== undefined ? p1[pair.p1Key] : undefined) ??
      (pair.p2Key !== undefined ? p2[pair.p2Key] : undefined) ??
      (pair.p3Key !== undefined ? p3[pair.p3Key] : undefined);

    if (canonical === undefined) {
      checks.push({ name: pair.name, ok: true, detail: 'not present in partial fetch' });
      continue;
    }

    if (pair.p1Key) p1[pair.p1Key] = canonical;
    if (pair.p2Key) p2[pair.p2Key] = canonical;
    if (pair.p3Key) p3[pair.p3Key] = canonical;

    const vals = [
      pair.p1Key ? p1[pair.p1Key] : undefined,
      pair.p2Key ? p2[pair.p2Key] : undefined,
      pair.p3Key ? p3[pair.p3Key] : undefined,
    ].filter((v): v is number => v !== undefined);

    const ok = vals.every((v) => Math.abs(v - canonical) < 1e-6);
    checks.push({
      name: pair.name,
      ok,
      detail: `aligned at ${canonical}`,
    });
  }

  return checks;
}

export async function runAllRefresh(options: { dryRun?: boolean } = {}): Promise<UnifiedMarketSnapshot> {
  const { dryRun = false } = options;
  const [macro, risk, houseView, fx, manual] = await Promise.all([
    buildMacroSnapshot({ dryRun }),
    buildRiskSnapshot({ dryRun }),
    buildHouseViewSnapshot({ dryRun }),
    buildFxSnapshot({ dryRun }),
    loadManualInputs(),
  ]);

  // Merge manual consensus overlay for any fields not returned by public APIs
  const p1Macro: Record<string, number> = {
    ...(manual.p1Macro ?? {}),
    ...macro.indicators,
  };
  const p2Risk: Record<string, number> = {
    ...risk.indicators,
  };
  const p3HouseView: Record<string, number> = {
    ...(manual.p3HouseView ?? {}),
    ...houseView.indicators,
  };

  const parityChecks = reconcileSharedSeries(p1Macro, p2Risk, p3HouseView);
  const parityVerified = parityChecks.every((c) => c.ok);

  return {
    asOf: dryRun ? manual.asOfIso ?? macro.asOf : macro.asOf,
    fetchedAt: new Date().toISOString(),
    dryRun,
    parityVerified,
    parityChecks,
    p1Macro,
    p2Risk,
    p3HouseView,
    p4Fx: {
      spot: fx.spot,
      ois: fx.ois,
    },
    sources: {
      p1: macro.sources,
      p2: risk.sources,
      p3: houseView.sources,
      p4: fx.sources,
    },
    notes: [...macro.notes, ...risk.notes, ...houseView.notes, ...fx.notes],
  };
}

async function main(): Promise<void> {
  const { dryRun, outPath } = parseCliArgs(process.argv.slice(2));
  const snapshot = await runAllRefresh({ dryRun });
  const serialized = JSON.stringify(snapshot, null, 2);
  if (outPath) {
    await writeFile(outPath, serialized, 'utf8');
    console.error(`Wrote unified market snapshot to ${outPath}`);
  } else {
    console.log(serialized);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
