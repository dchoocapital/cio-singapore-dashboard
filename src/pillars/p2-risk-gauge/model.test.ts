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
  DEFAULT_P2_FX_CONTEXT,
  type MatrixAssetClass,
  type StressBand,
  classifyRoroRegime,
  classifyStressBand,
  classifyValuationBucket,
  computeDynamicRiskMatrix,
  computeRiskOnMatrix,
  computeRoroAppetite,
  computeSystemicStress,
  deriveMatrixSignal,
  evaluateHistoricalRiskEpisodes,
  parseImportedRiskPayload,
  parseStrictFiniteNumber,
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

  it('produces 20Y-calibrated Low Stress (19/100) and Deep Risk-Off RORO (4/100) at Dec 17, 2026 baseline', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const stressDefaultFx = computeSystemicStress();
    const stress = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: fxState.usdSgd.exactReturnPct, basisBps: DEFAULT_FX.basisBps }
    );
    const roro = computeRoroAppetite({});
    const posture = synthesizeRiskPosture(stress, roro);

    expect(DEFAULT_P2_FX_CONTEXT.usdSgdHedgeReturnPct).toBeCloseTo(
      fxState.usdSgd.exactReturnPct,
      6
    );
    expect(stressDefaultFx.sgdCarryWatch.valueText).toBe('-2.75%');
    expect(stress.score).toBe(BASELINE_CRISIS_SCORE);
    expect(stress.score).toBe(19);
    expect(stress.band).toBe('Low Stress');
    expect(stress.tone).toBe('emerald');
    expect(stress.tripwires).toHaveLength(6);
    expect(stress.breachedCount).toBe(0);
    expect(stress.contagionBonus).toBe(0);
    expect(stress.sgdCarryWatch.valueText).toBe('-2.75%');
    expect(stress.hasManualOverrides).toBe(false);
    expect(stress.hasExternalBasisShock).toBe(false);

    expect(roro.score).toBe(BASELINE_RORO_SCORE);
    expect(roro.score).toBe(4);
    expect(roro.regimeLabel).toBe('Deep Risk-Off');
    expect(roro.domains).toHaveLength(4);
    expect(roro.breadth.riskOnCount).toBe(0);
    expect(roro.goldDecoupling.active).toBe(true);
    expect(roro.goldDecoupling.state).toBe('liquidation-hedge-failure');
    expect(roro.goldDecoupling.label).toBe('Liquidation / Real-Rate Hedge Failure');

    expect(posture.label).toBe('Early Defensive Rotation');
    expect(posture.isDivergence).toBe(false);
  });

  it('prevents calm channels from diluting partial systemic crises (P0-5: 3C neutral & 3D calm channels)', () => {
    // 3C: VIX=70 + US HY OAS=1200 with exact 10Y-mean neutral other 4 channels
    const partialNeutral = computeSystemicStress(
      {
        vix: 70,
        'us-hy-oas': 1200,
        'vix-term': 0.89,
        move: 82,
        'asia-hy-oas': 510,
        'usd-sgd-funding': 18,
      },
      { usdSgdHedgeReturnPct: -1.5, basisBps: 0 }
    );
    expect(partialNeutral.score).toBeGreaterThan(65);
    expect(partialNeutral.band).toBe('Systemic Crisis');

    // 3D: VIX=70 + US HY OAS=1200 with calm low-stress other 4 channels
    const partialCalm = computeSystemicStress(
      {
        vix: 70,
        'us-hy-oas': 1200,
        'vix-term': 0.8,
        move: 65,
        'asia-hy-oas': 320,
        'usd-sgd-funding': 8,
      },
      { usdSgdHedgeReturnPct: -1.5, basisBps: 0 }
    );
    expect(partialCalm.score).toBeGreaterThan(65);
    expect(partialCalm.band).toBe('Systemic Crisis');

    // Extreme single-channel credit blowout (HY OAS 1800) breaches tail floor
    const singleTail = computeSystemicStress({ 'us-hy-oas': 1800 });
    expect(singleTail.score).toBeGreaterThanOrEqual(68);
    expect(singleTail.band).toBe('Systemic Crisis');

    // 2017 Goldilocks stays deeply Low Stress (< 20)
    const goldilocks = computeSystemicStress({
      vix: 11,
      'vix-term': 0.84,
      move: 55,
      'us-hy-oas': 335,
      'asia-hy-oas': 390,
      'usd-sgd-funding': 8,
    });
    expect(goldilocks.score).toBeLessThan(20);
    expect(goldilocks.band).toBe('Low Stress');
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
    // P2-3: External P4 basis shock is separated from manual Pillar 2 overrides
    expect(fundingSqueeze.hasExternalBasisShock).toBe(true);
    expect(fundingSqueeze.hasManualOverrides).toBe(false);
    expect(fundingSqueeze.hasOverrides).toBe(true);
    const fundingInd = fundingSqueeze.indicators.find(
      (i) => i.def.id === 'usd-sgd-funding'
    )!;
    expect(fundingInd.baseValue).toBe(15);
    expect(fundingInd.value).toBe(75);
    expect(fundingInd.hasManualOverride).toBe(false);

    // P2-3: Slider baseValue is NOT corrupted when baseValue + basisAddonBps exceeds max (140)
    const clampedFunding = computeSystemicStress(
      { 'usd-sgd-funding': 100 },
      { usdSgdHedgeReturnPct: -3.01, basisBps: -60 }
    );
    const clampedInd = clampedFunding.indicators.find(
      (i) => i.def.id === 'usd-sgd-funding'
    )!;
    expect(clampedInd.baseValue).toBe(100);
    expect(clampedInd.value).toBe(140);
    expect(clampedInd.basisAddonBps).toBe(60);
    expect(clampedInd.hasManualOverride).toBe(true);
    expect(clampedFunding.hasManualOverrides).toBe(true);
    expect(clampedFunding.hasExternalBasisShock).toBe(true);
  });

  it('guards computeSystemicStress against non-finite fxContext inputs (P1-9)', () => {
    const guarded = computeSystemicStress(
      {},
      { usdSgdHedgeReturnPct: Number.NaN, basisBps: Number.NaN }
    );
    expect(Number.isFinite(guarded.score)).toBe(true);
    expect(guarded.score).toBe(BASELINE_CRISIS_SCORE);
    expect(guarded.sgdCarryWatch.valueText).toBe('-2.75%');
    expect(guarded.hasExternalBasisShock).toBe(false);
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

  it('applies asset-class × 3-stress-regime (Low / Policy Watch / Systemic Crisis) classifications on Dynamic 2C Matrix', () => {
    expect(classifyValuationBucket(20)).toBe('Cheap');
    expect(classifyValuationBucket(50)).toBe('Fair');
    expect(classifyValuationBucket(80)).toBe('Rich');

    const calmMatrix = computeDynamicRiskMatrix(
      computeSystemicStress(),
      computeRoroAppetite()
    );
    expect(calmMatrix).toHaveLength(6);
    expect(calmMatrix.find((r) => r.id === 'mx-us')?.signal).toBe('Value Watch / Wait');
    expect(calmMatrix.find((r) => r.id === 'mx-us')?.assetClass).toBe('equity-growth');
    expect(calmMatrix.find((r) => r.id === 'mx-asia')?.signal).toBe('Value Watch / Wait');
    expect(calmMatrix.find((r) => r.id === 'mx-sg')?.signal).toBe('Hold Div. Cushion');
    expect(calmMatrix.find((r) => r.id === 'mx-sg')?.assetClass).toBe('equity-defensive');
    expect(calmMatrix.find((r) => r.id === 'mx-hy')?.valuationBucket).toBe('Rich');
    expect(calmMatrix.find((r) => r.id === 'mx-hy')?.signal).toBe('Avoid Spread Risk');
    expect(calmMatrix.find((r) => r.id === 'mx-hy')?.assetClass).toBe('credit-hy');
    expect(calmMatrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Accumulate / SG');
    expect(calmMatrix.find((r) => r.id === 'mx-gov')?.assetClass).toBe('sovereign-rates');
    expect(calmMatrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Liquidation Watch');
    expect(calmMatrix.find((r) => r.id === 'mx-gold')?.assetClass).toBe('safe-haven');
    expect(calmMatrix.every((r) => !r.crisisOverridden && r.rationale.length > 0)).toBe(true);

    // 1. Mar 2020 COVID Deflationary Liquidity Crash (MOVE 138, HY 880, VIX 65) -> Systemic Crisis
    const mar20 = RISK_HISTORICAL_EPISODES.find((e) => e.id === 'mar-2020')!.values;
    const mar20Roro = computeRoroAppetite(mar20);
    expect(mar20Roro.goldDecoupling.state).toBe('aligned-safe-haven');
    expect(mar20Roro.goldDecoupling.label).toBe('Aligned Safe-Haven');
    const mar20Matrix = computeDynamicRiskMatrix(
      computeSystemicStress(mar20),
      mar20Roro
    );
    expect(mar20Matrix.find((r) => r.id === 'mx-us')?.crisisOverridden).toBe(true);
    expect(mar20Matrix.find((r) => r.id === 'mx-us')?.signal).toBe('Risk-Off / Preserve');
    expect(mar20Matrix.find((r) => r.id === 'mx-sg')?.signal).toBe('Defensive / Cash');
    expect(mar20Matrix.find((r) => r.id === 'mx-hy')?.signal).toBe('Exit HY / Up to IG');
    expect(mar20Matrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Flight-to-Quality');
    expect(mar20Matrix.find((r) => r.id === 'mx-gov')?.crisisOverridden).toBe(true);
    expect(mar20Matrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Crisis Ballast');

    // 2. Oct 2008 GFC Deflationary Crash (MOVE 185, HY 1650, VIX 70, Gold -8%) -> Flight-to-Quality & Gold Liquidation / Watch
    const oct08 = RISK_HISTORICAL_EPISODES.find((e) => e.id === 'oct-2008')!.values;
    const oct08Roro = computeRoroAppetite(oct08);
    expect(oct08Roro.goldDecoupling.state).toBe('liquidation-hedge-failure');
    expect(oct08Roro.goldDecoupling.label).toBe('Liquidation / Real-Rate Hedge Failure');
    const oct08Matrix = computeDynamicRiskMatrix(
      computeSystemicStress(oct08),
      oct08Roro
    );
    expect(oct08Matrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Flight-to-Quality');
    expect(oct08Matrix.find((r) => r.id === 'mx-gov')?.crisisOverridden).toBe(true);
    expect(oct08Matrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Liquidation / Watch');
    expect(oct08Matrix.find((r) => r.id === 'mx-gold')?.signalTone).toBe('amber');

    // 3. Oct 2022 Inflationary Rate Shock (Policy Watch: MOVE 148, InflPol 12, HY 515, Gold -7.8%)
    const oct22 = RISK_HISTORICAL_EPISODES.find((e) => e.id === 'oct-2022')!.values;
    const oct22Roro = computeRoroAppetite(oct22);
    expect(oct22Roro.goldDecoupling.state).toBe('liquidation-hedge-failure');
    const oct22Matrix = computeDynamicRiskMatrix(
      computeSystemicStress(oct22),
      oct22Roro,
      { inflationPolicyScore: 12, us10y3mChgBps: 85 }
    );
    expect(oct22Matrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Short Dur. / Cash');
    expect(oct22Matrix.find((r) => r.id === 'mx-gov')?.crisisOverridden).toBe(false);
    expect(oct22Matrix.find((r) => r.id === 'mx-hy')?.signal).toBe('De-Risk HY / IG');
    expect(oct22Matrix.find((r) => r.id === 'mx-us')?.signal).toBe('Patience / No Knife');
    expect(oct22Matrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Liquidation Watch');

    // 3b. Aug 2024 Carry Unwind (Policy Watch: MOVE 112, Gold +11.4%, SPX +2.5% mixed)
    const aug24 = RISK_HISTORICAL_EPISODES.find((e) => e.id === 'aug-2024')!.values;
    const aug24Matrix = computeDynamicRiskMatrix(
      computeSystemicStress(aug24),
      computeRoroAppetite(aug24),
      { inflationPolicyScore: 55 }
    );
    expect(aug24Matrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Add SGS / Belly');
    expect(aug24Matrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Add Safe-Haven');
    expect(aug24Matrix.find((r) => r.id === 'mx-us')?.signal).toBe('Selective Quality');

    // 3c. Inflationary Policy Watch with non-liquidating Gold (MOVE 145, InflPol 12, Gold +8%) -> Inflation Ballast
    const inflPolicyInputs = {
      ...oct22,
      move: 145,
      'gold-200d': 8.0,
    };
    const inflPolicyStress = computeSystemicStress(inflPolicyInputs);
    expect(inflPolicyStress.band).toBe('Policy Watch');
    const inflPolicyMatrix = computeDynamicRiskMatrix(
      inflPolicyStress,
      computeRoroAppetite(inflPolicyInputs),
      { inflationPolicyScore: 12, us10y3mChgBps: 85 }
    );
    expect(inflPolicyMatrix.find((r) => r.id === 'mx-gold')?.signal).toBe('Inflation Ballast');
    expect(inflPolicyMatrix.find((r) => r.id === 'mx-gov')?.signal).toBe('Short Dur. / Cash');

    // 4. Inflationary High-MOVE Systemic Crisis (MOVE 145, VIX 50, HY 900, InflPol 12) -> Short Dur. / Cash
    const stagflationCrisisInputs = {
      ...oct22,
      vix: 50,
      'us-hy-oas': 900,
      move: 145,
    };
    const stagflationStress = computeSystemicStress(stagflationCrisisInputs);
    expect(stagflationStress.band).toBe('Systemic Crisis');
    const stagflationMatrix = computeDynamicRiskMatrix(
      stagflationStress,
      oct22Roro,
      { inflationPolicyScore: 12, us10y3mChgBps: 85 }
    );
    expect(stagflationMatrix.find((r) => r.id === 'mx-gov')?.signal).toBe(
      'Short Dur. / Cash'
    );
    expect(stagflationMatrix.find((r) => r.id === 'mx-gov')?.crisisOverridden).toBe(true);

    // 5. Deflationary 10Y Bond Rally with High MOVE (us10y3mChgBps <= -20) must NOT trigger Short Dur. / Cash
    const bondRallyMatrix = computeDynamicRiskMatrix(
      computeSystemicStress({ move: 155, vix: 26, 'us-hy-oas': 480 }),
      computeRoroAppetite({}),
      { inflationPolicyScore: 65, us10y3mChgBps: -65 }
    );
    expect(bondRallyMatrix.find((r) => r.id === 'mx-gov')?.signal).not.toBe(
      'Short Dur. / Cash'
    );

    // 6. Regression: negative + Cheap never emits bond-specific 'Favor Belly / SG' on equity/credit sleeves,
    //    and restricts 'Favor Belly / SG' strictly to mx-gov (with MOVE in 98..124, not a vol shock)
    const cheapNegativeEquitiesMatrix = computeDynamicRiskMatrix(
      computeSystemicStress({ move: 105 }),
      computeRoroAppetite({ 'spx-200d': -6.0, 'apxj-200d': -6.0, 'sti-200d': -6.0 }),
      { usFwdPe: 15.0, asiaFwdPe: 11.2, sgStiPe: 10.2, us10yRealTips: 2.78 }
    );
    for (const eqId of ['mx-us', 'mx-asia'] as const) {
      const row = cheapNegativeEquitiesMatrix.find((r) => r.id === eqId)!;
      expect(row.trendScore).toBe('negative');
      expect(row.valuationBucket).toBe('Cheap');
      expect(row.signal).toBe('Value Watch / Wait');
      expect(row.signal).not.toBe('Favor Belly / SG');
    }
    const sgRowNegCheap = cheapNegativeEquitiesMatrix.find((r) => r.id === 'mx-sg')!;
    expect(sgRowNegCheap.trendScore).toBe('negative');
    expect(sgRowNegCheap.valuationBucket).toBe('Cheap');
    expect(sgRowNegCheap.signal).toBe('Value Div. Watch');

    const govNegCheap = cheapNegativeEquitiesMatrix.find((r) => r.id === 'mx-gov')!;
    expect(govNegCheap.trendScore).toBe('negative');
    expect(govNegCheap.valuationBucket).toBe('Cheap');
    expect(govNegCheap.signal).toBe('Favor Belly / SG');

    // Static fallback helper remains compatible
    const staticRows = computeRiskOnMatrix();
    expect(staticRows).toHaveLength(6);
    expect(staticRows.every((r) => r.assetClassLabel && r.rationale)).toBe(true);
  });

  it('validates exhaustive 5x3x3x3 asset-class taxonomy invariance across all stress regimes', () => {
    const assetClasses: Array<{ id: string; assetClass: MatrixAssetClass; isSafeHaven?: boolean }> = [
      { id: 'mx-us', assetClass: 'equity-growth' },
      { id: 'mx-sg', assetClass: 'equity-defensive' },
      { id: 'mx-hy', assetClass: 'credit-hy' },
      { id: 'mx-gov', assetClass: 'sovereign-rates' },
      { id: 'mx-gold', assetClass: 'safe-haven', isSafeHaven: true },
    ];
    const stressBands: StressBand[] = ['Low Stress', 'Policy Watch', 'Systemic Crisis'];
    const trends: Array<'positive' | 'mixed' | 'negative'> = ['positive', 'mixed', 'negative'];
    const valuationPercentiles = [20, 50, 80]; // Cheap, Fair, Rich

    let checkedCells = 0;
    for (const ac of assetClasses) {
      for (const stressBand of stressBands) {
        for (const trendScore of trends) {
          for (const valuationPercentile of valuationPercentiles) {
            const res = deriveMatrixSignal(
              {
                id: ac.id,
                sleeve: ac.id,
                assetClass: ac.assetClass,
                trendLabel: trendScore,
                trendScore,
                valuationLabel: `${valuationPercentile}th`,
                valuationPercentile,
                isSafeHaven: ac.isSafeHaven,
              },
              { stressBand }
            );
            checkedCells += 1;
            expect(res.signal.trim().length).toBeGreaterThan(0);
            expect(res.rationale.trim().length).toBeGreaterThan(10);
            expect(res.crisisOverridden).toBe(stressBand === 'Systemic Crisis');

            // Asset-class terminology isolation invariants
            if (ac.assetClass !== 'sovereign-rates' && ac.assetClass !== 'equity-defensive') {
              expect(res.signal).not.toMatch(/Belly|Dur\.|Duration|Flight-to-Quality|SGS/);
            }
            if (ac.assetClass !== 'credit-hy') {
              expect(res.signal).not.toMatch(/\bHY\b|\bIG\b|\bBB\b|Spread/);
            }
            if (ac.assetClass !== 'equity-defensive') {
              expect(res.signal).not.toMatch(/Div\.|Income/);
            }
            if (ac.assetClass === 'equity-growth' && stressBand === 'Policy Watch') {
              expect(res.signal).not.toBe('Overweight Beta');
              expect(res.signal).not.toBe('Constructive Risk-On');
            }
          }
        }
      }
    }
    expect(checkedCells).toBe(135);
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

  it('parses JSON and CSV Pillar 2 risk snapshots strictly, rejecting null/empty/booleans (P1-8)', () => {
    expect(parseStrictFiniteNumber(null)).toBeNull();
    expect(parseStrictFiniteNumber('')).toBeNull();
    expect(parseStrictFiniteNumber('   ')).toBeNull();
    expect(parseStrictFiniteNumber(false)).toBeNull();
    expect(parseStrictFiniteNumber(true)).toBeNull();
    expect(parseStrictFiniteNumber(Number.NaN)).toBeNull();
    expect(parseStrictFiniteNumber('0')).toBe(0);

    const jsonRes = parseImportedRiskPayload(
      JSON.stringify({
        indicators: {
          vix: 31.5,
          move: null,
          'us-hy-oas': '',
          'asia-hy-oas': '   ',
          'vix-term': false,
          'copper-3m': -9.5,
          unknown: 99,
        },
      })
    );
    expect(jsonRes.error).toBeNull();
    expect(jsonRes.matchedCount).toBe(2);
    expect(jsonRes.unknownKeys).toEqual(['unknown']);
    expect(jsonRes.values.vix).toBe(31.5);
    expect(jsonRes.values['copper-3m']).toBe(-9.5);
    expect(jsonRes.values.move).toBeUndefined();
    expect(jsonRes.values['us-hy-oas']).toBeUndefined();
    expect(jsonRes.values['asia-hy-oas']).toBeUndefined();
    expect(jsonRes.values['vix-term']).toBeUndefined();

    const csvRes = parseImportedRiskPayload(
      'id,value\nvix,250\nmove,\nusd-sgd-funding,false\naud-jpy-3m,-12.5'
    );
    expect(csvRes.error).toBeNull();
    expect(csvRes.matchedCount).toBe(2);
    expect(csvRes.values.vix).toBe(85); // clamped to max
    expect(csvRes.values['aud-jpy-3m']).toBe(-12.5);
    expect(csvRes.values.move).toBeUndefined();
    expect(csvRes.values['usd-sgd-funding']).toBeUndefined();

    const badRes = parseImportedRiskPayload('not valid');
    expect(badRes.error).not.toBeNull();
  });
});
