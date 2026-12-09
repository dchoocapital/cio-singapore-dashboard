#!/usr/bin/env node
/**
 * Pillar 2 Live Risk Gauge Data Ingestion Script (FRED)
 *
 * Fetches observable market-stress & cross-asset RORO series and outputs a normalized
 * JSON snapshot directly importable into Pillar 2 -> Sub-Section 2A -> "Import".
 *
 * Usage:
 *   FRED_API_KEY=your_key node --experimental-strip-types scripts/refreshRiskData.ts --out risk_snapshot.json
 *   node --experimental-strip-types scripts/refreshRiskData.ts --dry-run
 *
 * Official FRED Series Covered Automatically:
 *   - vix             : FRED VIXCLS
 *   - vix-term        : FRED VIXCLS / VXVCLS (VIX / VIX3M term ratio)
 *   - us-hy-oas       : FRED BAMLH0A0HYM2 (% converted to bps)
 *   - asia-hy-oas     : FRED BAMLEMHBHYCRPIOAS (% converted to bps, EM / Asia HY Corporate OAS)
 *   - usd-sgd-funding : max(0, FRED DCPF3M - FRED DGS3MO) in bps (tenor-matched 3M Financial CP - 3M T-Bill)
 *   - spx-200d        : FRED SP500 % distance vs 200-trading-day SMA
 *   - hy-oas-3m       : FRED BAMLH0A0HYM2 3M change in bps
 *   - aud-jpy-3m      : 3M % return of FRED (DEXUSAL * DEXJPUS)
 *   - dxy-3m          : 3M % change of FRED DTWEXBGS (Fed Broad Trade-Weighted USD)
 *
 * Market / ETF Series (manual / Yahoo / Bloomberg CSV merge):
 *   - move, cyclical-def (SPHB/SPLV 3M), apxj-200d, sti-200d, copper-3m (HG=F 3M), gold-200d
 */

import { writeFile } from 'node:fs/promises';

interface FredObservation {
  date: string;
  value: string;
}

interface FredResponse {
  observations?: FredObservation[];
}

interface RiskSnapshotOutput {
  asOf: string;
  fetchedAt: string;
  sources: Record<string, string>;
  indicators: Record<string, number>;
  notes: string[];
}

const FRED_BASE = 'https://api.stlouisfed.org/fred/series/observations';

function parseArgs(argv: string[]): { dryRun: boolean; outPath: string | null } {
  let dryRun = false;
  let outPath: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dry-run') dryRun = true;
    if (argv[i] === '--out' && argv[i + 1]) {
      outPath = argv[i + 1];
      i += 1;
    }
  }
  return { dryRun, outPath };
}

async function fetchFredSeries(
  seriesId: string,
  apiKey: string,
  limit = 10
): Promise<Array<{ date: string; value: number }>> {
  const url = `${FRED_BASE}?series_id=${encodeURIComponent(
    seriesId
  )}&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=${limit}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`FRED ${seriesId} failed with HTTP ${res.status}`);
  }
  const json = (await res.json()) as FredResponse;
  return (json.observations ?? [])
    .map((obs) => ({ date: obs.date, value: Number(obs.value) }))
    .filter((obs) => Number.isFinite(obs.value));
}

async function run(): Promise<void> {
  const { dryRun, outPath } = parseArgs(process.argv.slice(2));
  const todayIso = new Date().toISOString().slice(0, 10);

  if (dryRun) {
    const template: RiskSnapshotOutput = {
      asOf: '2026-12-05',
      fetchedAt: new Date().toISOString(),
      sources: {
        mode: 'dry-run (Dec 5, 2026 Pillar 2 Stress + ex-Gold RORO baseline template)',
      },
      indicators: {
        vix: 19.74,
        'vix-term': 0.94,
        move: 102.0,
        'us-hy-oas': 368,
        'asia-hy-oas': 445,
        'usd-sgd-funding': 14,
        'spx-200d': 4.2,
        'cyclical-def': 2.2,
        'apxj-200d': 6.5,
        'sti-200d': 2.1,
        'hy-oas-3m': 18,
        'copper-3m': 3.8,
        'aud-jpy-3m': 2.4,
        'dxy-3m': 1.6,
        'gold-200d': 14.5,
      },
      notes: [
        'Paste this JSON directly into Pillar 2 -> Sub-Section 2A -> Import.',
        'Provide FRED_API_KEY and omit --dry-run to fetch live FRED stress (DCPF3M - DGS3MO) & cross-asset RORO series.',
      ],
    };
    const serialized = JSON.stringify(template, null, 2);
    if (outPath) {
      await writeFile(outPath, serialized, 'utf8');
      console.error(`Wrote dry-run risk snapshot to ${outPath}`);
    } else {
      console.log(serialized);
    }
    return;
  }

  const fredKey = process.env.FRED_API_KEY;
  const indicators: Record<string, number> = {};
  const sources: Record<string, string> = {};
  const notes: string[] = [];

  if (!fredKey) {
    notes.push('FRED_API_KEY not set — skipped live FRED risk series.');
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
          indicators['hy-oas-3m'] = Math.round(
            (hyOas[0].value - hyOas[idx3m].value) * 100
          );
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
      if (sp500.length >= 150) {
        const window = sp500.slice(0, 200);
        const sma200 = window.reduce((acc, p) => acc + p.value, 0) / window.length;
        indicators['spx-200d'] = Number(
          (((sp500[0].value / sma200) - 1) * 100).toFixed(1)
        );
        sources['spx-200d'] = `FRED:SP500 vs 200D (${sp500[0].date})`;
      }
      if (dxy.length > 20) {
        const idx3m = Math.min(dxy.length - 1, 63);
        indicators['dxy-3m'] = Number(
          (((dxy[0].value / dxy[idx3m].value) - 1) * 100).toFixed(1)
        );
        sources['dxy-3m'] = `FRED:DTWEXBGS 3M Δ (${dxy[0].date})`;
      }
      if (audUsd.length > 20 && usdJpy.length > 20) {
        const idx3m = Math.min(audUsd.length - 1, usdJpy.length - 1, 63);
        const nowCross = audUsd[0].value * usdJpy[0].value;
        const pastCross = audUsd[idx3m].value * usdJpy[idx3m].value;
        if (pastCross > 0) {
          indicators['aud-jpy-3m'] = Number(
            (((nowCross / pastCross) - 1) * 100).toFixed(1)
          );
          sources['aud-jpy-3m'] = `FRED:DEXUSAL*DEXJPUS 3M (${audUsd[0].date})`;
        }
      }
    } catch (err) {
      notes.push(`FRED fetch error: ${(err as Error).message}`);
    }
  }

  notes.push(
    'Market/ETF series (move, cyclical-def [SPHB/SPLV 3M], apxj-200d, sti-200d, copper-3m [HG=F 3M], gold-200d) retain baseline values unless merged manually.'
  );

  const output: RiskSnapshotOutput = {
    asOf: todayIso,
    fetchedAt: new Date().toISOString(),
    sources,
    indicators,
    notes,
  };

  const serialized = JSON.stringify(output, null, 2);
  if (outPath) {
    await writeFile(outPath, serialized, 'utf8');
    console.error(`Wrote live risk snapshot to ${outPath}`);
  } else {
    console.log(serialized);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
