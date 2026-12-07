import { describe, expect, it } from 'vitest';
import { DEFAULT_FX } from '../../data/baselineDec2026';
import {
  RISK_HISTORICAL_EPISODES,
  RORO_INDICATORS,
  STRESS_INDICATORS,
} from '../../data/riskGaugeIndicatorsDec2026';
import { computeFxHedgeState } from '../p4-fx-hedge/model';
import {
  BASELINE_CRISIS_SCORE,
  BASELINE_RORO_SCORE,
  classifyRoroRegime,
  classifyStressBand,
  classifyValuationBucket,
  computeDynamicRiskMatrix,
  computeRiskOnMatrix,
  computeRoroAppetite,
  computeSystemicStress,
  evaluateHistoricalRiskEpisodes,
  parseImportedRiskPayload,
  synthesizeRiskPosture,
} from './model';

describe('Pillar 2 — Dual-Engine Systemic Stress (FSI) & Cross-Asset RORO Model', () => {
  it('enforces indicator weights summing to 1.00 in both Stress and RORO engines', () => {
    const stressWt = STRESS_INDICATORS.reduce((acc, d) => acc + d.weight, 0);
    const roroWt = RORO_INDICATORS.reduce((acc, d) => acc + d.weight, 0);
    expect(stressWt).toBeCloseTo(1.0, 6);
    expect(roroWt).toBeCloseTo(1.0, 6);
  });

  it('produces Low Stress (~34/100) and Neutral/Selective RORO (~55/100) at Dec 5, 2026 baseline', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const stress = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: fxState.usdSgd.exactReturnPct, basisBps: DEFAULT_FX.basisBps }
    );
    const roro = computeRoroAppetite({});
    const posture = synthesizeRiskPosture(stress, roro);

    expect(stress.score).toBe(BASELINE_CRISIS_SCORE);
    expect(stress.score).toBe(34);
    expect(stress.band).toBe('Low Stress');
    expect(stress.tone).toBe('emerald');
    expect(stress.tripwires).toHaveLength(6);
    expect(stress.breachedCount).toBe(0);
    expect(stress.contagionBonus).toBe(0);
    expect(stress.sgdCarryWatch.valueText).toBe('-2.41%');

    expect(roro.score).toBe(BASELINE_RORO_SCORE);
    expect(roro.score).toBe(55);
    expect(roro.regimeLabel).toBe('Neutral / Selective');
    expect(roro.domains).toHaveLength(4);
    expect(roro.breadth.riskOnCount).toBe(5);
    expect(roro.goldDecoupling.active).toBe(true);

    expect(posture.label).toBe('Selective / Rotational (Low Stress)');
    expect(posture.isDivergence).toBe(false);
  });

  it('preserves fat-tail discrimination via log-normal scaling (VIX 65 > VIX 38)', () => {
    const vix38 = computeSystemicStress({ vix: 38 });
    const vix65 = computeSystemicStress({ vix: 65 });
    expect(vix65.score).toBeGreaterThan(vix38.score);
  });

  it('amplifies Systemic Crisis when >=3 channels breach +1 sigma simultaneously (Contagion Breadth)', () => {
    const isolated = computeSystemicStress({ vix: 35 });
    expect(isolated.breachedCount).toBe(1);
    expect(isolated.contagionBonus).toBe(0);

    const broad = computeSystemicStress({
      vix: 42,
      'vix-term': 1.15,
      move: 135,
      'us-hy-oas': 640,
      'asia-hy-oas': 760,
      'usd-sgd-funding': 55,
    });
    expect(broad.breachedCount).toBe(6);
    expect(broad.contagionBonus).toBe(12);
    expect(broad.score).toBeGreaterThanOrEqual(85);
    expect(broad.band).toBe('Systemic Crisis');
  });

  it('disentangles Pillar 4 policy carry (SOFR-SORA) from USD/SGD Cross-Currency Basis funding stress', () => {
    const calmBasis = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: -2.41, basisBps: 0 }
    );
    // Moving SOFR-SORA policy carry alone updates SGD Carry Watch without falsely triggering Systemic Crisis
    const widePolicyCarry = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: -3.86, basisBps: 0 }
    );
    expect(widePolicyCarry.score).toBe(calmBasis.score);
    expect(widePolicyCarry.sgdCarryWatch.tone).toBe('rose');
    expect(widePolicyCarry.sgdCarryWatch.valueText).toBe('-3.86%');

    // Negative Cross-Currency Basis (-60 bps USD dollar shortage) directly spikes Funding Stress & Crisis Score
    const fundingSqueeze = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: -3.01, basisBps: -60 }
    );
    expect(fundingSqueeze.score).toBeGreaterThan(calmBasis.score);
    expect(
      fundingSqueeze.tripwires.find((t) => t.id === 'usd-sgd-funding')?.tone
    ).toBe('rose');
  });

  it('classifies Stress bands and 5 bidirectional RORO regimes strictly at boundaries', () => {
    expect(classifyStressBand(40).band).toBe('Low Stress');
    expect(classifyStressBand(41).band).toBe('Policy Watch');
    expect(classifyStressBand(65).band).toBe('Policy Watch');
    expect(classifyStressBand(66).band).toBe('Systemic Crisis');

    expect(classifyRoroRegime(24).regimeLabel).toBe('Deep Risk-Off');
    expect(classifyRoroRegime(25).regimeLabel).toBe('Risk-Off');
    expect(classifyRoroRegime(43).regimeLabel).toBe('Neutral / Selective');
    expect(classifyRoroRegime(58).regimeLabel).toBe('Constructive Risk-On');
    expect(classifyRoroRegime(78).regimeLabel).toBe('Stretched Euphoria');
  });

  it('detects Fragile Divergence Warning when Stress enters Policy Watch while RORO stays Risk-On', () => {
    const policyStress = computeSystemicStress({
      vix: 30,
      'vix-term': 1.05,
      move: 125,
    });
    const euphoricRoro = computeRoroAppetite({
      'spx-200d': 12,
      'cyclical-def': 6,
      'apxj-200d': 10,
      'hy-oas-3m': -45,
      'aud-jpy-3m': 6,
      'dxy-3m': -3,
    });

    expect(policyStress.band).toBe('Policy Watch');
    expect(euphoricRoro.score).toBeGreaterThanOrEqual(58);

    const posture = synthesizeRiskPosture(policyStress, euphoricRoro);
    expect(posture.isDivergence).toBe(true);
    expect(posture.label).toBe('Fragile Divergence Warning');
  });

  it('evaluates historical risk episodes accurately (Dec 25 Risk-On, Aug 24 Policy Watch, Mar 20 Systemic Crisis)', () => {
    const episodes = evaluateHistoricalRiskEpisodes();
    expect(episodes).toHaveLength(RISK_HISTORICAL_EPISODES.length);

    const dec25 = episodes.find((e) => e.id === 'dec-2025')!;
    const aug24 = episodes.find((e) => e.id === 'aug-2024')!;
    const oct22 = episodes.find((e) => e.id === 'oct-2022')!;
    const mar20 = episodes.find((e) => e.id === 'mar-2020')!;

    expect(dec25.stressBand).toBe('Low Stress');
    expect(dec25.roroRegime).toBe('Constructive Risk-On');

    expect(aug24.stressBand).toBe('Policy Watch');
    expect(aug24.roroRegime).toBe('Risk-Off');

    expect(oct22.stressBand).toBe('Systemic Crisis');
    expect(oct22.roroRegime).toBe('Deep Risk-Off');

    expect(mar20.stressBand).toBe('Systemic Crisis');
    expect(mar20.breachedCount).toBe(6);
    expect(mar20.roroRegime).toBe('Deep Risk-Off');
  });

  it('applies Systemic Crisis Override Gate on Dynamic 2C Matrix when Stress >= 66', () => {
    expect(classifyValuationBucket(20)).toBe('Cheap');
    expect(classifyValuationBucket(50)).toBe('Fair');
    expect(classifyValuationBucket(80)).toBe('Rich');

    const calmMatrix = computeDynamicRiskMatrix(
      computeSystemicStress(),
      computeRoroAppetite()
    );
    expect(calmMatrix).toHaveLength(6);
    expect(calmMatrix.find((r) => r.id === 'mx-us')?.signal).toBe('Selective Risk-On');
    expect(calmMatrix.find((r) => r.id === 'mx-asia')?.signal).toBe('Constructive');
    expect(calmMatrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Core Ballast');
    expect(calmMatrix.every((r) => !r.crisisOverridden)).toBe(true);

    // Trigger Systemic Crisis (Mar 2020 shock) -> Crisis Override Gate engages
    const mar20 = RISK_HISTORICAL_EPISODES.find((e) => e.id === 'mar-2020')!.values;
    const crisisMatrix = computeDynamicRiskMatrix(
      computeSystemicStress(mar20),
      computeRoroAppetite(mar20)
    );
    expect(crisisMatrix.find((r) => r.id === 'mx-us')?.crisisOverridden).toBe(true);
    expect(crisisMatrix.find((r) => r.id === 'mx-us')?.signal).toBe('Risk-Off / Preserve');
    expect(crisisMatrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Flight-to-Quality');
    expect(crisisMatrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Crisis Ballast');

    // Static fallback helper remains compatible
    expect(computeRiskOnMatrix()).toHaveLength(6);
  });

  it('parses JSON and CSV Pillar 2 risk snapshots cleanly with range clamping', () => {
    const jsonRes = parseImportedRiskPayload(
      JSON.stringify({ indicators: { vix: 31.5, move: 128, 'spx-200d': -7.5, unknown: 99 } })
    );
    expect(jsonRes.error).toBeNull();
    expect(jsonRes.matchedCount).toBe(3);
    expect(jsonRes.unknownKeys).toEqual(['unknown']);
    expect(jsonRes.values.vix).toBe(31.5);

    const csvRes = parseImportedRiskPayload('id,value\nvix,250\naud-jpy-3m,-12.5');
    expect(csvRes.error).toBeNull();
    expect(csvRes.values.vix).toBe(85); // clamped to max
    expect(csvRes.values['aud-jpy-3m']).toBe(-12.5);

    const badRes = parseImportedRiskPayload('not valid');
    expect(badRes.error).not.toBeNull();
  });
});
