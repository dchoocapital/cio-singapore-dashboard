import {
  DEFAULT_SCENARIO_PROBS,
  type AssetDefinition,
  type ScenarioProbabilities,
} from '../../data/baselineDec2026';

export type ScenarioKey = keyof ScenarioProbabilities;

export interface AssetScenarioMetric {
  assetId: string;
  expectedReturnPct: number;
  baselineExpectedReturnPct: number;
  deltaVsBaselinePct: number;
  signFlipped: boolean;
  signFlipDirection: 'positive-to-negative' | 'negative-to-positive' | null;
}

/**
 * Rebalances the remaining two scenario probabilities so that
 * base + upside + downside === 100 (exact integers, each in [0, 100]).
 */
export function rebalanceScenarioProbabilities(
  current: ScenarioProbabilities,
  changedKey: ScenarioKey,
  rawNextValue: number
): ScenarioProbabilities {
  const nextVal = Math.max(0, Math.min(100, Math.round(rawNextValue)));
  const remaining = 100 - nextVal;
  const otherKeys = (['base', 'upside', 'downside'] as ScenarioKey[]).filter(
    (k) => k !== changedKey
  );
  const [k1, k2] = otherKeys;
  const otherSum = current[k1] + current[k2];

  let v1: number;
  let v2: number;
  if (otherSum <= 0) {
    v1 = Math.floor(remaining / 2);
    v2 = remaining - v1;
  } else {
    v1 = Math.round((current[k1] / otherSum) * remaining);
    v1 = Math.max(0, Math.min(remaining, v1));
    v2 = remaining - v1;
  }

  return {
    ...current,
    [changedKey]: nextVal,
    [k1]: v1,
    [k2]: v2,
  };
}

/**
 * Computes E[R_i] = sum(p_s * R_{i,s}) where probabilities sum to 100.
 */
export function computeExpectedReturn(
  returns: { base: number; upside: number; downside: number },
  probs: ScenarioProbabilities
): number {
  const totalProb = probs.base + probs.upside + probs.downside;
  if (totalProb <= 0) return 0;
  const weighted =
    (probs.base * returns.base +
      probs.upside * returns.upside +
      probs.downside * returns.downside) /
    totalProb;
  return Number(weighted.toFixed(2));
}

export function computeScenarioMetrics(
  assets: AssetDefinition[],
  probs: ScenarioProbabilities,
  baselineProbs: ScenarioProbabilities = DEFAULT_SCENARIO_PROBS
): Record<string, AssetScenarioMetric> {
  const result: Record<string, AssetScenarioMetric> = {};

  for (const asset of assets) {
    const expectedReturnPct = computeExpectedReturn(asset.scenarioReturns, probs);
    const baselineExpectedReturnPct = computeExpectedReturn(
      asset.scenarioReturns,
      baselineProbs
    );
    const deltaVsBaselinePct = Number(
      (expectedReturnPct - baselineExpectedReturnPct).toFixed(2)
    );

    let signFlipped = false;
    let signFlipDirection: AssetScenarioMetric['signFlipDirection'] = null;
    if (baselineExpectedReturnPct > 0 && expectedReturnPct < 0) {
      signFlipped = true;
      signFlipDirection = 'positive-to-negative';
    } else if (baselineExpectedReturnPct < 0 && expectedReturnPct > 0) {
      signFlipped = true;
      signFlipDirection = 'negative-to-positive';
    }

    result[asset.id] = {
      assetId: asset.id,
      expectedReturnPct,
      baselineExpectedReturnPct,
      deltaVsBaselinePct,
      signFlipped,
      signFlipDirection,
    };
  }

  return result;
}
