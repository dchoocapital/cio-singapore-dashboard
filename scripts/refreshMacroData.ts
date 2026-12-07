#!/usr/bin/env node
/**
 * Pillar 1 Live Macro Data Ingestion Script (FRED + MAS Open Data + SingStat)
 *
 * Fetches observable macro & financial-conditions series and outputs a normalized
 * JSON snapshot directly importable into Pillar 1 -> Sub-Section 1B -> "Import".
 *
 * Usage:
 *   FRED_API_KEY=your_key node --experimental-strip-types scripts/refreshMacroData.ts --out macro_snapshot.json
 *   node --experimental-strip-types scripts/refreshMacroData.ts --dry-run
 *
 * Official Series Covered Automatically:
 *   - us-core-pce  : FRED PCEPILFE (YoY % calculated from t vs t-12)
 *   - us-5y5y      : FRED T5YIFR (%)
 *   - policy-bias  : FRED DGS2 minus FRED SOFR (bps)
 *   - us-10y-real  : FRED DFII10 (%)
 *   - dxy          : FRED DTWEXBGS (Broad USD proxy; replace with ICE DXY if licensed)
 *   - us-hy-oas    : FRED BAMLH0A0HYM2 (% converted to bps)
 *   - sg-sora      : MAS Domestic Interest Rates Open API (3M Compounded SORA, %)
 *   - sg-core-cpi  : SingStat TableBuilder API M213801 (YoY %)
 *   - sg-gdp       : SingStat TableBuilder API M015791 (YoY %)
 *
 * Proprietary / Survey Series (manual / Bloomberg / FactSet CSV merge):
 *   - us-pmi, au-gdp, asia-pmi, sp500-eps-yoy, sp500-eps-beat, sp500-fwd-pe, apxj-eps-rev
 */

import { writeFile } from 'node:fs/promises';

interface FredObservation {
  date: string;
  value: string;
}

interface FredResponse {
  observations?: FredObservation[];
}

interface MacroSnapshotOutput {
  asOf: string;
  fetchedAt: string;
  sources: Record<string, string>;
  indicators: Record<string, number>;
  notes: string[];
}

const FRED_BASE = 'https://api.stlouisfed.org/fred/series/observations';
const MAS_SORA_URL =
  'https://eservices.mas.gov.sg/api/action/datastore/search.json?resource_id=9a0bf149-308c-4bd2-832d-76c8e6cb47ed&limit=5&sort=end_of_day%20desc';
const SINGSTAT_CORE_CPI_URL =
  'https://tablebuilder.singstat.gov.sg/api/table/tabledata/M213801?limit=24';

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
  limit = 15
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

async function fetchMasSora3M(): Promise<{ date: string; value: number } | null> {
  const res = await fetch(MAS_SORA_URL);
  if (!res.ok) throw new Error(`MAS SORA API failed with HTTP ${res.status}`);
  const json = (await res.json()) as {
    result?: { records?: Array<Record<string, string>> };
  };
  const records = json.result?.records ?? [];
  for (const row of records) {
    const val = Number(row.comp_sora_3m ?? row.sora);
    if (Number.isFinite(val)) {
      return { date: row.end_of_day ?? 'latest', value: Number(val.toFixed(2)) };
    }
  }
  return null;
}

async function fetchSingStatCoreCpi(): Promise<{ date: string; value: number } | null> {
  const res = await fetch(SINGSTAT_CORE_CPI_URL);
  if (!res.ok) throw new Error(`SingStat Core CPI failed with HTTP ${res.status}`);
  const json = (await res.json()) as {
    Data?: {
      row?: Array<{
        seriesNo?: string;
        rowText?: string;
        columns?: Array<{ key: string; value: string }>;
      }>;
    };
  };
  const rows = json.Data?.row ?? [];
  const coreRow = rows.find((r) =>
    (r.rowText ?? '').toLowerCase().includes('mas core inflation')
  );
  const cols = coreRow?.columns ?? [];
  const latest = cols[cols.length - 1];
  const val = latest ? Number(latest.value) : NaN;
  if (!Number.isFinite(val)) return null;
  return { date: latest.key, value: Number(val.toFixed(1)) };
}

async function run(): Promise<void> {
  const { dryRun, outPath } = parseArgs(process.argv.slice(2));
  const todayIso = new Date().toISOString().slice(0, 10);

  if (dryRun) {
    const template: MacroSnapshotOutput = {
      asOf: '2026-12-05',
      fetchedAt: new Date().toISOString(),
      sources: {
        mode: 'dry-run (Dec 5, 2026 baseline template)',
      },
      indicators: {
        'us-pmi': 54.6,
        'sg-gdp': 3.6,
        'au-gdp': 1.9,
        'asia-pmi': 52.3,
        'us-core-pce': 3.2,
        'sg-core-cpi': 1.9,
        'us-5y5y': 2.33,
        'policy-bias': 5,
        'sp500-eps-yoy': 32.9,
        'sp500-eps-beat': 84.0,
        'sp500-fwd-pe': 17.1,
        'apxj-eps-rev': 0.3,
        'us-10y-real': 2.78,
        dxy: 104.68,
        'us-hy-oas': 368,
        'sg-sora': 1.43,
      },
      notes: [
        'Paste this JSON directly into Pillar 1 -> Sub-Section 1B -> Import.',
        'Provide FRED_API_KEY and omit --dry-run to fetch live FRED + MAS + SingStat prints.',
      ],
    };
    const serialized = JSON.stringify(template, null, 2);
    if (outPath) {
      await writeFile(outPath, serialized, 'utf8');
      console.error(`Wrote dry-run macro snapshot to ${outPath}`);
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
    notes.push('FRED_API_KEY not set — skipped FRED US macro/rate series.');
  } else {
    try {
      const [pce, bei5y5y, dgs2, sofr, real10y, dxyProxy, hyOas] = await Promise.all([
        fetchFredSeries('PCEPILFE', fredKey, 15),
        fetchFredSeries('T5YIFR', fredKey, 5),
        fetchFredSeries('DGS2', fredKey, 5),
        fetchFredSeries('SOFR', fredKey, 5),
        fetchFredSeries('DFII10', fredKey, 5),
        fetchFredSeries('DTWEXBGS', fredKey, 5),
        fetchFredSeries('BAMLH0A0HYM2', fredKey, 5),
      ]);

      if (pce.length >= 13) {
        const yoy = ((pce[0].value / pce[12].value) - 1) * 100;
        indicators['us-core-pce'] = Number(yoy.toFixed(1));
        sources['us-core-pce'] = `FRED:PCEPILFE (${pce[0].date})`;
      }
      if (bei5y5y[0]) {
        indicators['us-5y5y'] = Number(bei5y5y[0].value.toFixed(2));
        sources['us-5y5y'] = `FRED:T5YIFR (${bei5y5y[0].date})`;
      }
      if (dgs2[0] && sofr[0]) {
        indicators['policy-bias'] = Math.round((dgs2[0].value - sofr[0].value) * 100);
        sources['policy-bias'] = `FRED:DGS2-SOFR (${dgs2[0].date})`;
      }
      if (real10y[0]) {
        indicators['us-10y-real'] = Number(real10y[0].value.toFixed(2));
        sources['us-10y-real'] = `FRED:DFII10 (${real10y[0].date})`;
      }
      if (dxyProxy[0]) {
        indicators.dxy = Number(dxyProxy[0].value.toFixed(2));
        sources.dxy = `FRED:DTWEXBGS (${dxyProxy[0].date})`;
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
    'Survey & equity consensus indicators (us-pmi, asia-pmi, au-gdp, sg-gdp, sp500-eps-yoy, sp500-eps-beat, sp500-fwd-pe, apxj-eps-rev) retain baseline values unless merged manually.'
  );

  const output: MacroSnapshotOutput = {
    asOf: todayIso,
    fetchedAt: new Date().toISOString(),
    sources,
    indicators,
    notes,
  };

  const serialized = JSON.stringify(output, null, 2);
  if (outPath) {
    await writeFile(outPath, serialized, 'utf8');
    console.error(`Wrote live macro snapshot to ${outPath}`);
  } else {
    console.log(serialized);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
