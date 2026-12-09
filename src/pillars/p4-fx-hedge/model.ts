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
  HOUSE_VIEW_INDICATORS,
} from '../../data/houseViewIndicatorsDec2026';

export type FxPair = 'USD/SGD' | 'AUD/SGD';
export type PcSdlRateMode = 'floating' | 'fixed';

/** Estimated extra annualized bid-ask friction from rolling 3M FX forwards 4x/year vs. a single 1Y lock-in */
export const ROLL_3M_FRICTION_BPS = 3;

/** MAS BBC empirical pass-through from USD SOFR shocks to SGD SORA */
export const MAS_SORA_PASS_THROUGH = 0.55;

export interface MasSneerOverlay {
  /** Position inside MAS S$NEER BBC policy band (-2.0% lower bound to +2.0% upper bound) */
  sneerBandPct: number;
  isOverridden: boolean;
  bandZone: 'Upper Band' | 'Upper-Mid Band' | 'Midpoint' | 'Lower Band';
  /** Dynamic USD/AUD Equity hedge ratio recommendation (0-50%) */
  equityHedgeRatioPct: number;
  /** Fixed Income & Private Credit hedge ratio policy (locked 90-100%) */
  fixedIncomeHedgeRatioPct: number;
  fixedIncomePolicyLabel: string;
  tone: 'amber' | 'slate' | 'emerald';
  guidance: string;
}

export interface HedgeReturnBreakdown {
  pair: FxPair;
  tenor: FxTenor;
  spot: number;
  forwardOutright: number;
  forwardPointsPips: number;
  breakEvenSpot: number;
  /** Annualized FX depreciation (%) required for hedging to break even vs. unhedged */
  breakEvenDepreciationAnnPct: number;
  /** Effective compounded annualized CIP hedge return in percentage points p.a. (negative = hedge cost) */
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
  /** Raw curve spread on common annual-equivalent CIP basis before 3M roll friction (1Y minus 3M in bps) */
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
      'Widens 1M–1Y USD/SGD cross-currency basis by −60 bps, spiking 02A Funding Stress.',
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
  pcSdlRateMode: PcSdlRateMode;
  /** Live front-end 1M OIS reference rates (zero drift vs 4B 1M quotes) */
  spotSofrPct: number;
  spotRbaPct: number;
  spotSoraPct: number;
  /** Active-tenor matched SOFR OIS rate powering floating-rate Senior Direct Lending */
  activeFloatingSofrPct: number;
  /** Worst widening of USD/SGD basis beyond Dec 5 baseline across curve (<= 0 bps; wired to 02A Funding Stress) */
  activeUsdBasisDeltaBps: number;
  /** Absolute bps divergence between manual SOFR shift and SORA shift on active tenor (MAS BBC caveat trigger) */
  sofrSoraShiftDivergenceBps: number;
  hasMasSoraDivergenceWarning: boolean;
  /** Live MAS S$NEER Band overlay & dynamic equity hedge ratio (0-50%) */
  masSneer: MasSneerOverlay;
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

const HOUSE_VIEW_META_BY_ID = Object.fromEntries(
  HOUSE_VIEW_INDICATORS.map((d) => [d.id, d])
);

function parseStrictFiniteNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function clampHouseViewIndicatorValue(indicatorId: string, raw: number): number {
  const def = HOUSE_VIEW_META_BY_ID[indicatorId];
  if (!def) return raw;
  return Math.min(def.max, Math.max(def.min, raw));
}

/**
 * MAS S$NEER Band Overlay & Dynamic Equity Hedge Policy:
 *  - When S$NEER hugs the +2.0% upper band (capped SGD upside, asymmetric depreciation risk),
 *    dynamic USD/AUD equity hedge ratio steps down to 0–20%.
 *  - Near midpoint/lower band, equity hedge ratio rises toward 40–50%.
 *  - Fixed Income & Private Credit remain locked at 90–100%.
 */
export function computeMasSneerOverlay(
  rawSneerBandPct: number = DEFAULT_FX.sneerBandPct
): MasSneerOverlay {
  const safeInput = Number.isFinite(rawSneerBandPct)
    ? rawSneerBandPct
    : DEFAULT_FX.sneerBandPct;
  const sneerBandPct = Number(Math.max(-2.0, Math.min(2.0, safeInput)).toFixed(2));
  const isOverridden = Math.abs(sneerBandPct - DEFAULT_FX.sneerBandPct) > 1e-6;
  const equityHedgeRatioPct = Math.round(
    Math.max(0, Math.min(50, 50 - 20 * (sneerBandPct + 0.5)))
  );

  let bandZone: MasSneerOverlay['bandZone'];
  let tone: MasSneerOverlay['tone'];
  let guidance: string;

  if (sneerBandPct >= 1.25) {
    bandZone = 'Upper Band';
    tone = 'amber';
    guidance =
      'S$NEER near top of MAS band (capped SGD upside, asymmetric depreciation risk): reduce USD/AUD equity hedge to 0–20%; keep FI/PC 90–100% hedged.';
  } else if (sneerBandPct >= 0.25) {
    bandZone = 'Upper-Mid Band';
    tone = 'slate';
    guidance =
      'S$NEER in upper half of MAS band: maintain light tactical equity hedge (15–35%) while keeping FI/PC 90–100% hedged.';
  } else if (sneerBandPct >= -0.5) {
    bandZone = 'Midpoint';
    tone = 'slate';
    guidance =
      'S$NEER near policy midpoint: run balanced 35–50% equity FX hedge alongside 90–100% FI/PC hedging.';
  } else {
    bandZone = 'Lower Band';
    tone = 'emerald';
    guidance =
      'S$NEER weak in lower band (SGD rebound / MAS appreciation risk): maximize equity FX hedge toward 50% and keep FI/PC 90–100% hedged.';
  }

  return {
    sneerBandPct,
    isOverridden,
    bandZone,
    equityHedgeRatioPct,
    fixedIncomeHedgeRatioPct: 100,
    fixedIncomePolicyLabel: '90–100% Locked',
    tone,
    guidance,
  };
}

/**
 * Exact Compounding CIP Hedge Return (Foreign -> SGD) for any tenor T (in years)
 * with cross-currency basis placed inside the domestic SGD numerator:
 *   gross(T)   = (1 + (r_SORA_OIS(T) + basis(T)) * T) / (1 + r_Foreign_OIS(T) * T)
 *   h_eff_ann  = (gross(T)^(1 / T) - 1) * 100
 * At T = 1.0 (1Y), h_eff_ann equals ((1 + r_SORA + basis)/(1 + r_Foreign) - 1) * 100 identically.
 * For sub-1Y tenors (1M, 3M, 6M), effective compounding reflects actual annualized roll compounding
 * and guards against zero/negative denominators or non-finite inputs.
 */
export function computeExactCipHedgeReturnPct(
  soraPct: number,
  foreignRatePct: number,
  basisBps: number,
  yearFraction: number = 1.0
): number {
  if (
    !Number.isFinite(soraPct) ||
    !Number.isFinite(foreignRatePct) ||
    !Number.isFinite(basisBps) ||
    !Number.isFinite(yearFraction)
  ) {
    return 0;
  }
  const t = Math.max(1 / 365, yearFraction);
  const rSora = soraPct / 100;
  const rForeign = foreignRatePct / 100;
  const b = basisBps / 10000;

  const denom = 1 + rForeign * t;
  const numer = 1 + (rSora + b) * t;
  if (denom <= 1e-4 || numer <= 1e-4) {
    // Fail-safe clamping for extreme negative rate stress (e.g. SOFR <= -100%)
    const safeDenom = Math.max(1e-4, denom);
    const safeNumer = Math.max(1e-4, numer);
    const safeGross = safeNumer / safeDenom;
    return Math.max(-99.9, Math.min(999, (Math.pow(safeGross, 1 / t) - 1) * 100));
  }

  const gross = numer / denom;
  return (Math.pow(gross, 1 / t) - 1) * 100;
}

/**
 * Simple linear spread approximation for side-by-side comparison:
 * LinearReturn = (r_SORA_OIS - r_Foreign_OIS) + basisBps / 100
 */
export function computeLinearHedgeReturnPct(
  soraPct: number,
  foreignRatePct: number,
  basisBps: number
): number {
  if (
    !Number.isFinite(soraPct) ||
    !Number.isFinite(foreignRatePct) ||
    !Number.isFinite(basisBps)
  ) {
    return 0;
  }
  return soraPct - foreignRatePct + basisBps / 100;
}

function clampOisValue(key: OisInputKey, value: number): number {
  const meta = OIS_INPUT_META[key];
  return Math.min(meta.max, Math.max(meta.min, value));
}

function resolveOisValueWithParallelShift(
  key: OisInputKey,
  overrides: Record<string, number>,
  parallelDelta: number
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
  if (Number.isFinite(parallelDelta) && Math.abs(parallelDelta) > 1e-6) {
    const shifted = clampOisValue(key, meta.baseline + parallelDelta);
    return {
      value: shifted,
      isOverridden: Math.abs(shifted - meta.baseline) > 1e-6,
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
 * Builds parallel curve shift overrides for SOFR / RBA / SORA / Basis across all 4 tenors.
 */
export function buildParallelCurveShiftOverrides(params: {
  sofrDeltaPct?: number;
  rbaDeltaPct?: number;
  soraDeltaPct?: number;
  usdBasisDeltaBps?: number;
  audBasisDeltaBps?: number;
}): Record<string, number> {
  const values: Record<string, number> = {};
  for (const quote of FX_OIS_CURVE_DEC2026) {
    if (Number.isFinite(params.sofrDeltaPct) && Math.abs(params.sofrDeltaPct!) > 1e-6) {
      const key = getOisInputKey('sofr', quote.tenor);
      values[key] = clampOisValue(
        key,
        Number((quote.sofrOisPct + params.sofrDeltaPct!).toFixed(2))
      );
    }
    if (Number.isFinite(params.rbaDeltaPct) && Math.abs(params.rbaDeltaPct!) > 1e-6) {
      const key = getOisInputKey('rba', quote.tenor);
      values[key] = clampOisValue(
        key,
        Number((quote.rbaOisPct + params.rbaDeltaPct!).toFixed(2))
      );
    }
    if (Number.isFinite(params.soraDeltaPct) && Math.abs(params.soraDeltaPct!) > 1e-6) {
      const key = getOisInputKey('sora', quote.tenor);
      values[key] = clampOisValue(
        key,
        Number((quote.soraOisPct + params.soraDeltaPct!).toFixed(2))
      );
    }
    if (
      Number.isFinite(params.usdBasisDeltaBps) &&
      Math.abs(params.usdBasisDeltaBps!) > 1e-6
    ) {
      const key = getOisInputKey('usd-basis', quote.tenor);
      values[key] = clampOisValue(
        key,
        Math.round(quote.usdSgdBasisBps + params.usdBasisDeltaBps!)
      );
    }
    if (
      Number.isFinite(params.audBasisDeltaBps) &&
      Math.abs(params.audBasisDeltaBps!) > 1e-6
    ) {
      const key = getOisInputKey('aud-basis', quote.tenor);
      values[key] = clampOisValue(
        key,
        Math.round(quote.audSgdBasisBps + params.audBasisDeltaBps!)
      );
    }
  }
  return values;
}

/**
 * Computes a single forward tenor point directly from explicit tenor OIS rates and basis.
 * Uses exact money-market forward points over tenor T and effective compounded annualization.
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
  const rSora = soraPct / 100;
  const rForeign = foreignRatePct / 100;
  const b = basisBps / 10000;
  const denom = Math.max(1e-4, 1 + rForeign * t);
  const numer = Math.max(1e-4, 1 + (rSora + b) * t);
  const periodGross = numer / denom;
  const periodReturnPct = (periodGross - 1) * 100;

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
  const forwardOutright = spot * periodGross;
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
 * plus direct per-tenor overrides (oisCurveOverrides) and optional parallel deltas from FxParameters.
 */
export function computePairCipCurve(
  pair: FxPair,
  oisCurveOverrides: Record<string, number> = {},
  spot?: number,
  parallelDeltas?: {
    foreignDeltaPct: number;
    soraDeltaPct: number;
    basisDeltaBps: number;
  }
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

    const resolvedForeign = resolveOisValueWithParallelShift(
      foreignKey,
      oisCurveOverrides,
      parallelDeltas?.foreignDeltaPct ?? 0
    );
    const resolvedSora = resolveOisValueWithParallelShift(
      soraKey,
      oisCurveOverrides,
      parallelDeltas?.soraDeltaPct ?? 0
    );
    const resolvedBasis = resolveOisValueWithParallelShift(
      basisKey,
      oisCurveOverrides,
      parallelDeltas?.basisDeltaBps ?? 0
    );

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
 * Compares 1Y lock-in hedge return vs. rolling 3M forwards on a common annual-equivalent
 * CIP basis (eliminating sub-year simple-annualization flat-curve bias) plus 3 bps p.a.
 * extra bid-ask friction from 4x/year 3M rolls.
 */
export function computeTenorExecutionSignal(
  pair: FxPair,
  curve: TenorHedgePoint[]
): TenorExecutionSignal {
  const p3m = curve.find((p) => p.tenor === '3M') ?? curve[0];
  const p1y = curve.find((p) => p.tenor === '1Y') ?? curve[curve.length - 1];

  // Compare on common 1Y annual-equivalent OIS CIP basis so a completely flat curve yields 0 bps raw spread
  const annualEq1y = computeExactCipHedgeReturnPct(
    p1y.soraPct,
    p1y.foreignRatePct,
    p1y.basisBps,
    1.0
  );
  const annualEq3m = computeExactCipHedgeReturnPct(
    p3m.soraPct,
    p3m.foreignRatePct,
    p3m.basisBps,
    1.0
  );

  const rawCurveDiffBps = Math.round((annualEq1y - annualEq3m) * 100);
  const netDiffBps = rawCurveDiffBps + ROLL_3M_FRICTION_BPS;

  if (netDiffBps >= 8) {
    return {
      pair,
      lockIn1yVsRoll3mBps: netDiffBps,
      rawCurveDiffBps,
      recommendation: 'Lock 1Y Forward',
      tone: 'emerald',
      rationale: `1Y saves +${netDiffBps} bps p.a. vs. 3M roll (incl. ${ROLL_3M_FRICTION_BPS} bps 3M roll friction) via flatter/inverted back-end OIS.`,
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
  liveCurve: TenorHedgePoint[],
  oisOverrideCount: number = 0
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

      const policyNote =
        isLiveCurrentMonth && oisOverrideCount > 0
          ? `What-If OIS Curve active (${oisOverrideCount} override${
              oisOverrideCount > 1 ? 's' : ''
            } vs. ${BASELINE_ANCHORS.asOf} market)`
          : snap.policyNote;

      return {
        monthIso: snap.monthIso,
        label: snap.label,
        policyNote,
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
 * Parses a JSON or CSV OIS curve snapshot payload for batch import into 04 FX Hedge.
 * Rejects null, empty strings, booleans, and non-finite inputs strictly (never coerces to 0).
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
        const num = parseStrictFiniteNumber(rawVal);
        if (key in OIS_INPUT_META && num !== null) {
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
      const parts = clean.split(/[,:\t=]/).map((s) => s.trim());
      if (parts.length < 2) continue;
      const key = (parts[0] ?? '').toLowerCase() as OisInputKey;
      const num = parseStrictFiniteNumber(parts[1]);
      if (key in OIS_INPUT_META && num !== null) {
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
 * Computes the complete Pillar 4 multi-tenor CIP state from FX_OIS_CURVE_DEC2026,
 * direct 4B per-tenor overrides (oisCurveOverrides), and live FxParameters (including
 * MAS S$NEER band position and parallel deltas when fx differs from DEFAULT_FX).
 */
export function computeFxHedgeState(
  fx: FxParameters = DEFAULT_FX,
  sg10yBenchmarkPct: number = BASELINE_ANCHORS.sg10y,
  activeTenor: FxTenor = DEFAULT_FX_TENOR,
  oisCurveOverrides: Record<string, number> = {},
  pcSdlRateMode: PcSdlRateMode = 'floating'
): FxModelOutput {
  const normalizedTenor = normalizeFxTenor(activeTenor);
  const clampedSg10y = clampHouseViewIndicatorValue(
    'sg10y-yield',
    Number.isFinite(sg10yBenchmarkPct) ? sg10yBenchmarkPct : BASELINE_ANCHORS.sg10y
  );

  // Parallel shifts from FxParameters (zero when fx === DEFAULT_FX; live if mutated via setFxParam/programmatic input)
  const sofrParallelDelta = Number.isFinite(fx.sofr) ? fx.sofr - DEFAULT_FX.sofr : 0;
  const rbaParallelDelta = Number.isFinite(fx.rba) ? fx.rba - DEFAULT_FX.rba : 0;
  const soraParallelDelta = Number.isFinite(fx.sora) ? fx.sora - DEFAULT_FX.sora : 0;
  const basisParallelDelta = Number.isFinite(fx.basisBps)
    ? fx.basisBps - DEFAULT_FX.basisBps
    : 0;

  const usdSgdCurve = computePairCipCurve(
    'USD/SGD',
    oisCurveOverrides,
    BASELINE_ANCHORS.usdSgdSpot,
    {
      foreignDeltaPct: sofrParallelDelta,
      soraDeltaPct: soraParallelDelta,
      basisDeltaBps: basisParallelDelta,
    }
  );
  const audSgdCurve = computePairCipCurve(
    'AUD/SGD',
    oisCurveOverrides,
    BASELINE_ANCHORS.audSgdSpot,
    {
      foreignDeltaPct: rbaParallelDelta,
      soraDeltaPct: soraParallelDelta,
      basisDeltaBps: 0,
    }
  );

  const activeUsd =
    usdSgdCurve.find((p) => p.tenor === normalizedTenor) ??
    usdSgdCurve[usdSgdCurve.length - 1];
  const activeAud =
    audSgdCurve.find((p) => p.tenor === normalizedTenor) ??
    audSgdCurve[audSgdCurve.length - 1];

  // Zero-drift front-end 1M OIS reference rates directly from 4B 1M quotes
  const usd1m = usdSgdCurve[0];
  const aud1m = audSgdCurve[0];
  const spotSofrPct = Number(usd1m.foreignRatePct.toFixed(4));
  const spotRbaPct = Number(aud1m.foreignRatePct.toFixed(4));
  const spotSoraPct = Number(usd1m.soraPct.toFixed(4));
  const activeFloatingSofrPct = Number(activeUsd.foreignRatePct.toFixed(4));

  // Worst USD/SGD cross-currency basis widening across the curve (negative bps = funding squeeze wired to 02A)
  let activeUsdBasisDeltaBps = 0;
  for (let i = 0; i < usdSgdCurve.length; i += 1) {
    const delta = usdSgdCurve[i].basisBps - FX_OIS_CURVE_DEC2026[i].usdSgdBasisBps;
    if (delta < activeUsdBasisDeltaBps) activeUsdBasisDeltaBps = delta;
  }

  // Detect uncoupled SOFR vs. SORA shock (>50 bps divergence) to surface MAS BBC caveat
  const activeBaseQuote =
    FX_OIS_CURVE_DEC2026.find((q) => q.tenor === activeUsd.tenor) ??
    FX_OIS_CURVE_DEC2026[FX_OIS_CURVE_DEC2026.length - 1];
  const activeSofrShiftBps = Math.round(
    (activeUsd.foreignRatePct - activeBaseQuote.sofrOisPct) * 100
  );
  const activeSoraShiftBps = Math.round(
    (activeUsd.soraPct - activeBaseQuote.soraOisPct) * 100
  );
  const sofrSoraShiftDivergenceBps = Math.abs(activeSofrShiftBps - activeSoraShiftBps);
  const hasMasSoraDivergenceWarning =
    Math.abs(activeSofrShiftBps) >= 50 && sofrSoraShiftDivergenceBps > 50;

  // Count total overridden OIS cells across USD/SGD & AUD/SGD curves (deduping shared SORA)
  let oisOverrideCount = 0;
  for (const pt of usdSgdCurve) {
    if (pt.foreignOverridden) oisOverrideCount += 1;
    if (pt.soraOverridden) oisOverrideCount += 1;
    if (pt.basisOverridden) oisOverrideCount += 1;
  }
  for (const pt of audSgdCurve) {
    if (pt.foreignOverridden) oisOverrideCount += 1;
    if (pt.basisOverridden) oisOverrideCount += 1;
  }

  const masSneer = computeMasSneerOverlay(fx.sneerBandPct);

  return {
    activeTenor: activeUsd.tenor,
    pcSdlRateMode,
    spotSofrPct,
    spotRbaPct,
    spotSoraPct,
    activeFloatingSofrPct,
    activeUsdBasisDeltaBps,
    sofrSoraShiftDivergenceBps,
    hasMasSoraDivergenceWarning,
    masSneer,
    oisOverrideCount,
    hasOisOverrides: oisOverrideCount > 0,
    usdSgd: toBreakdown(activeUsd),
    audSgd: toBreakdown(activeAud),
    usdSgdCurve,
    audSgdCurve,
    usdExecution: computeTenorExecutionSignal('USD/SGD', usdSgdCurve),
    audExecution: computeTenorExecutionSignal('AUD/SGD', audSgdCurve),
    usdMonthlyTrend: computeMonthlyHedgeTrend('USD/SGD', usdSgdCurve, oisOverrideCount),
    audMonthlyTrend: computeMonthlyHedgeTrend('AUD/SGD', audSgdCurve, oisOverrideCount),
    sg10yBenchmarkPct: clampedSg10y,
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
  if (localYieldPct === null || !Number.isFinite(localYieldPct)) return null;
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
 * Resolves the live local yield for a yield-bearing asset, honoring clamped Pillar 3
 * indicator What-If overrides and tenor-matched floating SOFR + spread pricing for
 * Senior Direct Lending (pc-sdl) — eliminating the 1M-vs-1Y Floating-Rate Asset Trap.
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
  const resolvedRaw = Number.isFinite(overrideVal)
    ? clampHouseViewIndicatorValue(mapping.indicatorId, overrideVal as number)
    : DEFAULT_HOUSE_VIEW_INDICATOR_VALUES[mapping.indicatorId];

  if (mapping.isFloatingSpread) {
    const spreadBps = Number.isFinite(resolvedRaw) ? resolvedRaw : 500;
    const baseRatePct =
      fxState.pcSdlRateMode === 'fixed'
        ? FX_OIS_CURVE_DEC2026[FX_OIS_CURVE_DEC2026.length - 1].sofrOisPct
        : fxState.activeFloatingSofrPct;
    return Number((baseRatePct + spreadBps / 100).toFixed(4));
  }

  return Number.isFinite(resolvedRaw) ? resolvedRaw : asset.localYield;
}

export function buildHedgedYieldRows(
  assets: AssetDefinition[],
  fxState: FxModelOutput,
  houseViewIndicatorOverrides?: Record<string, number>
): HedgedYieldRow[] {
  const sg10yOverride = houseViewIndicatorOverrides?.['sg10y-yield'];
  const effectiveFxState: FxModelOutput = Number.isFinite(sg10yOverride)
    ? {
        ...fxState,
        sg10yBenchmarkPct: clampHouseViewIndicatorValue(
          'sg10y-yield',
          sg10yOverride as number
        ),
      }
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
