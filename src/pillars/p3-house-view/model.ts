import {
  DEFAULT_FX,
  type AssetDefinition,
  type FourFactorScores,
  type MomDirection,
  type StrategicStance,
} from '../../data/baselineDec2026';
import {
  DEFAULT_HOUSE_VIEW_INDICATOR_VALUES,
  DERIVED_IG_ALLIN_VAL_META,
  DERIVED_US_ERP_META,
  formatHouseViewIndicatorValue,
  HOUSE_VIEW_INDICATORS,
  type HouseViewFactorKey,
  type HouseViewIndicatorDef,
  type HouseViewUnit,
} from '../../data/houseViewIndicatorsDec2026';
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

export const BASELINE_GROWTH_SCORE = 66;
export const BASELINE_INFLATION_POLICY_SCORE = 38;
export const BASELINE_LIQUIDITY_SCORE = 44;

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
  baselineScore: number;
  beta: number;
  contribution: number;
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
  compositeScore: number;
  modelStance: number;
  effectiveStance: number;
  isOverridden: boolean;
  overrideDelta: number;
  strategic: StrategicStance;
  mom: MomDirection;
  driver: string;
  effectiveLocalYield: number | null;
  dynamicMetricLabel: string;
  dynamicMetricSubnote: string | null;
  hasIndicatorOverrides: boolean;
  indicatorOverrideCount: number;
  hedgedYield: ReturnType<typeof computeAssetHedgedYield>;
  scenarioMetric: AssetScenarioMetric | null;
}

export function clampFactor(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-2, Math.min(2, Number(val.toFixed(2))));
}

/**
 * Polarity-adjusted Z-score on [-2.0, +2.0], mapping directly onto Pillar 3's factor scale.
 */
export function computeHouseViewIndicatorZ(
  evaluatedValue: number,
  mean10Y: number,
  std10Y: number,
  polarity: 1 | -1
): { rawZ: number; clampedZ: number } {
  if (!Number.isFinite(evaluatedValue) || !Number.isFinite(std10Y) || std10Y <= 0) {
    return { rawZ: 0, clampedZ: 0 };
  }
  const rawZ = polarity * ((evaluatedValue - mean10Y) / std10Y);
  const clampedZ = Math.max(-2, Math.min(2, rawZ));
  return {
    rawZ: Number(rawZ.toFixed(4)),
    clampedZ: Number(clampedZ.toFixed(4)),
  };
}

/**
 * Weighted 4-factor score on [-2, +2]:
 * Score = 0.25*M + 0.30*F + 0.25*V + 0.20*T
 */
export function computeFourFactorScore(factors: FourFactorScores): number {
  const m = clampFactor(factors.macro);
  const f = clampFactor(factors.fundamentals);
  const v = clampFactor(factors.valuation);
  const t = clampFactor(factors.momentum);

  const score =
    FACTOR_WEIGHTS.macro * m +
    FACTOR_WEIGHTS.fundamentals * f +
    FACTOR_WEIGHTS.valuation * v +
    FACTOR_WEIGHTS.momentum * t;

  return Number(score.toFixed(3));
}

/**
 * Maps weighted 4-factor score on [-2, +2] to 5-dot conviction index (0-4):
 * < -1.0 -> 0 (Strong UW)
 * [-1.0, -0.35) -> 1 (UW)
 * [-0.35, 0.35] -> 2 (Neutral)
 * (0.35, 1.0] -> 3 (OW)
 * > 1.0 -> 4 (Strong OW)
 */
export function mapScoreToFiveDot(score: number): number {
  if (score < -1.0) return 0;
  if (score < -0.35) return 1;
  if (score <= 0.35) return 2;
  if (score <= 1.0) return 3;
  return 4;
}

const DEFAULT_FX_STATE = computeFxHedgeState(DEFAULT_FX);

function getResolvedIndicatorValue(
  indicatorId: string,
  overrides: Record<string, number>,
  defsById: Map<string, HouseViewIndicatorDef>
): number {
  const def = defsById.get(indicatorId);
  const fallback = def?.currentValue ?? DEFAULT_HOUSE_VIEW_INDICATOR_VALUES[indicatorId] ?? 0;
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
      evaluatedValue = calc ? calc.pickupVsSg10yBps : 0;
      liveBadgeText = `Live P4 CIP: ${evaluatedValue >= 0 ? '+' : ''}${Math.round(
        evaluatedValue
      )} bps vs SG`;
    } else if (def.transform === 'floating-sgd-hedged-pickup') {
      const floatingLocalYield = fxState.spotSofrPct + value / 100;
      const calc = computeAssetHedgedYield(floatingLocalYield, asset.ccy, fxState);
      evaluatedValue = calc ? calc.pickupVsSg10yBps : 0;
      liveBadgeText = `Floating ${floatingLocalYield.toFixed(2)}% → ${
        evaluatedValue >= 0 ? '+' : ''
      }${Math.round(evaluatedValue)} bps vs SG`;
    } else if (def.transform === 'sg-curve-roll') {
      evaluatedValue = Math.round((value - fxState.spotSoraPct) * 100);
      liveBadgeText = `Live vs P4 SORA: ${evaluatedValue >= 0 ? '+' : ''}${evaluatedValue} bps`;
    } else if (def.transform === 'sg-div-spread') {
      evaluatedValue = Math.round((value - sg10yYield) * 100);
      liveBadgeText = `Spread vs SG 10Y: ${evaluatedValue >= 0 ? '+' : ''}${evaluatedValue} bps`;
    }

    const { rawZ, clampedZ } = computeHouseViewIndicatorZ(
      evaluatedValue,
      def.mean10Y,
      def.std10Y,
      def.polarity
    );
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

  // Companion derived indicator: US Equity Risk Premium (30% of eq-us Valuation)
  if (asset.id === 'eq-us' && factor === 'valuation') {
    const usFwdPe = getResolvedIndicatorValue('us-fwd-pe', overrides, defsById);
    const erpBps = usFwdPe > 0 ? Math.round((100 / usFwdPe - us10yYield) * 100) : 0;
    const basePe = defsById.get('us-fwd-pe')?.currentValue ?? 17.1;
    const baseUs10y = defsById.get('us10y-yield')?.currentValue ?? 4.93;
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

  // Companion derived indicator: IG All-In Yield Valuation (Option A Split V — 70% Yield / 30% OAS)
  if (asset.id === 'cr-ig' && factor === 'valuation') {
    const igYield = getResolvedIndicatorValue('ig-yield', overrides, defsById);
    const baseIgYield = defsById.get('ig-yield')?.currentValue ?? 5.92;
    const { rawZ, clampedZ } = computeHouseViewIndicatorZ(
      igYield,
      DERIVED_IG_ALLIN_VAL_META.mean10Y,
      DERIVED_IG_ALLIN_VAL_META.std10Y,
      DERIVED_IG_ALLIN_VAL_META.polarity
    );
    const weightedContribution = Number(
      (DERIVED_IG_ALLIN_VAL_META.weight * clampedZ).toFixed(4)
    );
    weightedSum += weightedContribution;

    computed.unshift({
      id: DERIVED_IG_ALLIN_VAL_META.id,
      assetId: asset.id,
      factor,
      def: null,
      name: DERIVED_IG_ALLIN_VAL_META.name,
      shortName: 'IG All-In Yld',
      channel: DERIVED_IG_ALLIN_VAL_META.channel,
      region: 'US',
      unit: '%',
      decimals: 2,
      value: igYield,
      baselineValue: baseIgYield,
      evaluatedValue: igYield,
      formattedValue: formatHouseViewIndicatorValue(igYield, '%', 2),
      formattedEvaluatedValue: formatHouseViewIndicatorValue(igYield, '%', 2),
      formattedMean10Y: formatHouseViewIndicatorValue(
        DERIVED_IG_ALLIN_VAL_META.mean10Y,
        '%',
        2
      ),
      std10Y: DERIVED_IG_ALLIN_VAL_META.std10Y,
      polarity: DERIVED_IG_ALLIN_VAL_META.polarity,
      weight: DERIVED_IG_ALLIN_VAL_META.weight,
      rawZ,
      clampedZ,
      weightedContribution,
      isOverridden: Math.abs(igYield - baseIgYield) > 1e-6,
      readOnly: true,
      liveBadgeText: `Synced IG Yield: ${igYield.toFixed(2)}%`,
      source: DERIVED_IG_ALLIN_VAL_META.source,
      seriesCode: DERIVED_IG_ALLIN_VAL_META.seriesCode,
    });
  }

  return {
    weightedScore: clampFactor(weightedSum),
    indicators: computed,
    overrideCount,
  };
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
      const trend = val('asia-apxj-200d');
      return {
        label: `Fwd P/E ${pe.toFixed(1)}x • NTM EPS ${eps >= 0 ? '+' : ''}${eps.toFixed(1)}%`,
        subnote: `200D Trend ${trend >= 0 ? '+' : ''}${trend.toFixed(1)}%`,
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
      const divSpread = Math.round((divYld - sg10yYield) * 100);
      return {
        label: `Div ${divYld.toFixed(2)}% (${divSpread >= 0 ? '+' : ''}${divSpread} bps)`,
        subnote: `Fwd P/E ${pe.toFixed(1)}x`,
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
  crisisScore: number;
  roroScore?: number;
  fxState: FxModelOutput;
  houseViewIndicatorOverrides?: Record<string, number>;
  indicatorDefs?: HouseViewIndicatorDef[];
}): {
  factors: FourFactorScores;
  breakdowns: Record<keyof FourFactorScores, FactorDetailBreakdown>;
  indicatorOverrideCount: number;
  effectiveLocalYield: number | null;
  dynamicMetricLabel: string;
  dynamicMetricSubnote: string | null;
} {
  const {
    asset,
    macroGrowthScore,
    inflationPolicyScore = BASELINE_INFLATION_POLICY_SCORE,
    liquidityRealRatesScore = BASELINE_LIQUIDITY_SCORE,
    crisisScore,
    roroScore = BASELINE_RORO_SCORE,
    fxState,
    houseViewIndicatorOverrides = {},
    indicatorDefs = HOUSE_VIEW_INDICATORS,
  } = params;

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

  // 1. Macro & Regime (M) — 4 live upstream channels (P1 Growth, Inflation/Policy, Liquidity + P2A Stress)
  const growthContrib = Number(
    (asset.growthBeta * ((macroGrowthScore - BASELINE_GROWTH_SCORE) / 30)).toFixed(3)
  );
  const inflationContrib = Number(
    (
      asset.inflationBeta *
      ((inflationPolicyScore - BASELINE_INFLATION_POLICY_SCORE) / 30)
    ).toFixed(3)
  );
  const liquidityContrib = Number(
    (
      asset.liquidityBeta *
      ((liquidityRealRatesScore - BASELINE_LIQUIDITY_SCORE) / 30)
    ).toFixed(3)
  );
  const crisisContrib = Number(
    (asset.crisisBeta * ((crisisScore - BASELINE_CRISIS_SCORE) / 30)).toFixed(3)
  );

  const macroDrivers: MacroDriverAttribution[] = [
    {
      id: 'm-p1-growth',
      label: 'P1 Macro Growth Score',
      channel: 'Growth',
      sourcePillar: 'Pillar 1',
      currentScore: macroGrowthScore,
      baselineScore: BASELINE_GROWTH_SCORE,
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
      baselineScore: BASELINE_INFLATION_POLICY_SCORE,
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
      baselineScore: BASELINE_LIQUIDITY_SCORE,
      beta: asset.liquidityBeta,
      contribution: liquidityContrib,
      isShifted: Math.abs(liquidityRealRatesScore - BASELINE_LIQUIDITY_SCORE) >= 1,
    },
    {
      id: 'm-p2a-stress',
      label: 'P2A Systemic Crisis Stress (FSI)',
      channel: 'Sys. Stress',
      sourcePillar: 'Pillar 2A',
      currentScore: crisisScore,
      baselineScore: BASELINE_CRISIS_SCORE,
      beta: asset.crisisBeta,
      contribution: crisisContrib,
      isShifted: Math.abs(crisisScore - BASELINE_CRISIS_SCORE) >= 1,
    },
  ];

  const macroScore = clampFactor(
    asset.baseFactors.macro +
      growthContrib +
      inflationContrib +
      liquidityContrib +
      crisisContrib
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
  });

  // 3. Valuation vs. 10Y (V)
  const vEval = evaluateAssetFactorIndicators({
    asset,
    factor: 'valuation',
    defs: indicatorDefs,
    overrides: houseViewIndicatorOverrides,
    defsById,
    fxState: effectiveFxState,
    sg10yYield,
    us10yYield,
  });

  // 4. Trend & Momentum (T) = Bottom-up asset trend indicators + live Pillar 2B RORO overlay
  const tEval = evaluateAssetFactorIndicators({
    asset,
    factor: 'momentum',
    defs: indicatorDefs,
    overrides: houseViewIndicatorOverrides,
    defsById,
    fxState: effectiveFxState,
    sg10yYield,
    us10yYield,
  });
  const roroSensitivity = -asset.crisisBeta;
  const roroShift = Number(
    (roroSensitivity * ((roroScore - BASELINE_RORO_SCORE) / 25)).toFixed(3)
  );
  const momentumScore = clampFactor(tEval.weightedScore + roroShift);

  const roroOverlay: RoroOverlayAttribution = {
    roroScore,
    baselineRoroScore: BASELINE_RORO_SCORE,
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

  const breakdowns: Record<keyof FourFactorScores, FactorDetailBreakdown> = {
    macro: {
      key: 'macro',
      score: macroScore,
      weight: FACTOR_WEIGHTS.macro,
      contribution: Number((macroScore * FACTOR_WEIGHTS.macro).toFixed(3)),
      hasOverrides: macroDrivers.some((d) => d.isShifted),
      indicators: [],
      macroDrivers,
    },
    fundamentals: {
      key: 'fundamentals',
      score: fEval.weightedScore,
      weight: FACTOR_WEIGHTS.fundamentals,
      contribution: Number((fEval.weightedScore * FACTOR_WEIGHTS.fundamentals).toFixed(3)),
      hasOverrides: fEval.indicators.some((i) => i.isOverridden),
      indicators: fEval.indicators,
    },
    valuation: {
      key: 'valuation',
      score: vEval.weightedScore,
      weight: FACTOR_WEIGHTS.valuation,
      contribution: Number((vEval.weightedScore * FACTOR_WEIGHTS.valuation).toFixed(3)),
      hasOverrides: vEval.indicators.some((i) => i.isOverridden),
      indicators: vEval.indicators,
    },
    momentum: {
      key: 'momentum',
      score: momentumScore,
      weight: FACTOR_WEIGHTS.momentum,
      contribution: Number((momentumScore * FACTOR_WEIGHTS.momentum).toFixed(3)),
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
    indicatorOverrideCount:
      fEval.overrideCount + vEval.overrideCount + tEval.overrideCount,
    effectiveLocalYield,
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
  houseViewIndicatorOverrides: Record<string, number> = {}
): FourFactorScores {
  return computeAssetFactorBreakdowns({
    asset,
    macroGrowthScore,
    inflationPolicyScore,
    liquidityRealRatesScore,
    crisisScore,
    roroScore,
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
  crisisScore: number;
  roroScore?: number;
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
    crisisScore,
    roroScore = BASELINE_RORO_SCORE,
    fxState,
    scenarioMetrics,
    houseViewIndicatorOverrides = {},
  } = params;

  const sg10yOverride = houseViewIndicatorOverrides['sg10y-yield'];
  const effectiveFxState: FxModelOutput = Number.isFinite(sg10yOverride)
    ? { ...fxState, sg10yBenchmarkPct: sg10yOverride }
    : fxState;

  return assets.map((asset) => {
    const computed = computeAssetFactorBreakdowns({
      asset,
      macroGrowthScore,
      inflationPolicyScore,
      liquidityRealRatesScore,
      crisisScore,
      roroScore,
      fxState: effectiveFxState,
      houseViewIndicatorOverrides,
    });
    const compositeScore = computeFourFactorScore(computed.factors);
    const modelStance = mapScoreToFiveDot(compositeScore);

    const ov = overrides[asset.id];
    const hasOverride =
      ov !== undefined &&
      ov.tacticalOverride !== null &&
      ov.tacticalOverride !== modelStance;
    const effectiveStance =
      ov && ov.tacticalOverride !== null ? ov.tacticalOverride : modelStance;

    return {
      asset,
      factors: computed.factors,
      factorBreakdowns: computed.breakdowns,
      compositeScore,
      modelStance,
      effectiveStance,
      isOverridden: hasOverride,
      overrideDelta: effectiveStance - modelStance,
      strategic: ov?.strategic ?? asset.defaultStrategic,
      mom: ov?.mom ?? asset.defaultMom,
      driver: ov?.driver ?? asset.defaultDriver,
      effectiveLocalYield: computed.effectiveLocalYield,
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
        const num = typeof v === 'number' ? v : Number(v);
        if (Number.isFinite(num)) {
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
      const num = Number(parts[1].replace(/^["']|["']$/g, ''));
      if (key.toLowerCase() === 'id' || key.toLowerCase() === 'indicator') continue;
      if (Number.isFinite(num)) {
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
