import { describe, expect, it } from 'vitest';
import {
  BASELINE_ANCHORS,
  BASELINE_ASSETS,
  DEFAULT_FX,
  DEFAULT_SCENARIO_PROBS,
  STANCE_LABELS,
  type FxParameters,
  type ScenarioProbabilities,
} from '../data/baselineDec2026';
import { HOUSE_VIEW_INDICATORS } from '../data/houseViewIndicatorsDec2026';
import { STRESS_INDICATORS } from '../data/riskGaugeIndicatorsDec2026';
import { computeIndicatorZScore } from '../pillars/p1-regime/model';
import {
  computeDynamicRiskMatrix,
  computeRiskIndicatorZ,
  computeRoroAppetite,
  computeSystemicStress,
} from '../pillars/p2-risk-gauge/model';
import {
  computeAssetFactorBreakdowns,
  computeHouseViewIndicatorZ,
  computeHouseViewRows,
  type AssetOverride,
  type HouseViewComputedRow,
} from '../pillars/p3-house-view/model';
import {
  computeAssetHedgedYield,
  computeExactCipHedgeReturnPct,
  computeFxHedgeState,
  resolveEffectiveAssetLocalYield,
} from '../pillars/p4-fx-hedge/model';
import {
  computeExpectedReturn,
  computeScenarioMetrics,
  rebalanceScenarioProbabilities,
  type ScenarioKey,
} from '../pillars/p5-scenarios/model';
import { deriveCioModels, useCioStore } from '../store/cioStore';

function buildDefaultAssetOverrides(): Record<string, AssetOverride> {
  const map: Record<string, AssetOverride> = {};
  for (const a of BASELINE_ASSETS) {
    map[a.id] = {
      tacticalOverride: null,
      strategic: a.defaultStrategic,
      driver: a.defaultDriver,
      mom: a.defaultMom,
    };
  }
  return map;
}

function buildFlatOisOverrides(params: {
  sofr: number;
  sora: number;
  rba: number;
  usdBasis: number;
  audBasis?: number;
}): Record<string, number> {
  const audBasis = params.audBasis ?? -8;
  const tenors = ['1m', '3m', '6m', '1y'] as const;
  const out: Record<string, number> = {};
  for (const t of tenors) {
    out[`sofr-${t}`] = params.sofr;
    out[`sora-${t}`] = params.sora;
    out[`rba-${t}`] = params.rba;
    out[`usd-basis-${t}`] = params.usdBasis;
    out[`aud-basis-${t}`] = audBasis;
  }
  return out;
}

function getRow(rows: HouseViewComputedRow[], id: string): HouseViewComputedRow {
  const found = rows.find((r) => r.asset.id === id);
  if (!found) throw new Error(`Asset row not found: ${id}`);
  return found;
}

function formatRowLine(r: HouseViewComputedRow): string {
  const hy = r.hedgedYield
    ? `${r.hedgedYield.hedgedYieldPct.toFixed(2)}% (${r.hedgedYield.pickupVsSg10yBps >= 0 ? '+' : ''}${r.hedgedYield.pickupVsSg10yBps}bps)`
    : 'n/a';
  return `${r.asset.id.padEnd(8)} | stance=${r.modelStance} (${STANCE_LABELS[r.modelStance].padEnd(9)}) | comp=${r.compositeScore.toFixed(3).padStart(6)} | M=${r.factors.macro.toFixed(2).padStart(5)} F=${r.factors.fundamentals.toFixed(2).padStart(5)} V=${r.factors.valuation.toFixed(2).padStart(5)} T=${r.factors.momentum.toFixed(2).padStart(5)} | hedged=${hy}`;
}

function logDiagnostics(
  header: string,
  rows: HouseViewComputedRow[],
  meta?: Record<string, unknown>
): void {
  const lines: string[] = [`\n=== ${header} ===`];
  if (meta) {
    lines.push(`META: ${JSON.stringify(meta)}`);
  }
  for (const r of rows) {
    lines.push(formatRowLine(r));
  }
  console.log(lines.join('\n'));
}

function findNonFinitePaths(
  value: unknown,
  path = 'root',
  seen = new Set<unknown>()
): string[] {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? [] : [`${path}=${String(value)}`];
  }
  if (value === null || typeof value !== 'object') {
    return [];
  }
  if (seen.has(value)) return [];
  seen.add(value);

  const bad: string[] = [];
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      bad.push(...findNonFinitePaths(value[i], `${path}[${i}]`, seen));
    }
  } else {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      bad.push(...findNonFinitePaths(v, `${path}.${k}`, seen));
    }
  }
  return bad;
}

// ============================================================================
// SCENARIO 1 — 2008 GFC Peak (Nov 2008 — Deflationary Crash)
// ============================================================================
describe('Scenario 1 — 2008 GFC Peak (Nov 2008 — Deflationary Crash)', () => {
  const gfcRegimeOverrides: Record<string, number> = {
    'global-pmi': 36.4,
    'us-pmi': 36.0,
    'us-cfnai': -2.5,
    'sg-sipmm-pmi': 44.0,
    'us-core-pce': 1.1,
    'us-infl-impulse': -3.2,
    'us-5y5y': 1.5,
    'sg-core-cpi': 0.8,
    'sp500-ntm-eps': -15.0,
    'sp500-eps-rev': -18.0,
    'sp500-op-margin': 7.5,
    'apxj-eps-rev': -22.0,
    'us-10y-real': 1.2,
    'broad-usd': 130.0,
    'us-hy-oas': 1650,
    'sg-sora': 0.4,
  };

  const gfcRiskOverrides: Record<string, number> = {
    vix: 68,
    'vix-term': 1.25,
    move: 210,
    'us-hy-oas': 1650,
    'asia-hy-oas': 1400,
    'usd-sgd-funding': 250,
    'spx-200d': -25.0,
    'cyclical-def': -18.0,
    'apxj-200d': -25.0,
    'sti-200d': -20.0,
    'hy-oas-3m': 350,
    'copper-3m': -30.0,
    'aud-jpy-3m': -18.0,
    'dxy-3m': 12.0,
    'gold-200d': -8.0,
  };

  const gfcHouseViewOverrides: Record<string, number> = {
    'us-ntm-eps': -15.0,
    'us-eps-rev': -18.0,
    'us-fwd-pe': 11.5,
    'us-spx-200d': -25.0,
    'asia-ntm-eps': -15.0,
    'asia-eps-rev': -22.0,
    'asia-fwd-pe': 9.0,
    'asia-apxj-200d': -25.0,
    'cn-eps-rev': -20.0,
    'cn-fwd-pe': 8.5,
    'cn-csi-200d': -28.0,
    'sg-sti-div-yield': 6.2,
    'sg-sti-pe': 8.5,
    'sg-sti-200d': -20.0,
    'us10y-yield': 2.95,
    'us10y-real-tips': 1.2,
    'us10y-3m-chg': -90,
    'sg10y-yield': 2.15,
    'sg10y-3m-chg': -75,
    'au10y-yield': 4.5,
    'au10y-real-yield': 1.5,
    'au10y-3m-chg': -120,
    'ig-yield': 8.2,
    'ig-oas': 320,
    'ig-oas-3m': 120,
    'hy-yield': 14.0,
    'hy-oas': 1650,
    'hy-oas-3m': 350,
    'pc-spread-sofr': 800,
    'pc-icr': 1.15,
    'pc-loan-200d': -20.0,
  };

  const gfcOisOverrides = buildFlatOisOverrides({
    sofr: 0.5,
    sora: 0.4,
    rba: 4.25,
    usdBasis: -60,
    audBasis: -45,
  });

  const derived = deriveCioModels({
    regimeIndicatorOverrides: gfcRegimeOverrides,
    riskIndicatorOverrides: gfcRiskOverrides,
    houseViewIndicatorOverrides: gfcHouseViewOverrides,
    fx: { sofr: 0.5, sora: 0.4, rba: 4.25, basisBps: -60, sneerBandPct: -1.2 },
    oisCurveOverrides: gfcOisOverrides,
    activeTenor: '1Y',
    scenarios: { base: 10, upside: 0, downside: 90 },
    assetOverrides: buildDefaultAssetOverrides(),
  });

  const directRows = computeHouseViewRows({
    assets: BASELINE_ASSETS,
    overrides: buildDefaultAssetOverrides(),
    macroGrowthScore: 12,
    inflationPolicyScore: 85,
    liquidityRealRatesScore: 15,
    crisisScore: derived.crisis.score,
    roroScore: derived.roro.score,
    sgCoreCpiPct: 0.8,
    fxState: derived.fxState,
    scenarioMetrics: derived.scenarioMetrics,
    houseViewIndicatorOverrides: gfcHouseViewOverrides,
  });

  const pureMacroRows = computeHouseViewRows({
    assets: BASELINE_ASSETS,
    overrides: buildDefaultAssetOverrides(),
    macroGrowthScore: 12,
    inflationPolicyScore: 85,
    liquidityRealRatesScore: 15,
    crisisScore: derived.crisis.score,
    roroScore: derived.roro.score,
    sgCoreCpiPct: 0.8,
    fxState: derived.fxState,
    scenarioMetrics: derived.scenarioMetrics,
    houseViewIndicatorOverrides: {},
  });

  it('1A. Bottom-up Nov 2008 actuals: Regime = Slowdown, Crisis Score > 75 (Systemic Crisis), RORO = Deep Risk-Off', () => {
    logDiagnostics('SCENARIO 1A — 2008 GFC BOTTOM-UP (deriveCioModels)', derived.houseViewRows, {
      regime: derived.regime.activeRegime,
      growth: derived.regime.macroGrowthScore,
      inflationPolicy: derived.regime.inflationPolicyScore,
      inflationPressureY: derived.regime.inflationPressureY,
      earnings: derived.regime.microEarningsScore,
      liquidity: derived.regime.liquidityRealRatesScore,
      crisisScore: derived.crisis.score,
      crisisBase: derived.crisis.baseScore,
      contagionBonus: derived.crisis.contagionBonus,
      breached: derived.crisis.breachedCount,
      crisisBand: derived.crisis.band,
      roroScore: derived.roro.score,
      roroRegime: derived.roro.regimeLabel,
      usdHedgePct: Number(derived.fxState.usdSgd.exactReturnPct.toFixed(3)),
      audHedgePct: Number(derived.fxState.audSgd.exactReturnPct.toFixed(3)),
    });

    expect(derived.regime.activeRegime).toBe('Slowdown');
    expect(derived.crisis.score).toBeGreaterThan(75);
    expect(derived.crisis.band).toBe('Systemic Crisis');
    expect(derived.roro.regimeLabel).toBe('Deep Risk-Off');
  });

  it('1B-i. Bottom-up Nov 2008: Core Equities (eq-us, eq-asia, eq-china) MUST be UW/Strong UW (<= 1)', () => {
    expect(getRow(derived.houseViewRows, 'eq-us').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(derived.houseViewRows, 'eq-asia').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(derived.houseViewRows, 'eq-china').modelStance).toBeLessThanOrEqual(1);
  });

  it('1B-ii. Bottom-up Nov 2008: Singapore Equities (eq-sg) MUST be UW/Strong UW (<= 1) — exposes dividend-trap F=+2 & V=+2 bug', () => {
    const eqSg = getRow(derived.houseViewRows, 'eq-sg');
    expect(
      eqSg.modelStance,
      `eq-sg comp=${eqSg.compositeScore} (M=${eqSg.factors.macro}, F=${eqSg.factors.fundamentals}, V=${eqSg.factors.valuation}, T=${eqSg.factors.momentum})`
    ).toBeLessThanOrEqual(1);
  });

  it('1B-iii. Bottom-up Nov 2008: HY Credit (cr-hy) MUST be UW/Strong UW (<= 1) — exposes distressed-yield F=+2 & OAS V=+2 bug', () => {
    const crHy = getRow(derived.houseViewRows, 'cr-hy');
    expect(
      crHy.modelStance,
      `cr-hy comp=${crHy.compositeScore} (M=${crHy.factors.macro}, F=${crHy.factors.fundamentals}, V=${crHy.factors.valuation}, T=${crHy.factors.momentum})`
    ).toBeLessThanOrEqual(1);
  });

  it('1B-iv. Bottom-up Nov 2008: US & SG Long Gov Rates (fi-us, fi-sg) MUST be OW/Strong OW (>= 3)', () => {
    expect(getRow(derived.houseViewRows, 'fi-us').modelStance).toBeGreaterThanOrEqual(3);
    expect(getRow(derived.houseViewRows, 'fi-sg').modelStance).toBeGreaterThanOrEqual(3);
  });

  it('1B-v. Bottom-up Nov 2008: AU Long Gov Rates (fi-au) OW check (exposed to -4.13% AUD/SGD hedge drag at RBA 4.25% vs SORA 0.40%)', () => {
    const fiAu = getRow(derived.houseViewRows, 'fi-au');
    expect(
      fiAu.modelStance,
      `fi-au comp=${fiAu.compositeScore} (M=${fiAu.factors.macro}, F=${fiAu.factors.fundamentals}, V=${fiAu.factors.valuation}, T=${fiAu.factors.momentum})`
    ).toBeGreaterThanOrEqual(3);
  });

  it('1C-i. Direct SKILL.md sub-scores (Growth=12, Infl=85, Earn=10, Liq=15) + Nov 2008 P3 indicators: Core Equities & US/SG Govies', () => {
    logDiagnostics(
      'SCENARIO 1C — 2008 GFC DIRECT SUB-SCORES (w/ Nov 2008 P3 indicators)',
      directRows,
      { passedInputs: { growth: 12, inflationPolicy: 85, earnings: 10, liquidity: 15, crisis: derived.crisis.score, roro: derived.roro.score } }
    );
    expect(getRow(directRows, 'eq-us').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(directRows, 'eq-asia').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(directRows, 'eq-china').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(directRows, 'fi-us').modelStance).toBeGreaterThanOrEqual(3);
    expect(getRow(directRows, 'fi-sg').modelStance).toBeGreaterThanOrEqual(3);
  });

  it('1C-ii. Direct SKILL.md sub-scores + Nov 2008 P3 indicators: cr-hy & eq-sg MUST be UW (<= 1)', () => {
    const crHy = getRow(directRows, 'cr-hy');
    const eqSg = getRow(directRows, 'eq-sg');
    expect(crHy.modelStance, `direct cr-hy comp=${crHy.compositeScore}`).toBeLessThanOrEqual(1);
    expect(eqSg.modelStance, `direct eq-sg comp=${eqSg.compositeScore}`).toBeLessThanOrEqual(1);
  });

  it('1D. Direct SKILL.md sub-scores (Growth=12, Infl=85, Liq=15) with DEFAULT P3 indicators (pure P1/P2 transmission)', () => {
    logDiagnostics(
      'SCENARIO 1D — 2008 GFC PURE P1/P2 TRANSMISSION (Default P3 indicators)',
      pureMacroRows,
      { passedInputs: { growth: 12, inflationPolicy: 85, liquidity: 15, crisis: derived.crisis.score, roro: derived.roro.score } }
    );
    expect(getRow(pureMacroRows, 'eq-us').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(pureMacroRows, 'eq-asia').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(pureMacroRows, 'eq-china').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(pureMacroRows, 'eq-sg').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(pureMacroRows, 'cr-hy').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(pureMacroRows, 'fi-us').modelStance).toBeGreaterThanOrEqual(3);
    expect(getRow(pureMacroRows, 'fi-sg').modelStance).toBeGreaterThanOrEqual(3);
  });
});

// ============================================================================
// SCENARIO 2 — 2022 Inflation & Duration Shock (Sep 2022 — Stagflation)
// ============================================================================
describe('Scenario 2 — 2022 Inflation & Duration Shock (Sep 2022 — Stagflation)', () => {
  const sep2022RegimeOverrides: Record<string, number> = {
    'global-pmi': 49.0,
    'us-pmi': 50.9,
    'us-cfnai': -0.2,
    'sg-sipmm-pmi': 49.9,
    'us-core-pce': 5.2,
    'us-infl-impulse': 2.8,
    'us-5y5y': 2.35,
    'sg-core-cpi': 5.3,
    'sp500-ntm-eps': 7.2,
    'sp500-eps-rev': -4.5,
    'sp500-op-margin': 11.8,
    'apxj-eps-rev': -9.0,
    'us-10y-real': 1.6,
    'broad-usd': 127.5,
    'us-hy-oas': 530,
    'sg-sora': 2.1,
  };

  const sep2022RiskOverrides: Record<string, number> = {
    vix: 31,
    'vix-term': 1.01,
    move: 145,
    'us-hy-oas': 530,
    'asia-hy-oas': 690,
    'usd-sgd-funding': 32,
    'spx-200d': -12.0,
    'cyclical-def': -6.5,
    'apxj-200d': -16.0,
    'sti-200d': -4.5,
    'hy-oas-3m': 85,
    'copper-3m': -9.0,
    'aud-jpy-3m': -2.5,
    'dxy-3m': 7.5,
    'gold-200d': -8.0,
  };

  const sep2022HouseViewOverrides: Record<string, number> = {
    'us-ntm-eps': 7.2,
    'us-eps-rev': -4.5,
    'us-fwd-pe': 15.8,
    'us-spx-200d': -12.0,
    'asia-ntm-eps': 4.0,
    'asia-eps-rev': -9.0,
    'asia-fwd-pe': 11.2,
    'asia-apxj-200d': -16.0,
    'cn-eps-rev': -12.0,
    'cn-fwd-pe': 9.5,
    'cn-csi-200d': -18.0,
    'sg-sti-div-yield': 4.3,
    'sg-sti-pe': 11.5,
    'sg-sti-200d': -4.5,
    'us10y-yield': 3.83,
    'us10y-real-tips': 1.6,
    'us10y-3m-chg': 85,
    'sg10y-yield': 3.45,
    'sg10y-3m-chg': 55,
    'au10y-yield': 3.9,
    'au10y-real-yield': 0.6,
    'au10y-3m-chg': 65,
    'ig-yield': 5.65,
    'ig-oas': 155,
    'ig-oas-3m': 20,
    'hy-yield': 9.2,
    'hy-oas': 530,
    'hy-oas-3m': 85,
    'pc-spread-sofr': 575,
    'pc-icr': 2.1,
    'pc-loan-200d': -5.0,
  };

  const sep2022OisOverrides = buildFlatOisOverrides({
    sofr: 3.05,
    sora: 2.1,
    rba: 2.35,
    usdBasis: -15,
    audBasis: -10,
  });

  const derived = deriveCioModels({
    regimeIndicatorOverrides: sep2022RegimeOverrides,
    riskIndicatorOverrides: sep2022RiskOverrides,
    houseViewIndicatorOverrides: sep2022HouseViewOverrides,
    fx: { sofr: 3.05, sora: 2.1, rba: 2.35, basisBps: -15, sneerBandPct: 1.5 },
    oisCurveOverrides: sep2022OisOverrides,
    activeTenor: '1Y',
    scenarios: { base: 20, upside: 5, downside: 75 },
    assetOverrides: buildDefaultAssetOverrides(),
  });

  const directRows = computeHouseViewRows({
    assets: BASELINE_ASSETS,
    overrides: buildDefaultAssetOverrides(),
    macroGrowthScore: 38,
    inflationPolicyScore: 12,
    liquidityRealRatesScore: 22,
    crisisScore: derived.crisis.score,
    roroScore: derived.roro.score,
    sgCoreCpiPct: 5.3,
    fxState: derived.fxState,
    scenarioMetrics: derived.scenarioMetrics,
    houseViewIndicatorOverrides: sep2022HouseViewOverrides,
  });

  const pureMacroRows = computeHouseViewRows({
    assets: BASELINE_ASSETS,
    overrides: buildDefaultAssetOverrides(),
    macroGrowthScore: 38,
    inflationPolicyScore: 12,
    liquidityRealRatesScore: 22,
    crisisScore: derived.crisis.score,
    roroScore: derived.roro.score,
    sgCoreCpiPct: 5.3,
    fxState: derived.fxState,
    scenarioMetrics: derived.scenarioMetrics,
    houseViewIndicatorOverrides: {},
  });

  it('2A. Bottom-up Sep 2022 actuals: Regime = Stagflation and Crisis Score > 45 (Policy Watch+)', () => {
    const govMatrixRow = derived.riskMatrix.find((r) => r.id === 'mx-gov');
    logDiagnostics('SCENARIO 2A — 2022 STAGFLATION BOTTOM-UP (deriveCioModels)', derived.houseViewRows, {
      regime: derived.regime.activeRegime,
      growth: derived.regime.macroGrowthScore,
      inflationPolicy: derived.regime.inflationPolicyScore,
      inflationPressureY: derived.regime.inflationPressureY,
      earnings: derived.regime.microEarningsScore,
      liquidity: derived.regime.liquidityRealRatesScore,
      crisisScore: derived.crisis.score,
      crisisBand: derived.crisis.band,
      breached: derived.crisis.breachedCount,
      roroScore: derived.roro.score,
      roroRegime: derived.roro.regimeLabel,
      matrixLongGovSignal: govMatrixRow?.signal,
      matrixLongGovTone: govMatrixRow?.signalTone,
      matrixLongGovTrend: govMatrixRow?.trendLabel,
    });

    expect(derived.regime.activeRegime).toBe('Stagflation');
    expect(derived.crisis.score).toBeGreaterThan(45);
    expect(['Policy Watch', 'Systemic Crisis']).toContain(derived.crisis.band);
  });

  it('2B. Pillar 2C RiskOnMatrix Long Govies under MOVE=145 MUST NOT claim Flight-to-Quality hedge (both Policy Watch & Systemic Crisis)', () => {
    const govRow = derived.riskMatrix.find((r) => r.id === 'mx-gov');
    expect(govRow).toBeDefined();
    expect(govRow!.signal).not.toMatch(/Flight-to-Quality/i);
    expect(govRow!.signal).toBe('Short Dur. / Cash');

    const crisisWithHighMove = computeSystemicStress({
      ...sep2022RiskOverrides,
      vix: 50,
      'us-hy-oas': 900,
      move: 145,
    });
    const roro = computeRoroAppetite(sep2022RiskOverrides);
    const matrixInCrisis = computeDynamicRiskMatrix(crisisWithHighMove, roro, {
      us10yRealTips: 1.6,
    });
    const govRowInCrisis = matrixInCrisis.find((r) => r.id === 'mx-gov');
    console.log(
      `[2B] High-MOVE Crisis Matrix Check: stress=${crisisWithHighMove.score} (${crisisWithHighMove.band}), mx-gov signal="${govRowInCrisis?.signal}"`
    );
    expect(crisisWithHighMove.score).toBeGreaterThanOrEqual(66);
    expect(govRowInCrisis!.signal).not.toMatch(/Flight-to-Quality/i);
    expect(govRowInCrisis!.signal).toBe('Short Dur. / Cash');
  });

  it('2C-i. Bottom-up Sep 2022: Equities penalized (UW/Strong UW) and Long Gov Rates MUST NOT score OW (3) or Strong OW (4)', () => {
    expect(getRow(derived.houseViewRows, 'eq-us').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(derived.houseViewRows, 'eq-asia').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(derived.houseViewRows, 'eq-china').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(derived.houseViewRows, 'eq-sg').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(derived.houseViewRows, 'fi-us').modelStance).toBeLessThanOrEqual(2);
    expect(getRow(derived.houseViewRows, 'fi-sg').modelStance).toBeLessThanOrEqual(2);
    expect(getRow(derived.houseViewRows, 'fi-au').modelStance).toBeLessThanOrEqual(2);
  });

  it('2C-ii. Bottom-up Sep 2022: Long Govies composite score MUST be negative (< 0) — exposes positive M/T safe-haven boost on fi-sg in inflation shock', () => {
    const fiUs = getRow(derived.houseViewRows, 'fi-us');
    const fiSg = getRow(derived.houseViewRows, 'fi-sg');
    const fiAu = getRow(derived.houseViewRows, 'fi-au');
    expect(fiUs.compositeScore).toBeLessThan(0);
    expect(fiAu.compositeScore).toBeLessThan(0);
    expect(
      fiSg.compositeScore,
      `fi-sg comp=${fiSg.compositeScore} (M=${fiSg.factors.macro}, F=${fiSg.factors.fundamentals}, V=${fiSg.factors.valuation}, T=${fiSg.factors.momentum}, roroShift=${fiSg.factorBreakdowns.momentum.roroOverlay?.shift})`
    ).toBeLessThan(0);
  });

  it('2D-i. Direct SKILL.md sub-scores (Growth=38, Infl=12, Earn=42, Liq=22) + Sep 2022 P3 indicators: Equities UW & Long Govies <= Neutral', () => {
    logDiagnostics(
      'SCENARIO 2D-i — 2022 STAGFLATION DIRECT SUB-SCORES (w/ Sep 2022 P3 indicators)',
      directRows,
      {
        passedInputs: { growth: 38, inflationPolicy: 12, earnings: 42, liquidity: 22, crisis: derived.crisis.score, roro: derived.roro.score },
        fiUsRoroShift: getRow(directRows, 'fi-us').factorBreakdowns.momentum.roroOverlay?.shift,
        fiSgRoroShift: getRow(directRows, 'fi-sg').factorBreakdowns.momentum.roroOverlay?.shift,
        fiAuRoroShift: getRow(directRows, 'fi-au').factorBreakdowns.momentum.roroOverlay?.shift,
      }
    );
    expect(getRow(directRows, 'eq-us').modelStance).toBeLessThanOrEqual(1);
    expect(getRow(directRows, 'fi-us').modelStance).toBeLessThanOrEqual(2);
    expect(getRow(directRows, 'fi-sg').modelStance).toBeLessThanOrEqual(2);
    expect(getRow(directRows, 'fi-au').modelStance).toBeLessThanOrEqual(2);
  });

  it('2D-ii. Direct SKILL.md sub-scores (Pure P1/P2 transmission w/ default P3 indicators): Long Govies MUST NOT score OW (3) or Strong OW (4) in Stagflation', () => {
    logDiagnostics(
      'SCENARIO 2D-ii — 2022 STAGFLATION PURE P1/P2 TRANSMISSION (Default P3 indicators)',
      pureMacroRows,
      {
        fiUsRoroShift: getRow(pureMacroRows, 'fi-us').factorBreakdowns.momentum.roroOverlay?.shift,
        fiSgRoroShift: getRow(pureMacroRows, 'fi-sg').factorBreakdowns.momentum.roroOverlay?.shift,
        fiAuRoroShift: getRow(pureMacroRows, 'fi-au').factorBreakdowns.momentum.roroOverlay?.shift,
      }
    );
    const fiUs = getRow(pureMacroRows, 'fi-us');
    const fiSg = getRow(pureMacroRows, 'fi-sg');
    const fiAu = getRow(pureMacroRows, 'fi-au');
    expect(fiUs.modelStance, `pureMacro fi-us comp=${fiUs.compositeScore} (roroShift=+1.372)`).toBeLessThanOrEqual(2);
    expect(fiSg.modelStance, `pureMacro fi-sg comp=${fiSg.compositeScore} (M=+0.38, T=+2.00)`).toBeLessThanOrEqual(2);
    expect(fiAu.modelStance, `pureMacro fi-au comp=${fiAu.compositeScore}`).toBeLessThanOrEqual(2);
  });
});

// ============================================================================
// SCENARIO 3 — Mar 2020 COVID Liquidity Shock (Fast Crash / Lagging Macro)
// ============================================================================
describe('Scenario 3 — Mar 2020 COVID Liquidity Shock (Fast Crash & Partial-Crisis Dilution)', () => {
  it('3A. Mar 2020 peak stress + lagging macro: Crisis Score > 70 (Systemic Crisis) immediately', () => {
    const covidRegimeOverrides: Record<string, number> = {
      'global-pmi': 48.0,
      'us-pmi': 47.5,
      'us-cfnai': -0.35,
      'sg-sipmm-pmi': 48.9,
      'us-core-pce': 1.7,
      'us-infl-impulse': -0.2,
      'us-5y5y': 1.55,
      'sg-core-cpi': 0.0,
      'sp500-ntm-eps': 6.0,
      'sp500-eps-rev': -8.0,
      'sp500-op-margin': 11.2,
      'apxj-eps-rev': -12.0,
      'us-10y-real': 0.4,
      'broad-usd': 126.0,
      'us-hy-oas': 1080,
      'sg-sora': 0.85,
    };

    const covidRiskOverrides: Record<string, number> = {
      vix: 82,
      'vix-term': 1.28,
      move: 135,
      'us-hy-oas': 1080,
      'asia-hy-oas': 950,
      'usd-sgd-funding': 140,
      'spx-200d': -22.0,
      'cyclical-def': -15.0,
      'apxj-200d': -20.0,
      'sti-200d': -20.0,
      'hy-oas-3m': 350,
      'copper-3m': -20.0,
      'aud-jpy-3m': -16.0,
      'dxy-3m': 7.5,
      'gold-200d': 5.0,
    };

    const covidOisOverrides = buildFlatOisOverrides({
      sofr: 0.25,
      sora: 0.85,
      rba: 0.25,
      usdBasis: -85,
      audBasis: -55,
    });

    const derived = deriveCioModels({
      regimeIndicatorOverrides: covidRegimeOverrides,
      riskIndicatorOverrides: covidRiskOverrides,
      houseViewIndicatorOverrides: {},
      fx: { sofr: 0.25, sora: 0.85, rba: 0.25, basisBps: -85, sneerBandPct: -0.5 },
      oisCurveOverrides: covidOisOverrides,
      activeTenor: '1Y',
      scenarios: { base: 20, upside: 10, downside: 70 },
      assetOverrides: buildDefaultAssetOverrides(),
    });

    console.log('\n=== SCENARIO 3A — MAR 2020 COVID PEAK ===', {
      regime: derived.regime.activeRegime,
      growthScore: derived.regime.macroGrowthScore,
      inflationPolicyScore: derived.regime.inflationPolicyScore,
      liquidityScore: derived.regime.liquidityRealRatesScore,
      crisisScore: derived.crisis.score,
      crisisBaseScore: derived.crisis.baseScore,
      contagionBonus: derived.crisis.contagionBonus,
      breachedCount: derived.crisis.breachedCount,
      crisisBand: derived.crisis.band,
      compositeZ: derived.crisis.compositeZ,
      tripwires: derived.crisis.tripwires.map((t) => `${t.id}=${t.valueText}(z=${t.zScore})`),
      roroScore: derived.roro.score,
      posture: derived.riskPosture.label,
    });

    expect(derived.crisis.score).toBeGreaterThan(70);
    expect(derived.crisis.band).toBe('Systemic Crisis');
    expect(derived.crisis.breachedCount).toBe(6);
  });

  it('3B. Adversarial Partial Crisis (Dec 5 baseline other 4 channels): VIX=70 + US HY OAS=1200 clears > 65 only due to elevated baseline MOVE=102', () => {
    const partialBaseline = computeSystemicStress(
      { vix: 70, 'us-hy-oas': 1200 },
      { usdSgdHedgeReturnPct: -2.75, basisBps: 0 }
    );

    console.log('\n=== SCENARIO 3B — PARTIAL CRISIS (Dec 5 baseline other 4 channels) ===', {
      score: partialBaseline.score,
      baseScore: partialBaseline.baseScore,
      contagionBonus: partialBaseline.contagionBonus,
      breachedCount: partialBaseline.breachedCount,
      compositeZ: partialBaseline.compositeZ,
      band: partialBaseline.band,
      channels: partialBaseline.indicators.map(
        (i) => `${i.def.id}=${i.value}(z=${i.clampedZ},w=${i.weightedContribution})`
      ),
    });

    expect(partialBaseline.score).toBeGreaterThan(65);
    expect(partialBaseline.band).toBe('Systemic Crisis');
  });

  it('3C. Adversarial Partial Crisis (exact 10Y-mean neutral other 4 channels): VIX=70 + US HY OAS=1200 MUST NOT be diluted below > 65', () => {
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

    console.log('\n=== SCENARIO 3C — PARTIAL CRISIS (10Y-Mean Neutral other 4 channels) ===', {
      score: partialNeutral.score,
      baseScore: partialNeutral.baseScore,
      contagionBonus: partialNeutral.contagionBonus,
      breachedCount: partialNeutral.breachedCount,
      compositeZ: partialNeutral.compositeZ,
      band: partialNeutral.band,
    });

    expect(partialNeutral.score).toBeGreaterThan(65);
    expect(partialNeutral.band).toBe('Systemic Crisis');
  });

  it('3D. Adversarial Partial Crisis (calm low-stress other 4 channels): VIX=70 + US HY OAS=1200 MUST NOT be diluted to Policy Watch (<= 65)', () => {
    const partialCalm = computeSystemicStress(
      {
        vix: 70,
        'us-hy-oas': 1200,
        'vix-term': 0.89,
        move: 82,
        'asia-hy-oas': 420,
        'usd-sgd-funding': 12,
      },
      { usdSgdHedgeReturnPct: -1.5, basisBps: 0 }
    );

    console.log('\n=== SCENARIO 3D — PARTIAL CRISIS (Calm other 4 channels) ===', {
      score: partialCalm.score,
      baseScore: partialCalm.baseScore,
      contagionBonus: partialCalm.contagionBonus,
      breachedCount: partialCalm.breachedCount,
      compositeZ: partialCalm.compositeZ,
      band: partialCalm.band,
      channels: partialCalm.indicators.map(
        (i) => `${i.def.id}=${i.value}(z=${i.clampedZ},w=${i.weightedContribution})`
      ),
    });

    expect(partialCalm.score).toBeGreaterThan(65);
    expect(partialCalm.band).toBe('Systemic Crisis');
  });
});

// ============================================================================
// SCENARIO 4 — 2017 Goldilocks Expansion
// ============================================================================
describe('Scenario 4 — 2017 Goldilocks Expansion', () => {
  const goldilocksRegimeOverrides: Record<string, number> = {
    'global-pmi': 54.5,
    'us-pmi': 58.0,
    'us-cfnai': 0.25,
    'sg-sipmm-pmi': 52.0,
    'us-core-pce': 1.6,
    'us-infl-impulse': -0.2,
    'us-5y5y': 2.05,
    'sg-core-cpi': 1.5,
    'sp500-ntm-eps': 12.5,
    'sp500-eps-rev': 5.5,
    'sp500-op-margin': 12.8,
    'apxj-eps-rev': 8.0,
    'us-10y-real': 0.45,
    'broad-usd': 112.0,
    'us-hy-oas': 335,
    'sg-sora': 0.95,
  };

  const goldilocksRiskOverrides: Record<string, number> = {
    vix: 11.0,
    'vix-term': 0.84,
    move: 55.0,
    'us-hy-oas': 335,
    'asia-hy-oas': 390,
    'usd-sgd-funding': 8,
    'spx-200d': 8.5,
    'cyclical-def': 5.0,
    'apxj-200d': 12.0,
    'sti-200d': 6.5,
    'hy-oas-3m': -35,
    'copper-3m': 8.0,
    'aud-jpy-3m': 4.5,
    'dxy-3m': -3.0,
    'gold-200d': 2.5,
  };

  const goldilocksHouseViewOverrides: Record<string, number> = {
    'us-ntm-eps': 12.5,
    'us-eps-rev': 5.5,
    'us-fwd-pe': 17.8,
    'us-spx-200d': 8.5,
    'asia-ntm-eps': 15.0,
    'asia-eps-rev': 8.0,
    'asia-fwd-pe': 13.0,
    'asia-apxj-200d': 12.0,
    'cn-eps-rev': 9.0,
    'cn-fwd-pe': 12.5,
    'cn-csi-200d': 14.0,
    'sg-sti-div-yield': 3.8,
    'sg-sti-pe': 13.5,
    'sg-sti-200d': 6.5,
    'us10y-yield': 2.35,
    'us10y-real-tips': 0.45,
    'us10y-3m-chg': 5,
    'sg10y-yield': 2.1,
    'sg10y-3m-chg': 0,
    'au10y-yield': 2.65,
    'au10y-real-yield': 0.75,
    'au10y-3m-chg': 5,
    'ig-yield': 3.25,
    'ig-oas': 100,
    'ig-oas-3m': -10,
    'hy-yield': 5.5,
    'hy-oas': 335,
    'hy-oas-3m': -35,
    'pc-spread-sofr': 525,
    'pc-icr': 2.6,
    'pc-loan-200d': 2.5,
  };

  const goldilocksOisOverrides = buildFlatOisOverrides({
    sofr: 1.15,
    sora: 0.95,
    rba: 1.5,
    usdBasis: -8,
    audBasis: -6,
  });

  const derived = deriveCioModels({
    regimeIndicatorOverrides: goldilocksRegimeOverrides,
    riskIndicatorOverrides: goldilocksRiskOverrides,
    houseViewIndicatorOverrides: goldilocksHouseViewOverrides,
    fx: { sofr: 1.15, sora: 0.95, rba: 1.5, basisBps: -8, sneerBandPct: 0.4 },
    oisCurveOverrides: goldilocksOisOverrides,
    activeTenor: '1Y',
    scenarios: { base: 65, upside: 25, downside: 10 },
    assetOverrides: buildDefaultAssetOverrides(),
  });

  const directRows = computeHouseViewRows({
    assets: BASELINE_ASSETS,
    overrides: buildDefaultAssetOverrides(),
    macroGrowthScore: 72,
    inflationPolicyScore: 68,
    liquidityRealRatesScore: 70,
    crisisScore: derived.crisis.score,
    roroScore: derived.roro.score,
    sgCoreCpiPct: 1.5,
    fxState: derived.fxState,
    scenarioMetrics: derived.scenarioMetrics,
    houseViewIndicatorOverrides: goldilocksHouseViewOverrides,
  });

  it('4A-i. Bottom-up 2017 actuals: Regime = Goldilocks, Crisis Score < 30 (Low Stress), zero false crisis alarms', () => {
    logDiagnostics('SCENARIO 4A — 2017 GOLDILOCKS BOTTOM-UP (deriveCioModels)', derived.houseViewRows, {
      regime: derived.regime.activeRegime,
      growth: derived.regime.macroGrowthScore,
      inflationPolicy: derived.regime.inflationPolicyScore,
      inflationPressureY: derived.regime.inflationPressureY,
      earnings: derived.regime.microEarningsScore,
      liquidity: derived.regime.liquidityRealRatesScore,
      crisisScore: derived.crisis.score,
      crisisBand: derived.crisis.band,
      breached: derived.crisis.breachedCount,
      roroScore: derived.roro.score,
      roroRegime: derived.roro.regimeLabel,
    });

    expect(derived.regime.activeRegime).toBe('Goldilocks');
    expect(derived.crisis.score).toBeLessThan(30);
    expect(derived.crisis.band).toBe('Low Stress');
    expect(derived.crisis.breachedCount).toBe(0);
  });

  it('4A-ii. Bottom-up 2017 actuals: Core Equities (eq-us, eq-asia, eq-china) OW/Strong OW (>= 3)', () => {
    expect(getRow(derived.houseViewRows, 'eq-us').modelStance).toBeGreaterThanOrEqual(3);
    expect(getRow(derived.houseViewRows, 'eq-asia').modelStance).toBeGreaterThanOrEqual(3);
    expect(getRow(derived.houseViewRows, 'eq-china').modelStance).toBeGreaterThanOrEqual(3);
  });

  it('4A-iii. Bottom-up 2017 actuals: Singapore Equities (eq-sg) OW check — exposes div-yield F=-0.63 & P/E V=-0.69 double-penalty in bull markets', () => {
    const eqSg = getRow(derived.houseViewRows, 'eq-sg');
    expect(
      eqSg.modelStance,
      `eq-sg comp=${eqSg.compositeScore} (M=${eqSg.factors.macro}, F=${eqSg.factors.fundamentals}, V=${eqSg.factors.valuation}, T=${eqSg.factors.momentum})`
    ).toBeGreaterThanOrEqual(3);
  });

  it('4B-i. Direct SKILL.md sub-scores (Growth=72, Infl=68, Earn=76, Liq=70): Core Equities OW/Strong OW (>= 3)', () => {
    logDiagnostics('SCENARIO 4B — 2017 GOLDILOCKS DIRECT SUB-SCORES', directRows, {
      passedInputs: { growth: 72, inflationPolicy: 68, earnings: 76, liquidity: 70, crisis: derived.crisis.score, roro: derived.roro.score },
    });
    expect(getRow(directRows, 'eq-us').modelStance).toBeGreaterThanOrEqual(3);
    expect(getRow(directRows, 'eq-asia').modelStance).toBeGreaterThanOrEqual(3);
    expect(getRow(directRows, 'eq-china').modelStance).toBeGreaterThanOrEqual(3);
  });

  it('4B-ii. Direct SKILL.md sub-scores: eq-sg OW check (comp=0.210 -> Neutral)', () => {
    const eqSg = getRow(directRows, 'eq-sg');
    expect(eqSg.modelStance, `direct eq-sg comp=${eqSg.compositeScore}`).toBeGreaterThanOrEqual(3);
  });
});

// ============================================================================
// SCENARIO 5 — 2023–2024 Higher-for-Longer & MAS Tight Band
// ============================================================================
describe('Scenario 5 — 2023–2024 Higher-for-Longer & MAS Tight Band', () => {
  const hflOisFlat = buildFlatOisOverrides({
    sofr: 5.33,
    sora: 3.65,
    rba: 4.35,
    usdBasis: 0,
    audBasis: 0,
  });

  const hflHvOverrides: Record<string, number> = {
    'sg10y-yield': 3.2,
    'us10y-yield': 4.5,
    'au10y-yield': 4.4,
    'pc-spread-sofr': 500,
  };

  const derived = deriveCioModels({
    regimeIndicatorOverrides: {},
    riskIndicatorOverrides: {},
    houseViewIndicatorOverrides: hflHvOverrides,
    fx: { sofr: 5.33, sora: 3.65, rba: 4.35, basisBps: 0, sneerBandPct: 1.85 },
    oisCurveOverrides: hflOisFlat,
    activeTenor: '1Y',
    scenarios: DEFAULT_SCENARIO_PROBS,
    assetOverrides: buildDefaultAssetOverrides(),
  });

  const pcAsset = BASELINE_ASSETS.find((a) => a.id === 'pc-sdl')!;

  it('5A-i. USD->SGD 1Y exact CIP hedge return near -160 bps (-1.60% ± 15 bps) and US 10Y hedged pickup vs SG 10Y clearly negative', () => {
    const usdHedge = derived.fxState.usdSgd.exactReturnPct;
    const audHedge = derived.fxState.audSgd.exactReturnPct;
    const us10yRow = derived.hedgedYieldRows.find((r) => r.assetId === 'fi-us')!;
    const au10yRow = derived.hedgedYieldRows.find((r) => r.assetId === 'fi-au')!;
    const sg10yRow = derived.hedgedYieldRows.find((r) => r.assetId === 'fi-sg')!;
    const pcSdlRow = derived.hedgedYieldRows.find((r) => r.assetId === 'pc-sdl')!;

    console.log('\n=== SCENARIO 5A — 2023–2024 HIGHER-FOR-LONGER CIP & HEDGED PICKUPS ===', {
      sg10yBenchmarkPct: derived.fxState.sg10yBenchmarkPct,
      usdHedgeExactPct: Number(usdHedge.toFixed(4)),
      audHedgeExactPct: Number(audHedge.toFixed(4)),
      spotSofrPct: derived.fxState.spotSofrPct,
      spotSoraPct: derived.fxState.spotSoraPct,
      spotRbaPct: derived.fxState.spotRbaPct,
      sg10y: sg10yRow,
      us10y: us10yRow,
      au10y: au10yRow,
      pcSdl: pcSdlRow,
    });

    expect(usdHedge).toBeGreaterThanOrEqual(-1.75);
    expect(usdHedge).toBeLessThanOrEqual(-1.45);
    expect(derived.fxState.sg10yBenchmarkPct).toBeCloseTo(3.2, 4);
    expect(us10yRow.pickupVsSg10yBps).toBeLessThan(0);
    expect(us10yRow.beatsSg10y).toBe(false);
  });

  it('5A-ii. AU 10Y hedged pickup vs SG 10Y exact CIP verification (RBA 4.35% / SORA 3.65% -> -67 bps CIP; AU10Y 4.40% hedged = 3.70% = +50 bps vs SG 10Y 3.20%)', () => {
    // Note: SKILL.md §2E #5 assumed AU 10Y pickup < 0 at RBA 4.35%, SORA 3.65%, AU 10Y 4.40%, SG 10Y 3.20%.
    // Under exact CIP, (1.0365 / 1.0435 - 1) = -0.671% (-67 bps), so (1.0440 * 0.99329 - 1) = 3.70% SGD-hedged,
    // which is algebraically +50 bps above SG 10Y (3.20%) because RBA-SORA (70 bps) < AU10Y-SG10Y (120 bps).
    const au10yRow = derived.hedgedYieldRows.find((r) => r.assetId === 'fi-au')!;
    const sg10yRow = derived.hedgedYieldRows.find((r) => r.assetId === 'fi-sg')!;
    const audHedge = derived.fxState.audSgd.exactReturnPct;
    expect(audHedge).toBeCloseTo(-0.6708, 2);
    expect(au10yRow.hedgedYieldPct).toBeCloseTo(3.7, 2);
    expect(
      au10yRow.pickupVsSg10yBps,
      `AU 10Y hedged=${au10yRow.hedgedYieldPct.toFixed(2)}% vs SG 10Y=${sg10yRow.hedgedYieldPct.toFixed(2)}% (exact CIP=${audHedge.toFixed(3)}%)`
    ).toBeGreaterThanOrEqual(48);
    expect(au10yRow.pickupVsSg10yBps).toBeLessThanOrEqual(52);
  });

  it('5B-i. Senior Direct Lending flat-curve parity: spotSofrPct MUST equal 5.33% when all SOFR OIS tenors=5.33% (exposes -26 bps baseline offset bug)', () => {
    const flatLocalYield = resolveEffectiveAssetLocalYield(pcAsset, derived.fxState, hflHvOverrides);
    const flatHedged = computeAssetHedgedYield(flatLocalYield, 'USD', derived.fxState)!;

    console.log('\n=== SCENARIO 5B-i — DIRECT LENDING FLAT CURVE PARITY ===', {
      inputSofrAllTenors: 5.33,
      derivedSpotSofrPct: derived.fxState.spotSofrPct,
      derivedSpotSoraPct: derived.fxState.spotSoraPct,
      expectedLocalYieldPct: 10.33,
      actualLocalYieldPct: flatLocalYield,
      baselineGapBps: Math.round(((flatLocalYield ?? 0) - 10.33) * 100),
      hedgedYieldPct: Number(flatHedged.hedgedYieldPct.toFixed(3)),
    });

    expect(
      derived.fxState.spotSofrPct,
      'spotSofrPct drifted by -26 bps due to DEFAULT_FX.sofr (3.93%) vs FX_OIS_CURVE_DEC2026[0].sofrOisPct (4.19%)'
    ).toBeCloseTo(5.33, 2);
    expect(flatLocalYield).toBeCloseTo(10.33, 2);
  });

  it('5B-ii. Senior Direct Lending inverted SOFR curve (1M=5.33%, 1Y=4.35%): 1Y hedged yield MUST match 1Y forward SOFR (exposes +71 bps 1M-vs-1Y tenor mismatch distortion)', () => {
    const invertedOis: Record<string, number> = {
      'sofr-1m': 5.33,
      'sofr-3m': 5.15,
      'sofr-6m': 4.85,
      'sofr-1y': 4.35,
      'sora-1m': 3.65,
      'sora-3m': 3.55,
      'sora-6m': 3.4,
      'sora-1y': 3.25,
      'usd-basis-1m': 0,
      'usd-basis-3m': 0,
      'usd-basis-6m': 0,
      'usd-basis-1y': 0,
    };
    const fxInv1Y = computeFxHedgeState(DEFAULT_FX, 3.2, '1Y', invertedOis);
    const fxInv1M = computeFxHedgeState(DEFAULT_FX, 3.2, '1M', invertedOis);
    const invLocal1Y = resolveEffectiveAssetLocalYield(pcAsset, fxInv1Y, hflHvOverrides)!;
    const invHedged1Y = computeAssetHedgedYield(invLocal1Y, 'USD', fxInv1Y)!;
    const invLocal1M = resolveEffectiveAssetLocalYield(pcAsset, fxInv1M, hflHvOverrides)!;
    const invHedged1M = computeAssetHedgedYield(invLocal1M, 'USD', fxInv1M)!;

    const economic1YHedgedPct =
      ((1 + (4.35 + 5.0) / 100) * (1 + fxInv1Y.usdSgd.exactReturnPct / 100) - 1) * 100;

    console.log('\n=== SCENARIO 5B-ii — INVERTED SOFR CURVE TENOR MISMATCH ===', {
      sofr1m: 5.33,
      sofr1y: 4.35,
      sora1m: 3.65,
      sora1y: 3.25,
      usedLocalYield1Y: invLocal1Y,
      hedgeReturn1YPct: Number(fxInv1Y.usdSgd.exactReturnPct.toFixed(3)),
      reportedHedgedYield1YPct: Number(invHedged1Y.hedgedYieldPct.toFixed(3)),
      economic1YHedgedYieldPct: Number(economic1YHedgedPct.toFixed(3)),
      phantomCurveMismatchBps: Math.round((invHedged1Y.hedgedYieldPct - economic1YHedgedPct) * 100),
      hedgedYield1MPct: Number(invHedged1M.hedgedYieldPct.toFixed(3)),
    });

    expect(
      Math.abs(invHedged1Y.hedgedYieldPct - economic1YHedgedPct),
      `1Y hedged floating DL (${invHedged1Y.hedgedYieldPct.toFixed(2)}%) overstated by +${Math.round((invHedged1Y.hedgedYieldPct - economic1YHedgedPct) * 100)} bps vs economic 1Y tenor-matched hedged yield (${economic1YHedgedPct.toFixed(2)}%)`
    ).toBeLessThan(0.15);
  });

  it('5B-iii. Senior Direct Lending 1Y-only SOFR override (sofr-1y=5.33%): local yield MUST float with active 1Y tenor SOFR (exposes frozen 1M coupling)', () => {
    const only1yFx = computeFxHedgeState(DEFAULT_FX, 3.2, '1Y', {
      'sofr-1y': 5.33,
      'sora-1y': 3.65,
      'usd-basis-1y': 0,
    });
    const only1yLocal = resolveEffectiveAssetLocalYield(pcAsset, only1yFx, hflHvOverrides)!;
    const only1yHedged = computeAssetHedgedYield(only1yLocal, 'USD', only1yFx)!;

    console.log('\n=== SCENARIO 5B-iii — 1Y-ONLY SOFR OVERRIDE ===', {
      sofr1yInput: 5.33,
      spotSofrPct: only1yFx.spotSofrPct,
      localYieldPct: only1yLocal,
      hedgedYieldPct: Number(only1yHedged.hedgedYieldPct.toFixed(3)),
    });

    expect(
      only1yLocal,
      `pc-sdl local yield stayed frozen at ${only1yLocal}% when sofr-1y moved to 5.33%`
    ).toBeCloseTo(10.33, 2);
  });

  it('5C. Dynamic Equity Hedge Ratio for S$NEER +1.85% (near MAS +2.0% upper band) MUST exist and drop into 0–20%', () => {
    const fxStateRecord = derived.fxState as unknown as Record<string, unknown>;
    const derivedRecord = derived as unknown as Record<string, unknown>;
    const hedgeRatioKeys = [
      ...Object.keys(fxStateRecord),
      ...Object.keys(derivedRecord),
    ].filter((k) => /equity.*hedge|hedge.*ratio|sneer/i.test(k));

    console.log('\n=== SCENARIO 5C — DYNAMIC EQUITY HEDGE RATIO (S$NEER +1.85%) AUDIT ===', {
      matchingKeysOnModelOutputs: hedgeRatioKeys,
      fxStateKeys: Object.keys(fxStateRecord),
    });

    expect(
      hedgeRatioKeys.length,
      'No dynamic equity hedge ratio or S$NEER band model output exists in FxModelOutput or DerivedCioState'
    ).toBeGreaterThan(0);
  });
});

// ============================================================================
// SUITE 6 — Extreme Boundary & Adversarial Fuzz Tests
// ============================================================================
describe('Suite 6 — Extreme Boundary & Adversarial Fuzz Tests', () => {
  it('6A-i. Scenario probabilities: 0/0/100, 100/0/0, zero-remainder recovery, and 60-step floating-point drag fuzz strictly sum to 100', () => {
    const pDown100 = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'downside', 100);
    expect(pDown100).toEqual({ base: 0, upside: 0, downside: 100 });
    expect(pDown100.base + pDown100.upside + pDown100.downside).toBe(100);

    const pBase100 = rebalanceScenarioProbabilities(pDown100, 'base', 100);
    expect(pBase100).toEqual({ base: 100, upside: 0, downside: 0 });
    expect(pBase100.base + pBase100.upside + pBase100.downside).toBe(100);

    const pRecover = rebalanceScenarioProbabilities(pBase100, 'base', 33);
    expect(pRecover.base + pRecover.upside + pRecover.downside).toBe(100);
    // P2-8: Recovery from 100% preserves DEFAULT_SCENARIO_PROBS ratio (upside:downside = 20:25 -> 30/37)
    expect(pRecover.upside).toBe(30);
    expect(pRecover.downside).toBe(37);

    // P2-8: Pulling downside from 100% -> 75% preserves 55:20 ratio (18/7/75, Base > Upside)
    const pDownRecover = rebalanceScenarioProbabilities(pDown100, 'downside', 75);
    expect(pDownRecover).toEqual({ base: 18, upside: 7, downside: 75 });

    const dragSeq: Array<[ScenarioKey, number]> = [
      ['base', 33.333333],
      ['upside', 33.333333],
      ['downside', 33.333333],
      ['base', 0.1],
      ['upside', 99.9],
      ['downside', 17.499999],
      ['base', 82.500001],
      ['upside', 0.0001],
      ['downside', 99.9999],
      ['base', -15.7],
      ['upside', 142.8],
      ['downside', 50.5],
      ['base', 12.3456789],
      ['upside', 67.8912345],
      ['downside', 19.7630866],
    ];
    let curr: ScenarioProbabilities = { ...DEFAULT_SCENARIO_PROBS };
    for (let rep = 0; rep < 4; rep++) {
      for (const [k, v] of dragSeq) {
        curr = rebalanceScenarioProbabilities(curr, k, v);
        const sum = curr.base + curr.upside + curr.downside;
        expect(sum).toBe(100);
        expect(Number.isInteger(curr.base)).toBe(true);
        expect(Number.isInteger(curr.upside)).toBe(true);
        expect(Number.isInteger(curr.downside)).toBe(true);
        expect(curr.base).toBeGreaterThanOrEqual(0);
        expect(curr.upside).toBeGreaterThanOrEqual(0);
        expect(curr.downside).toBeGreaterThanOrEqual(0);
        const metrics = computeScenarioMetrics(BASELINE_ASSETS, curr);
        expect(findNonFinitePaths(metrics)).toEqual([]);
      }
    }

    expect(
      computeExpectedReturn(
        { base: 8, upside: 15, downside: -10 },
        { base: 0, upside: 0, downside: 0 }
      )
    ).toBe(0);
  });

  it('6A-ii. Scenario probabilities NaN hygiene: rebalanceScenarioProbabilities(NaN) MUST NOT poison state with NaN', () => {
    const pNan = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'base', Number.NaN);
    console.log('[6A-ii] Scenario Probabilities NaN test output:', pNan);
    expect(
      Number.isFinite(pNan.base) && Number.isFinite(pNan.upside) && Number.isFinite(pNan.downside),
      `NaN input poisoned probabilities: ${JSON.stringify(pNan)}`
    ).toBe(true);
    expect(pNan.base + pNan.upside + pNan.downside).toBe(100);
  });

  it('6B-i. FX rate extremes (valid domain): SOFR=0%, SOFR=15%, SORA=0%, basisBps=-500 produce finite CIP & properly clamp in computeFxHedgeState', () => {
    const zeroCip = computeExactCipHedgeReturnPct(0, 0, 0, 1.0);
    const highSofrRaw = computeExactCipHedgeReturnPct(0, 15, 0, 1.0);
    const deepBasisRaw = computeExactCipHedgeReturnPct(1.77, 4.51, -500, 1.0);
    const fxClamped = computeFxHedgeState(DEFAULT_FX, 2.23, '1Y', {
      'sofr-1y': 15,
      'sora-1y': 0,
      'usd-basis-1y': -500,
    });

    console.log('[6B-i] FX Valid Extremes:', {
      zeroCip,
      highSofrRaw: Number(highSofrRaw.toFixed(4)),
      deepBasisRaw: Number(deepBasisRaw.toFixed(4)),
      fxClamped1Y: {
        foreignRatePct: fxClamped.usdSgd.foreignRatePct,
        soraPct: fxClamped.usdSgd.soraPct,
        basisBps: fxClamped.usdSgd.basisBps,
        exactReturnPct: Number(fxClamped.usdSgd.exactReturnPct.toFixed(4)),
      },
    });

    expect(zeroCip).toBe(0);
    expect(Number.isFinite(highSofrRaw)).toBe(true);
    expect(highSofrRaw).toBeCloseTo((1 / 1.15 - 1) * 100, 6);
    expect(Number.isFinite(deepBasisRaw)).toBe(true);
    expect(deepBasisRaw).toBeCloseTo(((1 + (0.0177 - 0.05)) / 1.0451 - 1) * 100, 6);
    expect(fxClamped.usdSgd.foreignRatePct).toBe(12);
    expect(fxClamped.usdSgd.basisBps).toBe(-150);
    expect(findNonFinitePaths(fxClamped)).toEqual([]);
  });

  it('6B-ii. FX denominator boundary: computeExactCipHedgeReturnPct at SOFR=-100% MUST guard divide-by-zero (exposes Infinity & NaN)', () => {
    const sofrNeg100 = computeExactCipHedgeReturnPct(1.5, -100, 0, 1.0);
    const bothNeg100 = computeExactCipHedgeReturnPct(-100, -100, 0, 1.0);
    const sofrNeg150 = computeExactCipHedgeReturnPct(1.5, -150, 0, 1.0);

    console.log('[6B-ii] FX Denominator Boundary:', {
      sofrNeg100,
      bothNeg100,
      sofrNeg150,
    });

    expect(Number.isFinite(sofrNeg100), `SOFR=-100% produced ${sofrNeg100}`).toBe(true);
    expect(Number.isFinite(bothNeg100), `SOFR=-100% & SORA=-100% produced ${bothNeg100}`).toBe(true);
  });

  it('6C. Stress & Valuation extremes: VIX=90, VIX=0 (log(0)), HY OAS=2000 & 0, us-fwd-pe=0 (ERP 100/PE)', () => {
    const vixDef = STRESS_INDICATORS.find((d) => d.id === 'vix')!;
    const hyDef = STRESS_INDICATORS.find((d) => d.id === 'us-hy-oas')!;

    const zVix0 = computeRiskIndicatorZ(0, vixDef);
    const zVix90 = computeRiskIndicatorZ(90, vixDef);
    const zHy0 = computeRiskIndicatorZ(0, hyDef);
    const zHy2000 = computeRiskIndicatorZ(2000, hyDef);
    const zP1Hy0 = computeIndicatorZScore(0, 420, 0.35, -1, 'log');
    const zP3Hy0 = computeHouseViewIndicatorZ(0, 420, 0.35, 1, 'log');

    const stressZero = computeSystemicStress({ vix: 0, 'us-hy-oas': 0 });
    const stressExtreme = computeSystemicStress({ vix: 90, 'us-hy-oas': 2000 });

    const eqUsAsset = BASELINE_ASSETS.find((a) => a.id === 'eq-us')!;
    const baseFx = computeFxHedgeState(DEFAULT_FX);
    const peZeroClamped = computeAssetFactorBreakdowns({
      asset: eqUsAsset,
      macroGrowthScore: 50,
      crisisScore: 25,
      fxState: baseFx,
      houseViewIndicatorOverrides: { 'us-fwd-pe': 0 },
    });

    const unguardedDefs = HOUSE_VIEW_INDICATORS.map((d) =>
      d.id === 'us-fwd-pe' ? { ...d, min: 0 } : d
    );
    const peZeroDirect = computeAssetFactorBreakdowns({
      asset: eqUsAsset,
      macroGrowthScore: 50,
      crisisScore: 25,
      fxState: baseFx,
      houseViewIndicatorOverrides: { 'us-fwd-pe': 0 },
      indicatorDefs: unguardedDefs,
    });

    const erpClamped = peZeroClamped.breakdowns.valuation.indicators.find(
      (i) => i.id === 'us-erp-derived'
    );
    const erpDirect = peZeroDirect.breakdowns.valuation.indicators.find(
      (i) => i.id === 'us-erp-derived'
    );

    console.log('[6C] Stress & Valuation Extremes:', {
      zVix0,
      zVix90,
      zHy0,
      zHy2000,
      zP1Hy0,
      zP3Hy0,
      stressZeroScore: stressZero.score,
      stressExtremeScore: stressExtreme.score,
      peZeroClampedVal: peZeroClamped.breakdowns.valuation.indicators.find(
        (i) => i.id === 'us-fwd-pe'
      )?.value,
      erpClampedBps: erpClamped?.value,
      peZeroDirectVal: peZeroDirect.breakdowns.valuation.indicators.find(
        (i) => i.id === 'us-fwd-pe'
      )?.value,
      erpDirectBps: erpDirect?.value,
    });

    expect(findNonFinitePaths({ zVix0, zVix90, zHy0, zHy2000, zP1Hy0, zP3Hy0 })).toEqual([]);
    expect(findNonFinitePaths(stressZero)).toEqual([]);
    expect(findNonFinitePaths(stressExtreme)).toEqual([]);
    expect(findNonFinitePaths(peZeroClamped)).toEqual([]);
    expect(findNonFinitePaths(peZeroDirect)).toEqual([]);
    expect(erpDirect?.value).toBe(0);
  });

  it('6D. Cross-pillar extreme fuzz via deriveCioModels: ZERO NaN/Infinity anywhere in state tree', () => {
    const extremeDerived = deriveCioModels({
      regimeIndicatorOverrides: {
        'global-pmi': 0,
        'us-pmi': -10,
        'us-cfnai': -99,
        'sg-sipmm-pmi': 999,
        'us-core-pce': -5,
        'us-infl-impulse': 50,
        'us-5y5y': 0,
        'sg-core-cpi': 25,
        'sp500-ntm-eps': -200,
        'us-hy-oas': 0,
        'us-10y-real': Number.NaN,
        'sg-sora': Number.POSITIVE_INFINITY,
      },
      riskIndicatorOverrides: {
        vix: 0,
        'vix-term': 99,
        move: 0,
        'us-hy-oas': 0,
        'asia-hy-oas': 50000,
        'usd-sgd-funding': -100,
        'spx-200d': Number.NaN,
        'gold-200d': Number.NEGATIVE_INFINITY,
      },
      houseViewIndicatorOverrides: {
        'us-fwd-pe': 0,
        'hy-oas': 0,
        'ig-oas': 0,
        'sg10y-yield': 0,
        'us10y-yield': 25,
        'pc-spread-sofr': 0,
        'asia-fwd-pe': Number.NaN,
      },
      fx: { sofr: 15, sora: 0, rba: 0, basisBps: -500, sneerBandPct: 5 },
      oisCurveOverrides: {
        'sofr-1m': 15,
        'sofr-1y': 15,
        'sora-1m': 0,
        'sora-1y': 0,
        'rba-1y': 0,
        'usd-basis-1y': -500,
        'aud-basis-1y': Number.NaN,
      },
      activeTenor: '1Y',
      scenarios: { base: 0, upside: 0, downside: 100 },
      assetOverrides: buildDefaultAssetOverrides(),
    });

    const badPaths = findNonFinitePaths(extremeDerived);
    console.log('[6D] Extreme deriveCioModels non-finite paths:', badPaths);
    expect(badPaths).toEqual([]);
  });

  it('6E-i. Cross-pillar sg10y-yield override in-range (3.50%) updates P4 sg10yBenchmarkPct & hedged pickups accurately', () => {
    const inRange = deriveCioModels({
      houseViewIndicatorOverrides: { 'sg10y-yield': 3.5 },
      fx: DEFAULT_FX,
      scenarios: DEFAULT_SCENARIO_PROBS,
      assetOverrides: buildDefaultAssetOverrides(),
    });
    const baseDerived = deriveCioModels({
      houseViewIndicatorOverrides: {},
      fx: DEFAULT_FX,
      scenarios: DEFAULT_SCENARIO_PROBS,
      assetOverrides: buildDefaultAssetOverrides(),
    });

    const usBasePickup = baseDerived.hedgedYieldRows.find((r) => r.assetId === 'fi-us')!.pickupVsSg10yBps;
    const usShiftedPickup = inRange.hedgedYieldRows.find((r) => r.assetId === 'fi-us')!.pickupVsSg10yBps;

    console.log('[6E-i] In-range sg10y-yield propagation:', {
      inRangeBenchmark: inRange.fxState.sg10yBenchmarkPct,
      usBasePickup,
      usShiftedPickup,
      pickupDeltaBps: usShiftedPickup - usBasePickup,
    });

    const expectedDeltaBps = -Math.round((3.5 - BASELINE_ANCHORS.sg10y) * 100);
    expect(inRange.fxState.sg10yBenchmarkPct).toBeCloseTo(3.5, 4);
    expect(usShiftedPickup - usBasePickup).toBeCloseTo(expectedDeltaBps, 0);
  });

  it('6E-ii. Cross-pillar sg10y-yield out-of-range (8.00% > max 5.00%) clamp consistency between P4 benchmark and P3 fi-sg F indicator', () => {
    const outOfRange = deriveCioModels({
      houseViewIndicatorOverrides: { 'sg10y-yield': 8.0 },
      fx: DEFAULT_FX,
      scenarios: DEFAULT_SCENARIO_PROBS,
      assetOverrides: buildDefaultAssetOverrides(),
    });
    const fiSgFIndicator = getRow(outOfRange.houseViewRows, 'fi-sg').factorBreakdowns.fundamentals.indicators[0];

    console.log('[6E-ii] Out-of-range sg10y-yield clamp consistency:', {
      outOfRangeBenchmark: outOfRange.fxState.sg10yBenchmarkPct,
      outOfRangeFiSgClampedInput: fiSgFIndicator?.value,
      outOfRangeHedgedRowSg10y: outOfRange.hedgedYieldRows.find((r) => r.assetId === 'fi-sg')?.localYieldPct,
    });

    expect(
      outOfRange.fxState.sg10yBenchmarkPct,
      `sg10yBenchmarkPct (${outOfRange.fxState.sg10yBenchmarkPct}%) diverged from P3 clamped sg10y-yield (${fiSgFIndicator?.value}%)`
    ).toBeCloseTo(fiSgFIndicator.value, 4);
  });

  it('6F. Dead-wire check: state.fx (setFxParam) MUST affect deriveCioModels (exposes ignored _fx dead state)', () => {
    const baseDerived = deriveCioModels({
      fx: { ...DEFAULT_FX },
      scenarios: DEFAULT_SCENARIO_PROBS,
      assetOverrides: buildDefaultAssetOverrides(),
    });

    const shockedFx: FxParameters = {
      sofr: 5.33,
      sora: 3.65,
      rba: 4.35,
      basisBps: -60,
      sneerBandPct: 1.85,
    };

    const fxParamOnlyDerived = deriveCioModels({
      fx: shockedFx,
      scenarios: DEFAULT_SCENARIO_PROBS,
      assetOverrides: buildDefaultAssetOverrides(),
    });

    useCioStore.getState().resetFx();
    useCioStore.getState().setFxParam('sofr', 5.33);
    useCioStore.getState().setFxParam('sora', 3.65);
    useCioStore.getState().setFxParam('basisBps', -60);
    useCioStore.getState().setFxParam('sneerBandPct', 1.85);
    const storeDerived = deriveCioModels(useCioStore.getState());
    useCioStore.getState().resetFx();

    console.log('[6F] state.fx / setFxParam propagation check:', {
      baseUsdHedgePct: Number(baseDerived.fxState.usdSgd.exactReturnPct.toFixed(4)),
      afterFxParamUsdHedgePct: Number(fxParamOnlyDerived.fxState.usdSgd.exactReturnPct.toFixed(4)),
      afterStoreSetFxParamUsdHedgePct: Number(storeDerived.fxState.usdSgd.exactReturnPct.toFixed(4)),
      baseCrisisScore: baseDerived.crisis.score,
      afterStoreSetFxParamCrisisScore: storeDerived.crisis.score,
      baseSpotSofr: baseDerived.fxState.spotSofrPct,
      afterStoreSetFxParamSpotSofr: storeDerived.fxState.spotSofrPct,
    });

    expect(
      fxParamOnlyDerived.fxState.usdSgd.exactReturnPct,
      'state.fx is completely ignored by computeFxHedgeState(_fx)!'
    ).not.toBeCloseTo(baseDerived.fxState.usdSgd.exactReturnPct, 4);
    expect(
      storeDerived.crisis.score,
      'setFxParam("basisBps", -60) had zero effect on Pillar 2A Crisis Score!'
    ).not.toBe(baseDerived.crisis.score);
  });
});
