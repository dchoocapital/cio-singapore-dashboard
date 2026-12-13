/**
 * Shared Market Data Fetch & Calculation Utilities for CIO Dashboard Refresh Scripts
 *
 * Supports:
 *  - FRED JSON API (official US macro, yields, OAS, VIX, FX)
 *  - Yahoo Finance Chart API v8 (ETFs, global indices, MOVE, commodities, 200D SMA, 3M returns)
 *  - MAS Open Data API (3M Compounded SORA, SGS 10Y Benchmark Yield)
 *  - SingStat TableBuilder API (MAS Core CPI YoY)
 */

export interface DatedPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

interface FredResponse {
  observations?: Array<{ date: string; value: string }>;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{ close?: Array<number | null> }>;
      };
    }>;
  };
}

const FRED_BASE = 'https://api.stlouisfed.org/fred/series/observations';
const YAHOO_BASE = 'https://query1.finance.yahoo.com/v8/finance/chart';
const MAS_SORA_URL =
  'https://eservices.mas.gov.sg/api/action/datastore/search.json?resource_id=9a0bf149-308c-4bd2-832d-76c8e6cb47ed&limit=10&sort=end_of_day%20desc';
const MAS_SGS_URLS = [
  'https://eservices.mas.gov.sg/api/action/datastore/search.json?resource_id=f1f89598-5714-4d6c-bf79-35224c28326c&limit=80&sort=end_of_day%20desc',
  'https://eservices.mas.gov.sg/api/action/datastore/search.json?resource_id=9a0bf149-308c-4bd2-832d-76c8e6cb47ed&limit=80&sort=end_of_day%20desc',
];
const SINGSTAT_CORE_CPI_URL =
  'https://tablebuilder.singstat.gov.sg/api/table/tabledata/M213801?limit=24';

export function parseCliArgs(argv: string[]): {
  dryRun: boolean;
  outPath: string | null;
} {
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

export async function fetchFredSeries(
  seriesId: string,
  apiKey: string,
  limit = 15
): Promise<DatedPoint[]> {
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

/**
 * Date-aligned YoY lookup for monthly FRED series (e.g. PCEPILFE, CPIAUCSL).
 * Matches exact YYYY-MM minus `monthsBack` rather than brittle array index offsets.
 */
export function findPointMonthsAgo(
  descSeries: DatedPoint[],
  fromDate: string,
  monthsBack: number
): DatedPoint | null {
  const parts = fromDate.split('-').map(Number);
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
    return null;
  }
  const totalMonths = parts[0] * 12 + (parts[1] - 1) - monthsBack;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const targetPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
  return descSeries.find((pt) => pt.date.startsWith(targetPrefix)) ?? null;
}

/**
 * Fetches daily close series (sorted descending: newest first) from Yahoo Finance Chart API v8.
 */
export async function fetchYahooDailyDesc(
  symbol: string,
  range: '1mo' | '6mo' | '1y' | '2y' = '1y'
): Promise<DatedPoint[]> {
  const url = `${YAHOO_BASE}/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'cio-singapore-dashboard/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Yahoo ${symbol} failed with HTTP ${res.status}`);
  }
  const json = (await res.json()) as YahooChartResponse;
  const result = json.chart?.result?.[0];
  const timestamps = result?.timestamp ?? [];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];

  const points: DatedPoint[] = [];
  for (let i = 0; i < Math.min(timestamps.length, closes.length); i++) {
    const val = closes[i];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const date = new Date(timestamps[i] * 1000).toISOString().slice(0, 10);
      points.push({ date, value: val });
    }
  }
  // Return newest first to match FRED sort_order=desc convention
  return points.reverse();
}

export function computePctVs200dSma(descSeries: DatedPoint[]): number | null {
  if (descSeries.length < 150) return null;
  const window = descSeries.slice(0, Math.min(200, descSeries.length));
  const sma = window.reduce((acc, pt) => acc + pt.value, 0) / window.length;
  if (!Number.isFinite(sma) || sma <= 0) return null;
  return Number((((descSeries[0].value / sma) - 1) * 100).toFixed(1));
}

export function compute3mPctReturn(descSeries: DatedPoint[]): number | null {
  if (descSeries.length <= 20) return null;
  const idx3m = Math.min(descSeries.length - 1, 63);
  const past = descSeries[idx3m].value;
  if (!Number.isFinite(past) || past <= 0) return null;
  return Number((((descSeries[0].value / past) - 1) * 100).toFixed(1));
}

export async function fetchMasSora3M(): Promise<DatedPoint | null> {
  const res = await fetch(MAS_SORA_URL);
  if (!res.ok) throw new Error(`MAS SORA API failed with HTTP ${res.status}`);
  const json = (await res.json()) as {
    result?: { records?: Array<Record<string, string>> };
  };
  for (const row of json.result?.records ?? []) {
    const val = Number(row.comp_sora_3m ?? row.sora);
    if (Number.isFinite(val)) {
      return { date: row.end_of_day ?? 'latest', value: Number(val.toFixed(2)) };
    }
  }
  return null;
}

export async function fetchMasSg10yHistory(): Promise<DatedPoint[]> {
  let lastError: Error | null = null;
  for (const url of MAS_SGS_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        lastError = new Error(`MAS SGS API failed with HTTP ${res.status}`);
        continue;
      }
      const json = (await res.json()) as {
        result?: { records?: Array<Record<string, string>> };
      };
      const pts = (json.result?.records ?? [])
        .map((row) => ({
          date: row.end_of_day ?? 'latest',
          value: Number(row.sgs_10y ?? row.yield_10y ?? row.rm_10y),
        }))
        .filter((pt) => Number.isFinite(pt.value));
      if (pts.length > 0) return pts;
    } catch (err) {
      lastError = err as Error;
    }
  }
  if (lastError) throw lastError;
  return [];
}

export async function fetchSingStatCoreCpi(): Promise<DatedPoint | null> {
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
