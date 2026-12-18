#!/usr/bin/env node
/**
 * Pillar 2 Live Risk Gauge Data Ingestion Script (FRED + Yahoo Finance)
 *
 * Automates ALL 15 Pillar 2 Stress + ex-Gold RORO + Gold Monitor indicators:
 *   - FRED (9): vix, vix-term, us-hy-oas, asia-hy-oas, usd-sgd-funding, spx-200d,
 *               hy-oas-3m, aud-jpy-3m, dxy-3m
 *   - Yahoo Finance (6): move (^MOVE), cyclical-def (SPHB/SPLV 3M), apxj-200d (AAXJ),
 *                        sti-200d (^STI), copper-3m (HG=F), gold-200d (GC=F)
 *
 * Usage:
 *   FRED_API_KEY=your_key npm run refresh:risk -- --out risk_snapshot.json
 *   npm run refresh:risk -- --dry-run
 */

import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import {
  compute3mPctReturn,
  computePctVs200dSma,
  fetchFredSeries,
  fetchYahooDailyDesc,
  parseCliArgs,
} from './lib/marketFetch.ts';

export interface RiskSnapshotOutput {
  asOf: string;
  fetchedAt: string;
  sources: Record<string, string>;
  indicators: Record<string, number>;
  notes: string[];
}

export const RISK_DRY_RUN_BASELINE: Record<string, number> = {
  vix: 20.38,
  'vix-term': 0.89,
  move: 87.5,
  'us-hy-oas': 389,
  'asia-hy-oas': 428,
  'usd-sgd-funding': 15,
  'spx-200d': -2.4,
  'cyclical-def': -8.0,
  'apxj-200d': -10.4,
  'sti-200d': -10.9,
  'hy-oas-3m': 119,
  'copper-3m': -16.7,
  'aud-jpy-3m': -5.7,
  'dxy-3m': 4.7,
  'gold-200d': -14.2,
};

export async function buildRiskSnapshot(options: {
  dryRun?: boolean;
  fredKey?: string;
} = {}): Promise<RiskSnapshotOutput> {
  const { dryRun = false, fredKey = process.env.FRED_API_KEY } = options;
  const todayIso = new Date().toISOString().slice(0, 10);

  if (dryRun) {
    return {
      asOf: '2026-12-17',
      fetchedAt: new Date().toISOString(),
      sources: {
        mode: 'dry-run (Dec 17, 2026 Pillar 2 Stress + ex-Gold RORO 15-indicator baseline template)',
      },
      indicators: { ...RISK_DRY_RUN_BASELINE },
      notes: [
        'Paste this JSON directly into Pillar 2 -> Sub-Section 2A -> Import.',
        'Provide FRED_API_KEY and omit --dry-run to fetch all 15 live FRED + Yahoo Finance risk signals.',
      ],
    };
  }

  const indicators: Record<string, number> = {};
  const sources: Record<string, string> = {};
  const notes: string[] = [];

  if (!fredKey) {
    notes.push('FRED_API_KEY not set — skipped live FRED credit/vol/FX stress series.');
  } else {
    try {
      const [vix, vxv, hyOas, emHy, cp3m, tbill3m, sp500, dxy, audUsd, usdJpy] =
        await Promise.all([
          fetchFredSeries('VIXCLS', fredKey, 5),
          fetchFredSeries('VXVCLS', fredKey, 5),
          fetchFredSeries('BAMLH0A0HYM2', fredKey, 70),
          fetchFredSeries('BAMLEMHBHYCRPIOAS', fredKey, 5),
          fetchFredSeries('DCPF3M', fredKey, 5),
          fetchFredSeries('DGS3MO', fredKey, 5),
          fetchFredSeries('SP500', fredKey, 210),
          fetchFredSeries('DTWEXBGS', fredKey, 70),
          fetchFredSeries('DEXUSAL', fredKey, 70),
          fetchFredSeries('DEXJPUS', fredKey, 70),
        ]);

      if (vix[0]) {
        indicators.vix = Number(vix[0].value.toFixed(2));
        sources.vix = `FRED:VIXCLS (${vix[0].date})`;
      }
      if (vix[0] && vxv[0] && vxv[0].value > 0) {
        indicators['vix-term'] = Number((vix[0].value / vxv[0].value).toFixed(2));
        sources['vix-term'] = `FRED:VIXCLS/VXVCLS (${vix[0].date})`;
      }
      if (hyOas[0]) {
        indicators['us-hy-oas'] = Math.round(hyOas[0].value * 100);
        sources['us-hy-oas'] = `FRED:BAMLH0A0HYM2 (${hyOas[0].date})`;
        const idx3m = Math.min(hyOas.length - 1, 63);
        if (idx3m > 20) {
          indicators['hy-oas-3m'] = Math.round((hyOas[0].value - hyOas[idx3m].value) * 100);
          sources['hy-oas-3m'] = `FRED:BAMLH0A0HYM2 3M Δ (${hyOas[0].date})`;
        }
      }
      if (emHy[0]) {
        indicators['asia-hy-oas'] = Math.round(emHy[0].value * 100);
        sources['asia-hy-oas'] = `FRED:BAMLEMHBHYCRPIOAS (${emHy[0].date})`;
      }
      if (cp3m[0] && tbill3m[0]) {
        indicators['usd-sgd-funding'] = Math.max(
          0,
          Math.round((cp3m[0].value - tbill3m[0].value) * 100)
        );
        sources['usd-sgd-funding'] = `FRED:DCPF3M-DGS3MO (${cp3m[0].date})`;
      }
      const spx200d = computePctVs200dSma(sp500);
      if (spx200d !== null) {
        indicators['spx-200d'] = spx200d;
        sources['spx-200d'] = `FRED:SP500 vs 200D (${sp500[0].date})`;
      }
      const dxy3m = compute3mPctReturn(dxy);
      if (dxy3m !== null) {
        indicators['dxy-3m'] = dxy3m;
        sources['dxy-3m'] = `FRED:DTWEXBGS 3M Δ (${dxy[0].date})`;
      }
      if (audUsd.length > 20 && usdJpy.length > 20) {
        const idx3m = Math.min(audUsd.length - 1, usdJpy.length - 1, 63);
        const nowCross = audUsd[0].value * usdJpy[0].value;
        const pastCross = audUsd[idx3m].value * usdJpy[idx3m].value;
        if (pastCross > 0) {
          indicators['aud-jpy-3m'] = Number((((nowCross / pastCross) - 1) * 100).toFixed(1));
          sources['aud-jpy-3m'] = `FRED:DEXUSAL*DEXJPUS 3M (${audUsd[0].date})`;
        }
      }
    } catch (err) {
      notes.push(`FRED fetch error: ${(err as Error).message}`);
    }
  }

  // Yahoo Finance automated series (6 ETF / Vol / Commodity indicators + SPX fallback)
  try {
    const [moveRes, sphbRes, splvRes, aaxjRes, stiRes, copperRes, goldRes] =
      await Promise.allSettled([
        fetchYahooDailyDesc('^MOVE', '1mo'),
        fetchYahooDailyDesc('SPHB', '6mo'),
        fetchYahooDailyDesc('SPLV', '6mo'),
        fetchYahooDailyDesc('AAXJ', '1y'),
        fetchYahooDailyDesc('^STI', '1y'),
        fetchYahooDailyDesc('HG=F', '6mo'),
        fetchYahooDailyDesc('GC=F', '1y'),
      ]);

    if (moveRes.status === 'fulfilled' && moveRes.value[0]) {
      indicators.move = Number(moveRes.value[0].value.toFixed(1));
      sources.move = `YAHOO:^MOVE (${moveRes.value[0].date})`;
    }
    if (sphbRes.status === 'fulfilled' && splvRes.status === 'fulfilled') {
      const sphb3m = compute3mPctReturn(sphbRes.value);
      const splv3m = compute3mPctReturn(splvRes.value);
      if (sphb3m !== null && splv3m !== null) {
        indicators['cyclical-def'] = Number((sphb3m - splv3m).toFixed(1));
        sources['cyclical-def'] = `YAHOO:SPHB/SPLV 3M (${sphbRes.value[0]?.date ?? todayIso})`;
      }
    }
    if (aaxjRes.status === 'fulfilled') {
      const pct = computePctVs200dSma(aaxjRes.value);
      if (pct !== null) {
        indicators['apxj-200d'] = pct;
        sources['apxj-200d'] = `YAHOO:AAXJ 200D (${aaxjRes.value[0].date})`;
      }
    }
    if (stiRes.status === 'fulfilled') {
      const pct = computePctVs200dSma(stiRes.value);
      if (pct !== null) {
        indicators['sti-200d'] = pct;
        sources['sti-200d'] = `YAHOO:^STI 200D (${stiRes.value[0].date})`;
      }
    }
    if (copperRes.status === 'fulfilled') {
      const pct = compute3mPctReturn(copperRes.value);
      if (pct !== null) {
        indicators['copper-3m'] = pct;
        sources['copper-3m'] = `YAHOO:HG=F 3M (${copperRes.value[0].date})`;
      }
    }
    if (goldRes.status === 'fulfilled') {
      const pct = computePctVs200dSma(goldRes.value);
      if (pct !== null) {
        indicators['gold-200d'] = pct;
        sources['gold-200d'] = `YAHOO:GC=F 200D (${goldRes.value[0].date})`;
      }
    }
  } catch (err) {
    notes.push(`Yahoo Finance fetch error: ${(err as Error).message}`);
  }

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
  const output = await buildRiskSnapshot({ dryRun });
  const serialized = JSON.stringify(output, null, 2);
  if (outPath) {
    await writeFile(outPath, serialized, 'utf8');
    console.error(`Wrote risk snapshot to ${outPath}`);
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
