#!/usr/bin/env node
/**
 * Pillar 1 Live Macro Data Ingestion Script (FRED + MAS Open Data + SingStat)
 *
 * Fetches observable macro & financial-conditions series with date-aligned YoY/ΔYoY
 * calculation and outputs a normalized JSON snapshot importable into Pillar 1 -> 1B -> "Import".
 *
 * Usage:
 *   FRED_API_KEY=your_key npm run refresh:macro -- --out macro_snapshot.json
 *   npm run refresh:macro -- --dry-run
 */

import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import {
  fetchFredSeries,
  fetchMasSora3M,
  fetchSingStatCoreCpi,
  findPointMonthsAgo,
  parseCliArgs,
} from './lib/marketFetch.ts';

export interface MacroSnapshotOutput {
  asOf: string;
  fetchedAt: string;
  sources: Record<string, string>;
  indicators: Record<string, number>;
  notes: string[];
}

export const MACRO_DRY_RUN_BASELINE: Record<string, number> = {
  'global-pmi': 52.4,
  'us-pmi': 53.7,
  'us-cfnai': -0.06,
  'sg-sipmm-pmi': 51.5,
  'us-core-pce': 3.3,
  'us-infl-impulse': 1.0,
  'us-5y5y': 2.12,
  'sg-core-cpi': 1.5,
  'sp500-ntm-eps': 16.8,
  'sp500-eps-rev': 4.2,
  'sp500-op-margin': 13.4,
  'apxj-eps-rev': -0.4,
  'us-10y-real': 2.78,
  'broad-usd': 124.6,
  'us-hy-oas': 376,
  'sg-sora': 1.43,
};

export async function buildMacroSnapshot(options: {
  dryRun?: boolean;
  fredKey?: string;
} = {}): Promise<MacroSnapshotOutput> {
  const { dryRun = false, fredKey = process.env.FRED_API_KEY } = options;
  const todayIso = new Date().toISOString().slice(0, 10);

  if (dryRun) {
    return {
      asOf: '2026-12-11',
      fetchedAt: new Date().toISOString(),
      sources: {
        mode: 'dry-run (Dec 11, 2026 Level + Impulse 16-indicator baseline template)',
      },
      indicators: { ...MACRO_DRY_RUN_BASELINE },
      notes: [
        'Paste this JSON directly into Pillar 1 -> Sub-Section 1B -> Import.',
        'Provide FRED_API_KEY and omit --dry-run to fetch live FRED + MAS + SingStat prints.',
      ],
    };
  }

  const indicators: Record<string, number> = {};
  const sources: Record<string, string> = {};
  const notes: string[] = [];

  if (!fredKey) {
    notes.push('FRED_API_KEY not set — skipped FRED US macro/rate series.');
  } else {
    try {
      const [cfnai, pce, cpi, bei5y5y, real10y, broadUsd, hyOas] = await Promise.all([
        fetchFredSeries('CFNAIMA3', fredKey, 5),
        fetchFredSeries('PCEPILFE', fredKey, 20),
        fetchFredSeries('CPIAUCSL', fredKey, 32),
        fetchFredSeries('T5YIFR', fredKey, 5),
        fetchFredSeries('DFII10', fredKey, 5),
        fetchFredSeries('DTWEXBGS', fredKey, 5),
        fetchFredSeries('BAMLH0A0HYM2', fredKey, 5),
      ]);

      if (cfnai[0]) {
        indicators['us-cfnai'] = Number(cfnai[0].value.toFixed(2));
        sources['us-cfnai'] = `FRED:CFNAIMA3 (${cfnai[0].date})`;
      }
      if (pce[0]) {
        const pce12m = findPointMonthsAgo(pce, pce[0].date, 12);
        if (pce12m && pce12m.value > 0) {
          const yoy = (pce[0].value / pce12m.value - 1) * 100;
          indicators['us-core-pce'] = Number(yoy.toFixed(1));
          sources['us-core-pce'] = `FRED:PCEPILFE YoY (${pce[0].date} vs ${pce12m.date})`;
        }
      }
      if (cpi[0]) {
        const cpi12m = findPointMonthsAgo(cpi, cpi[0].date, 12);
        const cpi24m = findPointMonthsAgo(cpi, cpi[0].date, 24);
        if (cpi12m && cpi24m && cpi12m.value > 0 && cpi24m.value > 0) {
          const yoyNow = (cpi[0].value / cpi12m.value - 1) * 100;
          const yoyPrior = (cpi12m.value / cpi24m.value - 1) * 100;
          indicators['us-infl-impulse'] = Number((yoyNow - yoyPrior).toFixed(1));
          sources['us-infl-impulse'] = `FRED:CPIAUCSL ΔYoY (${cpi[0].date})`;
        }
      }
      if (bei5y5y[0]) {
        indicators['us-5y5y'] = Number(bei5y5y[0].value.toFixed(2));
        sources['us-5y5y'] = `FRED:T5YIFR (${bei5y5y[0].date})`;
      }
      if (real10y[0]) {
        indicators['us-10y-real'] = Number(real10y[0].value.toFixed(2));
        sources['us-10y-real'] = `FRED:DFII10 (${real10y[0].date})`;
      }
      if (broadUsd[0]) {
        indicators['broad-usd'] = Number(broadUsd[0].value.toFixed(1));
        sources['broad-usd'] = `FRED:DTWEXBGS (${broadUsd[0].date})`;
      }
      if (hyOas[0]) {
        indicators['us-hy-oas'] = Math.round(hyOas[0].value * 100);
        sources['us-hy-oas'] = `FRED:BAMLH0A0HYM2 (${hyOas[0].date})`;
      }
    } catch (err) {
      notes.push(`FRED fetch error: ${(err as Error).message}`);
    }
  }

  try {
    const sora = await fetchMasSora3M();
    if (sora) {
      indicators['sg-sora'] = sora.value;
      sources['sg-sora'] = `MAS Open Data (${sora.date})`;
    }
  } catch (err) {
    notes.push(`MAS SORA fetch error: ${(err as Error).message}`);
  }

  try {
    const sgCpi = await fetchSingStatCoreCpi();
    if (sgCpi) {
      indicators['sg-core-cpi'] = sgCpi.value;
      sources['sg-core-cpi'] = `SingStat M213801 (${sgCpi.date})`;
    }
  } catch (err) {
    notes.push(`SingStat Core CPI fetch error: ${(err as Error).message}`);
  }

  notes.push(
    'Survey & equity consensus indicators (global-pmi, us-pmi, sg-sipmm-pmi, sp500-ntm-eps, sp500-eps-rev, sp500-op-margin, apxj-eps-rev) merge from scripts/manualMarketInputs.json via npm run refresh:all.'
  );

  return {
    asOf: todayIso,
    fetchedAt: new Date().toISOString(),
    sources,
    indicators,
    notes,
  };
}

async function main(): Promise<void> {
  const { dryRun, outPath } = parseCliArgs(process.argv.slice(2));
  const output = await buildMacroSnapshot({ dryRun });
  const serialized = JSON.stringify(output, null, 2);
  if (outPath) {
    await writeFile(outPath, serialized, 'utf8');
    console.error(`Wrote macro snapshot to ${outPath}`);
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
