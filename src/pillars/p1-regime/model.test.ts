import { describe, expect, it } from 'vitest';
import { DEFAULT_REGIME_ZSCORES } from '../../data/baselineDec2026';
import {
  REGIME_HISTORICAL_ANCHORS,
  REGIME_INDICATORS,
} from '../../data/regimeIndicatorsDec2026';
import {
  BASELINE_GROWTH_SCORE,
  BASELINE_INFLATION_POLICY_SCORE,
  BASELINE_LIQUIDITY_SCORE,
  BASELINE_REGIME_OUTPUT,
  COMPOSITE_SIGMA_C,
  clampZ,
  classifyRegime,
  classifyRegimeFromZ,
  computeDiffusionScore,
  computeHistoricalAnchors,
  computeIndicatorZScore,
  computeRegimeFromIndicators,
  computeRegimeProbabilities,
  computeRegimeState,
  normalCdf,
  parseImportedIndicatorPayload,
  parseStrictFiniteNumber,
} from './model';

describe('Pillar 1 — Macro & Micro Regime Model (Level + Impulse Structural Engine)', () => {
  it('clamps Z-scores strictly within [-2.5, 2.5]', () => {
    expect(clampZ(5.2)).toBe(2.5);
    expect(clampZ(-4.8)).toBe(-2.5);
    expect(clampZ(0.41)).toBe(0.41);
  });

  it('computes accurate standard Normal CDF values', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 5);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 3);
  });

  it('keeps diffusion score strictly bounded within [0, 100]', () => {
    expect(computeDiffusionScore([{ z: 10, weight: 1 }])).toBeLessThanOrEqual(100);
    expect(computeDiffusionScore([{ z: 10, weight: 1 }])).toBeGreaterThanOrEqual(99);
    expect(computeDiffusionScore([{ z: -10, weight: 1 }])).toBeGreaterThanOrEqual(0);
    expect(computeDiffusionScore([{ z: -10, weight: 1 }])).toBeLessThanOrEqual(1);
    expect(computeDiffusionScore([{ z: 0, weight: 1 }])).toBe(50);
  });

  it('validates all 16 institutional indicators with weights summing to 1.0 per sub-score', () => {
    expect(REGIME_INDICATORS).toHaveLength(16);
    const groups = ['growth', 'inflationPolicy', 'microEarnings', 'liquidityRealRates'] as const;
    for (const id of groups) {
      const subset = REGIME_INDICATORS.filter((d) => d.subScoreId === id);
      expect(subset).toHaveLength(4);
      const sum = subset.reduce((acc, item) => acc + item.weight, 0);
      expect(sum).toBeCloseTo(1.0, 6);
    }

    // All Growth PMI indicators center on the literal 50.0 expansion threshold
    for (const id of ['global-pmi', 'us-pmi', 'sg-sipmm-pmi']) {
      expect(REGIME_INDICATORS.find((d) => d.id === id)?.mean10Y).toBe(50.0);
    }
    // P1-5: 75% Level / 25% Impulse inflation weighting with std10Y = 1.5 on impulse
    expect(REGIME_INDICATORS.find((d) => d.id === 'us-core-pce')?.weight).toBe(0.35);
    expect(REGIME_INDICATORS.find((d) => d.id === 'us-infl-impulse')?.weight).toBe(0.25);
    expect(REGIME_INDICATORS.find((d) => d.id === 'us-infl-impulse')?.std10Y).toBe(1.5);
    expect(REGIME_INDICATORS.find((d) => d.id === 'us-5y5y')?.weight).toBe(0.2);
    expect(REGIME_INDICATORS.find((d) => d.id === 'sg-core-cpi')?.weight).toBe(0.2);
    expect(REGIME_INDICATORS.find((d) => d.id === 'us-hy-oas')?.scale).toBe('log');
    expect(REGIME_INDICATORS.find((d) => d.id === 'sp500-op-margin')).toBeDefined();
    expect(REGIME_INDICATORS.find((d) => d.id === 'broad-usd')).toBeDefined();
    expect(REGIME_INDICATORS.every((d) => d.anchorBasis.length > 0)).toBe(true);
    expect(COMPOSITE_SIGMA_C).toEqual({
      growth: 0.88,
      inflationPolicy: 0.78,
      microEarnings: 0.78,
      liquidityRealRates: 0.72,
    });
  });

  it('applies linear and log-normal polarity-adjusted Z-scoring accurately (matching Pillar 2A)', () => {
    const bullish = computeIndicatorZScore(53.0, 50.0, 3.0, 1, 'linear');
    expect(bullish.rawZ).toBeCloseTo(1.0, 4);

    // Negative CPI YoY impulse (disinflation) yields positive policy comfort Z
    const disinflation = computeIndicatorZScore(-0.9, 0.0, 0.9, -1, 'linear');
    expect(disinflation.rawZ).toBeCloseTo(1.0, 4);

    // Log-normal standardization on US HY OAS: polarity * ln(x / median) / sigma
    const hyTight = computeIndicatorZScore(368, 420, 0.35, -1, 'log');
    const expectedTight = -1 * (Math.log(368 / 420) / 0.35);
    expect(hyTight.rawZ).toBeCloseTo(expectedTight, 4);

    const hyWide = computeIndicatorZScore(840, 420, 0.35, -1, 'log');
    const expectedWide = -1 * (Math.log(840 / 420) / 0.35);
    expect(hyWide.rawZ).toBeCloseTo(expectedWide, 4);
    expect(hyWide.rawZ).toBeLessThan(-1.9);
  });

  it('computes calibrated Late 2026 baseline sub-scores and exports matching baseline constants', () => {
    const out = computeRegimeFromIndicators();
    expect(out.macroGrowthScore).toBe(74);
    expect(out.inflationPolicyScore).toBe(29);
    expect(out.microEarningsScore).toBe(82);
    expect(out.liquidityRealRatesScore).toBe(21);
    expect(out.inflationPressureY).toBe(71);
    expect(out.activeRegime).toBe('Reflation / Late-Cycle');
    expect(out.isBorderline).toBe(false);
    expect(out.hasOverrides).toBe(false);
    expect(out.baselinePoint).toEqual({ x: 74, y: 71 });

    expect(BASELINE_GROWTH_SCORE).toBe(out.macroGrowthScore);
    expect(BASELINE_INFLATION_POLICY_SCORE).toBe(out.inflationPolicyScore);
    expect(BASELINE_LIQUIDITY_SCORE).toBe(out.liquidityRealRatesScore);
    expect(BASELINE_REGIME_OUTPUT.activeRegime).toBe('Reflation / Late-Cycle');
  });

  it('validates all 4 multi-cycle 2020-2022 historical anchors in their exact textbook quadrants and caches lazily', () => {
    const out1 = computeRegimeFromIndicators();
    const out2 = computeRegimeFromIndicators();
    expect(out1.historicalAnchors).toHaveLength(4);
    expect(REGIME_HISTORICAL_ANCHORS).toHaveLength(4);
    // Lazy cached default anchors return the identical array instance without recomputation
    expect(out1.historicalAnchors).toBe(out2.historicalAnchors);
    expect(computeHistoricalAnchors()).toBe(out1.historicalAnchors);

    const apr20 = out1.historicalAnchors.find((a) => a.id === 'apr-2020')!;
    expect(apr20.regime).toBe('Slowdown');
    expect(apr20.x).toBeLessThan(15);
    expect(apr20.y).toBeLessThan(15);

    const dec20 = out1.historicalAnchors.find((a) => a.id === 'dec-2020')!;
    expect(dec20.regime).toBe('Goldilocks');
    expect(dec20.x).toBeGreaterThan(80);
    expect(dec20.y).toBeLessThan(20);

    const dec21 = out1.historicalAnchors.find((a) => a.id === 'dec-2021')!;
    expect(dec21.regime).toBe('Reflation / Late-Cycle');
    expect(dec21.x).toBeGreaterThan(85);
    expect(dec21.y).toBeGreaterThan(85);

    const dec22 = out1.historicalAnchors.find((a) => a.id === 'dec-2022')!;
    expect(dec22.regime).toBe('Stagflation');
    expect(dec22.x).toBeLessThan(30);
    expect(dec22.y).toBeGreaterThan(85);
    // P1-5: Dec 2022 Stagflation (4.9% PCE / 5.1% SG CPI) MUST have strictly higher inflation pressure than Dec 2026
    expect(dec22.y).toBeGreaterThan(out1.inflationPressureY);
  });

  it('reproduces the 2023-2026 disinflation-to-reflation trajectory with 6M moderating growth velocity', () => {
    const out = computeRegimeFromIndicators();
    expect(out.trajectory).toHaveLength(5);
    expect(out.trajectory.map((pt) => pt.id)).toEqual([
      '3y',
      '2y',
      '1y',
      '6m',
      'today',
    ]);

    // Dec 2025 equilibrium cools inflation pressure to 50 before 2026 reflation re-accelerates
    expect(out.trajectory[2].y).toBeLessThanOrEqual(50);
    expect(out.trajectory[3].regime).toBe('Reflation / Late-Cycle');
    expect(out.trajectory[4].regime).toBe('Reflation / Late-Cycle');
    expect(out.trajectory[4].y).toBeGreaterThan(out.trajectory[2].y);
    expect(out.velocity6M.dx).toBeLessThan(0);
    expect(out.velocity6M.dy).toBeGreaterThanOrEqual(0);
    expect(out.velocity6M.summary).toContain('Growth momentum moderating');
  });

  it('produces soft regime probabilities that always sum strictly to 100%', () => {
    const base = computeRegimeFromIndicators();
    const p = base.regimeProbabilities;
    expect(p.reflation + p.goldilocks + p.stagflation + p.slowdown).toBe(100);
    expect(p.reflation).toBeGreaterThan(p.goldilocks);
    expect(p.reflation).toBeGreaterThan(p.stagflation);

    const neutral = computeRegimeProbabilities(0, 0);
    expect(
      neutral.reflation + neutral.goldilocks + neutral.stagflation + neutral.slowdown
    ).toBe(100);
    expect(neutral.goldilocks).toBe(25);
  });

  it('reacts deterministically to What-If indicator shocks while keeping Dec 16 baseline ghost intact', () => {
    // Disinflation shock: CPI impulse turns negative (-0.8 pp), Core PCE cools to 2.2%, SG CPI to 1.1%
    const disinflation = computeRegimeFromIndicators({
      'us-core-pce': 2.2,
      'us-infl-impulse': -0.8,
      'sg-core-cpi': 1.1,
    });
    expect(disinflation.hasOverrides).toBe(true);
    expect(disinflation.overrideCount).toBe(3);
    expect(disinflation.inflationPolicyScore).toBeGreaterThan(50);
    expect(disinflation.inflationPressureY).toBeLessThan(50);
    expect(disinflation.activeRegime).toBe('Goldilocks');
    expect(disinflation.baselinePoint).toEqual({ x: 74, y: 71 });

    // Growth recession shock pushes Late 2026 over the Stagflation border
    const stagflation = computeRegimeFromIndicators({
      'global-pmi': 47.0,
      'us-pmi': 46.5,
      'sg-sipmm-pmi': 48.0,
    });
    expect(stagflation.macroGrowthScore).toBeLessThan(40);
    expect(stagflation.activeRegime).toBe('Stagflation');
  });

  it('parses both JSON (flat and nested) and CSV indicator import payloads with new IDs', () => {
    const flatJson = parseImportedIndicatorPayload(
      '{"global-pmi": 51.4, "us-infl-impulse": -0.7, "broad-usd": 118.0}'
    );
    expect(flatJson.error).toBeNull();
    expect(flatJson.matchedCount).toBe(3);
    expect(flatJson.values).toEqual({
      'global-pmi': 51.4,
      'us-infl-impulse': -0.7,
      'broad-usd': 118.0,
    });

    const nestedJson = parseImportedIndicatorPayload(
      JSON.stringify({ asOf: '2026-12-09', indicators: { 'sg-sora': 1.85 } })
    );
    expect(nestedJson.error).toBeNull();
    expect(nestedJson.values['sg-sora']).toBe(1.85);

    const csv = parseImportedIndicatorPayload(
      'id,value\nglobal-pmi,49.5\nus-infl-impulse,-1.2\nunknown-id,10'
    );
    expect(csv.error).toBeNull();
    expect(csv.matchedCount).toBe(2);
    expect(csv.unknownKeys).toEqual(['unknown-id']);
    expect(csv.values).toEqual({ 'global-pmi': 49.5, 'us-infl-impulse': -1.2 });

    const invalid = parseImportedIndicatorPayload('{bad json');
    expect(invalid.error).toBeTruthy();
  });

  it('P0-6: guards liquidity against the deflationary Real Yield & SORA polarity trap during crashes', () => {
    const benign = computeRegimeFromIndicators();

    // 2008 GFC deflationary crash (Real -0.5%, USD 130, HY 950, SORA 0.4%)
    const gfc950 = computeRegimeFromIndicators({
      'us-10y-real': -0.5,
      'broad-usd': 130,
      'us-hy-oas': 950,
      'sg-sora': 0.4,
    });
    expect(gfc950.liquidityRealRatesScore).toBeLessThan(25);
    expect(gfc950.liquidityRealRatesScore).toBeLessThan(benign.liquidityRealRatesScore);

    const gfcLiqSub = gfc950.subScores.find((s) => s.id === 'liquidityRealRates')!;
    const realInd = gfcLiqSub.indicators.find((i) => i.def.id === 'us-10y-real')!;
    const soraInd = gfcLiqSub.indicators.find((i) => i.def.id === 'sg-sora')!;
    // Deflationary negative real yield receives a mild penalty (< 0) and SORA credit is capped at 0
    expect(realInd.clampedZ).toBeLessThan(0);
    expect(soraInd.clampedZ).toBeLessThanOrEqual(0);

    // Extreme GFC (HY 1650, USD 140, Real -0.5%, SORA 0.25%)
    const gfc1650 = computeRegimeFromIndicators({
      'us-10y-real': -0.5,
      'broad-usd': 140,
      'us-hy-oas': 1650,
      'sg-sora': 0.25,
    });
    expect(gfc1650.liquidityRealRatesScore).toBeLessThan(25);
    expect(gfc1650.liquidityRealRatesScore).toBeLessThan(benign.liquidityRealRatesScore);

    // Growth-collapse trigger (macroGrowthScore < 40 even when HY OAS <= 550)
    const growthPanic = computeRegimeFromIndicators({
      'global-pmi': 45.0,
      'us-pmi': 44.5,
      'us-cfnai': -1.0,
      'sg-sipmm-pmi': 47.0,
      'us-10y-real': -0.5,
      'sg-sora': 0.4,
      'us-hy-oas': 480,
    });
    expect(growthPanic.macroGrowthScore).toBeLessThan(40);
    const gpLiqSub = growthPanic.subScores.find((s) => s.id === 'liquidityRealRates')!;
    expect(gpLiqSub.indicators.find((i) => i.def.id === 'us-10y-real')!.clampedZ).toBeLessThan(0);
    expect(gpLiqSub.indicators.find((i) => i.def.id === 'sg-sora')!.clampedZ).toBeLessThanOrEqual(0);
  });

  it('P1-5: caps positive disinflation impulse credit when Core PCE > 3.5% (mid-2023 never Goldilocks)', () => {
    const mid2023 = computeRegimeFromIndicators({
      'us-core-pce': 4.7,
      'sg-core-cpi': 4.5,
      'us-infl-impulse': -4.0,
      'us-5y5y': 2.25,
    });
    expect(mid2023.activeRegime).not.toBe('Goldilocks');
    expect(mid2023.activeRegime).toBe('Reflation / Late-Cycle');
    expect(mid2023.inflationPressureY).toBeGreaterThan(80);

    const inflSub = mid2023.subScores.find((s) => s.id === 'inflationPolicy')!;
    const impulseInd = inflSub.indicators.find((i) => i.def.id === 'us-infl-impulse')!;
    expect(impulseInd.rawZ).toBeGreaterThan(2.0);
    expect(impulseInd.clampedZ).toBe(0);
    expect(impulseInd.guardReason).toBeTruthy();
  });

  it('P1-6: classifies from continuous Z so label never contradicts regimeProbabilities and flags 50 ± 3 borderline', () => {
    // Rounding boundary: growthZ = -0.010 rounds to growthX = 50, but continuous Z < 0 => Stagflation
    expect(Math.round(100 * normalCdf(-0.01))).toBe(50);
    const cls = classifyRegimeFromZ(-0.01, -0.8);
    const probs = computeRegimeProbabilities(-0.01, -0.8);
    expect(cls.label).toBe('Stagflation');
    expect(probs.stagflation).toBeGreaterThan(probs.reflation);

    // Via computeRegimeState on the exact rounding boundary
    const boundaryState = computeRegimeState({
      growth: -0.01,
      inflationPolicy: -0.8,
      microEarnings: 0,
      liquidityRealRates: 0,
    });
    expect(boundaryState.macroGrowthScore).toBe(50);
    expect(boundaryState.activeRegime).toBe('Stagflation');
    expect(boundaryState.regimeProbabilities.stagflation).toBeGreaterThan(
      boundaryState.regimeProbabilities.reflation
    );
    expect(boundaryState.isBorderline).toBe(true);

    // Opposite boundary: inflationPolicyZ = +0.010 rounds to Y = 50, but continuous Z > 0 => Goldilocks
    const goldiBoundary = computeRegimeState({
      growth: 0.6,
      inflationPolicy: 0.01,
      microEarnings: 0,
      liquidityRealRates: 0,
    });
    expect(goldiBoundary.inflationPressureY).toBe(50);
    expect(goldiBoundary.activeRegime).toBe('Goldilocks');
    expect(goldiBoundary.regimeProbabilities.goldilocks).toBeGreaterThan(
      goldiBoundary.regimeProbabilities.reflation
    );
    expect(goldiBoundary.isBorderline).toBe(true);

    // Clearly interior point is NOT borderline
    const interior = computeRegimeState({
      growth: 0.9,
      inflationPolicy: -0.9,
      microEarnings: 0,
      liquidityRealRates: 0,
    });
    expect(interior.isBorderline).toBe(false);
  });

  it('P1-8 & P1-9: rejects null/empty/whitespace/boolean/non-finite imports and guards probability/CDF math', () => {
    expect(parseStrictFiniteNumber(null)).toBeNull();
    expect(parseStrictFiniteNumber(undefined)).toBeNull();
    expect(parseStrictFiniteNumber('')).toBeNull();
    expect(parseStrictFiniteNumber('   ')).toBeNull();
    expect(parseStrictFiniteNumber(false)).toBeNull();
    expect(parseStrictFiniteNumber(true)).toBeNull();
    expect(parseStrictFiniteNumber(Number.NaN)).toBeNull();
    expect(parseStrictFiniteNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parseStrictFiniteNumber(0)).toBe(0);
    expect(parseStrictFiniteNumber(' 51.2 ')).toBe(51.2);

    // JSON payload with null, "", whitespace, booleans, and one valid field: must NOT coerce bad fields to 0
    const mixedJson = parseImportedIndicatorPayload(
      JSON.stringify({
        'us-pmi': null,
        'global-pmi': '',
        'us-cfnai': '   ',
        'sg-sora': false,
        'broad-usd': true,
        'us-core-pce': 2.5,
      })
    );
    expect(mixedJson.error).toBeNull();
    expect(mixedJson.matchedCount).toBe(1);
    expect(mixedJson.values).toEqual({ 'us-core-pce': 2.5 });

    // CSV payload with blank/whitespace/boolean/NaN cells
    const mixedCsv = parseImportedIndicatorPayload(
      'id,value\nus-pmi,\nglobal-pmi,   \nsg-sora,false\nbroad-usd,NaN\nus-core-pce,2.4'
    );
    expect(mixedCsv.error).toBeNull();
    expect(mixedCsv.matchedCount).toBe(1);
    expect(mixedCsv.values).toEqual({ 'us-core-pce': 2.4 });

    // All-bad payload produces error instead of injecting 0s
    const allBadJson = parseImportedIndicatorPayload('{"us-pmi": null, "sg-sora": ""}');
    expect(allBadJson.error).toBeTruthy();
    expect(allBadJson.matchedCount).toBe(0);

    // Guard computeRegimeProbabilities against tau <= 0 and non-finite inputs
    for (const [gZ, iZ, tau] of [
      [0.5, -0.5, 0],
      [0.5, -0.5, -1],
      [0.5, -0.5, Number.NaN],
      [Number.NaN, Number.POSITIVE_INFINITY, 0.55],
    ] as const) {
      const p = computeRegimeProbabilities(gZ, iZ, tau);
      expect(Number.isFinite(p.goldilocks)).toBe(true);
      expect(Number.isFinite(p.reflation)).toBe(true);
      expect(Number.isFinite(p.stagflation)).toBe(true);
      expect(Number.isFinite(p.slowdown)).toBe(true);
      expect(p.goldilocks + p.reflation + p.stagflation + p.slowdown).toBe(100);
    }

    // normalCdf guards non-finite inputs
    expect(normalCdf(Number.NaN)).toBe(0.5);
    expect(normalCdf(Number.POSITIVE_INFINITY)).toBe(1);
    expect(normalCdf(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it('preserves legacy computeRegimeState compatibility and classifies all 4 quadrants', () => {
    const out = computeRegimeState(DEFAULT_REGIME_ZSCORES);
    expect(out.macroGrowthScore).toBe(66);
    expect(out.inflationPolicyScore).toBe(38);
    expect(out.activeRegime).toBe('Reflation / Late-Cycle');

    expect(classifyRegime(65, 35).label).toBe('Goldilocks');
    expect(classifyRegime(65, 65).label).toBe('Reflation / Late-Cycle');
    expect(classifyRegime(35, 65).label).toBe('Stagflation');
    expect(classifyRegime(35, 35).label).toBe('Slowdown');
  });
});
