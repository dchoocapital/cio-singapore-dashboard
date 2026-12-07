import {
  BASELINE_ANCHORS,
  type AssetDefinition,
  type CurrencyCode,
  type FxParameters,
} from '../../data/baselineDec2026';
import {
  DEFAULT_FX_TENOR,
  FX_TENOR_CURVE_DEC2026,
  type FxTenor,
  type FxTenorDefinition,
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
  foreignRatePct: number;
  soraPct: number;
  basisBps: number;
}

export interface TenorHedgePoint extends HedgeReturnBreakdown {
  label: string;
  shortNote: string;
  months: number;
  yearFraction: number;
}

export type TenorExecutionRecommendation =
  | 'Lock 12M Forward'
  | 'Roll 3M Forward'
  | 'Tenor Neutral';

export interface TenorExecutionSignal {
  pair: FxPair;
  /** Annualized bps advantage of locking 12M forward vs. rolling 3M forward (+ = 12M cheaper) */
  lockIn12mVsRoll3mBps: number;
  recommendation: TenorExecutionRecommendation;
  tone: 'emerald' | 'amber' | 'slate';
  rationale: string;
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

export interface FxModelOutput {
  activeTenor: FxTenor;
  curveSlopeShockBps: number;
  /** Overnight / spot policy rate anchors (0 bps curve origin) */
  spotSofrPct: number;
  spotRbaPct: number;
  spotSoraPct: number;
  spotBasisBps: number;
  usdSgd: HedgeReturnBreakdown;
  audSgd: HedgeReturnBreakdown;
  usdSgdCurve: TenorHedgePoint[];
  audSgdCurve: TenorHedgePoint[];
  usdExecution: TenorExecutionSignal;
  audExecution: TenorExecutionSignal;
  sneer: MasSneerSignal;
  sg10yBenchmarkPct: number;
}

/**
 * Exact Compounding 1Y CIP Hedge Return (Foreign -> SGD):
 * HedgeReturn = ((1 + r_SORA) / (1 + r_Foreign) - 1) + basisBps / 10000
 * Returns value in percentage points p.a. (e.g., -2.41 means -2.41% p.a.).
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
 * LinearReturn = (r_SORA - r_Foreign) + basisBps / 100
 */
export function computeLinearHedgeReturnPct(
  soraPct: number,
  foreignRatePct: number,
  basisBps: number
): number {
  return soraPct - foreignRatePct + basisBps / 100;
}

/**
 * Computes a single forward tenor point (exact CIP, linear spread, forward outright,
 * forward points in pips, and break-even spot) for a given pair and tenor definition.
 */
export function computeTenorCipPoint(
  pair: FxPair,
  spot: number,
  soraPct: number,
  foreignRatePct: number,
  basisBps: number,
  tenorDef: FxTenorDefinition
): TenorHedgePoint {
  const t = tenorDef.yearFraction;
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
    tenor: tenorDef.tenor,
    label: tenorDef.label,
    shortNote: tenorDef.shortNote,
    months: tenorDef.months,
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
  };
}

/**
 * Builds the 1M / 3M / 6M / 12M CIP forward curve for USD/SGD or AUD/SGD,
 * anchored to Overnight (O/N) policy rates (fx.sofr, fx.rba, fx.sora, fx.basisBps)
 * plus Dec 5, 2026 Market OIS offsets and optional foreign OIS Curve Slope Shock.
 */
export function computePairCipCurve(
  pair: FxPair,
  fx: FxParameters,
  spot?: number
): TenorHedgePoint[] {
  const effectiveSpot =
    spot ??
    (pair === 'USD/SGD'
      ? BASELINE_ANCHORS.usdSgdSpot
      : BASELINE_ANCHORS.audSgdSpot);
  const slopeShockBps = fx.curveSlopeShockBps ?? 0;

  return FX_TENOR_CURVE_DEC2026.map((tenorDef) => {
    const foreignBase = pair === 'USD/SGD' ? fx.sofr : fx.rba;
    const foreignOffsetBps =
      pair === 'USD/SGD' ? tenorDef.sofrOffsetBps : tenorDef.rbaOffsetBps;
    const basisOffsetBps =
      pair === 'USD/SGD'
        ? tenorDef.usdSgdBasisOffsetBps
        : tenorDef.audSgdBasisOffsetBps;

    const foreignRatePct = Math.max(
      0,
      Number(
        (
          foreignBase +
          (foreignOffsetBps + tenorDef.slopeWeight * slopeShockBps) / 100
        ).toFixed(4)
      )
    );
    const soraPct = Math.max(
      0,
      Number((fx.sora + tenorDef.soraOffsetBps / 100).toFixed(4))
    );
    const basisBps = fx.basisBps + basisOffsetBps;

    return computeTenorCipPoint(
      pair,
      effectiveSpot,
      soraPct,
      foreignRatePct,
      basisBps,
      tenorDef
    );
  });
}

/**
 * Compares 12M lock-in hedge return vs. rolling 3M forwards to emit an actionable
 * CIO tenor execution signal.
 */
export function computeTenorExecutionSignal(
  pair: FxPair,
  curve: TenorHedgePoint[]
): TenorExecutionSignal {
  const p3m = curve.find((p) => p.tenor === '3M') ?? curve[0];
  const p12m = curve.find((p) => p.tenor === '12M') ?? curve[curve.length - 1];
  const diffBps = Math.round((p12m.exactReturnPct - p3m.exactReturnPct) * 100);

  if (diffBps >= 8) {
    return {
      pair,
      lockIn12mVsRoll3mBps: diffBps,
      recommendation: 'Lock 12M Forward',
      tone: 'emerald',
      rationale: `12M saves +${diffBps} bps p.a. vs. 3M roll via OIS cut pricing & longer compounding relief.`,
    };
  }

  if (diffBps <= -8) {
    return {
      pair,
      lockIn12mVsRoll3mBps: diffBps,
      recommendation: 'Roll 3M Forward',
      tone: 'amber',
      rationale: `3M roll saves +${Math.abs(
        diffBps
      )} bps p.a. vs. 12M lock-in as upward OIS slope / hike pricing steepens back-end carry.`,
    };
  }

  return {
    pair,
    lockIn12mVsRoll3mBps: diffBps,
    recommendation: 'Tenor Neutral',
    tone: 'slate',
    rationale: `12M vs. 3M spread (${
      diffBps >= 0 ? '+' : ''
    }${diffBps} bps) is within ±8 bps; match hedge tenor to cashflow/rebalance cadence.`,
  };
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
  activeTenor: FxTenor = DEFAULT_FX_TENOR
): FxModelOutput {
  const usdSgdCurve = computePairCipCurve('USD/SGD', fx, BASELINE_ANCHORS.usdSgdSpot);
  const audSgdCurve = computePairCipCurve('AUD/SGD', fx, BASELINE_ANCHORS.audSgdSpot);

  const activeUsd =
    usdSgdCurve.find((p) => p.tenor === activeTenor) ??
    usdSgdCurve[usdSgdCurve.length - 1];
  const activeAud =
    audSgdCurve.find((p) => p.tenor === activeTenor) ??
    audSgdCurve[audSgdCurve.length - 1];

  return {
    activeTenor: activeUsd.tenor,
    curveSlopeShockBps: fx.curveSlopeShockBps ?? 0,
    spotSofrPct: fx.sofr,
    spotRbaPct: fx.rba,
    spotSoraPct: fx.sora,
    spotBasisBps: fx.basisBps,
    usdSgd: toBreakdown(activeUsd),
    audSgd: toBreakdown(activeAud),
    usdSgdCurve,
    audSgdCurve,
    usdExecution: computeTenorExecutionSignal('USD/SGD', usdSgdCurve),
    audExecution: computeTenorExecutionSignal('AUD/SGD', audSgdCurve),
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
