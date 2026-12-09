import {
  BASELINE_ANCHORS,
  DEFAULT_FX,
  type AssetDefinition,
  type CurrencyCode,
  type FxParameters,
} from '../../data/baselineDec2026';
import {
  DEFAULT_FX_TENOR,
  FX_MONTHLY_OIS_HISTORY_2026,
  FX_OIS_CURVE_DEC2026,
  FX_TENORS,
  getOisInputKey,
  normalizeFxTenor,
  OIS_INPUT_META,
  type FxTenor,
  type OisInputKey,
  type TenorOisQuote,
} from '../../data/fxCurveDec2026';
import {
  ASSET_YIELD_INDICATOR_MAP,
  DEFAULT_HOUSE_VIEW_INDICATOR_VALUES,
} from '../../data/houseViewIndicatorsDec2026';

export type FxPair = 'USD/SGD' | 'AUD/SGD';

/** Estimated extra annualized bid-ask friction from rolling 3M FX forwards 4x/year vs. a single 1Y lock-in */
export const ROLL_3M_FRICTION_BPS = 3;

export interface HedgeReturnBreakdown {
  pair: FxPair;
  tenor: FxTenor;
  spot: number;
  forwardOutright: number;
  forwardPointsPips: number;
  breakEvenSpot: number;
  /** Annualized FX depreciation (%) required for hedging to break even vs. unhedged */
  breakEvenDepreciationAnnPct: number;
  /** Exact compounding CIP hedge return in percentage points p.a. (negative = hedge cost) */
  exactReturnPct: number;
  /** Simple linear approximation (r_SORA - r_Foreign) + basis in percentage points p.a. */
  linearReturnPct: number;
  /** Exact minus linear difference in basis points p.a. */
  compoundingDiffBps: number;
  /** Unannualized period hedge return over the tenor horizon (%) */
  periodReturnPct: number;
  /** Effective tenor OIS rate (%) used for CIP */
  foreignRatePct: number;
  /** Effective tenor SORA OIS rate (%) used for CIP */
  soraPct: number;
  /** Effective tenor cross-currency basis (bps) used for CIP */
  basisBps: number;
}

export interface TenorHedgePoint extends HedgeReturnBreakdown {
  label: string;
  shortNote: string;
  months: number;
  yearFraction: number;
  /** Direct per-tenor OIS input keys for inline editing & resets */
  foreignInputKey: OisInputKey;
  soraInputKey: OisInputKey;
  basisInputKey: OisInputKey;
  /** Direct per-tenor quote values displayed & edited in Sub-Section 4B */
  rawForeignOisPct: number;
  rawSoraOisPct: number;
  rawBasisBps: number;
  foreignOverridden: boolean;
  soraOverridden: boolean;
  basisOverridden: boolean;
}

export type TenorExecutionRecommendation =
  | 'Lock 1Y Forward'
  | 'Roll 3M Forward'
  | 'Tenor Neutral';

export interface TenorExecutionSignal {
  pair: FxPair;
  /** Net annualized bps advantage of locking 1Y forward vs. rolling 3M (incl. 3 bps 3M roll bid-ask friction) */
  lockIn1yVsRoll3mBps: number;
  /** Raw CIP curve spread before 3M roll friction (1Y minus 3M in bps) */
  rawCurveDiffBps: number;
  recommendation: TenorExecutionRecommendation;
  tone: 'emerald' | 'amber' | 'slate';
  rationale: string;
}

export interface MonthlyTenorHedgeReading {
  foreignOisPct: number;
  soraOisPct: number;
  basisBps: number;
  exactReturnPct: number;
}

export interface MonthlyHedgeCostPoint {
  monthIso: string;
  label: string;
  policyNote: string;
  isLiveCurrentMonth: boolean;
  ratesByTenor: Record<FxTenor, MonthlyTenorHedgeReading>;
}

export interface TenorTrendStats {
  tenor: FxTenor;
  latestPct: number;
  priorMonthPct: number;
  /** Latest (Dec 26) minus prior month (Nov 26) in bps (+ = less drag / cheaper) */
  momChangeBps: number;
  /** Latest (Dec 26) minus Jan 26 in bps (+ = less drag over 12M window) */
  change12mBps: number;
  avg12mPct: number;
  /** Deepest drag (most negative hedge return) across 12M window */
  min12mPct: number;
  min12mLabel: string;
  /** Lightest drag (highest hedge return) across 12M window */
  max12mPct: number;
  max12mLabel: string;
}

export interface PairMonthlyTrend {
  pair: FxPair;
  points: MonthlyHedgeCostPoint[];
  statsByTenor: Record<FxTenor, TenorTrendStats>;
}

export interface HedgedYieldRow {
  assetId: string;
  label: string;
  ccy: CurrencyCode;
  activeTenor: FxTenor;
  localYieldPct: number;
  hedgeReturnPct: number;
  hedgedYieldPct: number;
  pickupVsSg10yBps: number;
  beatsSg10y: boolean;
  /** Annualized FX depreciation (%) required for hedging to outperform unhedged carry */
  fxBreakEvenDeprecPct: number;
}

export type QuickCurveShockId =
  | 'fed-cut-50'
  | 'fed-hike-50'
  | 'usd-squeeze-60'
  | 'rba-cut-50';

export interface QuickCurveShockPreset {
  id: QuickCurveShockId;
  label: string;
  shortLabel: string;
  description: string;
  tone: 'emerald' | 'amber' | 'rose' | 'blue';
}

export const QUICK_CURVE_SHOCK_PRESETS: readonly QuickCurveShockPreset[] = [
  {
    id: 'fed-cut-50',
    label: 'Fed −50 bps (0.55× SORA)',
    shortLabel: 'Fed −50 bps (0.55× SORA)',
    description:
      'Shifts 1M–1Y SOFR OIS by −50 bps and SORA OIS by −28 bps (0.55× MAS pass-through).',
    tone: 'emerald',
  },
  {
    id: 'fed-hike-50',
    label: 'Fed +50 bps (0.55× SORA)',
    shortLabel: 'Fed +50 bps (0.55× SORA)',
    description:
      'Shifts 1M–1Y SOFR OIS by +50 bps and SORA OIS by +28 bps (0.55× MAS pass-through).',
    tone: 'amber',
  },
  {
    id: 'usd-squeeze-60',
    label: 'USD Squeeze (−60 bps Basis)',
    shortLabel: 'USD Squeeze (−60 bps Basis)',
    description:
      'Widens 1M–1Y USD/SGD cross-currency basis by −60 bps, spiking Pillar 2A Funding Stress.',
    tone: 'rose',
  },
  {
    id: 'rba-cut-50',
    label: 'RBA −50 bps',
    shortLabel: 'RBA −50 bps',
    description: 'Shifts 1M–1Y AUD RBA OIS by −50 bps, easing AUD/SGD hedge drag.',
    tone: 'blue',
  },
] as const;

export interface FxModelOutput {
  activeTenor: FxTenor;
  /** Live spot reference rates derived directly from 4B 1M OIS curve deltas (synced to Pillar 3) */
  spotSofrPct: number;
  spotRbaPct: number;
  spotSoraPct: number;
  /** Widening of active-tenor USD/SGD basis beyond Dec 5 baseline (<= 0 bps; wired to Pillar 2A Funding Stress) */
  activeUsdBasisDeltaBps: number;
  oisOverrideCount: number;
  hasOisOverrides: boolean;
  usdSgd: HedgeReturnBreakdown;
  audSgd: HedgeReturnBreakdown;
  usdSgdCurve: TenorHedgePoint[];
  audSgdCurve: TenorHedgePoint[];
  usdExecution: TenorExecutionSignal;
  audExecution: TenorExecutionSignal;
  usdMonthlyTrend: PairMonthlyTrend;
  audMonthlyTrend: PairMonthlyTrend;
  sg10yBenchmarkPct: number;
}

/**
 * Exact Compounding CIP Hedge Return (Foreign -> SGD) for any tenor T (in years)
 * with cross-currency basis placed inside the domestic SGD numerator:
 *   h_period(T) = (1 + (r_SORA_OIS(T) + basis(T)) * T) / (1 + r_Foreign_OIS(T) * T) - 1
 *   h_ann(T)    = (h_period(T) / T) * 100
 * Returns value in percentage points p.a. (e.g., -2.37 means -2.37% p.a.).
 */
export function computeExactCipHedgeReturnPct(
  soraPct: number,
  foreignRatePct: number,
  basisBps: number,
  yearFraction: number = 1.0
): number {
  const rSora = soraPct / 100;
  const rForeign = foreignRatePct / 100;
  const b = basisBps / 10000;
  const t = Math.max(1 / 365, yearFraction);
  const periodDecimal = (1 + (rSora + b) * t) / (1 + rForeign * t) - 1;
  return (periodDecimal / t) * 100;
}

/**
 * Linear spread approximation for side-by-side comparison:
 * LinearReturn = (r_SORA_OIS - r_Foreign_OIS) + basisBps / 100
 */
export function computeLinearHedgeReturnPct(
  soraPct: number,
  foreignRatePct: number,
  basisBps: number
): number {
  return soraPct - foreignRatePct + basisBps / 100;
}

function clampOisValue(key: OisInputKey, value: number): number {
  const meta = OIS_INPUT_META[key];
  return Math.min(meta.max, Math.max(meta.min, value));
}

function resolveRawOisValue(
  key: OisInputKey,
  overrides: Record<string, number>
): { value: number; isOverridden: boolean } {
  const meta = OIS_INPUT_META[key];
  const raw = overrides[key];
  if (Number.isFinite(raw)) {
    const clamped = clampOisValue(key, raw);
    return {
      value: clamped,
      isOverridden: Math.abs(clamped - meta.baseline) > 1e-6,
    };
  }
  return { value: meta.baseline, isOverridden: false };
}

/**
 * Builds direct per-tenor OIS overrides for the compact 1-line Quick Curve Shock presets in 4B.
 * Every preset writes explicit (1M, 3M, 6M, 1Y) values relative to the Dec 5 baseline so 4B stays
 * the single source of truth.
 */
export function buildQuickCurveShockOverrides(
  presetId: QuickCurveShockId
): Record<string, number> {
  const values: Record<string, number> = {};

  for (const quote of FX_OIS_CURVE_DEC2026) {
    if (presetId === 'fed-cut-50') {
      const sofrKey = getOisInputKey('sofr', quote.tenor);
      const soraKey = getOisInputKey('sora', quote.tenor);
      values[sofrKey] = clampOisValue(
        sofrKey,
        Number((quote.sofrOisPct - 0.5).toFixed(2))
      );
      values[soraKey] = clampOisValue(
        soraKey,
        Number((quote.soraOisPct - 0.28).toFixed(2))
      );
    } else if (presetId === 'fed-hike-50') {
      const sofrKey = getOisInputKey('sofr', quote.tenor);
      const soraKey = getOisInputKey('sora', quote.tenor);
      values[sofrKey] = clampOisValue(
        sofrKey,
        Number((quote.sofrOisPct + 0.5).toFixed(2))
      );
      values[soraKey] = clampOisValue(
        soraKey,
        Number((quote.soraOisPct + 0.28).toFixed(2))
      );
    } else if (presetId === 'usd-squeeze-60') {
      const basisKey = getOisInputKey('usd-basis', quote.tenor);
      values[basisKey] = clampOisValue(basisKey, quote.usdSgdBasisBps - 60);
    } else if (presetId === 'rba-cut-50') {
      const rbaKey = getOisInputKey('rba', quote.tenor);
      values[rbaKey] = clampOisValue(
        rbaKey,
        Number((quote.rbaOisPct - 0.5).toFixed(2))
      );
    }
  }

  return values;
}

/**
 * Computes a single forward tenor point directly from explicit tenor OIS rates and basis.
 */
export function computeTenorCipPoint(params: {
  pair: FxPair;
  spot: number;
  quote: TenorOisQuote;
  foreignRatePct: number;
  soraPct: number;
  basisBps: number;
  foreignOverridden: boolean;
  soraOverridden: boolean;
  basisOverridden: boolean;
}): TenorHedgePoint {
  const {
    pair,
    spot,
    quote,
    foreignRatePct,
    soraPct,
    basisBps,
    foreignOverridden,
    soraOverridden,
    basisOverridden,
  } = params;

  const t = quote.yearFraction;
  const exactReturnPct = computeExactCipHedgeReturnPct(
    soraPct,
    foreignRatePct,
    basisBps,
    t
  );
  const linearReturnPct = computeLinearHedgeReturnPct(
    soraPct,
    foreignRatePct,
    basisBps
  );
  const periodReturnPct = exactReturnPct * t;
  const forwardOutright = spot * (1 + periodReturnPct / 100);
  const forwardPointsPips = Math.round((forwardOutright - spot) * 10000);

  return {
    pair,
    tenor: quote.tenor,
    label: quote.label,
    shortNote: quote.shortNote,
    months: quote.months,
    yearFraction: t,
    spot,
    forwardOutright,
    forwardPointsPips,
    breakEvenSpot: forwardOutright,
    breakEvenDepreciationAnnPct: -exactReturnPct,
    exactReturnPct,
    linearReturnPct,
    compoundingDiffBps: Math.round((exactReturnPct - linearReturnPct) * 100),
    periodReturnPct,
    foreignRatePct,
    soraPct,
    basisBps,
    foreignInputKey: getOisInputKey(pair === 'USD/SGD' ? 'sofr' : 'rba', quote.tenor),
    soraInputKey: getOisInputKey('sora', quote.tenor),
    basisInputKey: getOisInputKey(
      pair === 'USD/SGD' ? 'usd-basis' : 'aud-basis',
      quote.tenor
    ),
    rawForeignOisPct: foreignRatePct,
    rawSoraOisPct: soraPct,
    rawBasisBps: basisBps,
    foreignOverridden,
    soraOverridden,
    basisOverridden,
  };
}

/**
 * Builds the explicit (1M, 3M, 6M, 1Y) CIP forward curve directly from FX_OIS_CURVE_DEC2026
 * plus direct per-tenor overrides (oisCurveOverrides) — single source of truth with zero
 * competing parallel-shift overlays.
 */
export function computePairCipCurve(
  pair: FxPair,
  oisCurveOverrides: Record<string, number> = {},
  spot?: number
): TenorHedgePoint[] {
  const effectiveSpot =
    spot ??
    (pair === 'USD/SGD'
      ? BASELINE_ANCHORS.usdSgdSpot
      : BASELINE_ANCHORS.audSgdSpot);

  return FX_OIS_CURVE_DEC2026.map((quote) => {
    const foreignKey = getOisInputKey(pair === 'USD/SGD' ? 'sofr' : 'rba', quote.tenor);
    const soraKey = getOisInputKey('sora', quote.tenor);
    const basisKey = getOisInputKey(
      pair === 'USD/SGD' ? 'usd-basis' : 'aud-basis',
      quote.tenor
    );

    const resolvedForeign = resolveRawOisValue(foreignKey, oisCurveOverrides);
    const resolvedSora = resolveRawOisValue(soraKey, oisCurveOverrides);
    const resolvedBasis = resolveRawOisValue(basisKey, oisCurveOverrides);

    return computeTenorCipPoint({
      pair,
      spot: effectiveSpot,
      quote,
      foreignRatePct: Number(resolvedForeign.value.toFixed(4)),
      soraPct: Number(resolvedSora.value.toFixed(4)),
      basisBps: Math.round(resolvedBasis.value),
      foreignOverridden: resolvedForeign.isOverridden,
      soraOverridden: resolvedSora.isOverridden,
      basisOverridden: resolvedBasis.isOverridden,
    });
  });
}

/**
 * Compares 1Y lock-in hedge return vs. rolling 3M forwards (accounting for 3 bps p.a.
 * extra bid-ask friction from 4x/year 3M rolls) to emit a CIO tenor execution signal.
 */
export function computeTenorExecutionSignal(
  pair: FxPair,
  curve: TenorHedgePoint[]
): TenorExecutionSignal {
  const p3m = curve.find((p) => p.tenor === '3M') ?? curve[0];
  const p1y = curve.find((p) => p.tenor === '1Y') ?? curve[curve.length - 1];
  const rawCurveDiffBps = Math.round((p1y.exactReturnPct - p3m.exactReturnPct) * 100);
  const netDiffBps = rawCurveDiffBps + ROLL_3M_FRICTION_BPS;

  if (netDiffBps >= 8) {
    return {
      pair,
      lockIn1yVsRoll3mBps: netDiffBps,
      rawCurveDiffBps,
      recommendation: 'Lock 1Y Forward',
      tone: 'emerald',
      rationale: `1Y saves +${netDiffBps} bps p.a. vs. 3M roll (incl. ${ROLL_3M_FRICTION_BPS} bps 3M roll friction) via lower 1Y OIS & compounding relief.`,
    };
  }

  if (netDiffBps <= -8) {
    return {
      pair,
      lockIn1yVsRoll3mBps: netDiffBps,
      rawCurveDiffBps,
      recommendation: 'Roll 3M Forward',
      tone: 'amber',
      rationale: `3M roll saves +${Math.abs(
        netDiffBps
      )} bps p.a. net vs. 1Y lock-in (incl. ${ROLL_3M_FRICTION_BPS} bps 3M roll friction) as back-end OIS/basis steepens drag.`,
    };
  }

  return {
    pair,
    lockIn1yVsRoll3mBps: netDiffBps,
    rawCurveDiffBps,
    recommendation: 'Tenor Neutral',
    tone: 'slate',
    rationale: `1Y vs. 3M net spread (${
      netDiffBps >= 0 ? '+' : ''
    }${netDiffBps} bps, incl. ${ROLL_3M_FRICTION_BPS} bps 3M roll friction) is within ±8 bps; match hedge tenor to cashflow cadence.`,
  };
}

/**
 * Computes the trailing 12-month monthly hedge cost series (Jan 26 – Dec 26) across
 * all 4 tenors (1M, 3M, 6M, 1Y) directly from each month's exact OIS & basis quotes,
 * wiring the final month (Dec 26) live to the current curve so What-If edits show live.
 */
export function computeMonthlyHedgeTrend(
  pair: FxPair,
  liveCurve: TenorHedgePoint[]
): PairMonthlyTrend {
  const yearFractionByTenor: Record<FxTenor, number> = {
    '1M': 1 / 12,
    '3M': 0.25,
    '6M': 0.5,
    '1Y': 1.0,
  };

  const liveByTenor = new Map(liveCurve.map((pt) => [pt.tenor, pt]));
  const lastIdx = FX_MONTHLY_OIS_HISTORY_2026.length - 1;

  const points: MonthlyHedgeCostPoint[] = FX_MONTHLY_OIS_HISTORY_2026.map(
    (snap, idx) => {
      const isLiveCurrentMonth = idx === lastIdx;
      const ratesByTenor = {} as Record<FxTenor, MonthlyTenorHedgeReading>;

      for (const tenor of FX_TENORS) {
        if (isLiveCurrentMonth) {
          const livePt = liveByTenor.get(tenor);
          if (livePt) {
            ratesByTenor[tenor] = {
              foreignOisPct: livePt.foreignRatePct,
              soraOisPct: livePt.soraPct,
              basisBps: livePt.basisBps,
              exactReturnPct: livePt.exactReturnPct,
            };
            continue;
          }
        }

        const q = snap.quotes[tenor];
        const foreignOisPct = pair === 'USD/SGD' ? q.sofrOisPct : q.rbaOisPct;
        const basisBps = pair === 'USD/SGD' ? q.usdSgdBasisBps : q.audSgdBasisBps;
        const exactReturnPct = computeExactCipHedgeReturnPct(
          q.soraOisPct,
          foreignOisPct,
          basisBps,
          yearFractionByTenor[tenor]
        );
        ratesByTenor[tenor] = {
          foreignOisPct,
          soraOisPct: q.soraOisPct,
          basisBps,
          exactReturnPct,
        };
      }

      return {
        monthIso: snap.monthIso,
        label: snap.label,
        policyNote: snap.policyNote,
        isLiveCurrentMonth,
        ratesByTenor,
      };
    }
  );

  const statsByTenor = {} as Record<FxTenor, TenorTrendStats>;
  for (const tenor of FX_TENORS) {
    const series = points.map((p) => ({
      label: p.label,
      val: p.ratesByTenor[tenor].exactReturnPct,
    }));
    const latest = series[series.length - 1];
    const prior = series[Math.max(0, series.length - 2)];
    const first = series[0];

    let minPt = series[0];
    let maxPt = series[0];
    let sum = 0;
    for (const pt of series) {
      sum += pt.val;
      if (pt.val < minPt.val) minPt = pt;
      if (pt.val > maxPt.val) maxPt = pt;
    }

    statsByTenor[tenor] = {
      tenor,
      latestPct: latest.val,
      priorMonthPct: prior.val,
      momChangeBps: Math.round((latest.val - prior.val) * 100),
      change12mBps: Math.round((latest.val - first.val) * 100),
      avg12mPct: sum / series.length,
      min12mPct: minPt.val,
      min12mLabel: minPt.label,
      max12mPct: maxPt.val,
      max12mLabel: maxPt.label,
    };
  }

  return {
    pair,
    points,
    statsByTenor,
  };
}

/**
 * Parses a JSON or CSV OIS curve snapshot payload for batch import into Pillar 4.
 * Supports keys like `sofr-1m`, `sofr-1y`, `rba-3m`, `sora-6m`, `usd-basis-1y`, `aud-basis-1m`.
 */
export function parseImportedOisPayload(rawText: string): {
  values: Record<string, number>;
  error: string | null;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      values: {},
      error: 'Paste a JSON object or CSV lines (e.g. sofr-1y,3.55).',
    };
  }

  const parsed: Record<string, number> = {};

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const source =
        obj &&
        typeof obj.ois === 'object' &&
        obj.ois !== null &&
        !Array.isArray(obj.ois)
          ? (obj.ois as Record<string, unknown>)
          : obj &&
            typeof obj.indicators === 'object' &&
            obj.indicators !== null &&
            !Array.isArray(obj.indicators)
          ? (obj.indicators as Record<string, unknown>)
          : obj;

      for (const [rawKey, rawVal] of Object.entries(source)) {
        const key = rawKey.trim().toLowerCase() as OisInputKey;
        const num = Number(rawVal);
        if (key in OIS_INPUT_META && Number.isFinite(num)) {
          parsed[key] = clampOisValue(key, num);
        }
      }
    } catch {
      return {
        values: {},
        error: 'Invalid JSON syntax. Check braces, quotes, and commas.',
      };
    }
  } else {
    const lines = trimmed.split(/\r?\n/);
    for (const line of lines) {
      const clean = line.trim();
      if (!clean || clean.startsWith('#')) continue;
      const [rawKey, rawVal] = clean.split(/[,:\t=]/).map((s) => s.trim());
      const key = (rawKey ?? '').toLowerCase() as OisInputKey;
      const num = Number(rawVal);
      if (key in OIS_INPUT_META && Number.isFinite(num)) {
        parsed[key] = clampOisValue(key, num);
      }
    }
  }

  if (Object.keys(parsed).length === 0) {
    return {
      values: {},
      error:
        'No recognized OIS keys found. Expected keys such as sofr-1m, sofr-3m, sofr-6m, sofr-1y, rba-1y, sora-1y, usd-basis-1y.',
    };
  }

  return { values: parsed, error: null };
}

function toBreakdown(point: TenorHedgePoint): HedgeReturnBreakdown {
  return {
    pair: point.pair,
    tenor: point.tenor,
    spot: point.spot,
    forwardOutright: point.forwardOutright,
    forwardPointsPips: point.forwardPointsPips,
    breakEvenSpot: point.breakEvenSpot,
    breakEvenDepreciationAnnPct: point.breakEvenDepreciationAnnPct,
    exactReturnPct: point.exactReturnPct,
    linearReturnPct: point.linearReturnPct,
    compoundingDiffBps: point.compoundingDiffBps,
    periodReturnPct: point.periodReturnPct,
    foreignRatePct: point.foreignRatePct,
    soraPct: point.soraPct,
    basisBps: point.basisBps,
  };
}

/**
 * Computes the complete Pillar 4 multi-tenor CIP state solely from FX_OIS_CURVE_DEC2026
 * plus direct 4B per-tenor overrides (oisCurveOverrides).
 * Accepts optional legacy `_fx` first argument for call-site ergonomics while deriving all
 * spot reference rates and P2A basis stress directly from 4B.
 */
export function computeFxHedgeState(
  _fx: FxParameters = DEFAULT_FX,
  sg10yBenchmarkPct: number = BASELINE_ANCHORS.sg10y,
  activeTenor: FxTenor = DEFAULT_FX_TENOR,
  oisCurveOverrides: Record<string, number> = {}
): FxModelOutput {
  const normalizedTenor = normalizeFxTenor(activeTenor);
  const usdSgdCurve = computePairCipCurve(
    'USD/SGD',
    oisCurveOverrides,
    BASELINE_ANCHORS.usdSgdSpot
  );
  const audSgdCurve = computePairCipCurve(
    'AUD/SGD',
    oisCurveOverrides,
    BASELINE_ANCHORS.audSgdSpot
  );

  const activeUsd =
    usdSgdCurve.find((p) => p.tenor === normalizedTenor) ??
    usdSgdCurve[usdSgdCurve.length - 1];
  const activeAud =
    audSgdCurve.find((p) => p.tenor === normalizedTenor) ??
    audSgdCurve[audSgdCurve.length - 1];

  // Derive spot SOFR/RBA/SORA directly from 4B 1M OIS deltas so editing/importing in 4B
  // automatically updates Pillar 3 floating Private Credit & SG 10Y curve roll.
  const base1m = FX_OIS_CURVE_DEC2026[0];
  const usd1m = usdSgdCurve[0];
  const aud1m = audSgdCurve[0];
  const spotSofrPct = Math.max(
    0,
    Number((DEFAULT_FX.sofr + (usd1m.foreignRatePct - base1m.sofrOisPct)).toFixed(4))
  );
  const spotRbaPct = Math.max(
    0,
    Number((DEFAULT_FX.rba + (aud1m.foreignRatePct - base1m.rbaOisPct)).toFixed(4))
  );
  const spotSoraPct = Math.max(
    0,
    Number((DEFAULT_FX.sora + (usd1m.soraPct - base1m.soraOisPct)).toFixed(4))
  );

  // Derive USD/SGD cross-currency basis stress directly from 4B widening beyond Dec 5 baseline
  // on the active tenor (negative bps = funding squeeze wired directly to Pillar 2A).
  const activeQuote =
    FX_OIS_CURVE_DEC2026.find((q) => q.tenor === activeUsd.tenor) ??
    FX_OIS_CURVE_DEC2026[FX_OIS_CURVE_DEC2026.length - 1];
  const activeUsdBasisDeltaBps = Math.min(
    0,
    activeUsd.basisBps - activeQuote.usdSgdBasisBps
  );

  const oisOverrideCount = Object.entries(oisCurveOverrides).filter(([k, val]) => {
    const key = k as OisInputKey;
    return (
      key in OIS_INPUT_META &&
      Number.isFinite(val) &&
      Math.abs(clampOisValue(key, val) - OIS_INPUT_META[key].baseline) > 1e-6
    );
  }).length;

  return {
    activeTenor: activeUsd.tenor,
    spotSofrPct,
    spotRbaPct,
    spotSoraPct,
    activeUsdBasisDeltaBps,
    oisOverrideCount,
    hasOisOverrides: oisOverrideCount > 0,
    usdSgd: toBreakdown(activeUsd),
    audSgd: toBreakdown(activeAud),
    usdSgdCurve,
    audSgdCurve,
    usdExecution: computeTenorExecutionSignal('USD/SGD', usdSgdCurve),
    audExecution: computeTenorExecutionSignal('AUD/SGD', audSgdCurve),
    usdMonthlyTrend: computeMonthlyHedgeTrend('USD/SGD', usdSgdCurve),
    audMonthlyTrend: computeMonthlyHedgeTrend('AUD/SGD', audSgdCurve),
    sg10yBenchmarkPct,
  };
}

export function getHedgeReturnForCurrency(
  ccy: CurrencyCode,
  fxState: FxModelOutput
): number {
  if (ccy === 'SGD') return 0;
  if (ccy === 'USD') return fxState.usdSgd.exactReturnPct;
  if (ccy === 'AUD') return fxState.audSgd.exactReturnPct;
  return 0;
}

/**
 * Exact multiplicative principal + coupon FX-hedged yield:
 *   y_hedged = (1 + y_local) * (1 + h_CIP) - 1
 * Avoids the +14 to +21 bps additive overstatement on foreign IG/HY/Private Credit yields.
 */
export function computeAssetHedgedYield(
  localYieldPct: number | null,
  ccy: CurrencyCode,
  fxState: FxModelOutput
): {
  activeTenor: FxTenor;
  hedgedYieldPct: number;
  hedgeReturnPct: number;
  pickupVsSg10yBps: number;
  beatsSg10y: boolean;
  fxBreakEvenDeprecPct: number;
} | null {
  if (localYieldPct === null) return null;
  const hedgeReturnPct = getHedgeReturnForCurrency(ccy, fxState);
  const hedgedYieldPct =
    ccy === 'SGD'
      ? localYieldPct
      : ((1 + localYieldPct / 100) * (1 + hedgeReturnPct / 100) - 1) * 100;
  const pickupVsSg10yBps = Math.round(
    (hedgedYieldPct - fxState.sg10yBenchmarkPct) * 100
  );
  return {
    activeTenor: fxState.activeTenor,
    hedgedYieldPct,
    hedgeReturnPct,
    pickupVsSg10yBps,
    beatsSg10y: hedgedYieldPct >= fxState.sg10yBenchmarkPct,
    fxBreakEvenDeprecPct: ccy === 'SGD' ? 0 : -hedgeReturnPct,
  };
}

const CHART_YIELD_ASSET_ORDER: Array<{ id: string; shortLabel: string }> = [
  { id: 'fi-sg', shortLabel: 'SG 10Y SGS' },
  { id: 'fi-us', shortLabel: 'US 10Y UST' },
  { id: 'fi-au', shortLabel: 'AU 10Y ACGB' },
  { id: 'cr-ig', shortLabel: 'US IG Credit' },
  { id: 'cr-hy', shortLabel: 'US HY Credit' },
  { id: 'pc-sdl', shortLabel: 'Sr. Direct Lending' },
];

/**
 * Resolves the live local yield for a yield-bearing asset, honoring any Pillar 3
 * indicator What-If overrides (e.g., ig-yield, sg10y-yield) and live floating
 * SOFR + spread pricing for Senior Direct Lending (pc-sdl) driven by 4B.
 */
export function resolveEffectiveAssetLocalYield(
  asset: AssetDefinition,
  fxState: FxModelOutput,
  houseViewIndicatorOverrides?: Record<string, number>
): number | null {
  if (asset.localYield === null) return null;
  const mapping = ASSET_YIELD_INDICATOR_MAP[asset.id];
  if (!mapping) return asset.localYield;

  const overrideVal = houseViewIndicatorOverrides?.[mapping.indicatorId];
  const resolved = Number.isFinite(overrideVal)
    ? (overrideVal as number)
    : DEFAULT_HOUSE_VIEW_INDICATOR_VALUES[mapping.indicatorId];

  if (mapping.isFloatingSpread) {
    const spreadBps = Number.isFinite(resolved) ? resolved : 500;
    return Number((fxState.spotSofrPct + spreadBps / 100).toFixed(4));
  }

  return Number.isFinite(resolved) ? resolved : asset.localYield;
}

export function buildHedgedYieldRows(
  assets: AssetDefinition[],
  fxState: FxModelOutput,
  houseViewIndicatorOverrides?: Record<string, number>
): HedgedYieldRow[] {
  const sg10yOverride = houseViewIndicatorOverrides?.['sg10y-yield'];
  const effectiveFxState: FxModelOutput = Number.isFinite(sg10yOverride)
    ? { ...fxState, sg10yBenchmarkPct: sg10yOverride as number }
    : fxState;

  return CHART_YIELD_ASSET_ORDER.map(({ id, shortLabel }) => {
    const asset = assets.find((a) => a.id === id);
    if (!asset || asset.localYield === null) {
      return null;
    }
    const effectiveLocalYield = resolveEffectiveAssetLocalYield(
      asset,
      effectiveFxState,
      houseViewIndicatorOverrides
    );
    if (effectiveLocalYield === null) return null;

    const calc = computeAssetHedgedYield(
      effectiveLocalYield,
      asset.ccy,
      effectiveFxState
    );
    if (!calc) return null;
    return {
      assetId: asset.id,
      label: shortLabel,
      ccy: asset.ccy,
      activeTenor: calc.activeTenor,
      localYieldPct: effectiveLocalYield,
      hedgeReturnPct: calc.hedgeReturnPct,
      hedgedYieldPct: calc.hedgedYieldPct,
      pickupVsSg10yBps: calc.pickupVsSg10yBps,
      beatsSg10y: calc.beatsSg10y,
      fxBreakEvenDeprecPct: calc.fxBreakEvenDeprecPct,
    };
  }).filter((row): row is HedgedYieldRow => row !== null);
}
