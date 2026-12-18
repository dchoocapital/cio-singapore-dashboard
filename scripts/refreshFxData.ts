#!/usr/bin/env node
/**
 * Pillar 4 Live FX Spot & Multi-Tenor OIS Curve Ingestion Script
 *
 * Fetches USD/SGD & AUD/SGD spot + 5D ranges, O/N SOFR, 3M SORA, and merges interdealer
 * 1M/3M/6M/1Y OIS + cross-currency basis quotes from scripts/manualMarketInputs.json.
 * Outputs a normalized JSON snapshot directly importable into Pillar 4 -> 4B -> "Import OIS".
 *
 * Usage:
 *   FRED_API_KEY=your_key npm run refresh:fx -- --out fx_snapshot.json
 *   npm run refresh:fx -- --dry-run
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  fetchFredSeries,
  fetchMasSora3M,
  fetchYahooDailyDesc,
  parseCliArgs,
} from './lib/marketFetch.ts';

export interface FxSnapshotOutput {
  asOf: string;
  fetchedAt: string;
  spot: {
    usdSgdSpot?: number;
    usdSgd5dRange?: string;
    audSgdSpot?: number;
    audSgd5dRange?: string;
    sofr?: number;
    sora?: number;
    rba?: number;
    sneerBandPct?: number;
  };
  ois: Record<string, number>;
  sources: Record<string, string>;
  notes: string[];
}

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const MANUAL_PATH = resolve(SCRIPT_DIR, 'manualMarketInputs.json');

export async function loadManualInputs(): Promise<{
  asOf?: string;
  asOfIso?: string;
  anchors?: Record<string, number>;
  p1Macro?: Record<string, number>;
  p3HouseView?: Record<string, number>;
  p4Ois?: Record<string, number>;
}> {
  try {
    const raw = await readFile(MANUAL_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export const FX_DRY_RUN_SPOT_BASELINE = {
  usdSgdSpot: 1.3028,
  usdSgd5dRange: '1.2914 – 1.3045',
  audSgdSpot: 0.8398,
  audSgd5dRange: '0.8335 – 0.8523',
  sofr: 4.2,
  sora: 1.48,
} as const;

export async function buildFxSnapshot(options: {
  dryRun?: boolean;
  fredKey?: string;
} = {}): Promise<FxSnapshotOutput> {
  const { dryRun = false, fredKey = process.env.FRED_API_KEY } = options;
  const manual = await loadManualInputs();
  const todayIso = new Date().toISOString().slice(0, 10);

  if (dryRun) {
    return {
      asOf: manual.asOfIso ?? '2026-12-17',
      fetchedAt: new Date().toISOString(),
      spot: {
        ...FX_DRY_RUN_SPOT_BASELINE,
        rba: manual.anchors?.rba ?? 4.85,
        sneerBandPct: manual.anchors?.sneerBandPct ?? 1.1,
      },
      ois: { ...(manual.p4Ois ?? {}) },
      sources: {
        mode: 'dry-run (Dec 17, 2026 FX Spot & 20-quote OIS/Basis baseline template)',
      },
      notes: [
        'Paste this JSON directly into Pillar 4 -> Sub-Section 4B -> Import OIS.',
        'Omit --dry-run to fetch live USD/SGD, AUD/SGD, SOFR, and MAS SORA spot anchors.',
      ],
    };
  }

  const spot: FxSnapshotOutput['spot'] = {
    rba: manual.anchors?.rba ?? 4.85,
    sneerBandPct: manual.anchors?.sneerBandPct ?? 1.1,
  };
  const ois: Record<string, number> = { ...(manual.p4Ois ?? {}) };
  const sources: Record<string, string> = {};
  const notes: string[] = [];

  for (const key of Object.keys(ois)) {
    sources[key] = `manualMarketInputs.json (${manual.asOfIso ?? todayIso})`;
  }

  // Fetch FX spot & 5D ranges via Yahoo Finance (fallback to FRED below)
  try {
    const [usdSgdRes, audSgdRes] = await Promise.allSettled([
      fetchYahooDailyDesc('SGD=X', '1mo'),
      fetchYahooDailyDesc('AUDSGD=X', '1mo'),
    ]);
    if (usdSgdRes.status === 'fulfilled' && usdSgdRes.value.length > 0) {
      const last5 = usdSgdRes.value.slice(0, 5).map((p) => p.value);
      spot.usdSgdSpot = Number(last5[0].toFixed(4));
      spot.usdSgd5dRange = `${Math.min(...last5).toFixed(4)} – ${Math.max(...last5).toFixed(4)}`;
      sources.usdSgdSpot = `YAHOO:SGD=X (${usdSgdRes.value[0].date})`;
    }
    if (audSgdRes.status === 'fulfilled' && audSgdRes.value.length > 0) {
      const last5 = audSgdRes.value.slice(0, 5).map((p) => p.value);
      spot.audSgdSpot = Number(last5[0].toFixed(4));
      spot.audSgd5dRange = `${Math.min(...last5).toFixed(4)} – ${Math.max(...last5).toFixed(4)}`;
      sources.audSgdSpot = `YAHOO:AUDSGD=X (${audSgdRes.value[0].date})`;
    }
  } catch (err) {
    notes.push(`Yahoo FX fetch error: ${(err as Error).message}`);
  }

  if (fredKey) {
    try {
      const [sofr, dexSius, dexUsal] = await Promise.all([
        fetchFredSeries('SOFR', fredKey, 5),
        fetchFredSeries('DEXSIUS', fredKey, 10),
        fetchFredSeries('DEXUSAL', fredKey, 10),
      ]);
      if (sofr[0]) {
        spot.sofr = Number(sofr[0].value.toFixed(2));
        sources.sofr = `FRED:SOFR (${sofr[0].date})`;
      }
      if (!spot.usdSgdSpot && dexSius[0]) {
        const last5 = dexSius.slice(0, 5).map((p) => p.value);
        spot.usdSgdSpot = Number(last5[0].toFixed(4));
        spot.usdSgd5dRange = `${Math.min(...last5).toFixed(4)} – ${Math.max(...last5).toFixed(4)}`;
        sources.usdSgdSpot = `FRED:DEXSIUS (${dexSius[0].date})`;
      }
      if (!spot.audSgdSpot && dexSius[0] && dexUsal[0]) {
        const cross = dexUsal[0].value * dexSius[0].value;
        spot.audSgdSpot = Number(cross.toFixed(4));
        sources.audSgdSpot = `FRED:DEXUSAL*DEXSIUS (${dexSius[0].date})`;
      }
    } catch (err) {
      notes.push(`FRED FX/SOFR fetch error: ${(err as Error).message}`);
    }
  } else {
    notes.push('FRED_API_KEY not set — skipped FRED O/N SOFR and FX fallback series.');
  }

  try {
    const sora = await fetchMasSora3M();
    if (sora) {
      spot.sora = sora.value;
      sources.sora = `MAS Open Data (${sora.date})`;
    }
  } catch (err) {
    notes.push(`MAS SORA fetch error: ${(err as Error).message}`);
  }

  return {
    asOf: todayIso,
    fetchedAt: new Date().toISOString(),
    spot,
    ois,
    sources,
    notes,
  };
}

async function main(): Promise<void> {
  const { dryRun, outPath } = parseCliArgs(process.argv.slice(2));
  const output = await buildFxSnapshot({ dryRun });
  const serialized = JSON.stringify(output, null, 2);
  if (outPath) {
    await writeFile(outPath, serialized, 'utf8');
    console.error(`Wrote FX snapshot to ${outPath}`);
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
