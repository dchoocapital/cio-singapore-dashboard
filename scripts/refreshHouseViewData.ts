#!/usr/bin/env node
/**
 * Pillar 3 Live House View Asset Indicator Ingestion Script (FRED + MAS Open Data + Yahoo Finance)
 *
 * Covers all 32 editable Pillar 3 indicators (including sg-sti-ntm-eps) and outputs a
 * normalized JSON snapshot directly importable into Pillar 3 -> Sub-Section 3B -> "Import".
 *
 * Usage:
 *   FRED_API_KEY=your_key npm run refresh:house-view -- --out house_view_snapshot.json
 *   npm run refresh:house-view -- --dry-run
 */

import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import {
  computePctVs200dSma,
  fetchFredSeries,
  fetchMasSg10yHistory,
  fetchYahooDailyDesc,
  parseCliArgs,
} from './lib/marketFetch.ts';

export interface HouseViewSnapshotOutput {
  asOf: string;
  fetchedAt: string;
  sources: Record<string, string>;
  indicators: Record<string, number>;
  notes: string[];
}

export const HOUSE_VIEW_DRY_RUN_BASELINE: Record<string, number> = {
  'us-ntm-eps': 16.8,
  'us-eps-rev': 4.2,
  'us-fwd-pe': 17.1,
  'us-spx-200d': -2.4,
  'asia-ntm-eps': 14.2,
  'asia-eps-rev': -0.4,
  'asia-fwd-pe': 11.7,
  'asia-apxj-200d': -10.4,
  'cn-eps-rev': -1.2,
  'cn-fwd-pe': 9.4,
  'cn-csi-200d': -14.5,
  'sg-sti-ntm-eps': 4.0,
  'sg-sti-pe': 11.6,
  'sg-sti-div-yield': 4.87,
  'sg-sti-200d': -10.9,
  'us10y-yield': 4.99,
  'us10y-real-tips': 2.84,
  'us10y-3m-chg': 4,
  'sg10y-yield': 2.14,
  'sg10y-3m-chg': -12,
  'au10y-yield': 4.81,
  'au10y-real-yield': 1.01,
  'au10y-3m-chg': -35,
  'ig-yield': 5.91,
  'ig-oas': 104,
  'ig-oas-3m': 26,
  'hy-yield': 8.6,
  'hy-oas': 389,
  'hy-oas-3m': 119,
  'pc-spread-sofr': 500,
  'pc-icr': 1.78,
  'pc-loan-200d': -3.6,
};

export async function buildHouseViewSnapshot(options: {
  dryRun?: boolean;
  fredKey?: string;
} = {}): Promise<HouseViewSnapshotOutput> {
  const { dryRun = false, fredKey = process.env.FRED_API_KEY } = options;
  const todayIso = new Date().toISOString().slice(0, 10);

  if (dryRun) {
    return {
      asOf: '2026-12-17',
      fetchedAt: new Date().toISOString(),
      sources: {
        mode: 'dry-run (Dec 17, 2026 Pillar 3 32-indicator baseline template)',
      },
      indicators: { ...HOUSE_VIEW_DRY_RUN_BASELINE },
      notes: [
        'Paste this JSON directly into Pillar 3 -> Sub-Section 3B -> Import.',
        'Provide FRED_API_KEY and omit --dry-run to fetch live FRED + MAS + Yahoo Finance series.',
      ],
    };
  }

  const indicators: Record<string, number> = {};
  const sources: Record<string, string> = {};
  const notes: string[] = [];

  if (!fredKey) {
    notes.push('FRED_API_KEY not set — skipped live FRED rates/credit/equity series.');
  } else {
    try {
      const [dgs10, dfii10, au10y, igYld, igOas, hyYld, hyOas, sp500] =
        await Promise.all([
          fetchFredSeries('DGS10', fredKey, 70),
          fetchFredSeries('DFII10', fredKey, 5),
          fetchFredSeries('IRLTLT01AUM156N', fredKey, 6),
          fetchFredSeries('BAMLC0A0CMEY', fredKey, 5),
          fetchFredSeries('BAMLC0A0CM', fredKey, 70),
          fetchFredSeries('BAMLH0A0HYM2EY', fredKey, 5),
          fetchFredSeries('BAMLH0A0HYM2', fredKey, 70),
          fetchFredSeries('SP500', fredKey, 210),
        ]);

      if (dgs10[0]) {
        indicators['us10y-yield'] = Number(dgs10[0].value.toFixed(2));
        sources['us10y-yield'] = `FRED:DGS10 (${dgs10[0].date})`;
        const idx3m = Math.min(dgs10.length - 1, 63);
        if (idx3m > 20) {
          indicators['us10y-3m-chg'] = Math.round(
            (dgs10[0].value - dgs10[idx3m].value) * 100
          );
          sources['us10y-3m-chg'] = `FRED:DGS10 3M Δ (${dgs10[0].date})`;
        }
      }
      if (dfii10[0]) {
        indicators['us10y-real-tips'] = Number(dfii10[0].value.toFixed(2));
        sources['us10y-real-tips'] = `FRED:DFII10 (${dfii10[0].date})`;
      }
      if (au10y[0]) {
        indicators['au10y-yield'] = Number(au10y[0].value.toFixed(2));
        sources['au10y-yield'] = `FRED:IRLTLT01AUM156N (${au10y[0].date})`;
        if (au10y.length >= 4) {
          indicators['au10y-3m-chg'] = Math.round((au10y[0].value - au10y[3].value) * 100);
          sources['au10y-3m-chg'] = `FRED:IRLTLT01AUM156N 3M Δ (${au10y[0].date})`;
        }
      }
      if (igYld[0]) {
        indicators['ig-yield'] = Number(igYld[0].value.toFixed(2));
        sources['ig-yield'] = `FRED:BAMLC0A0CMEY (${igYld[0].date})`;
      }
      if (igOas[0]) {
        indicators['ig-oas'] = Math.round(igOas[0].value * 100);
        sources['ig-oas'] = `FRED:BAMLC0A0CM (${igOas[0].date})`;
        const idx3m = Math.min(igOas.length - 1, 63);
        if (idx3m > 20) {
          indicators['ig-oas-3m'] = Math.round((igOas[0].value - igOas[idx3m].value) * 100);
          sources['ig-oas-3m'] = `FRED:BAMLC0A0CM 3M Δ (${igOas[0].date})`;
        }
      }
      if (hyYld[0]) {
        indicators['hy-yield'] = Number(hyYld[0].value.toFixed(2));
        sources['hy-yield'] = `FRED:BAMLH0A0HYM2EY (${hyYld[0].date})`;
      }
      if (hyOas[0]) {
        indicators['hy-oas'] = Math.round(hyOas[0].value * 100);
        sources['hy-oas'] = `FRED:BAMLH0A0HYM2 (${hyOas[0].date})`;
        const idx3m = Math.min(hyOas.length - 1, 63);
        if (idx3m > 20) {
          indicators['hy-oas-3m'] = Math.round((hyOas[0].value - hyOas[idx3m].value) * 100);
          sources['hy-oas-3m'] = `FRED:BAMLH0A0HYM2 3M Δ (${hyOas[0].date})`;
        }
      }
      const spx200d = computePctVs200dSma(sp500);
      if (spx200d !== null) {
        indicators['us-spx-200d'] = spx200d;
        sources['us-spx-200d'] = `FRED:SP500 vs 200D (${sp500[0].date})`;
      }
    } catch (err) {
      notes.push(`FRED fetch error: ${(err as Error).message}`);
    }
  }

  try {
    const sg10ySeries = await fetchMasSg10yHistory();
    if (sg10ySeries[0]) {
      indicators['sg10y-yield'] = Number(sg10ySeries[0].value.toFixed(2));
      sources['sg10y-yield'] = `MAS Open Data (${sg10ySeries[0].date})`;
      const idx3m = Math.min(sg10ySeries.length - 1, 63);
      if (idx3m > 20) {
        indicators['sg10y-3m-chg'] = Math.round(
          (sg10ySeries[0].value - sg10ySeries[idx3m].value) * 100
        );
        sources['sg10y-3m-chg'] = `MAS Open Data 3M Δ (${sg10ySeries[0].date})`;
      }
    }
  } catch (err) {
    notes.push(`MAS SG 10Y fetch error: ${(err as Error).message}`);
  }

  // Yahoo Finance automated 200D SMA equity & leveraged-loan / BDC trend series
  try {
    const [aaxjRes, mchiRes, stiRes, bklnRes, bizdRes] = await Promise.allSettled([
      fetchYahooDailyDesc('AAXJ', '1y'),
      fetchYahooDailyDesc('MCHI', '1y'),
      fetchYahooDailyDesc('^STI', '1y'),
      fetchYahooDailyDesc('BKLN', '1y'),
      fetchYahooDailyDesc('BIZD', '1y'),
    ]);

    if (aaxjRes.status === 'fulfilled') {
      const pct = computePctVs200dSma(aaxjRes.value);
      if (pct !== null) {
        indicators['asia-apxj-200d'] = pct;
        sources['asia-apxj-200d'] = `YAHOO:AAXJ 200D (${aaxjRes.value[0].date})`;
      }
    }
    if (mchiRes.status === 'fulfilled') {
      const pct = computePctVs200dSma(mchiRes.value);
      if (pct !== null) {
        indicators['cn-csi-200d'] = pct;
        sources['cn-csi-200d'] = `YAHOO:MCHI 200D (${mchiRes.value[0].date})`;
      }
    }
    if (stiRes.status === 'fulfilled') {
      const pct = computePctVs200dSma(stiRes.value);
      if (pct !== null) {
        indicators['sg-sti-200d'] = pct;
        sources['sg-sti-200d'] = `YAHOO:^STI 200D (${stiRes.value[0].date})`;
      }
    }
    if (bklnRes.status === 'fulfilled' && bizdRes.status === 'fulfilled') {
      const p1 = computePctVs200dSma(bklnRes.value);
      const p2 = computePctVs200dSma(bizdRes.value);
      if (p1 !== null && p2 !== null) {
        indicators['pc-loan-200d'] = Number(((p1 + p2) / 2).toFixed(1));
        sources['pc-loan-200d'] = `YAHOO:BKLN+BIZD 200D (${bklnRes.value[0].date})`;
      }
    }
  } catch (err) {
    notes.push(`Yahoo Finance fetch error: ${(err as Error).message}`);
  }

  notes.push(
    'Consensus equity multiples/EPS and Private Credit spread/ICR merge from scripts/manualMarketInputs.json via npm run refresh:all.'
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
  const output = await buildHouseViewSnapshot({ dryRun });
  const serialized = JSON.stringify(output, null, 2);
  if (outPath) {
    await writeFile(outPath, serialized, 'utf8');
    console.error(`Wrote house view snapshot to ${outPath}`);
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
