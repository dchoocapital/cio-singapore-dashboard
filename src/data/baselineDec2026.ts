export type AssetSleeve = 'Equities' | 'Gov Rates' | 'Credit' | 'Private Credit';
export type CurrencyCode = 'USD' | 'SGD' | 'AUD' | 'CNY';
export type StrategicStance = 'UW' | 'Neutral' | 'OW';
export type MomDirection = 'up' | 'down' | 'flat';

export interface MarketAnchors {
  asOf: string;
  asOfIso: string;
  us10y: number;
  sg10y: number;
  au10y: number;
  usdSgdSpot: number;
  usdSgd5dRange: string;
  audSgdSpot: number;
  audSgd5dRange: string;
  sofr: number;
  sora: number;
  rba: number;
  sp500: number;
  sp500FwdPe: number;
  sgSti: number;
  vix: number;
  usHyOasBps: number;
  nyFedRecessionOdds: number;
  us10yRealTips: number;
  goldPrice: number;
  dxy: number;
  usPmi: number;
  auGdpYoY: number;
  sgCpi: number;
  usCorePce: number;
}

export interface FxParameters {
  sofr: number;
  rba: number;
  sora: number;
  basisBps: number;
  sneerBandPct: number;
}

export interface RegimeZScoreInputs {
  growth: number;
  inflationPolicy: number;
  microEarnings: number;
  liquidityRealRates: number;
}

export interface ScenarioProbabilities {
  base: number;
  upside: number;
  downside: number;
}

export interface FourFactorScores {
  macro: number;
  fundamentals: number;
  valuation: number;
  momentum: number;
}

export interface AssetDefinition {
  id: string;
  sleeve: AssetSleeve;
  name: string;
  sub: string;
  defaultTactical: number;
  defaultMom: MomDirection;
  defaultStrategic: StrategicStance;
  ccy: CurrencyCode;
  localYield: number | null;
  /** True for floating-rate credit sleeves whose coupon resets with SOFR (e.g. Senior Direct Lending) */
  isFloatingRate?: boolean;
  /** Contractual spread over SOFR in bps when isFloatingRate is true */
  floatingSpreadBps?: number;
  metricLabel: string;
  defaultDriver: string;
  /** @deprecated Legacy static factor snapshot retained for type compatibility only; Pillar 3 derives M/F/V/T bottom-up from live engines and observable indicators. */
  baseFactors: FourFactorScores;
  /** How strongly asset macro score moves with Pillar 1 growth (+1 pro-cyclical, -1 defensive) */
  growthBeta: number;
  /** How strongly asset macro score moves with Pillar 1 inflation/policy comfort (+1 benefits from disinflation/dovish policy) */
  inflationBeta: number;
  /** How strongly asset macro score moves with Pillar 1 liquidity & real rates (+1 benefits from easier liquidity/lower real rates) */
  liquidityBeta: number;
  /** How strongly asset macro score moves with Pillar 2 crisis stress (-1 risk asset, +1 safe haven) */
  crisisBeta: number;
  /** 12M expected total return (%) in each scenario (SGD-hedged for FI & PC) */
  scenarioReturns: {
    base: number;
    upside: number;
    downside: number;
  };
}

export interface ScenarioDefinition {
  id: 'base' | 'upside' | 'downside';
  label: string;
  title: string;
  description: string;
  winners: string;
  defaultProb: number;
}

export interface RiskMatrixSeed {
  id: string;
  sleeve: string;
  trendLabel: string;
  trendScore: 'positive' | 'mixed' | 'negative';
  valuationLabel: string;
  valuationPercentile: number; // 0 = cheapest vs 10Y history, 100 = richest
  isSafeHaven?: boolean;
}

export const STANCE_LABELS = ['Strong UW', 'UW', 'Neutral', 'OW', 'Strong OW'] as const;

export const STANCE_BADGE_CLASSES = [
  'text-rose-700 bg-rose-50 border-rose-200',
  'text-orange-700 bg-orange-50 border-orange-200',
  'text-slate-700 bg-slate-100 border-slate-200',
  'text-blue-700 bg-blue-50 border-blue-200',
  'text-emerald-700 bg-emerald-50 border-emerald-200',
] as const;

export const BASELINE_ANCHORS: MarketAnchors = {
  asOf: 'Dec 5, 2026',
  asOfIso: '2026-12-05',
  us10y: 4.93,
  sg10y: 2.23,
  au10y: 4.86,
  usdSgdSpot: 1.2957,
  usdSgd5dRange: '1.2930 – 1.2958',
  audSgdSpot: 0.8529,
  audSgd5dRange: '0.8529 – 0.8585',
  sofr: 3.93,
  sora: 1.43,
  rba: 4.85,
  sp500: 7344.73,
  sp500FwdPe: 17.1,
  sgSti: 4972.75,
  vix: 19.74,
  usHyOasBps: 368,
  nyFedRecessionOdds: 17.8,
  us10yRealTips: 2.78,
  goldPrice: 3633.82,
  dxy: 104.68,
  usPmi: 52.2,
  auGdpYoY: 1.9,
  sgCpi: 1.9,
  usCorePce: 3.2,
};

export const DEFAULT_FX: FxParameters = {
  sofr: 3.93,
  rba: 4.85,
  sora: 1.43,
  basisBps: 0,
  sneerBandPct: 1.1,
};

/**
 * Calibrated Z-score inputs so Normal CDF maps cleanly to legacy Dec 5, 2026 sub-scores:
 * Macro Growth: 66/100, Inflation & Policy: 38/100, Micro/Earnings: 78/100, Liquidity & Real Rates: 44/100
 */
export const DEFAULT_REGIME_ZSCORES: RegimeZScoreInputs = {
  growth: 0.41,
  inflationPolicy: -0.31,
  microEarnings: 0.77,
  liquidityRealRates: -0.15,
};

export const REGIME_HISTORY_POINTS = [
  { label: '3M Ago', x: 72, y: 54 },
  { label: '1M Ago', x: 69, y: 60 },
] as const;

export const DEFAULT_SCENARIO_PROBS: ScenarioProbabilities = {
  base: 55,
  upside: 20,
  downside: 25,
};

export const SCENARIO_DEFINITIONS: ScenarioDefinition[] = [
  {
    id: 'base',
    label: 'Base Case',
    title: 'Higher-for-Longer Soft Landing',
    description:
      'Fed pauses near 4.25%; growth stays resilient (PMI >52) while earnings broaden beyond mega-cap tech. US 10Y ranges 4.5%–5.0%; USD/SGD hedge cost stays ~2.2%–2.6%.',
    winners: 'Senior Direct Lending, US IG, Quality US & Asia ex-JP Equities.',
    defaultProb: 55,
  },
  {
    id: 'upside',
    label: 'Upside Risk',
    title: 'AI Productivity Disinflation',
    description:
      'Core PCE cools toward 2.3% without job losses; Fed & RBA pivot to cuts in 2H27, lowering USD/SGD hedge costs and lifting equity multiples back toward 19x.',
    winners: 'US & China Growth Equities, Long-Duration US/AU Bonds.',
    defaultProb: 20,
  },
  {
    id: 'downside',
    label: 'Downside Risk',
    title: 'Sticky Inflation / Policy Mistake',
    description:
      'Core PCE stays >3.5%, forcing additional hikes; 10Y breaks 5.25%, HY OAS widens past 500 bps, and private credit borrower interest coverage comes under pressure.',
    winners: 'SG 10Y SGS, Short-Term Treasuries, Gold, Cash/SORA.',
    defaultProb: 25,
  },
];

export const RISK_MATRIX_SEEDS: RiskMatrixSeed[] = [
  {
    id: 'mx-us',
    sleeve: 'US Equities (S&P 500)',
    trendLabel: 'Pullback / Rebound',
    trendScore: 'mixed',
    valuationLabel: '17.1x (Below 10Y)',
    valuationPercentile: 32,
  },
  {
    id: 'mx-asia',
    sleeve: 'Asia ex-Japan',
    trendLabel: '+12.3% 1Y Positive',
    trendScore: 'positive',
    valuationLabel: 'Attractive Discount',
    valuationPercentile: 24,
  },
  {
    id: 'mx-sg',
    sleeve: 'Singapore (STI)',
    trendLabel: '-5.6% 1M Consolidation',
    trendScore: 'mixed',
    valuationLabel: 'High Div. Buffer',
    valuationPercentile: 44,
  },
  {
    id: 'mx-hy',
    sleeve: 'US HY Credit',
    trendLabel: 'Stable Spreads',
    trendScore: 'positive',
    valuationLabel: '368 bps (Mid-Tight)',
    valuationPercentile: 74,
  },
  {
    id: 'mx-gov',
    sleeve: 'Long Govies (US/SG/AU)',
    trendLabel: 'Yields Pressured',
    trendScore: 'negative',
    valuationLabel: 'High Real Yields',
    valuationPercentile: 22,
  },
  {
    id: 'mx-gold',
    sleeve: 'Gold ($3,633.82)',
    trendLabel: 'Strong Uptrend',
    trendScore: 'positive',
    valuationLabel: 'Extended / Hedge',
    valuationPercentile: 82,
    isSafeHaven: true,
  },
];

export const BASELINE_ASSETS: AssetDefinition[] = [
  {
    id: 'eq-us',
    sleeve: 'Equities',
    name: 'US Equities',
    sub: 'S&P 500 (7,344.73)',
    defaultTactical: 2,
    defaultMom: 'up',
    defaultStrategic: 'OW',
    ccy: 'USD',
    localYield: null,
    metricLabel: 'Fwd P/E 17.1x • NTM EPS +15.8%',
    defaultDriver:
      'Nov pullback compressed P/E below 19.8x 5Y avg; favor broadening beyond mega-cap tech.',
    baseFactors: { macro: 0.7, fundamentals: 1.0, valuation: 0.29, momentum: 0.05 },
    growthBeta: 0.85,
    inflationBeta: 0.3,
    liquidityBeta: 0.35,
    crisisBeta: -0.9,
    scenarioReturns: { base: 8.5, upside: 18.0, downside: -14.0 },
  },
  {
    id: 'eq-asia',
    sleeve: 'Equities',
    name: 'Asia ex-Japan Equities',
    sub: 'MSCI APxJ (872.51)',
    defaultTactical: 3,
    defaultMom: 'flat',
    defaultStrategic: 'OW',
    ccy: 'USD',
    localYield: null,
    metricLabel: 'Fwd P/E 12.4x • NTM EPS +13.5%',
    defaultDriver:
      'AI supply-chain earnings & India/ASEAN domestic growth offset strong USD headwinds.',
    baseFactors: { macro: 0.5, fundamentals: 0.69, valuation: 0.93, momentum: 0.59 },
    growthBeta: 0.8,
    inflationBeta: 0.25,
    liquidityBeta: 0.5,
    crisisBeta: -0.85,
    scenarioReturns: { base: 9.5, upside: 17.0, downside: -15.0 },
  },
  {
    id: 'eq-china',
    sleeve: 'Equities',
    name: 'China Equities',
    sub: 'CSI 300 / Offshore',
    defaultTactical: 2,
    defaultMom: 'flat',
    defaultStrategic: 'Neutral',
    ccy: 'CNY',
    localYield: null,
    metricLabel: 'Fwd P/E 10.2x • 3M Rev -0.5%',
    defaultDriver:
      'Selective tech/policy beneficiaries attractive, but await stronger fiscal consumption follow-through.',
    baseFactors: { macro: -0.2, fundamentals: 0.06, valuation: 0.82, momentum: -0.29 },
    growthBeta: 0.65,
    inflationBeta: 0.15,
    liquidityBeta: 0.45,
    crisisBeta: -0.75,
    scenarioReturns: { base: 5.0, upside: 20.0, downside: -16.0 },
  },
  {
    id: 'eq-sg',
    sleeve: 'Equities',
    name: 'Singapore Equities',
    sub: 'STI (4,972.75)',
    defaultTactical: 2,
    defaultMom: 'down',
    defaultStrategic: 'Neutral',
    ccy: 'SGD',
    localYield: null,
    metricLabel: 'Div 4.85% (+262 bps) • Fwd P/E 11.6x',
    defaultDriver:
      'Defensive bank/REIT dividend cushion anchors downside despite near-term US rate repricing.',
    baseFactors: { macro: 0.2, fundamentals: 0.53, valuation: 0.5, momentum: -0.65 },
    growthBeta: 0.45,
    inflationBeta: 0.25,
    liquidityBeta: 0.3,
    crisisBeta: -0.45,
    scenarioReturns: { base: 6.0, upside: 11.0, downside: -8.0 },
  },
  {
    id: 'fi-us',
    sleeve: 'Gov Rates',
    name: 'US Long-Term Gov Rates',
    sub: 'US 10Y Treasury',
    defaultTactical: 2,
    defaultMom: 'flat',
    defaultStrategic: 'Neutral',
    ccy: 'USD',
    localYield: 4.93,
    metricLabel: '4.93% USD',
    defaultDriver:
      'High 2.78% real yield is compelling, but Dec 10 FOMC & ~2.75% 1Y USD hedge cost cap SGD pickup.',
    baseFactors: { macro: -0.2, fundamentals: 0.29, valuation: 1.33, momentum: -0.69 },
    growthBeta: -0.6,
    inflationBeta: 0.75,
    liquidityBeta: 0.35,
    crisisBeta: 0.7,
    scenarioReturns: { base: 2.8, upside: 9.5, downside: -4.5 },
  },
  {
    id: 'fi-sg',
    sleeve: 'Gov Rates',
    name: 'Singapore Long-Term Gov Rates',
    sub: 'SG 10Y SGS',
    defaultTactical: 2,
    defaultMom: 'up',
    defaultStrategic: 'OW',
    ccy: 'SGD',
    localYield: 2.23,
    metricLabel: '2.23% SGD',
    defaultDriver:
      'Zero FX hedge drag, AAA ballast, and benign 1.90% SG CPI make SGS competitive vs. hedged foreign govies.',
    baseFactors: { macro: 0.8, fundamentals: 0.75, valuation: 0.45, momentum: 0.4 },
    growthBeta: -0.4,
    inflationBeta: 0.55,
    liquidityBeta: 0.3,
    crisisBeta: 0.85,
    scenarioReturns: { base: 3.1, upside: 6.5, downside: 4.2 },
  },
  {
    id: 'fi-au',
    sleeve: 'Gov Rates',
    name: 'Australia Long-Term Gov Rates',
    sub: 'AU 10Y ACGB',
    defaultTactical: 1,
    defaultMom: 'down',
    defaultStrategic: 'Neutral',
    ccy: 'AUD',
    localYield: 4.86,
    metricLabel: '4.86% AUD',
    defaultDriver:
      'RBA at 4.85% creates steep AUD/SGD hedge cost (~2.98%), pushing multiplicative hedged yield below SG 10Y SGS.',
    baseFactors: { macro: -0.5, fundamentals: -0.63, valuation: 0.3, momentum: -0.82 },
    growthBeta: -0.5,
    inflationBeta: 0.75,
    liquidityBeta: 0.3,
    crisisBeta: 0.4,
    scenarioReturns: { base: 1.5, upside: 8.0, downside: -5.5 },
  },
  {
    id: 'cr-ig',
    sleeve: 'Credit',
    name: 'Investment Grade Credit',
    sub: 'US / Global IG (OAS 99 bps)',
    defaultTactical: 2,
    defaultMom: 'up',
    defaultStrategic: 'OW',
    ccy: 'USD',
    localYield: 5.92,
    metricLabel: '5.92% USD • OAS 99 bps',
    defaultDriver:
      'Quality carry delivers ~+78 bps SGD-hedged pickup over SG 10Y SGS after -2.75% USD hedge cost, tempered by tight 99 bps OAS.',
    baseFactors: { macro: 0.9, fundamentals: 1.6, valuation: 0.77, momentum: 0.67 },
    growthBeta: 0.25,
    inflationBeta: 0.45,
    liquidityBeta: 0.3,
    crisisBeta: -0.3,
    scenarioReturns: { base: 4.2, upside: 8.5, downside: -3.5 },
  },
  {
    id: 'cr-hy',
    sleeve: 'Credit',
    name: 'High Yield Credit',
    sub: 'US / Global HY (OAS 368 bps)',
    defaultTactical: 2,
    defaultMom: 'flat',
    defaultStrategic: 'Neutral',
    ccy: 'USD',
    localYield: 8.61,
    metricLabel: '8.61% USD • OAS 368 bps',
    defaultDriver:
      'Attractive hedged yield, but mid-tight spreads leave modest cushion if sticky inflation slows growth.',
    baseFactors: { macro: 0.1, fundamentals: 0.9, valuation: -0.58, momentum: -0.28 },
    growthBeta: 0.65,
    inflationBeta: 0.25,
    liquidityBeta: 0.45,
    crisisBeta: -0.85,
    scenarioReturns: { base: 5.8, upside: 10.5, downside: -10.0 },
  },
  {
    id: 'pc-sdl',
    sleeve: 'Private Credit',
    name: 'Senior Direct Lending (PC)',
    sub: 'Floating Rate (SOFR + 500 bps)',
    defaultTactical: 3,
    defaultMom: 'flat',
    defaultStrategic: 'OW',
    ccy: 'USD',
    localYield: 9.51,
    isFloatingRate: true,
    floatingSpreadBps: 500,
    metricLabel: '9.51% Gross USD (1Y SOFR+500) • ICR 1.75x',
    defaultDriver:
      'Top SGD-hedged income sleeve (~6.50% hedged) with tenor-matched floating SOFR+500 protection; monitor borrower ICR discipline.',
    baseFactors: { macro: 0.8, fundamentals: 1.24, valuation: 0.84, momentum: 1.15 },
    growthBeta: 0.35,
    inflationBeta: 0.1,
    liquidityBeta: 0.35,
    crisisBeta: -0.45,
    scenarioReturns: { base: 6.8, upside: 7.5, downside: 1.2 },
  },
];
