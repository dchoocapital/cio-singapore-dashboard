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
  /** Raw per-tenor base/override values before parallel curve shifts */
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
  /** Annualized bps advantage of locking 1Y forward vs. rolling 3M forward (+ = 1Y cheaper) */
  lockIn1yVsRoll3mBps: number;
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

export interface MasSneerSignal {
  bandPositionPct: number;
  bandLabel: string;
  bandTone: 'emerald' | 'slate' | 'amber';
  equityHedgeRatioPct: number;
  equityHedgeGuidance: string;
  fiPrivateCreditGuidance: string;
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

export interface ParallelShiftSummary {
  sofrBps: number;
  rbaBps: number;
  soraBps: number;
  basisBps: number;
}

export interface FxModelOutput {
  activeTenor: FxTenor;
  /** Spot policy reference rates (synced with Pillar 3 floating SOFR+spread & SG curve roll) */
  spotSofrPct: number;
  spotRbaPct: number;
  spotSoraPct: number;
  spotBasisBps: number;
  parallelShiftsBps: ParallelShiftSummary;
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
  sneer: MasSneerSignal;
  sg10yBenchmarkPct: number;
}

/**
 * Exact Compounding CIP Hedge Return (Foreign -> SGD) for any tenor T (in years):
 *   h_period(T) = ((1 + r_SORA_OIS(T) * T) / (1 + r_Foreign_OIS(T) * T) - 1) + (basisBps(T) / 10000) * T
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
  const t = Math.max(1 / 365, yearFraction);
  const periodDecimal =
    (1 + rSora * t) / (1 + rForeign * t) - 1 + (basisBps / 10000) * t;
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
 * Computes a single forward tenor point directly from explicit tenor OIS rates and basis.
 */
export function computeTenorCipPoint(params: {
  pair: FxPair;
  spot: number;
  quote: TenorOisQuote;
  foreignRatePct: number;
  soraPct: number;
  basisBps: number;
  rawForeignOisPct: number;
  rawSoraOisPct: number;
  rawBasisBps: number;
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
    rawForeignOisPct,
    rawSoraOisPct,
    rawBasisBps,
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
    rawForeignOisPct,
    rawSoraOisPct,
    rawBasisBps,
    foreignOverridden,
    soraOverridden,
    basisOverridden,
  };
}

/**
 * Builds the explicit (1M, 3M, 6M, 1Y) CIP forward curve directly from each tenor's
 * observable OIS rates & cross-currency basis (plus per-tenor overrides & optional parallel shifts).
 */
export function computePairCipCurve(
  pair: FxPair,
  fx: FxParameters,
  oisCurveOverrides: Record<string, number> = {},
  spot?: number
): TenorHedgePoint[] {
  const effectiveSpot =
    spot ??
    (pair === 'USD/SGD'
      ? BASELINE_ANCHORS.usdSgdSpot
      : BASELINE_ANCHORS.audSgdSpot);

  const foreignShiftPct =
    pair === 'USD/SGD' ? fx.sofr - DEFAULT_FX.sofr : fx.rba - DEFAULT_FX.rba;
  const soraShiftPct = fx.sora - DEFAULT_FX.sora;
  const basisShiftBps = fx.basisBps - DEFAULT_FX.basisBps;

  return FX_OIS_CURVE_DEC2026.map((quote) => {
    const foreignKey = getOisInputKey(pair === 'USD/SGD' ? 'sofr' : 'rba', quote.tenor);
    const soraKey = getOisInputKey('sora', quote.tenor);
    const basisKey = getOisInputKey(
      pair === 'USD/SGD' ? 'usd-basis' : 'aud-basis',
      quote.tenor
    );

    const rawForeign = resolveRawOisValue(foreignKey, oisCurveOverrides);
    const rawSora = resolveRawOisValue(soraKey, oisCurveOverrides);
    const rawBasis = resolveRawOisValue(basisKey, oisCurveOverrides);

    const foreignRatePct = Math.max(
      0,
      Number((rawForeign.value + foreignShiftPct).toFixed(4))
    );
    const soraPct = Math.max(0, Number((rawSora.value + soraShiftPct).toFixed(4)));
    const basisBps = Math.round(rawBasis.value + basisShiftBps);

    return computeTenorCipPoint({
      pair,
      spot: effectiveSpot,
      quote,
      foreignRatePct,
      soraPct,
      basisBps,
      rawForeignOisPct: rawForeign.value,
      rawSoraOisPct: rawSora.value,
      rawBasisBps: rawBasis.value,
      foreignOverridden: rawForeign.isOverridden,
      soraOverridden: rawSora.isOverridden,
      basisOverridden: rawBasis.isOverridden,
    });
  });
}

/**
 * Compares 1Y lock-in hedge return vs. rolling 3M forwards to emit an actionable
 * CIO tenor execution signal.
 */
export function computeTenorExecutionSignal(
  pair: FxPair,
  curve: TenorHedgePoint[]
): TenorExecutionSignal {
  const p3m = curve.find((p) => p.tenor === '3M') ?? curve[0];
  const p1y = curve.find((p) => p.tenor === '1Y') ?? curve[curve.length - 1];
  const diffBps = Math.round((p1y.exactReturnPct - p3m.exactReturnPct) * 100);

  if (diffBps >= 8) {
    return {
      pair,
      lockIn1yVsRoll3mBps: diffBps,
      recommendation: 'Lock 1Y Forward',
      tone: 'emerald',
      rationale: `1Y saves +${diffBps} bps p.a. vs. 3M roll via lower 1Y OIS pricing & longer compounding relief.`,
    };
  }

  if (diffBps <= -8) {
    return {
      pair,
      lockIn1yVsRoll3mBps: diffBps,
      recommendation: 'Roll 3M Forward',
      tone: 'amber',
      rationale: `3M roll saves +${Math.abs(
        diffBps
      )} bps p.a. vs. 1Y lock-in as higher 1Y OIS or wider 1Y basis steepens back-end drag.`,
    };
  }

  return {
    pair,
    lockIn1yVsRoll3mBps: diffBps,
    recommendation: 'Tenor Neutral',
    tone: 'slate',
    rationale: `1Y vs. 3M spread (${
      diffBps >= 0 ? '+' : ''
    }${diffBps} bps) is within ±8 bps; match hedge tenor to cashflow/rebalance cadence.`,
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

export function computeMasSneerOverlay(sneerBandPct: number): MasSneerSignal {
  const clamped = Math.max(-2.0, Math.min(2.0, sneerBandPct));

  // Near top of MAS band (+2.0%), SGD appreciation room is capped -> lower equity hedge (0%).
  // Near bottom of MAS band (-2.0%), SGD rebound risk is highest -> higher equity hedge (50%).
  const equityHedgeRatioPct = Math.max(
    0,
    Math.min(50, Math.round(25 - clamped * 12.5))
  );

  let bandLabel: string;
  let bandTone: MasSneerSignal['bandTone'];
  if (clamped >= 0.4) {
    bandLabel = `Upper Half (+${clamped.toFixed(1)}%)`;
    bandTone = 'emerald';
  } else if (clamped <= -0.4) {
    bandLabel = `Lower Half (${clamped.toFixed(1)}%)`;
    bandTone = 'amber';
  } else {
    bandLabel = `Mid-Band (${clamped >= 0 ? '+' : ''}${clamped.toFixed(1)}%)`;
    bandTone = 'slate';
  }

  const equityHedgeGuidance = `${equityHedgeRatioPct}% Dynamic (0–50% Band)`;

  return {
    bandPositionPct: clamped,
    bandLabel,
    bandTone,
    equityHedgeRatioPct,
    equityHedgeGuidance,
    fiPrivateCreditGuidance: '90–100% Hedged',
  };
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

export function computeFxHedgeState(
  fx: FxParameters,
  sg10yBenchmarkPct: number = BASELINE_ANCHORS.sg10y,
  activeTenor: FxTenor = DEFAULT_FX_TENOR,
  oisCurveOverrides: Record<string, number> = {}
): FxModelOutput {
  const normalizedTenor = normalizeFxTenor(activeTenor);
  const usdSgdCurve = computePairCipCurve(
    'USD/SGD',
    fx,
    oisCurveOverrides,
    BASELINE_ANCHORS.usdSgdSpot
  );
  const audSgdCurve = computePairCipCurve(
    'AUD/SGD',
    fx,
    oisCurveOverrides,
    BASELINE_ANCHORS.audSgdSpot
  );

  const activeUsd =
    usdSgdCurve.find((p) => p.tenor === normalizedTenor) ??
    usdSgdCurve[usdSgdCurve.length - 1];
  const activeAud =
    audSgdCurve.find((p) => p.tenor === normalizedTenor) ??
    audSgdCurve[audSgdCurve.length - 1];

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
    spotSofrPct: fx.sofr,
    spotRbaPct: fx.rba,
    spotSoraPct: fx.sora,
    spotBasisBps: fx.basisBps,
    parallelShiftsBps: {
      sofrBps: Math.round((fx.sofr - DEFAULT_FX.sofr) * 100),
      rbaBps: Math.round((fx.rba - DEFAULT_FX.rba) * 100),
      soraBps: Math.round((fx.sora - DEFAULT_FX.sora) * 100),
      basisBps: Math.round(fx.basisBps - DEFAULT_FX.basisBps),
    },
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
    sneer: computeMasSneerOverlay(fx.sneerBandPct),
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
  const hedgedYieldPct = localYieldPct + hedgeReturnPct;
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
 * SOFR + spread pricing for Senior Direct Lending (pc-sdl).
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
