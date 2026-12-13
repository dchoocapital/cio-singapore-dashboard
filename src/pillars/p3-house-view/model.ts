import {
  BASELINE_ANCHORS,
  DEFAULT_FX,
  type AssetDefinition,
  type FourFactorScores,
  type MomDirection,
  type StrategicStance,
} from '../../data/baselineDec2026';
import { FX_OIS_CURVE_DEC2026 } from '../../data/fxCurveDec2026';
import { DEFAULT_REGIME_INDICATOR_VALUES } from '../../data/regimeIndicatorsDec2026';
import {
  DEFAULT_HOUSE_VIEW_INDICATOR_VALUES,
  DERIVED_PC_ILLIQ_PREM_META,
  DERIVED_SG_EARNINGS_CYCLE_META,
  DERIVED_SG_REAL_YIELD_META,
  DERIVED_US_ERP_META,
  formatHouseViewIndicatorValue,
  HOUSE_VIEW_INDICATORS,
  type HouseViewFactorKey,
  type HouseViewIndicatorDef,
  type HouseViewScale,
  type HouseViewUnit,
} from '../../data/houseViewIndicatorsDec2026';
import {
  BASELINE_GROWTH_SCORE,
  BASELINE_INFLATION_POLICY_SCORE,
  BASELINE_LIQUIDITY_SCORE,
  BASELINE_REGIME_OUTPUT,
} from '../p1-regime/model';
import {
  BASELINE_CRISIS_SCORE,
  BASELINE_RORO_SCORE,
} from '../p2-risk-gauge/model';
import {
  computeAssetHedgedYield,
  computeFxHedgeState,
  resolveEffectiveAssetLocalYield,
  type FxModelOutput,
} from '../p4-fx-hedge/model';
import type { AssetScenarioMetric } from '../p5-scenarios/model';

export const FACTOR_WEIGHTS = {
  macro: 0.25,
  fundamentals: 0.3,
  valuation: 0.25,
  momentum: 0.2,
} as const;

export const NEUTRAL_P1_SCORE = 50;
export const NEUTRAL_STRESS_SCORE = 25;
export const NEUTRAL_RORO_SCORE = 50;
export const DEFAULT_SG_CORE_CPI_PCT = DEFAULT_REGIME_INDICATOR_VALUES['sg-core-cpi'];
const BASELINE_1Y_SOFR_OIS_PCT =
  FX_OIS_CURVE_DEC2026.find((q) => q.tenor === '1Y')?.sofrOisPct ??
  FX_OIS_CURVE_DEC2026[FX_OIS_CURVE_DEC2026.length - 1].sofrOisPct;

export type WeightRegimeId =
  | 'standard'
  | 'crisis-value-trap'
  | 'crisis-flight-to-quality';

export interface ActiveFactorWeights {
  macro: number;
  fundamentals: number;
  valuation: number;
  momentum: number;
  regime: WeightRegimeId;
}

/** Equity sleeves whose own 200D SMA also sits inside Pillar 2B RORO (deduplicate RORO overlap) */
const OWN_INDEX_RORO_ASSETS = new Set(['eq-us', 'eq-asia', 'eq-sg']);
const OWN_INDEX_RORO_DEDUP_SCALE = 0.75;

/** Strict numeric parser rejecting null, empty strings, booleans, and non-finite values */
export function parseStrictFiniteNumber(v: unknown): number | null {
  if (typeof v === 'number') {
    return Number.isFinite(v) ? v : null;
  }
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export {
  BASELINE_GROWTH_SCORE,
  BASELINE_INFLATION_POLICY_SCORE,
  BASELINE_LIQUIDITY_SCORE,
};

export interface AssetOverride {
  tacticalOverride: number | null;
  strategic: StrategicStance;
  driver: string;
  mom: MomDirection;
}

export interface ComputedHouseViewIndicator {
  id: string;
  assetId: string;
  factor: HouseViewFactorKey;
  def: HouseViewIndicatorDef | null;
  name: string;
  shortName: string;
  channel: string;
  region: string;
  unit: HouseViewUnit;
  decimals: number;
  signed?: boolean;
  scale?: HouseViewScale;
  /** Raw editable input value (or derived metric value if readOnly) */
  value: number;
  baselineValue: number;
  /** Metric value actually fed into the Z-score (equals value unless transformed) */
  evaluatedValue: number;
  formattedValue: string;
  formattedEvaluatedValue: string;
  formattedMean10Y: string;
  std10Y: number;
  polarity: 1 | -1;
  weight: number;
  rawZ: number;
  clampedZ: number;
  weightedContribution: number;
  isOverridden: boolean;
  readOnly?: boolean;
  liveBadgeText?: string;
  source: string;
  seriesCode: string;
}

export interface MacroDriverAttribution {
  id: string;
  label: string;
  channel: string;
  sourcePillar: 'Pillar 1' | 'Pillar 2A';
  currentScore: number;
  /** Neutral anchor score (50 for Pillar 1 channels, 25 for Pillar 2A Systemic Stress) */
  baselineScore: number;
  beta: number;
  contribution: number;
  /** True when live score differs from Dec 5 baseline reading (What-If highlight) */
  isShifted: boolean;
}

export interface RoroOverlayAttribution {
  roroScore: number;
  baselineRoroScore: number;
  sensitivity: number;
  shift: number;
  isShifted: boolean;
}

export interface FactorDetailBreakdown {
  key: keyof FourFactorScores;
  score: number;
  weight: number;
  contribution: number;
  hasOverrides: boolean;
  indicators: ComputedHouseViewIndicator[];
  macroDrivers?: MacroDriverAttribution[];
  roroOverlay?: RoroOverlayAttribution;
}

export interface HouseViewComputedRow {
  asset: AssetDefinition;
  factors: FourFactorScores;
  factorBreakdowns: Record<keyof FourFactorScores, FactorDetailBreakdown>;
  weightRegime: WeightRegimeId;
  compositeScore: number;
  modelStance: number;
  effectiveStance: number;
  isOverridden: boolean;
  /** True whenever a non-null manual tacticalOverride is stored, even if model has converged to match it */
  isPinned: boolean;
  overrideDelta: number;
  strategic: StrategicStance;
  mom: MomDirection;
  driver: string;
  effectiveLocalYield: number | null;
  dynamicSubLabel: string;
  dynamicMetricLabel: string;
  dynamicMetricSubnote: string | null;
  hasIndicatorOverrides: boolean;
  indicatorOverrideCount: number;
  hedgedYield: ReturnType<typeof computeAssetHedgedYield>;
  scenarioMetric: AssetScenarioMetric | null;
}

export interface ActiveTiltSummary {
  owCount: number;
  uwCount: number;
  neutralCount: number;
  owDots: number;
  uwDots: number;
  netTiltDots: number;
  statusLabel: string;
  tone: 'emerald' | 'amber' | 'blue';
}

export function clampFactor(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-2, Math.min(2, Number(val.toFixed(2))));
}

/**
 * Polarity-adjusted Z-score on [-2.0, +2.0], supporting linear and log-normal scaling.
 */
export function computeHouseViewIndicatorZ(
  evaluatedValue: number,
  mean10Y: number,
  std10Y: number,
  polarity: 1 | -1,
  scale: HouseViewScale = 'linear'
): { rawZ: number; clampedZ: number } {
  if (!Number.isFinite(evaluatedValue) || !Number.isFinite(std10Y) || std10Y <= 0) {
    return { rawZ: 0, clampedZ: 0 };
  }
  const rawZ =
    scale === 'log'
      ? polarity *
        (Math.log(Math.max(1e-4, evaluatedValue) / Math.max(1e-4, mean10Y)) / std10Y)
      : polarity * ((evaluatedValue - mean10Y) / std10Y);
  const clampedZ = Math.max(-2, Math.min(2, rawZ));
  return {
    rawZ: Number(rawZ.toFixed(4)),
    clampedZ: Number(clampedZ.toFixed(4)),
  };
}

/**
 * Resolves active 4-factor weights, applying:
 * 1. Systemic Crisis Value-Trap / Falling-Knife Damper (crisisScore >= 66, risk-exposed sleeve, T <= -1.0):
 *    M: 0.35, F: 0.30, V: 0.10, T: 0.25 (avoids catching falling knives on cheap distressed multiples/OAS).
 * 2. Deflationary Flight-to-Quality Duration Weighting (crisisScore >= 66, inflationPolicyScore >= 50,
 *    safe-haven Gov Rates rallying T >= +1.0): M: 0.35, F: 0.20, V: 0.20, T: 0.25.
 */
export function resolveFactorWeights(params?: {
  asset?: AssetDefinition;
  crisisScore?: number;
  inflationPolicyScore?: number;
  effectiveCrisisBeta?: number;
  momentumScore?: number;
}): ActiveFactorWeights {
  if (!params || !params.asset) {
    return { ...FACTOR_WEIGHTS, regime: 'standard' };
  }
  const {
    asset,
    crisisScore = BASELINE_CRISIS_SCORE,
    inflationPolicyScore = BASELINE_INFLATION_POLICY_SCORE,
    effectiveCrisisBeta = asset.crisisBeta,
    momentumScore = 0,
  } = params;

  if (crisisScore >= 66 && effectiveCrisisBeta < 0 && momentumScore <= -0.5) {
    return {
      macro: 0.35,
      fundamentals: 0.3,
      valuation: 0.1,
      momentum: 0.25,
      regime: 'crisis-value-trap',
    };
  }

  if (
    asset.sleeve === 'Gov Rates' &&
    crisisScore >= 66 &&
    inflationPolicyScore >= 50 &&
    effectiveCrisisBeta > 0 &&
    momentumScore >= 1.0
  ) {
    return {
      macro: 0.35,
      fundamentals: 0.2,
      valuation: 0.2,
      momentum: 0.25,
      regime: 'crisis-flight-to-quality',
    };
  }

  return { ...FACTOR_WEIGHTS, regime: 'standard' };
}

/**
 * Weighted 4-factor score on [-2, +2]:
 * Default: Score = 0.25*M + 0.30*F + 0.25*V + 0.20*T
 */
export function computeFourFactorScore(
  factors: FourFactorScores,
  weights: Pick<
    ActiveFactorWeights,
    'macro' | 'fundamentals' | 'valuation' | 'momentum'
  > = FACTOR_WEIGHTS
): number {
  const m = clampFactor(factors.macro);
  const f = clampFactor(factors.fundamentals);
  const v = clampFactor(factors.valuation);
  const t = clampFactor(factors.momentum);

  const score =
    weights.macro * m +
    weights.fundamentals * f +
    weights.valuation * v +
    weights.momentum * t;

  return Number(score.toFixed(3));
}

/**
 * Maps weighted 4-factor score on [-2, +2] to 5-dot conviction index (0-4):
 * Non-finite inputs fail safe to 2 (Neutral).
 * < -1.0 -> 0 (Strong UW)
 * [-1.0, -0.35) -> 1 (UW)
 * [-0.35, 0.35] -> 2 (Neutral)
 * (0.35, 1.0] -> 3 (OW)
 * > 1.0 -> 4 (Strong OW)
 */
export function mapScoreToFiveDot(score: number): number {
  if (!Number.isFinite(score)) return 2;
  if (score < -1.0) return 0;
  if (score < -0.35) return 1;
  if (score <= 0.35) return 2;
  if (score <= 1.0) return 3;
  return 4;
}

/**
 * Computes portfolio-level Active-Tilt Balance across all asset sleeves using effectiveStance (0–4, neutral = 2).
 */
export function computeActiveTiltSummary(
  rows: HouseViewComputedRow[]
): ActiveTiltSummary {
  let owCount = 0;
  let uwCount = 0;
  let neutralCount = 0;
  let owDots = 0;
  let uwDots = 0;

  for (const row of rows) {
    if (row.effectiveStance > 2) {
      owCount += 1;
      owDots += row.effectiveStance - 2;
    } else if (row.effectiveStance < 2) {
      uwCount += 1;
      uwDots += 2 - row.effectiveStance;
    } else {
      neutralCount += 1;
    }
  }

  const netTiltDots = owDots - uwDots;
  let statusLabel: string;
  let tone: ActiveTiltSummary['tone'];
  if (Math.abs(netTiltDots) <= 1) {
    statusLabel = 'Balanced / Self-Funded';
    tone = 'emerald';
  } else if (netTiltDots >= 2) {
    statusLabel = `Net +${netTiltDots} OW (Fund from Cash)`;
    tone = 'amber';
  } else {
    statusLabel = `Net ${netTiltDots} UW (Defensive / Cash Build)`;
    tone = 'blue';
  }

  return {
    owCount,
    uwCount,
    neutralCount,
    owDots,
    uwDots,
    netTiltDots,
    statusLabel,
    tone,
  };
}

const DEFAULT_FX_STATE = computeFxHedgeState(DEFAULT_FX);

function getResolvedIndicatorValue(
  indicatorId: string,
  overrides: Record<string, number>,
  defsById: Map<string, HouseViewIndicatorDef>
): number {
  const def = defsById.get(indicatorId);
  const fallback =
    def?.currentValue ?? DEFAULT_HOUSE_VIEW_INDICATOR_VALUES[indicatorId] ?? 0;
  const raw = overrides[indicatorId];
  if (!Number.isFinite(raw)) return fallback;
  if (!def) return raw;
  return Math.min(def.max, Math.max(def.min, raw));
}

function evaluateAssetFactorIndicators(params: {
  asset: AssetDefinition;
  factor: HouseViewFactorKey;
  defs: HouseViewIndicatorDef[];
  overrides: Record<string, number>;
  defsById: Map<string, HouseViewIndicatorDef>;
  fxState: FxModelOutput;
  sg10yYield: number;
  us10yYield: number;
  sgCoreCpiPct: number;
  crisisScore: number;
  macroGrowthScore: number;
  microEarningsScore?: number;
}): {
  weightedScore: number;
  indicators: ComputedHouseViewIndicator[];
  overrideCount: number;
} {
  const {
    asset,
    factor,
    defs,
    overrides,
    defsById,
    fxState,
    sg10yYield,
    us10yYield,
    sgCoreCpiPct,
    crisisScore,
    macroGrowthScore,
    microEarningsScore,
  } = params;

  const assetFactorDefs = defs.filter(
    (d) => d.assetId === asset.id && d.factor === factor
  );
  let weightedSum = 0;
  let overrideCount = 0;

  const computed: ComputedHouseViewIndicator[] = assetFactorDefs.map((def) => {
    const rawOverride = overrides[def.id];
    const hasOverride = Number.isFinite(rawOverride);
    const value = hasOverride
      ? Math.min(def.max, Math.max(def.min, rawOverride))
      : def.currentValue;
    const isOverridden = hasOverride && Math.abs(value - def.currentValue) > 1e-6;
    if (isOverridden) overrideCount += 1;

    let evaluatedValue = value;
    let liveBadgeText: string | undefined;

    if (def.transform === 'sgd-hedged-pickup') {
      const calc = computeAssetHedgedYield(value, asset.ccy, fxState);
      const rawPickupBps = calc ? calc.pickupVsSg10yBps : 0;
      let edlBps = 0;
      if (asset.id === 'cr-hy') {
        const hyOas = getResolvedIndicatorValue('hy-oas', overrides, defsById);
        edlBps = Math.round(
          Math.max(0, (hyOas - 400) * 0.85) + Math.max(0, (crisisScore - 50) * 6)
        );
      } else if (asset.id === 'cr-ig') {
        const igOas = getResolvedIndicatorValue('ig-oas', overrides, defsById);
        edlBps = Math.round(
          Math.max(0, (igOas - 135) * 2.0) + Math.max(0, (crisisScore - 55) * 4.5)
        );
      }
      evaluatedValue = rawPickupBps - edlBps;
      liveBadgeText =
        edlBps > 0
          ? `Loss-Adj CIP: ${rawPickupBps >= 0 ? '+' : ''}${Math.round(
              rawPickupBps
            )} − ${edlBps} EDL = ${evaluatedValue >= 0 ? '+' : ''}${Math.round(
              evaluatedValue
            )} bps`
          : `Live P4 CIP: ${evaluatedValue >= 0 ? '+' : ''}${Math.round(
              evaluatedValue
            )} bps vs SG`;
    } else if (def.transform === 'floating-sgd-hedged-pickup') {
      const baseSofr =
        fxState.pcSdlRateMode === 'fixed'
          ? BASELINE_1Y_SOFR_OIS_PCT
          : fxState.activeFloatingSofrPct;
      const floatingLocalYield = baseSofr + value / 100;
      const calc = computeAssetHedgedYield(floatingLocalYield, asset.ccy, fxState);
      const rawPickupBps = calc ? calc.pickupVsSg10yBps : 0;
      const pcIcr = getResolvedIndicatorValue('pc-icr', overrides, defsById);
      const covenantEdlBps =
        pcIcr < 1.35
          ? Math.round(Math.pow((1.35 - pcIcr) / 0.25, 1.5) * 280)
          : 0;
      const crisisEdlBps = Math.round(Math.max(0, (crisisScore - 55) * 4));
      const totalEdlBps = covenantEdlBps + crisisEdlBps;
      evaluatedValue = rawPickupBps - totalEdlBps;
      const modeLabel =
        fxState.pcSdlRateMode === 'fixed' ? 'Fixed' : `Float ${fxState.activeTenor}`;
      liveBadgeText =
        totalEdlBps > 0
          ? `${modeLabel} ${floatingLocalYield.toFixed(2)}% → ${
              rawPickupBps >= 0 ? '+' : ''
            }${Math.round(rawPickupBps)} − ${totalEdlBps} EDL = ${
              evaluatedValue >= 0 ? '+' : ''
            }${Math.round(evaluatedValue)} bps`
          : `${modeLabel} ${floatingLocalYield.toFixed(2)}% → ${
              evaluatedValue >= 0 ? '+' : ''
            }${Math.round(evaluatedValue)} bps vs SG`;
    } else if (def.transform === 'sg-curve-roll') {
      evaluatedValue = Math.round((value - fxState.usdSgd.soraPct) * 100);
      liveBadgeText = `Live vs 04 ${fxState.activeTenor} SORA: ${
        evaluatedValue >= 0 ? '+' : ''
      }${evaluatedValue} bps`;
    } else if (def.transform === 'sg-div-spread') {
      evaluatedValue = Math.round((value - sg10yYield) * 100);
      liveBadgeText = `Spread vs SG 10Y: ${evaluatedValue >= 0 ? '+' : ''}${evaluatedValue} bps`;
    }

    const scale: HouseViewScale = def.scale ?? 'linear';
    let { rawZ, clampedZ } = computeHouseViewIndicatorZ(
      evaluatedValue,
      def.mean10Y,
      def.std10Y,
      def.polarity,
      scale
    );

    // Non-linear covenant-breach penalty when middle-market borrower ICR drops below 1.35x
    if (def.id === 'pc-icr' && value < 1.35) {
      const breachPenalty = ((1.35 - value) / 0.15) * 0.9;
      rawZ = Number((rawZ - breachPenalty).toFixed(4));
      clampedZ = Number(Math.max(-2, Math.min(2, rawZ)).toFixed(4));
      liveBadgeText = `Covenant Stress (<1.35x ICR)`;
    }

    const weightedContribution = Number((def.weight * clampedZ).toFixed(4));
    weightedSum += weightedContribution;

    const evalUnit = def.evalUnit ?? def.unit;
    const evalDecimals = def.evalDecimals ?? def.decimals;
    const evalSigned = def.evalSigned ?? def.signed;

    return {
      id: def.id,
      assetId: asset.id,
      factor,
      def,
      name: def.name,
      shortName: def.shortName,
      channel: def.channel,
      region: def.region,
      unit: def.unit,
      decimals: def.decimals,
      signed: def.signed,
      scale,
      value,
      baselineValue: def.currentValue,
      evaluatedValue,
      formattedValue: formatHouseViewIndicatorValue(
        value,
        def.unit,
        def.decimals,
        def.signed
      ),
      formattedEvaluatedValue: formatHouseViewIndicatorValue(
        evaluatedValue,
        evalUnit,
        evalDecimals,
        evalSigned
      ),
      formattedMean10Y: formatHouseViewIndicatorValue(
        def.mean10Y,
        evalUnit,
        evalDecimals,
        evalSigned
      ),
      std10Y: def.std10Y,
      polarity: def.polarity,
      weight: def.weight,
      rawZ,
      clampedZ,
      weightedContribution,
      isOverridden,
      liveBadgeText,
      source: def.source,
      seriesCode: def.seriesCode,
    };
  });

  // Companion derived indicator 1b: Regional APAC & Macro Earnings Cycle (60% of eq-sg Fundamentals)
  if (asset.id === 'eq-sg' && factor === 'fundamentals') {
    const asiaEpsDef = defsById.get('asia-ntm-eps');
    const asiaRevDef = defsById.get('asia-eps-rev');
    const asiaEps = getResolvedIndicatorValue('asia-ntm-eps', overrides, defsById);
    const asiaRev = getResolvedIndicatorValue('asia-eps-rev', overrides, defsById);
    const asiaEpsZ = computeHouseViewIndicatorZ(
      asiaEps,
      asiaEpsDef?.mean10Y ?? 9.0,
      asiaEpsDef?.std10Y ?? 6.5,
      1
    ).clampedZ;
    const asiaRevZ = computeHouseViewIndicatorZ(
      asiaRev,
      asiaRevDef?.mean10Y ?? 0.5,
      asiaRevDef?.std10Y ?? 9.0,
      1
    ).clampedZ;
    const baseAsiaEpsZ = computeHouseViewIndicatorZ(
      asiaEpsDef?.currentValue ?? DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['asia-ntm-eps'],
      asiaEpsDef?.mean10Y ?? 9.0,
      asiaEpsDef?.std10Y ?? 6.5,
      1
    ).clampedZ;
    const baseAsiaRevZ = computeHouseViewIndicatorZ(
      asiaRevDef?.currentValue ?? DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['asia-eps-rev'],
      asiaRevDef?.mean10Y ?? 0.5,
      asiaRevDef?.std10Y ?? 9.0,
      1
    ).clampedZ;

    const cycleAnchor =
      microEarningsScore !== undefined && Number.isFinite(microEarningsScore)
        ? microEarningsScore
        : macroGrowthScore;
    const baseCycleAnchor =
      microEarningsScore !== undefined && Number.isFinite(microEarningsScore)
        ? BASELINE_REGIME_OUTPUT.microEarningsScore
        : BASELINE_GROWTH_SCORE;
    const p1CycleZ = Math.max(-2, Math.min(2, (cycleAnchor - NEUTRAL_P1_SCORE) / 25));
    const baseP1CycleZ = Math.max(
      -2,
      Math.min(2, (baseCycleAnchor - NEUTRAL_P1_SCORE) / 25)
    );
    const cycleZ = Number(
      (0.6 * (0.5 * asiaEpsZ + 0.5 * asiaRevZ) + 0.4 * p1CycleZ).toFixed(2)
    );
    const baseCycleZ = Number(
      (0.6 * (0.5 * baseAsiaEpsZ + 0.5 * baseAsiaRevZ) + 0.4 * baseP1CycleZ).toFixed(2)
    );
    const { rawZ, clampedZ } = computeHouseViewIndicatorZ(
      cycleZ,
      DERIVED_SG_EARNINGS_CYCLE_META.mean10Y,
      DERIVED_SG_EARNINGS_CYCLE_META.std10Y,
      DERIVED_SG_EARNINGS_CYCLE_META.polarity
    );
    const weightedContribution = Number(
      (DERIVED_SG_EARNINGS_CYCLE_META.weight * clampedZ).toFixed(4)
    );
    weightedSum += weightedContribution;

    computed.push({
      id: DERIVED_SG_EARNINGS_CYCLE_META.id,
      assetId: asset.id,
      factor,
      def: null,
      name: DERIVED_SG_EARNINGS_CYCLE_META.name,
      shortName: 'APAC/P1 Cycle',
      channel: DERIVED_SG_EARNINGS_CYCLE_META.channel,
      region: 'SG',
      unit: 'idx',
      decimals: 2,
      signed: true,
      scale: 'linear',
      value: cycleZ,
      baselineValue: baseCycleZ,
      evaluatedValue: cycleZ,
      formattedValue: formatHouseViewIndicatorValue(cycleZ, 'idx', 2, true),
      formattedEvaluatedValue: formatHouseViewIndicatorValue(cycleZ, 'idx', 2, true),
      formattedMean10Y: formatHouseViewIndicatorValue(
        DERIVED_SG_EARNINGS_CYCLE_META.mean10Y,
        'idx',
        2,
        true
      ),
      std10Y: DERIVED_SG_EARNINGS_CYCLE_META.std10Y,
      polarity: DERIVED_SG_EARNINGS_CYCLE_META.polarity,
      weight: DERIVED_SG_EARNINGS_CYCLE_META.weight,
      rawZ,
      clampedZ,
      weightedContribution,
      isOverridden: Math.abs(cycleZ - baseCycleZ) >= 0.05,
      readOnly: true,
      liveBadgeText: `Derived: APxJ EPS + P1 ${
        microEarningsScore !== undefined ? 'Micro' : 'Growth'
      } (${Math.round(cycleAnchor)}/100)`,
      source: DERIVED_SG_EARNINGS_CYCLE_META.source,
      seriesCode: DERIVED_SG_EARNINGS_CYCLE_META.seriesCode,
    });
  }

  // Companion derived indicator 1: US Equity Risk Premium (30% of eq-us Valuation)
  if (asset.id === 'eq-us' && factor === 'valuation') {
    const usFwdPe = getResolvedIndicatorValue('us-fwd-pe', overrides, defsById);
    const erpBps = usFwdPe > 0 ? Math.round((100 / usFwdPe - us10yYield) * 100) : 0;
    const basePe =
      defsById.get('us-fwd-pe')?.currentValue ??
      DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['us-fwd-pe'];
    const baseUs10y =
      defsById.get('us10y-yield')?.currentValue ??
      DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['us10y-yield'];
    const baseErpBps = Math.round((100 / basePe - baseUs10y) * 100);
    const { rawZ, clampedZ } = computeHouseViewIndicatorZ(
      erpBps,
      DERIVED_US_ERP_META.mean10Y,
      DERIVED_US_ERP_META.std10Y,
      DERIVED_US_ERP_META.polarity
    );
    const weightedContribution = Number(
      (DERIVED_US_ERP_META.weight * clampedZ).toFixed(4)
    );
    weightedSum += weightedContribution;

    computed.push({
      id: DERIVED_US_ERP_META.id,
      assetId: asset.id,
      factor,
      def: null,
      name: DERIVED_US_ERP_META.name,
      shortName: 'US ERP',
      channel: DERIVED_US_ERP_META.channel,
      region: 'US',
      unit: 'bps',
      decimals: 0,
      signed: true,
      scale: 'linear',
      value: erpBps,
      baselineValue: baseErpBps,
      evaluatedValue: erpBps,
      formattedValue: formatHouseViewIndicatorValue(erpBps, 'bps', 0, true),
      formattedEvaluatedValue: formatHouseViewIndicatorValue(erpBps, 'bps', 0, true),
      formattedMean10Y: formatHouseViewIndicatorValue(
        DERIVED_US_ERP_META.mean10Y,
        'bps',
        0,
        true
      ),
      std10Y: DERIVED_US_ERP_META.std10Y,
      polarity: DERIVED_US_ERP_META.polarity,
      weight: DERIVED_US_ERP_META.weight,
      rawZ,
      clampedZ,
      weightedContribution,
      isOverridden: Math.abs(erpBps - baseErpBps) >= 1,
      readOnly: true,
      liveBadgeText: `Derived: ${erpBps >= 0 ? '+' : ''}${erpBps} bps`,
      source: DERIVED_US_ERP_META.source,
      seriesCode: DERIVED_US_ERP_META.seriesCode,
    });
  }

  // Companion derived indicator 2: SG 10Y Real Yield (100% of fi-sg Valuation: SG 10Y - P1 Core CPI)
  if (asset.id === 'fi-sg' && factor === 'valuation') {
    const sgRealYield = Number((sg10yYield - sgCoreCpiPct).toFixed(2));
    const baseSg10y =
      defsById.get('sg10y-yield')?.currentValue ??
      DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['sg10y-yield'];
    const baseSgRealYield = Number((baseSg10y - DEFAULT_SG_CORE_CPI_PCT).toFixed(2));
    const { rawZ, clampedZ } = computeHouseViewIndicatorZ(
      sgRealYield,
      DERIVED_SG_REAL_YIELD_META.mean10Y,
      DERIVED_SG_REAL_YIELD_META.std10Y,
      DERIVED_SG_REAL_YIELD_META.polarity
    );
    const weightedContribution = Number(
      (DERIVED_SG_REAL_YIELD_META.weight * clampedZ).toFixed(4)
    );
    weightedSum += weightedContribution;

    computed.push({
      id: DERIVED_SG_REAL_YIELD_META.id,
      assetId: asset.id,
      factor,
      def: null,
      name: DERIVED_SG_REAL_YIELD_META.name,
      shortName: 'SG 10Y Real',
      channel: DERIVED_SG_REAL_YIELD_META.channel,
      region: 'SG',
      unit: '%',
      decimals: 2,
      signed: true,
      scale: 'linear',
      value: sgRealYield,
      baselineValue: baseSgRealYield,
      evaluatedValue: sgRealYield,
      formattedValue: formatHouseViewIndicatorValue(sgRealYield, '%', 2, true),
      formattedEvaluatedValue: formatHouseViewIndicatorValue(sgRealYield, '%', 2, true),
      formattedMean10Y: formatHouseViewIndicatorValue(
        DERIVED_SG_REAL_YIELD_META.mean10Y,
        '%',
        2,
        true
      ),
      std10Y: DERIVED_SG_REAL_YIELD_META.std10Y,
      polarity: DERIVED_SG_REAL_YIELD_META.polarity,
      weight: DERIVED_SG_REAL_YIELD_META.weight,
      rawZ,
      clampedZ,
      weightedContribution,
      isOverridden: Math.abs(sgRealYield - baseSgRealYield) > 1e-6,
      readOnly: true,
      liveBadgeText: 'Derived: SG 10Y − P1 Core CPI',
      source: DERIVED_SG_REAL_YIELD_META.source,
      seriesCode: DERIVED_SG_REAL_YIELD_META.seriesCode,
    });
  }

  // Companion derived indicator 3: Private Credit Illiquidity Premium (100% of pc-sdl Valuation: DL Spread - HY OAS)
  if (asset.id === 'pc-sdl' && factor === 'valuation') {
    const pcSpreadSofr = getResolvedIndicatorValue('pc-spread-sofr', overrides, defsById);
    const hyOas = getResolvedIndicatorValue('hy-oas', overrides, defsById);
    const illiqPremBps = Math.round(pcSpreadSofr - hyOas);
    const baseSpread =
      defsById.get('pc-spread-sofr')?.currentValue ??
      DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['pc-spread-sofr'];
    const baseHyOas =
      defsById.get('hy-oas')?.currentValue ??
      DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['hy-oas'];
    const baseIlliqPremBps = Math.round(baseSpread - baseHyOas);

    const { rawZ, clampedZ } = computeHouseViewIndicatorZ(
      illiqPremBps,
      DERIVED_PC_ILLIQ_PREM_META.mean10Y,
      DERIVED_PC_ILLIQ_PREM_META.std10Y,
      DERIVED_PC_ILLIQ_PREM_META.polarity
    );
    const weightedContribution = Number(
      (DERIVED_PC_ILLIQ_PREM_META.weight * clampedZ).toFixed(4)
    );
    weightedSum += weightedContribution;

    computed.push({
      id: DERIVED_PC_ILLIQ_PREM_META.id,
      assetId: asset.id,
      factor,
      def: null,
      name: DERIVED_PC_ILLIQ_PREM_META.name,
      shortName: 'Illiq. Prem.',
      channel: DERIVED_PC_ILLIQ_PREM_META.channel,
      region: 'US',
      unit: 'bps',
      decimals: 0,
      signed: true,
      scale: 'linear',
      value: illiqPremBps,
      baselineValue: baseIlliqPremBps,
      evaluatedValue: illiqPremBps,
      formattedValue: formatHouseViewIndicatorValue(illiqPremBps, 'bps', 0, true),
      formattedEvaluatedValue: formatHouseViewIndicatorValue(
        illiqPremBps,
        'bps',
        0,
        true
      ),
      formattedMean10Y: formatHouseViewIndicatorValue(
        DERIVED_PC_ILLIQ_PREM_META.mean10Y,
        'bps',
        0,
        true
      ),
      std10Y: DERIVED_PC_ILLIQ_PREM_META.std10Y,
      polarity: DERIVED_PC_ILLIQ_PREM_META.polarity,
      weight: DERIVED_PC_ILLIQ_PREM_META.weight,
      rawZ,
      clampedZ,
      weightedContribution,
      isOverridden: Math.abs(illiqPremBps - baseIlliqPremBps) >= 1,
      readOnly: true,
      liveBadgeText: 'Derived: Spread − HY OAS',
      source: DERIVED_PC_ILLIQ_PREM_META.source,
      seriesCode: DERIVED_PC_ILLIQ_PREM_META.seriesCode,
    });
  }

  return {
    weightedScore: clampFactor(weightedSum),
    indicators: computed,
    overrideCount,
  };
}

function buildDynamicSubLabel(
  asset: AssetDefinition,
  overrides: Record<string, number>,
  defsById: Map<string, HouseViewIndicatorDef>,
  fxState: FxModelOutput
): string {
  const val = (id: string) => getResolvedIndicatorValue(id, overrides, defsById);
  switch (asset.id) {
    case 'eq-us':
      return `S&P 500 (${BASELINE_ANCHORS.sp500.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })})`;
    case 'eq-asia':
      return `MSCI APxJ (${BASELINE_ANCHORS.msciApxj.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })})`;
    case 'eq-sg':
      return `STI (${BASELINE_ANCHORS.sgSti.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })})`;
    case 'cr-ig':
      return `US / Global IG (OAS ${Math.round(val('ig-oas'))} bps)`;
    case 'cr-hy':
      return `US / Global HY (OAS ${Math.round(val('hy-oas'))} bps)`;
    case 'pc-sdl':
      return `${
        fxState.pcSdlRateMode === 'fixed' ? 'Fixed Rate' : 'Floating Rate'
      } (SOFR + ${Math.round(val('pc-spread-sofr'))} bps)`;
    default:
      return asset.sub;
  }
}

function buildDynamicMetricLabel(
  asset: AssetDefinition,
  overrides: Record<string, number>,
  defsById: Map<string, HouseViewIndicatorDef>,
  sg10yYield: number,
  us10yYield: number
): { label: string; subnote: string | null } {
  const val = (id: string) => getResolvedIndicatorValue(id, overrides, defsById);
  switch (asset.id) {
    case 'eq-us': {
      const pe = val('us-fwd-pe');
      const eps = val('us-ntm-eps');
      const erp = pe > 0 ? Math.round((100 / pe - us10yYield) * 100) : 0;
      return {
        label: `Fwd P/E ${pe.toFixed(1)}x • NTM EPS ${eps >= 0 ? '+' : ''}${eps.toFixed(1)}%`,
        subnote: `ERP ${erp >= 0 ? '+' : ''}${erp} bps vs US 10Y`,
      };
    }
    case 'eq-asia': {
      const pe = val('asia-fwd-pe');
      const eps = val('asia-ntm-eps');
      const rev = val('asia-eps-rev');
      return {
        label: `Fwd P/E ${pe.toFixed(1)}x • NTM EPS ${eps >= 0 ? '+' : ''}${eps.toFixed(1)}%`,
        subnote: `3M Rev ${rev >= 0 ? '+' : ''}${rev.toFixed(1)}%`,
      };
    }
    case 'eq-china': {
      const pe = val('cn-fwd-pe');
      const rev = val('cn-eps-rev');
      const trend = val('cn-csi-200d');
      return {
        label: `Fwd P/E ${pe.toFixed(1)}x • 3M Rev ${rev >= 0 ? '+' : ''}${rev.toFixed(1)}%`,
        subnote: `200D Trend ${trend >= 0 ? '+' : ''}${trend.toFixed(1)}%`,
      };
    }
    case 'eq-sg': {
      const divYld = val('sg-sti-div-yield');
      const pe = val('sg-sti-pe');
      const eps = val('sg-sti-ntm-eps');
      const divSpread = Math.round((divYld - sg10yYield) * 100);
      return {
        label: `Div ${divYld.toFixed(2)}% (${divSpread >= 0 ? '+' : ''}${divSpread} bps)`,
        subnote: `Fwd P/E ${pe.toFixed(1)}x • NTM EPS ${eps >= 0 ? '+' : ''}${eps.toFixed(1)}%`,
      };
    }
    case 'cr-ig': {
      const oas = Math.round(val('ig-oas'));
      return {
        label: `${val('ig-yield').toFixed(2)}% USD • OAS ${oas} bps`,
        subnote: `OAS ${oas} bps`,
      };
    }
    case 'cr-hy': {
      const oas = Math.round(val('hy-oas'));
      return {
        label: `${val('hy-yield').toFixed(2)}% USD • OAS ${oas} bps`,
        subnote: `OAS ${oas} bps`,
      };
    }
    case 'pc-sdl': {
      const spread = Math.round(val('pc-spread-sofr'));
      const icr = val('pc-icr');
      return {
        label: `SOFR+${spread} bps • ICR ${icr.toFixed(2)}x`,
        subnote: `SOFR+${spread} • ICR ${icr.toFixed(2)}x`,
      };
    }
    default:
      return { label: asset.metricLabel, subnote: null };
  }
}

/**
 * Computes full bottom-up 4-factor scores and detailed breakdowns for a single asset.
 */
export function computeAssetFactorBreakdowns(params: {
  asset: AssetDefinition;
  macroGrowthScore: number;
  inflationPolicyScore?: number;
  liquidityRealRatesScore?: number;
  microEarningsScore?: number;
  crisisScore: number;
  roroScore?: number;
  sgCoreCpiPct?: number;
  fxState: FxModelOutput;
  houseViewIndicatorOverrides?: Record<string, number>;
  indicatorDefs?: HouseViewIndicatorDef[];
}): {
  factors: FourFactorScores;
  breakdowns: Record<keyof FourFactorScores, FactorDetailBreakdown>;
  activeWeights: ActiveFactorWeights;
  indicatorOverrideCount: number;
  effectiveLocalYield: number | null;
  dynamicSubLabel: string;
  dynamicMetricLabel: string;
  dynamicMetricSubnote: string | null;
} {
  const {
    asset,
    macroGrowthScore: rawGrowthScore,
    inflationPolicyScore: rawInflScore = BASELINE_INFLATION_POLICY_SCORE,
    liquidityRealRatesScore: rawLiqScore = BASELINE_LIQUIDITY_SCORE,
    microEarningsScore: rawMicroScore,
    crisisScore: rawCrisisScore,
    roroScore: rawRoroScore = BASELINE_RORO_SCORE,
    sgCoreCpiPct: rawSgCoreCpi = DEFAULT_SG_CORE_CPI_PCT,
    fxState,
    houseViewIndicatorOverrides = {},
    indicatorDefs = HOUSE_VIEW_INDICATORS,
  } = params;

  const macroGrowthScore = Number.isFinite(rawGrowthScore)
    ? rawGrowthScore
    : NEUTRAL_P1_SCORE;
  const inflationPolicyScore = Number.isFinite(rawInflScore)
    ? rawInflScore
    : BASELINE_INFLATION_POLICY_SCORE;
  const liquidityRealRatesScore = Number.isFinite(rawLiqScore)
    ? rawLiqScore
    : BASELINE_LIQUIDITY_SCORE;
  const microEarningsScore =
    rawMicroScore !== undefined && Number.isFinite(rawMicroScore)
      ? rawMicroScore
      : undefined;
  const crisisScore = Number.isFinite(rawCrisisScore)
    ? rawCrisisScore
    : NEUTRAL_STRESS_SCORE;
  const roroScore = Number.isFinite(rawRoroScore)
    ? rawRoroScore
    : NEUTRAL_RORO_SCORE;
  const sgCoreCpiPct = Number.isFinite(rawSgCoreCpi)
    ? rawSgCoreCpi
    : DEFAULT_SG_CORE_CPI_PCT;

  const defsById = new Map(indicatorDefs.map((d) => [d.id, d]));
  const sg10yYield = getResolvedIndicatorValue(
    'sg10y-yield',
    houseViewIndicatorOverrides,
    defsById
  );
  const us10yYield = getResolvedIndicatorValue(
    'us10y-yield',
    houseViewIndicatorOverrides,
    defsById
  );

  const effectiveFxState: FxModelOutput =
    Math.abs(sg10yYield - fxState.sg10yBenchmarkPct) > 1e-6
      ? { ...fxState, sg10yBenchmarkPct: sg10yYield }
      : fxState;

  // Regime-conditional stock-bond correlation for Gov Rates (P0-4):
  // In disinflation/deflation (inflationPolicyScore >= 50), Gov Rates keep full safe-haven crisisBeta & RORO hedging.
  // In inflation shocks (inflationPolicyScore <= 20), stock-bond correlation flips positive so stress & Risk-Off penalize duration.
  const isGovRates = asset.sleeve === 'Gov Rates';
  const inflRegimeSign = Math.max(
    -1,
    Math.min(1, (inflationPolicyScore - 35) / 15)
  );
  const effectiveCrisisBeta = isGovRates
    ? Number(
        (inflRegimeSign >= 0
          ? asset.crisisBeta * inflRegimeSign
          : -Math.abs(asset.crisisBeta) * Math.abs(inflRegimeSign) * 0.65
        ).toFixed(3)
      )
    : asset.crisisBeta;

  // 1. Macro & Regime (M) — Pure neutral-centered derivation from Pillar 1 (vs. 50) & Pillar 2A Stress (vs. 25)
  const growthContrib = Number(
    (asset.growthBeta * ((macroGrowthScore - NEUTRAL_P1_SCORE) / 25)).toFixed(3)
  );
  const inflationContrib = Number(
    (asset.inflationBeta * ((inflationPolicyScore - NEUTRAL_P1_SCORE) / 25)).toFixed(3)
  );
  const liquidityContrib = Number(
    (asset.liquidityBeta * ((liquidityRealRatesScore - NEUTRAL_P1_SCORE) / 25)).toFixed(3)
  );
  const crisisContrib = Number(
    (effectiveCrisisBeta * ((crisisScore - NEUTRAL_STRESS_SCORE) / 25)).toFixed(3)
  );

  const macroDrivers: MacroDriverAttribution[] = [
    {
      id: 'm-p1-growth',
      label: 'P1 Macro Growth Score',
      channel: 'Growth',
      sourcePillar: 'Pillar 1',
      currentScore: macroGrowthScore,
      baselineScore: NEUTRAL_P1_SCORE,
      beta: asset.growthBeta,
      contribution: growthContrib,
      isShifted: Math.abs(macroGrowthScore - BASELINE_GROWTH_SCORE) >= 1,
    },
    {
      id: 'm-p1-inflation',
      label: 'P1 Inflation & Policy Comfort',
      channel: 'Infl./Policy',
      sourcePillar: 'Pillar 1',
      currentScore: inflationPolicyScore,
      baselineScore: NEUTRAL_P1_SCORE,
      beta: asset.inflationBeta,
      contribution: inflationContrib,
      isShifted: Math.abs(inflationPolicyScore - BASELINE_INFLATION_POLICY_SCORE) >= 1,
    },
    {
      id: 'm-p1-liquidity',
      label: 'P1 Liquidity & Real Rates',
      channel: 'Liquidity',
      sourcePillar: 'Pillar 1',
      currentScore: liquidityRealRatesScore,
      baselineScore: NEUTRAL_P1_SCORE,
      beta: asset.liquidityBeta,
      contribution: liquidityContrib,
      isShifted: Math.abs(liquidityRealRatesScore - BASELINE_LIQUIDITY_SCORE) >= 1,
    },
    {
      id: 'm-p2a-stress',
      label:
        isGovRates && inflRegimeSign < 0
          ? 'P2A Systemic Crisis Stress (Inflation-Shock Beta Flip)'
          : 'P2A Systemic Crisis Stress (FSI)',
      channel: 'Sys. Stress',
      sourcePillar: 'Pillar 2A',
      currentScore: crisisScore,
      baselineScore: NEUTRAL_STRESS_SCORE,
      beta: effectiveCrisisBeta,
      contribution: crisisContrib,
      isShifted: Math.abs(crisisScore - BASELINE_CRISIS_SCORE) >= 1,
    },
  ];

  const macroScore = clampFactor(
    growthContrib + inflationContrib + liquidityContrib + crisisContrib
  );

  // 2. Fundamentals / Carry / Earnings (F)
  const fEval = evaluateAssetFactorIndicators({
    asset,
    factor: 'fundamentals',
    defs: indicatorDefs,
    overrides: houseViewIndicatorOverrides,
    defsById,
    fxState: effectiveFxState,
    sg10yYield,
    us10yYield,
    sgCoreCpiPct,
    crisisScore,
    macroGrowthScore,
    microEarningsScore,
  });

  // 3. Valuation vs. History (V)
  const vEval = evaluateAssetFactorIndicators({
    asset,
    factor: 'valuation',
    defs: indicatorDefs,
    overrides: houseViewIndicatorOverrides,
    defsById,
    fxState: effectiveFxState,
    sg10yYield,
    us10yYield,
    sgCoreCpiPct,
    crisisScore,
    macroGrowthScore,
    microEarningsScore,
  });

  // 4. Trend & Momentum (T) = Bottom-up asset trend indicators + live Pillar 2B RORO overlay (centered at 50 neutral)
  const tEval = evaluateAssetFactorIndicators({
    asset,
    factor: 'momentum',
    defs: indicatorDefs,
    overrides: houseViewIndicatorOverrides,
    defsById,
    fxState: effectiveFxState,
    sg10yYield,
    us10yYield,
    sgCoreCpiPct,
    crisisScore,
    macroGrowthScore,
    microEarningsScore,
  });

  const rawRoroSensitivity = isGovRates
    ? inflRegimeSign >= 0
      ? -asset.crisisBeta * inflRegimeSign
      : Math.abs(asset.crisisBeta) * Math.abs(inflRegimeSign) * 0.35
    : -asset.crisisBeta;
  const roroSensitivity = Number(
    (OWN_INDEX_RORO_ASSETS.has(asset.id)
      ? rawRoroSensitivity * OWN_INDEX_RORO_DEDUP_SCALE
      : rawRoroSensitivity
    ).toFixed(3)
  );
  const roroShift = Number(
    (roroSensitivity * ((roroScore - NEUTRAL_RORO_SCORE) / 25)).toFixed(3)
  );
  const momentumScore = clampFactor(tEval.weightedScore + roroShift);

  const roroOverlay: RoroOverlayAttribution = {
    roroScore,
    baselineRoroScore: NEUTRAL_RORO_SCORE,
    sensitivity: roroSensitivity,
    shift: roroShift,
    isShifted: Math.abs(roroScore - BASELINE_RORO_SCORE) >= 1,
  };

  const factors: FourFactorScores = {
    macro: macroScore,
    fundamentals: fEval.weightedScore,
    valuation: vEval.weightedScore,
    momentum: momentumScore,
  };

  const activeWeights = resolveFactorWeights({
    asset,
    crisisScore,
    inflationPolicyScore,
    effectiveCrisisBeta,
    momentumScore,
  });

  const breakdowns: Record<keyof FourFactorScores, FactorDetailBreakdown> = {
    macro: {
      key: 'macro',
      score: macroScore,
      weight: activeWeights.macro,
      contribution: Number((macroScore * activeWeights.macro).toFixed(3)),
      hasOverrides: macroDrivers.some((d) => d.isShifted),
      indicators: [],
      macroDrivers,
    },
    fundamentals: {
      key: 'fundamentals',
      score: fEval.weightedScore,
      weight: activeWeights.fundamentals,
      contribution: Number(
        (fEval.weightedScore * activeWeights.fundamentals).toFixed(3)
      ),
      hasOverrides: fEval.indicators.some((i) => i.isOverridden),
      indicators: fEval.indicators,
    },
    valuation: {
      key: 'valuation',
      score: vEval.weightedScore,
      weight: activeWeights.valuation,
      contribution: Number((vEval.weightedScore * activeWeights.valuation).toFixed(3)),
      hasOverrides: vEval.indicators.some((i) => i.isOverridden),
      indicators: vEval.indicators,
    },
    momentum: {
      key: 'momentum',
      score: momentumScore,
      weight: activeWeights.momentum,
      contribution: Number((momentumScore * activeWeights.momentum).toFixed(3)),
      hasOverrides: tEval.indicators.some((i) => i.isOverridden) || roroOverlay.isShifted,
      indicators: tEval.indicators,
      roroOverlay,
    },
  };

  const effectiveLocalYield = resolveEffectiveAssetLocalYield(
    asset,
    effectiveFxState,
    houseViewIndicatorOverrides
  );
  const dynamicSubLabel = buildDynamicSubLabel(
    asset,
    houseViewIndicatorOverrides,
    defsById,
    effectiveFxState
  );
  const { label: dynamicMetricLabel, subnote: dynamicMetricSubnote } =
    buildDynamicMetricLabel(
      asset,
      houseViewIndicatorOverrides,
      defsById,
      sg10yYield,
      us10yYield
    );

  return {
    factors,
    breakdowns,
    activeWeights,
    indicatorOverrideCount:
      fEval.overrideCount + vEval.overrideCount + tEval.overrideCount,
    effectiveLocalYield,
    dynamicSubLabel,
    dynamicMetricLabel,
    dynamicMetricSubnote,
  };
}

/**
 * Backward-compatible helper returning the dynamic 4-factor scores for a single asset.
 */
export function computeDynamicFactors(
  asset: AssetDefinition,
  macroGrowthScore: number,
  crisisScore: number,
  fxState: FxModelOutput = DEFAULT_FX_STATE,
  roroScore: number = BASELINE_RORO_SCORE,
  inflationPolicyScore: number = BASELINE_INFLATION_POLICY_SCORE,
  liquidityRealRatesScore: number = BASELINE_LIQUIDITY_SCORE,
  houseViewIndicatorOverrides: Record<string, number> = {},
  sgCoreCpiPct: number = DEFAULT_SG_CORE_CPI_PCT
): FourFactorScores {
  return computeAssetFactorBreakdowns({
    asset,
    macroGrowthScore,
    inflationPolicyScore,
    liquidityRealRatesScore,
    crisisScore,
    roroScore,
    sgCoreCpiPct,
    fxState,
    houseViewIndicatorOverrides,
  }).factors;
}

export function computeHouseViewRows(params: {
  assets: AssetDefinition[];
  overrides: Record<string, AssetOverride>;
  macroGrowthScore: number;
  inflationPolicyScore?: number;
  liquidityRealRatesScore?: number;
  microEarningsScore?: number;
  crisisScore: number;
  roroScore?: number;
  sgCoreCpiPct?: number;
  fxState: FxModelOutput;
  scenarioMetrics: Record<string, AssetScenarioMetric>;
  houseViewIndicatorOverrides?: Record<string, number>;
}): HouseViewComputedRow[] {
  const {
    assets,
    overrides,
    macroGrowthScore,
    inflationPolicyScore = BASELINE_INFLATION_POLICY_SCORE,
    liquidityRealRatesScore = BASELINE_LIQUIDITY_SCORE,
    microEarningsScore,
    crisisScore,
    roroScore = BASELINE_RORO_SCORE,
    sgCoreCpiPct = DEFAULT_SG_CORE_CPI_PCT,
    fxState,
    scenarioMetrics,
    houseViewIndicatorOverrides = {},
  } = params;

  const sg10yDef = HOUSE_VIEW_INDICATORS.find((d) => d.id === 'sg10y-yield');
  const sg10yOverride = houseViewIndicatorOverrides['sg10y-yield'];
  const clampedSg10yOverride = Number.isFinite(sg10yOverride)
    ? sg10yDef
      ? Math.min(sg10yDef.max, Math.max(sg10yDef.min, sg10yOverride))
      : sg10yOverride
    : null;
  const effectiveFxState: FxModelOutput =
    clampedSg10yOverride !== null
      ? { ...fxState, sg10yBenchmarkPct: clampedSg10yOverride }
      : fxState;

  return assets.map((asset) => {
    const computed = computeAssetFactorBreakdowns({
      asset,
      macroGrowthScore,
      inflationPolicyScore,
      liquidityRealRatesScore,
      microEarningsScore,
      crisisScore,
      roroScore,
      sgCoreCpiPct,
      fxState: effectiveFxState,
      houseViewIndicatorOverrides,
    });
    const compositeScore = computeFourFactorScore(
      computed.factors,
      computed.activeWeights
    );
    const modelStance = mapScoreToFiveDot(compositeScore);

    const ov = overrides[asset.id];
    const isPinned =
      ov !== undefined &&
      ov.tacticalOverride !== null &&
      Number.isFinite(ov.tacticalOverride);
    const hasOverride = isPinned && ov.tacticalOverride !== modelStance;
    const effectiveStance = isPinned ? ov.tacticalOverride! : modelStance;

    return {
      asset,
      factors: computed.factors,
      factorBreakdowns: computed.breakdowns,
      weightRegime: computed.activeWeights.regime,
      compositeScore,
      modelStance,
      effectiveStance,
      isOverridden: hasOverride,
      isPinned,
      overrideDelta: effectiveStance - modelStance,
      strategic: ov?.strategic ?? asset.defaultStrategic,
      mom: ov?.mom ?? asset.defaultMom,
      driver: ov?.driver ?? asset.defaultDriver,
      effectiveLocalYield: computed.effectiveLocalYield,
      dynamicSubLabel: computed.dynamicSubLabel,
      dynamicMetricLabel: computed.dynamicMetricLabel,
      dynamicMetricSubnote: computed.dynamicMetricSubnote,
      hasIndicatorOverrides: computed.indicatorOverrideCount > 0,
      indicatorOverrideCount: computed.indicatorOverrideCount,
      hedgedYield: computeAssetHedgedYield(
        computed.effectiveLocalYield,
        asset.ccy,
        effectiveFxState
      ),
      scenarioMetric: scenarioMetrics[asset.id] ?? null,
    };
  });
}

/**
 * Parses a pasted JSON object (`{ "us-fwd-pe": 16.5, ... }` or `{ "indicators": { ... } }`)
 * or CSV lines (`us-fwd-pe,16.5`) into validated Pillar 3 indicator overrides.
 */
export function parseImportedHouseViewPayload(
  rawText: string,
  indicatorDefs: HouseViewIndicatorDef[] = HOUSE_VIEW_INDICATORS
): {
  values: Record<string, number>;
  matchedCount: number;
  unknownKeys: string[];
  error: string | null;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      values: {},
      matchedCount: 0,
      unknownKeys: [],
      error:
        'Paste JSON (e.g. {"us-fwd-pe": 16.5, "ig-oas": 120}) or CSV lines (e.g. us-fwd-pe,16.5).',
    };
  }

  const validDefs = new Map(indicatorDefs.map((d) => [d.id, d]));
  const rawEntries: Array<[string, number]> = [];

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const sourceObj =
        parsed &&
        typeof parsed.indicators === 'object' &&
        parsed.indicators !== null &&
        !Array.isArray(parsed.indicators)
          ? (parsed.indicators as Record<string, unknown>)
          : parsed;
      for (const [k, v] of Object.entries(sourceObj)) {
        const num = parseStrictFiniteNumber(v);
        if (num !== null) {
          rawEntries.push([k.trim(), num]);
        }
      }
    } catch {
      return {
        values: {},
        matchedCount: 0,
        unknownKeys: [],
        error:
          'Invalid JSON format. Expected key-value pairs like {"us-fwd-pe": 16.5, "ig-oas": 120}.',
      };
    }
  } else {
    const lines = trimmed.split(/\r?\n/);
    for (const line of lines) {
      const clean = line.trim();
      if (!clean || clean.startsWith('#')) continue;
      const parts = clean.split(/[,\t]/).map((p) => p.trim());
      if (parts.length < 2) continue;
      const key = parts[0].replace(/^["']|["']$/g, '');
      const rawVal = parts[1].replace(/^["']|["']$/g, '');
      if (key.toLowerCase() === 'id' || key.toLowerCase() === 'indicator') continue;
      const num = parseStrictFiniteNumber(rawVal);
      if (num !== null) {
        rawEntries.push([key, num]);
      }
    }
  }

  const values: Record<string, number> = {};
  const unknownKeys: string[] = [];

  for (const [key, num] of rawEntries) {
    const def = validDefs.get(key);
    if (!def) {
      unknownKeys.push(key);
      continue;
    }
    values[key] = Math.min(def.max, Math.max(def.min, num));
  }

  const matchedCount = Object.keys(values).length;
  if (matchedCount === 0) {
    return {
      values: {},
      matchedCount: 0,
      unknownKeys,
      error: `No recognized Pillar 3 indicator IDs found. Valid IDs include: ${indicatorDefs
        .slice(0, 4)
        .map((d) => d.id)
        .join(', ')}…`,
    };
  }

  return { values, matchedCount, unknownKeys, error: null };
}
