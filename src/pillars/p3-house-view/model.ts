import {
  DEFAULT_FX,
  type AssetDefinition,
  type FourFactorScores,
  type MomDirection,
  type StrategicStance,
} from '../../data/baselineDec2026';
import {
  BASELINE_CRISIS_SCORE,
  BASELINE_RORO_SCORE,
} from '../p2-risk-gauge/model';
import {
  computeAssetHedgedYield,
  computeFxHedgeState,
  type FxModelOutput,
} from '../p4-fx-hedge/model';
import type { AssetScenarioMetric } from '../p5-scenarios/model';

export const FACTOR_WEIGHTS = {
  macro: 0.25,
  fundamentals: 0.3,
  valuation: 0.25,
  momentum: 0.2,
} as const;

export interface AssetOverride {
  tacticalOverride: number | null;
  strategic: StrategicStance;
  driver: string;
  mom: MomDirection;
}

export interface HouseViewComputedRow {
  asset: AssetDefinition;
  factors: FourFactorScores;
  compositeScore: number;
  modelStance: number;
  effectiveStance: number;
  isOverridden: boolean;
  overrideDelta: number;
  strategic: StrategicStance;
  mom: MomDirection;
  driver: string;
  hedgedYield: {
    hedgedYieldPct: number;
    hedgeReturnPct: number;
    pickupVsSg10yBps: number;
    beatsSg10y: boolean;
  } | null;
  scenarioMetric: AssetScenarioMetric | null;
}

export function clampFactor(val: number): number {
  return Math.max(-2, Math.min(2, Number(val.toFixed(2))));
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

const BASELINE_FX_STATE = computeFxHedgeState(DEFAULT_FX);
const BASELINE_GROWTH_SCORE = 66;

export function computeDynamicFactors(
  asset: AssetDefinition,
  macroGrowthScore: number,
  crisisScore: number,
  fxState: FxModelOutput,
  roroScore: number = BASELINE_RORO_SCORE
): FourFactorScores {
  // Pillar 1 Growth & Pillar 2A Systemic Stress shift M_Regime dynamically away from Dec 5 baseline
  const growthDelta = (macroGrowthScore - BASELINE_GROWTH_SCORE) / 30;
  const crisisDelta = (crisisScore - BASELINE_CRISIS_SCORE) / 30;
  const macroShift = asset.growthBeta * growthDelta + asset.crisisBeta * crisisDelta;

  // Pillar 2B Cross-Asset RORO Appetite shifts T_Momentum dynamically (-crisisBeta = pro-cyclical RORO sensitivity)
  const roroDelta = (roroScore - BASELINE_RORO_SCORE) / 25;
  const momentumShift = -asset.crisisBeta * roroDelta;

  // Pillar 4 FX hedge return shifts F_Carry for foreign yield sleeves
  let carryShift = 0;
  if (asset.localYield !== null && (asset.ccy === 'USD' || asset.ccy === 'AUD')) {
    const liveHedged = computeAssetHedgedYield(asset.localYield, asset.ccy, fxState);
    const baseHedged = computeAssetHedgedYield(
      asset.localYield,
      asset.ccy,
      BASELINE_FX_STATE
    );
    if (liveHedged && baseHedged) {
      const deltaBps = liveHedged.pickupVsSg10yBps - baseHedged.pickupVsSg10yBps;
      carryShift = deltaBps / 150;
    }
  }

  return {
    macro: clampFactor(asset.baseFactors.macro + macroShift),
    fundamentals: clampFactor(asset.baseFactors.fundamentals + carryShift),
    valuation: clampFactor(asset.baseFactors.valuation),
    momentum: clampFactor(asset.baseFactors.momentum + momentumShift),
  };
}

export function computeHouseViewRows(params: {
  assets: AssetDefinition[];
  overrides: Record<string, AssetOverride>;
  macroGrowthScore: number;
  crisisScore: number;
  roroScore?: number;
  fxState: FxModelOutput;
  scenarioMetrics: Record<string, AssetScenarioMetric>;
}): HouseViewComputedRow[] {
  const {
    assets,
    overrides,
    macroGrowthScore,
    crisisScore,
    roroScore = BASELINE_RORO_SCORE,
    fxState,
    scenarioMetrics,
  } = params;

  return assets.map((asset) => {
    const factors = computeDynamicFactors(
      asset,
      macroGrowthScore,
      crisisScore,
      fxState,
      roroScore
    );
    const compositeScore = computeFourFactorScore(factors);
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
      factors,
      compositeScore,
      modelStance,
      effectiveStance,
      isOverridden: hasOverride,
      overrideDelta: effectiveStance - modelStance,
      strategic: ov?.strategic ?? asset.defaultStrategic,
      mom: ov?.mom ?? asset.defaultMom,
      driver: ov?.driver ?? asset.defaultDriver,
      hedgedYield: computeAssetHedgedYield(asset.localYield, asset.ccy, fxState),
      scenarioMetric: scenarioMetrics[asset.id] ?? null,
    };
  });
}
