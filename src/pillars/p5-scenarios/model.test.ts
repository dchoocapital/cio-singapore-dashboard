import { describe, expect, it } from 'vitest';
import {
  BASELINE_ASSETS,
  DEFAULT_FX,
  DEFAULT_SCENARIO_PROBS,
  type AssetDefinition,
} from '../../data/baselineDec2026';
import { computeFxHedgeState } from '../p4-fx-hedge/model';
import {
  BASELINE_1Y_AUD_CIP_PCT,
  BASELINE_1Y_USD_CIP_PCT,
  computeExpectedReturn,
  computeScenarioMetrics,
  rebalanceScenarioProbabilities,
} from './model';

describe('Pillar 5 — 6-12M Forward Risk Scenarios Model', () => {
  it('always normalizes probabilities to sum to exactly 100% across arbitrary slider moves', () => {
    const s1 = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'downside', 60);
    expect(s1.downside).toBe(60);
    expect(s1.base + s1.upside + s1.downside).toBe(100);

    const s2 = rebalanceScenarioProbabilities(s1, 'upside', 100);
    expect(s2).toEqual({ base: 0, upside: 100, downside: 0 });
    expect(s2.base + s2.upside + s2.downside).toBe(100);

    // Moving down from 100% restores DEFAULT_SCENARIO_PROBS ratios (55:25 for base:downside)
    const s3 = rebalanceScenarioProbabilities(s2, 'upside', 40);
    expect(s3.base + s3.upside + s3.downside).toBe(100);
    expect(s3).toEqual({ base: 41, upside: 40, downside: 19 });

    // Out-of-range inputs are clamped safely
    const s4 = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'base', 150);
    expect(s4.base).toBe(100);
    expect(s4.base + s4.upside + s4.downside).toBe(100);
  });

  it('recovers from 100% using DEFAULT_SCENARIO_PROBS proportions (55:20, 55:25, 20:25)', () => {
    // Downside 100% -> 75%: remainder 25 distributed by 55:20 -> Base 18%, Upside 7%
    const down100 = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'downside', 100);
    const down75 = rebalanceScenarioProbabilities(down100, 'downside', 75);
    expect(down75).toEqual({ base: 18, upside: 7, downside: 75 });
    expect(down75.base).toBeGreaterThan(down75.upside);
    expect(down75.base + down75.upside + down75.downside).toBe(100);

    // Base 100% -> 33%: remainder 67 distributed by 20:25 -> Upside 30%, Downside 37%
    const base100 = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'base', 100);
    const base33 = rebalanceScenarioProbabilities(base100, 'base', 33);
    expect(base33).toEqual({ base: 33, upside: 30, downside: 37 });
    expect(base33.base + base33.upside + base33.downside).toBe(100);
  });

  it('guards against NaN, Infinity, and corrupted current probabilities without poisoning state', () => {
    const pNan = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'base', Number.NaN);
    expect(pNan).toEqual(DEFAULT_SCENARIO_PROBS);
    expect(pNan.base + pNan.upside + pNan.downside).toBe(100);

    const pInf = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'upside', Number.POSITIVE_INFINITY);
    expect(pInf).toEqual(DEFAULT_SCENARIO_PROBS);

    const pNegInf = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'downside', Number.NEGATIVE_INFINITY);
    expect(pNegInf).toEqual(DEFAULT_SCENARIO_PROBS);

    // Corrupted current state with NaN / negative entries is sanitized before rebalancing
    const corrupted = { base: Number.NaN, upside: -5, downside: 25 };
    const sanitized = rebalanceScenarioProbabilities(corrupted, 'downside', Number.NaN);
    expect(Number.isFinite(sanitized.base)).toBe(true);
    expect(Number.isFinite(sanitized.upside)).toBe(true);
    expect(Number.isFinite(sanitized.downside)).toBe(true);
    expect(sanitized.base + sanitized.upside + sanitized.downside).toBe(100);

    const recovered = rebalanceScenarioProbabilities(corrupted, 'downside', 50);
    expect(recovered.downside).toBe(50);
    expect(recovered.base + recovered.upside + recovered.downside).toBe(100);
  });

  it('computes exact probability-weighted expected return E[R_i]', () => {
    const er = computeExpectedReturn(
      { base: 8.5, upside: 18.0, downside: -14.0 },
      { base: 55, upside: 20, downside: 25 }
    );
    // 0.55*8.5 + 0.20*18.0 + 0.25*(-14.0) = 4.675 + 3.6 - 3.5 = 4.775 -> 4.78
    expect(er).toBe(4.78);
  });

  it('emits signFlipped alert for both downside negative flips and upside positive flips', () => {
    const baseMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );
    expect(baseMetrics['eq-us'].expectedReturnPct).toBeGreaterThan(0);
    expect(baseMetrics['eq-us'].signFlipped).toBe(false);

    const stressProbs = { base: 20, upside: 5, downside: 75 };
    const stressedMetrics = computeScenarioMetrics(BASELINE_ASSETS, stressProbs);

    expect(stressedMetrics['eq-us'].expectedReturnPct).toBeLessThan(0);
    expect(stressedMetrics['eq-us'].signFlipped).toBe(true);
    expect(stressedMetrics['eq-us'].signFlipDirection).toBe('positive-to-negative');

    // Defensive SG 10Y outperforms US 10Y under downside stress, and floating PC stays positive
    expect(stressedMetrics['fi-sg'].expectedReturnPct).toBeGreaterThan(
      stressedMetrics['fi-us'].expectedReturnPct
    );
    expect(stressedMetrics['pc-sdl'].expectedReturnPct).toBeGreaterThan(0);
    expect(stressedMetrics['pc-sdl'].signFlipped).toBe(false);

    // Verify negative-to-positive upside reversal sign flip
    const negBaseAsset: AssetDefinition = {
      ...BASELINE_ASSETS[0],
      id: 'test-neg-base',
      scenarioReturns: { base: -2.0, upside: 12.0, downside: -8.0 },
    };
    const upsideMetrics = computeScenarioMetrics(
      [negBaseAsset],
      { base: 20, upside: 75, downside: 5 }
    );
    expect(upsideMetrics['test-neg-base'].baselineExpectedReturnPct).toBeLessThan(0);
    expect(upsideMetrics['test-neg-base'].expectedReturnPct).toBeGreaterThan(0);
    expect(upsideMetrics['test-neg-base'].signFlipped).toBe(true);
    expect(upsideMetrics['test-neg-base'].signFlipDirection).toBe('negative-to-positive');
  });

  it('annotates explicit SGD currencyBasis and preserves Dec 16 baseline parity with live fxState', () => {
    const baselineFx = computeFxHedgeState(DEFAULT_FX);
    expect(BASELINE_1Y_USD_CIP_PCT).toBeCloseTo(-2.7081, 4);
    expect(BASELINE_1Y_AUD_CIP_PCT).toBeCloseTo(-2.8822, 4);

    const withoutFx = computeScenarioMetrics(BASELINE_ASSETS, DEFAULT_SCENARIO_PROBS);
    const withBaselineFx = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS,
      baselineFx
    );

    for (const asset of BASELINE_ASSETS) {
      expect(withBaselineFx[asset.id].fxAdjustmentPct).toBe(0);
      expect(withBaselineFx[asset.id].expectedReturnPct).toBe(
        withoutFx[asset.id].expectedReturnPct
      );
      expect(withBaselineFx[asset.id].deltaVsBaselinePct).toBe(0);
    }

    expect(withBaselineFx['eq-sg'].currencyBasis).toBe('SGD Local');
    expect(withBaselineFx['fi-sg'].currencyBasis).toBe('SGD Local');
    expect(withBaselineFx['fi-us'].currencyBasis).toBe('SGD-Hedged (100%)');
    expect(withBaselineFx['fi-au'].currencyBasis).toBe('SGD-Hedged (100%)');
    expect(withBaselineFx['cr-ig'].currencyBasis).toBe('SGD-Hedged (100%)');
    expect(withBaselineFx['cr-hy'].currencyBasis).toBe('SGD-Hedged (100%)');
    expect(withBaselineFx['pc-sdl'].currencyBasis).toBe('SGD-Hedged (100%)');
    expect(withBaselineFx['eq-us'].currencyBasis).toBe(
      'SGD-Equivalent (Dynamic FX Hedge)'
    );
    expect(withBaselineFx['eq-asia'].currencyBasis).toBe(
      'SGD-Equivalent (Dynamic FX Hedge)'
    );
    expect(withBaselineFx['eq-china'].currencyBasis).toBe(
      'SGD-Equivalent (Dynamic FX Hedge)'
    );
  });

  it('propagates live Pillar 4 CIP hedge cost deltas into foreign Fixed Income and floating vs. fixed pc-sdl E[R]', () => {
    const baselineFx = computeFxHedgeState(DEFAULT_FX);
    const baseMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS,
      baselineFx
    );

    // Hike 1Y SOFR OIS by +200 bps (4.51% -> 6.51%), SORA & basis unchanged
    const sofrHikeFx = computeFxHedgeState(
      DEFAULT_FX,
      undefined,
      '1Y',
      { 'sofr-1y': 6.51 },
      'floating'
    );
    const expectedUsdDelta = Number(
      (sofrHikeFx.usdSgd.exactReturnPct - BASELINE_1Y_USD_CIP_PCT).toFixed(2)
    );
    expect(expectedUsdDelta).toBeLessThan(-1.7);

    const hikedMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS,
      sofrHikeFx
    );

    // Fixed-rate USD FI sleeves drop immediately by live CIP delta
    expect(hikedMetrics['cr-ig'].fxAdjustmentPct).toBeCloseTo(expectedUsdDelta, 2);
    expect(hikedMetrics['cr-ig'].expectedReturnPct).toBeLessThan(
      baseMetrics['cr-ig'].expectedReturnPct - 1.7
    );
    expect(hikedMetrics['fi-us'].fxAdjustmentPct).toBeCloseTo(expectedUsdDelta, 2);
    expect(hikedMetrics['cr-hy'].fxAdjustmentPct).toBeCloseTo(expectedUsdDelta, 2);

    // Local SGD, AUD FI, and Equities are unaffected by pure USD SOFR shock
    expect(hikedMetrics['fi-sg'].fxAdjustmentPct).toBe(0);
    expect(hikedMetrics['fi-au'].fxAdjustmentPct).toBe(0);
    expect(hikedMetrics['eq-us'].fxAdjustmentPct).toBe(0);

    // Floating-rate pc-sdl is insulated from pure SOFR hike (SOFR cancels in floating hedged carry)
    expect(hikedMetrics['pc-sdl'].fxAdjustmentPct).toBe(0);
    expect(hikedMetrics['pc-sdl'].expectedReturnPct).toBe(
      baseMetrics['pc-sdl'].expectedReturnPct
    );

    // Floating-rate pc-sdl tracks SORA + Basis directly (+100 bps SORA, -60 bps basis vs -15 baseline => +0.40%)
    const soraAndBasisFx = computeFxHedgeState(
      DEFAULT_FX,
      undefined,
      '1Y',
      { 'sora-1y': 2.82, 'usd-basis-1y': -75 },
      'floating'
    );
    const floatingShiftMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS,
      soraAndBasisFx
    );
    expect(floatingShiftMetrics['pc-sdl'].fxAdjustmentPct).toBeCloseTo(0.4, 2);
    expect(floatingShiftMetrics['pc-sdl'].expectedReturnPct).toBeCloseTo(
      baseMetrics['pc-sdl'].expectedReturnPct + floatingShiftMetrics['pc-sdl'].fxAdjustmentPct,
      1
    );

    // Fixed-rate pc-sdl absorbs the full USD CIP hedge delta when SOFR hikes +200 bps
    const fixedPcFx = computeFxHedgeState(
      DEFAULT_FX,
      undefined,
      '1Y',
      { 'sofr-1y': 6.51 },
      'fixed'
    );
    const fixedPcMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS,
      fixedPcFx
    );
    expect(fixedPcMetrics['pc-sdl'].fxAdjustmentPct).toBeCloseTo(expectedUsdDelta, 2);
    expect(fixedPcMetrics['pc-sdl'].expectedReturnPct).toBeLessThan(
      baseMetrics['pc-sdl'].expectedReturnPct - 1.7
    );

    // AUD RBA cut (-100 bps) lifts AU 10Y SGD-hedged E[R]
    const rbaCutFx = computeFxHedgeState(
      DEFAULT_FX,
      undefined,
      '1Y',
      { 'rba-1y': 3.83 },
      'floating'
    );
    const rbaCutMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS,
      rbaCutFx
    );
    expect(rbaCutMetrics['fi-au'].fxAdjustmentPct).toBeGreaterThan(0.8);
    expect(rbaCutMetrics['fi-us'].fxAdjustmentPct).toBe(0);
  });
});
