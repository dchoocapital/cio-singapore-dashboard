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
  it('enforces indicator weights summing to 1.00 and purified ex-Gold / tenor-matched metadata', () => {
    const stressWt = STRESS_INDICATORS.reduce((acc, d) => acc + d.weight, 0);
    const roroWt = RORO_INDICATORS.reduce((acc, d) => acc + d.weight, 0);
    expect(stressWt).toBeCloseTo(1.0, 6);
    expect(roroWt).toBeCloseTo(1.0, 6);

    const fundingDef = STRESS_INDICATORS.find((d) => d.id === 'usd-sgd-funding')!;
    expect(fundingDef.seriesCode).toBe('FRED:DCPF3M-DGS3MO+CCS');

    expect(RORO_INDICATORS.some((d) => d.id === 'copper-3m')).toBe(true);
    expect(RORO_INDICATORS.some((d) => d.id === 'copper-gold-3m')).toBe(false);
    expect(RORO_INDICATORS.find((d) => d.id === 'cyclical-def')?.seriesCode).toBe(
      'YAHOO:SPHB/SPLV_3M'
    );
  });

  it('produces 20Y-calibrated Low Stress (~22/100) and Neutral/Selective RORO (~55/100) at Dec 5, 2026 baseline', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const stress = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: fxState.usdSgd.exactReturnPct, basisBps: DEFAULT_FX.basisBps }
    );
    const roro = computeRoroAppetite({});
    const posture = synthesizeRiskPosture(stress, roro);

    expect(stress.score).toBe(BASELINE_CRISIS_SCORE);
    expect(stress.score).toBe(22);
    expect(stress.band).toBe('Low Stress');
    expect(stress.tone).toBe('emerald');
    expect(stress.tripwires).toHaveLength(6);
    expect(stress.breachedCount).toBe(0);
    expect(stress.contagionBonus).toBe(0);
    expect(stress.sgdCarryWatch.valueText).toBe('-2.37%');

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
      'us-hy-oas': 750,
      'asia-hy-oas': 800,
      'usd-sgd-funding': 55,
    });
    expect(broad.breachedCount).toBe(6);
    expect(broad.contagionBonus).toBe(12);
    expect(broad.score).toBeGreaterThanOrEqual(80);
    expect(broad.band).toBe('Systemic Crisis');
  });

  it('disentangles Pillar 4 policy carry (SOFR-SORA) from USD/SGD Cross-Currency Basis funding stress', () => {
    const calmBasis = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: -2.41, basisBps: 0 }
    );
    const widePolicyCarry = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: -3.86, basisBps: 0 }
    );
    expect(widePolicyCarry.score).toBe(calmBasis.score);
    expect(widePolicyCarry.sgdCarryWatch.tone).toBe('rose');
    expect(widePolicyCarry.sgdCarryWatch.valueText).toBe('-3.86%');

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

  it('evaluates all 7 historical risk episodes across the full 20-year regime spectrum', () => {
    const episodes = evaluateHistoricalRiskEpisodes();
    expect(episodes).toHaveLength(7);
    expect(episodes).toHaveLength(RISK_HISTORICAL_EPISODES.length);

    const byId = Object.fromEntries(episodes.map((e) => [e.id, e]));

    expect(byId['dec-2025'].stressBand).toBe('Low Stress');
    expect(byId['dec-2025'].stressScore).toBeLessThan(20);
    expect(byId['dec-2025'].roroRegime).toBe('Constructive Risk-On');

    expect(byId['nov-2021'].stressBand).toBe('Low Stress');
    expect(byId['nov-2021'].roroScore).toBeGreaterThanOrEqual(78);
    expect(byId['nov-2021'].roroRegime).toBe('Stretched Euphoria');

    expect(byId['aug-2024'].stressBand).toBe('Policy Watch');
    expect(byId['aug-2024'].roroRegime).toBe('Risk-Off');

    expect(byId['mar-2023'].stressBand).toBe('Policy Watch');

    // Oct 2022 sovereign rate bear market must land in Policy Watch (NOT Systemic Crisis)
    expect(byId['oct-2022'].stressBand).toBe('Policy Watch');
    expect(byId['oct-2022'].roroRegime).toBe('Deep Risk-Off');

    expect(byId['mar-2020'].stressBand).toBe('Systemic Crisis');
    expect(byId['mar-2020'].stressScore).toBeGreaterThanOrEqual(90);
    expect(byId['mar-2020'].breachedCount).toBe(6);
    expect(byId['mar-2020'].roroRegime).toBe('Deep Risk-Off');

    expect(byId['oct-2008'].stressBand).toBe('Systemic Crisis');
    expect(byId['oct-2008'].stressScore).toBeGreaterThanOrEqual(95);
    expect(byId['oct-2008'].breachedCount).toBe(6);
    expect(byId['oct-2008'].roroRegime).toBe('Deep Risk-Off');
  });

  it('applies rate-shock-aware Systemic Crisis Override Gate on Dynamic 2C Matrix', () => {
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
    expect(calmMatrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Favor Belly / SG');
    expect(calmMatrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Core Ballast');
    expect(calmMatrix.every((r) => !r.crisisOverridden)).toBe(true);

    // 1. Rate-Vol Systemic Crisis (Stress >= 66 AND MOVE >= 125, e.g., Mar 2020 MOVE 138) -> Short Dur. / Cash
    const mar20 = RISK_HISTORICAL_EPISODES.find((e) => e.id === 'mar-2020')!.values;
    const rateVolCrisisMatrix = computeDynamicRiskMatrix(
      computeSystemicStress(mar20),
      computeRoroAppetite(mar20)
    );
    expect(rateVolCrisisMatrix.find((r) => r.id === 'mx-us')?.crisisOverridden).toBe(true);
    expect(rateVolCrisisMatrix.find((r) => r.id === 'mx-us')?.signal).toBe(
      'Risk-Off / Preserve'
    );
    expect(rateVolCrisisMatrix.find((r) => r.id === 'mx-gov')?.signal).toBe(
      'Short Dur. / Cash'
    );
    expect(rateVolCrisisMatrix.find((r) => r.id === 'mx-gov')?.crisisOverridden).toBe(true);
    expect(rateVolCrisisMatrix.find((r) => r.id === 'mx-gold')?.signal).toBe(
      'Crisis Ballast'
    );

    // 2. Deflationary / Credit Systemic Crisis (Stress >= 66 AND MOVE < 125) -> Flight-to-Quality
    const deflationCrisisInputs = {
      vix: 58,
      'vix-term': 1.25,
      move: 110,
      'us-hy-oas': 850,
      'asia-hy-oas': 900,
      'usd-sgd-funding': 80,
      'spx-200d': -18,
    };
    const deflationStress = computeSystemicStress(deflationCrisisInputs);
    expect(deflationStress.band).toBe('Systemic Crisis');
    const deflationMatrix = computeDynamicRiskMatrix(
      deflationStress,
      computeRoroAppetite(deflationCrisisInputs)
    );
    expect(deflationMatrix.find((r) => r.id === 'mx-gov')?.signal).toBe(
      'Flight-to-Quality'
    );
    expect(deflationMatrix.find((r) => r.id === 'mx-gov')?.crisisOverridden).toBe(true);

    // 3. Policy Watch Rate Shock (Oct 2022: Stress < 66, MOVE 148 >= 125) -> Short Dur. / Cash without Crisis Gate
    const oct22 = RISK_HISTORICAL_EPISODES.find((e) => e.id === 'oct-2022')!.values;
    const oct22Matrix = computeDynamicRiskMatrix(
      computeSystemicStress(oct22),
      computeRoroAppetite(oct22)
    );
    expect(oct22Matrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Short Dur. / Cash');
    expect(oct22Matrix.find((r) => r.id === 'mx-gov')?.crisisOverridden).toBe(false);

    // Static fallback helper remains compatible
    expect(computeRiskOnMatrix()).toHaveLength(6);
  });

  it('computes Engine 2C valuation labels & percentiles dynamically from live ValuationContext', () => {
    const stress = computeSystemicStress();
    const roro = computeRoroAppetite();

    const richValMatrix = computeDynamicRiskMatrix(stress, roro, {
      usFwdPe: 23.5,
      asiaFwdPe: 15.8,
      sgStiPe: 13.8,
      us10yRealTips: 0.25,
    });

    const usRow = richValMatrix.find((r) => r.id === 'mx-us')!;
    const govRow = richValMatrix.find((r) => r.id === 'mx-gov')!;
    expect(usRow.valuationLabel).toContain('23.5x');
    expect(usRow.valuationBucket).toBe('Rich');
    expect(govRow.valuationLabel).toContain('0.25%');
    expect(govRow.valuationBucket).toBe('Rich');
  });

  it('parses JSON and CSV Pillar 2 risk snapshots cleanly with range clamping', () => {
    const jsonRes = parseImportedRiskPayload(
      JSON.stringify({
        indicators: { vix: 31.5, move: 128, 'copper-3m': -9.5, unknown: 99 },
      })
    );
    expect(jsonRes.error).toBeNull();
    expect(jsonRes.matchedCount).toBe(3);
    expect(jsonRes.unknownKeys).toEqual(['unknown']);
    expect(jsonRes.values.vix).toBe(31.5);
    expect(jsonRes.values['copper-3m']).toBe(-9.5);

    const csvRes = parseImportedRiskPayload('id,value\nvix,250\naud-jpy-3m,-12.5');
    expect(csvRes.error).toBeNull();
    expect(csvRes.values.vix).toBe(85); // clamped to max
    expect(csvRes.values['aud-jpy-3m']).toBe(-12.5);

    const badRes = parseImportedRiskPayload('not valid');
    expect(badRes.error).not.toBeNull();
  });
});
