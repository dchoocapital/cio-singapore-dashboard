import {
  DEFAULT_SCENARIO_PROBS,
  type AssetDefinition,
  type ScenarioProbabilities,
} from '../../data/baselineDec2026';
import { FX_OIS_CURVE_DEC2026 } from '../../data/fxCurveDec2026';
import {
  computeExactCipHedgeReturnPct,
  type FxModelOutput,
} from '../p4-fx-hedge/model';

export type ScenarioKey = keyof ScenarioProbabilities;

export type ScenarioCurrencyBasis =
  | 'SGD Local'
  | 'SGD-Hedged (100%)'
  | 'SGD-Equivalent (Dynamic FX Hedge)';

export interface AssetScenarioMetric {
  assetId: string;
  expectedReturnPct: number;
  baselineExpectedReturnPct: number;
  deltaVsBaselinePct: number;
  fxAdjustmentPct: number;
  currencyBasis: ScenarioCurrencyBasis;
  signFlipped: boolean;
  signFlipDirection: 'positive-to-negative' | 'negative-to-positive' | null;
}

const BASELINE_1Y_OIS =
  FX_OIS_CURVE_DEC2026.find((q) => q.tenor === '1Y') ??
  FX_OIS_CURVE_DEC2026[FX_OIS_CURVE_DEC2026.length - 1];

export const BASELINE_1Y_USD_CIP_PCT = computeExactCipHedgeReturnPct(
  BASELINE_1Y_OIS.soraOisPct,
  BASELINE_1Y_OIS.sofrOisPct,
  BASELINE_1Y_OIS.usdSgdBasisBps,
  1.0
);

export const BASELINE_1Y_AUD_CIP_PCT = computeExactCipHedgeReturnPct(
  BASELINE_1Y_OIS.soraOisPct,
  BASELINE_1Y_OIS.rbaOisPct,
  BASELINE_1Y_OIS.audSgdBasisBps,
  1.0
);

function normalizeZero(value: number): number {
  return Math.abs(value) < 1e-9 ? 0 : value;
}

/**
 * Sanitizes scenario probabilities so every branch is a finite integer in [0, 100]
 * and base + upside + downside === 100.
 */
function sanitizeScenarioProbabilities(
  probs: ScenarioProbabilities | null | undefined
): ScenarioProbabilities {
  if (!probs || typeof probs !== 'object') {
    return { ...DEFAULT_SCENARIO_PROBS };
  }

  const rawBase =
    Number.isFinite(probs.base) && probs.base >= 0
      ? probs.base
      : DEFAULT_SCENARIO_PROBS.base;
  const rawUpside =
    Number.isFinite(probs.upside) && probs.upside >= 0
      ? probs.upside
      : DEFAULT_SCENARIO_PROBS.upside;
  const rawDownside =
    Number.isFinite(probs.downside) && probs.downside >= 0
      ? probs.downside
      : DEFAULT_SCENARIO_PROBS.downside;

  const sum = rawBase + rawUpside + rawDownside;
  if (!Number.isFinite(sum) || sum <= 0) {
    return { ...DEFAULT_SCENARIO_PROBS };
  }

  if (
    Number.isInteger(rawBase) &&
    Number.isInteger(rawUpside) &&
    Number.isInteger(rawDownside) &&
    sum === 100
  ) {
    return { base: rawBase, upside: rawUpside, downside: rawDownside };
  }

  const base = Math.max(0, Math.min(100, Math.round((rawBase / sum) * 100)));
  const upside = Math.max(
    0,
    Math.min(100 - base, Math.round((rawUpside / sum) * 100))
  );
  const downside = 100 - base - upside;
  return { base, upside, downside };
}

/**
 * Rebalances the remaining two scenario probabilities so that
 * base + upside + downside === 100 (exact integers, each in [0, 100]).
 * Guards against non-finite inputs and recovers from 100% using DEFAULT_SCENARIO_PROBS ratios.
 */
export function rebalanceScenarioProbabilities(
  current: ScenarioProbabilities,
  changedKey: ScenarioKey,
  rawNextValue: number
): ScenarioProbabilities {
  const safeCurrent = sanitizeScenarioProbabilities(current);
  if (!Number.isFinite(rawNextValue)) {
    return safeCurrent;
  }

  const nextVal = Math.max(0, Math.min(100, Math.round(rawNextValue)));
  const remaining = 100 - nextVal;
  const otherKeys = (['base', 'upside', 'downside'] as ScenarioKey[]).filter(
    (k) => k !== changedKey
  );
  const [k1, k2] = otherKeys;
  const otherSum = safeCurrent[k1] + safeCurrent[k2];

  let v1: number;
  let v2: number;
  if (otherSum <= 0) {
    const defaultK1 = DEFAULT_SCENARIO_PROBS[k1];
    const defaultK2 = DEFAULT_SCENARIO_PROBS[k2];
    const defaultSum = defaultK1 + defaultK2;
    v1 = Math.round((defaultK1 / defaultSum) * remaining);
    v1 = Math.max(0, Math.min(remaining, v1));
    v2 = remaining - v1;
  } else {
    v1 = Math.round((safeCurrent[k1] / otherSum) * remaining);
    v1 = Math.max(0, Math.min(remaining, v1));
    v2 = remaining - v1;
  }

  return {
    ...safeCurrent,
    [changedKey]: nextVal,
    [k1]: v1,
    [k2]: v2,
  };
}

/**
 * Computes raw (unrounded) E[R_i] = sum(p_s * R_{i,s}) where probabilities sum to 100.
 */
function computeRawExpectedReturn(
  returns: { base: number; upside: number; downside: number },
  probs: ScenarioProbabilities
): number {
  const pBase = Number.isFinite(probs.base) ? probs.base : 0;
  const pUpside = Number.isFinite(probs.upside) ? probs.upside : 0;
  const pDownside = Number.isFinite(probs.downside) ? probs.downside : 0;
  const totalProb = pBase + pUpside + pDownside;
  if (!Number.isFinite(totalProb) || totalProb <= 0) return 0;

  const rBase = Number.isFinite(returns.base) ? returns.base : 0;
  const rUpside = Number.isFinite(returns.upside) ? returns.upside : 0;
  const rDownside = Number.isFinite(returns.downside) ? returns.downside : 0;

  return (pBase * rBase + pUpside * rUpside + pDownside * rDownside) / totalProb;
}

/**
 * Computes E[R_i] = sum(p_s * R_{i,s}) where probabilities sum to 100.
 */
export function computeExpectedReturn(
  returns: { base: number; upside: number; downside: number },
  probs: ScenarioProbabilities
): number {
  return normalizeZero(Number(computeRawExpectedReturn(returns, probs).toFixed(2)));
}

/**
 * Determines the SGD currency-denomination disclosure tag for an asset's 12M E[R].
 */
export function resolveScenarioCurrencyBasis(
  asset: AssetDefinition
): ScenarioCurrencyBasis {
  if (asset.ccy === 'SGD') return 'SGD Local';
  if (asset.sleeve === 'Equities') return 'SGD-Equivalent (Dynamic FX Hedge)';
  return 'SGD-Hedged (100%)';
}

/**
 * Computes the live SGD FX-hedge carry delta (percentage points) relative to the Dec 5, 2026
 * 1Y OIS baseline for foreign Fixed Income and Private Credit sleeves.
 */
function computeLiveFxReturnDeltaPct(
  asset: AssetDefinition,
  fxState?: FxModelOutput
): number {
  if (!fxState || asset.ccy === 'SGD' || asset.sleeve === 'Equities') {
    return 0;
  }

  const isFloatingPrivateCredit =
    asset.isFloatingRate === true || asset.id === 'pc-sdl';

  if (isFloatingPrivateCredit) {
    if (fxState.pcSdlRateMode === 'fixed') {
      const currentUsdHedge = fxState.usdSgd.exactReturnPct;
      if (!Number.isFinite(currentUsdHedge)) return 0;
      return currentUsdHedge - BASELINE_1Y_USD_CIP_PCT;
    }
    const currentSora = fxState.usdSgd.soraPct;
    const currentBasisBps = fxState.usdSgd.basisBps;
    if (!Number.isFinite(currentSora) || !Number.isFinite(currentBasisBps)) {
      return 0;
    }
    const deltaSoraPct = currentSora - BASELINE_1Y_OIS.soraOisPct;
    const deltaBasisPct =
      (currentBasisBps - BASELINE_1Y_OIS.usdSgdBasisBps) / 100;
    return deltaSoraPct + deltaBasisPct;
  }

  if (asset.ccy === 'USD') {
    const currentUsdHedge = fxState.usdSgd.exactReturnPct;
    if (!Number.isFinite(currentUsdHedge)) return 0;
    return currentUsdHedge - BASELINE_1Y_USD_CIP_PCT;
  }

  if (asset.ccy === 'AUD') {
    const currentAudHedge = fxState.audSgd.exactReturnPct;
    if (!Number.isFinite(currentAudHedge)) return 0;
    return currentAudHedge - BASELINE_1Y_AUD_CIP_PCT;
  }

  return 0;
}

export function computeScenarioMetrics(
  assets: AssetDefinition[],
  probs: ScenarioProbabilities,
  fxState?: FxModelOutput,
  baselineProbs: ScenarioProbabilities = DEFAULT_SCENARIO_PROBS
): Record<string, AssetScenarioMetric> {
  const result: Record<string, AssetScenarioMetric> = {};

  for (const asset of assets) {
    const currencyBasis = resolveScenarioCurrencyBasis(asset);
    const rawFxAdj = computeLiveFxReturnDeltaPct(asset, fxState);
    const safeFxAdj = Number.isFinite(rawFxAdj) ? rawFxAdj : 0;
    const fxAdjustmentPct = normalizeZero(Number(safeFxAdj.toFixed(2)));

    const rawExpected =
      computeRawExpectedReturn(asset.scenarioReturns, probs) + safeFxAdj;
    const expectedReturnPct = normalizeZero(Number(rawExpected.toFixed(2)));
    const baselineExpectedReturnPct = computeExpectedReturn(
      asset.scenarioReturns,
      baselineProbs
    );
    const deltaVsBaselinePct = normalizeZero(
      Number((expectedReturnPct - baselineExpectedReturnPct).toFixed(2))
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
      fxAdjustmentPct,
      currencyBasis,
      signFlipped,
      signFlipDirection,
    };
  }

  return result;
}
