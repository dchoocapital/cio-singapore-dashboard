#!/usr/bin/env node
/**
 * Pillar 3 Live House View Asset Indicator Ingestion Script (FRED + MAS Open Data)
 *
 * Fetches observable rates, credit OAS/yield, and equity trend series and outputs a
 * normalized JSON snapshot directly importable into Pillar 3 -> Sub-Section 3B -> "Import".
 *
 * Usage:
 *   FRED_API_KEY=your_key node --experimental-strip-types scripts/refreshHouseViewData.ts --out house_view_snapshot.json
 *   node --experimental-strip-types scripts/refreshHouseViewData.ts --dry-run
 *
 * Official FRED / MAS Series Covered Automatically:
 *   - us10y-yield     : FRED DGS10 (%)
 *   - us10y-3m-chg    : FRED DGS10 3M change (bps)
 *   - us10y-real-tips : FRED DFII10 (%)
 *   - au10y-yield     : FRED IRLTLT01AUM156N (%)
 *   - ig-yield        : FRED BAMLC0A0CMEY (%)
 *   - ig-oas          : FRED BAMLC0A0CM (% converted to bps)
 *   - ig-oas-3m       : FRED BAMLC0A0CM 3M change (bps)
 *   - hy-yield        : FRED BAMLH0A0HYM2EY (%)
 *   - hy-oas          : FRED BAMLH0A0HYM2 (% converted to bps)
 *   - hy-oas-3m       : FRED BAMLH0A0HYM2 3M change (bps)
 *   - us-spx-200d     : FRED SP500 % distance vs 200-trading-day SMA
 *   - sg10y-yield     : MAS SGS 10Y Benchmark Yield Open API (%)
 *   - sg10y-3m-chg    : MAS SGS 10Y 3M change (~63 trading days, bps)
 *
 * Live-Derived Automatically in Pillar 3 (no import needed):
 *   - us-erp-derived, sg10y-real-yield-derived (SG 10Y - P1 Core CPI), pc-illiq-prem-derived (DL Spread - HY OAS)
 *
 * Consensus / ETF / Private Credit Series (manual / FactSet / Bloomberg CSV merge):
 *   - us-ntm-eps, us-eps-rev, us-fwd-pe, asia-ntm-eps, asia-eps-rev, asia-fwd-pe, asia-apxj-200d,
 *     cn-eps-rev, cn-fwd-pe, cn-csi-200d, sg-sti-div-yield, sg-sti-pe, sg-sti-200d,
 *     au10y-real-yield, au10y-3m-chg, pc-spread-sofr, pc-icr, pc-loan-200d
 */

import { writeFile } from 'node:fs/promises';

interface FredObservation {
  date: string;
  value: string;
}

interface FredResponse {
  observations?: FredObservation[];
}

interface HouseViewSnapshotOutput {
  asOf: string;
  fetchedAt: string;
  sources: Record<string, string>;
  indicators: Record<string, number>;
  notes: string[];
}

const FRED_BASE = 'https://api.stlouisfed.org/fred/series/observations';
const MAS_SGS_URL =
  'https://eservices.mas.gov.sg/api/action/datastore/search.json?resource_id=9a0bf149-308c-4bd2-832d-76c8e6cb47ed&limit=70&sort=end_of_day%20desc';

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

async function fetchMasSg10yHistory(): Promise<
  Array<{ date: string; value: number }>
> {
  const res = await fetch(MAS_SGS_URL);
  if (!res.ok) throw new Error(`MAS SGS API failed with HTTP ${res.status}`);
  const json = (await res.json()) as {
    result?: { records?: Array<Record<string, string>> };
  };
  const records = json.result?.records ?? [];
  return records
    .map((row) => ({
      date: row.end_of_day ?? 'latest',
      value: Number(row.sgs_10y ?? row.yield_10y),
    }))
    .filter((pt) => Number.isFinite(pt.value));
}

async function run(): Promise<void> {
  const { dryRun, outPath } = parseArgs(process.argv.slice(2));
  const todayIso = new Date().toISOString().slice(0, 10);

  if (dryRun) {
    const template: HouseViewSnapshotOutput = {
      asOf: '2026-12-05',
      fetchedAt: new Date().toISOString(),
      sources: {
        mode: 'dry-run (Dec 5, 2026 Pillar 3 31-indicator baseline template)',
      },
      indicators: {
        'us-ntm-eps': 15.8,
        'us-eps-rev': 4.8,
        'us-fwd-pe': 17.1,
        'us-spx-200d': 4.2,
        'asia-ntm-eps': 13.5,
        'asia-eps-rev': 0.3,
        'asia-fwd-pe': 12.4,
        'asia-apxj-200d': 6.5,
        'cn-eps-rev': -0.5,
        'cn-fwd-pe': 10.2,
        'cn-csi-200d': -1.8,
        'sg-sti-div-yield': 4.85,
        'sg-sti-pe': 11.6,
        'sg-sti-200d': 2.1,
        'us10y-yield': 4.93,
        'us10y-real-tips': 2.78,
        'us10y-3m-chg': 38,
        'sg10y-yield': 2.23,
        'sg10y-3m-chg': -14,
        'au10y-yield': 4.86,
        'au10y-real-yield': 1.65,
        'au10y-3m-chg': 45,
        'ig-yield': 5.92,
        'ig-oas': 99,
        'ig-oas-3m': -12,
        'hy-yield': 8.61,
        'hy-oas': 368,
        'hy-oas-3m': 18,
        'pc-spread-sofr': 500,
        'pc-icr': 1.75,
        'pc-loan-200d': 1.8,
      },
      notes: [
        'Paste this JSON directly into Pillar 3 -> Sub-Section 3B -> Import.',
        'Provide FRED_API_KEY and omit --dry-run to fetch live FRED + MAS rates, credit & SPX trend prints.',
      ],
    };
    const serialized = JSON.stringify(template, null, 2);
    if (outPath) {
      await writeFile(outPath, serialized, 'utf8');
      console.error(`Wrote dry-run house view snapshot to ${outPath}`);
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
    notes.push('FRED_API_KEY not set — skipped live FRED rates/credit/equity series.');
  } else {
    try {
      const [dgs10, dfii10, au10y, igYld, igOas, hyYld, hyOas, sp500] =
        await Promise.all([
          fetchFredSeries('DGS10', fredKey, 70),
          fetchFredSeries('DFII10', fredKey, 5),
          fetchFredSeries('IRLTLT01AUM156N', fredKey, 5),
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
          indicators['ig-oas-3m'] = Math.round(
            (igOas[0].value - igOas[idx3m].value) * 100
          );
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
          indicators['hy-oas-3m'] = Math.round(
            (hyOas[0].value - hyOas[idx3m].value) * 100
          );
          sources['hy-oas-3m'] = `FRED:BAMLH0A0HYM2 3M Δ (${hyOas[0].date})`;
        }
      }
      if (sp500.length >= 150) {
        const window = sp500.slice(0, 200);
        const sma200 = window.reduce((acc, p) => acc + p.value, 0) / window.length;
        indicators['us-spx-200d'] = Number(
          (((sp500[0].value / sma200) - 1) * 100).toFixed(1)
        );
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

  notes.push(
    'Consensus equity multiples/EPS, APAC ETF trends, and Private Credit (Loan/BDC 200D, ICR) series retain baseline values unless merged manually.'
  );

  const output: HouseViewSnapshotOutput = {
    asOf: todayIso,
    fetchedAt: new Date().toISOString(),
    sources,
    indicators,
    notes,
  };

  const serialized = JSON.stringify(output, null, 2);
  if (outPath) {
    await writeFile(outPath, serialized, 'utf8');
    console.error(`Wrote live house view snapshot to ${outPath}`);
  } else {
    console.log(serialized);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
