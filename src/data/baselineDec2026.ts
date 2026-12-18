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
  msciApxj: number;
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

export type MatrixAssetClass =
  | 'equity-growth'
  | 'equity-defensive'
  | 'credit-hy'
  | 'sovereign-rates'
  | 'safe-haven';

export interface RiskMatrixSeed {
  id: string;
  sleeve: string;
  assetClass?: MatrixAssetClass;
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
  asOf: 'Dec 17, 2026',
  asOfIso: '2026-12-17',
  us10y: 4.99,
  sg10y: 2.14,
  au10y: 4.81,
  usdSgdSpot: 1.3028,
  usdSgd5dRange: '1.2914 – 1.3045',
  audSgdSpot: 0.8398,
  audSgd5dRange: '0.8335 – 0.8523',
  sofr: 4.2,
  sora: 1.48,
  rba: 4.85,
  sp500: 7196.6,
  sp500FwdPe: 17.1,
  msciApxj: 814.77,
  sgSti: 4687.85,
  vix: 20.38,
  usHyOasBps: 389,
  nyFedRecessionOdds: 0.8,
  us10yRealTips: 2.84,
  goldPrice: 3713.3,
  dxy: 106.06,
  usPmi: 51.3,
  auGdpYoY: 1.9,
  sgCpi: 1.5,
  usCorePce: 3.3,
};

/** Formats 'Dec 11, 2026' -> 'Dec 11' for compact labels and tooltips */
export function formatShortAsOf(asOf: string = BASELINE_ANCHORS.asOf): string {
  return asOf.replace(/,\s*\d{4}$/, '');
}

/** Formats '2026-12-11' -> "Dec '26" for trajectory & chart labels */
export function formatMonthShort(asOfIso: string = BASELINE_ANCHORS.asOfIso): string {
  const parts = asOfIso.split('-');
  const year = parts[0]?.slice(-2) ?? '26';
  const monthIdx = Number(parts[1]) - 1;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const mon = months[monthIdx] ?? 'Dec';
  return `${mon} '${year}`;
}

export const DEFAULT_FX: FxParameters = {
  sofr: 4.2,
  rba: 4.85,
  sora: 1.48,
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
      'Following the Dec 10 FOMC +25 bps hike (4.00–4.25%), Fed pauses into 1H27; growth cools to moderate expansion (US Flash PMI 51.3) while earnings broaden. US 10Y ranges 4.5%–5.0%; USD/SGD 1Y hedge cost holds ~2.75%.',
    winners: 'Senior Direct Lending, US IG, Quality US & Asia ex-JP Equities.',
    defaultProb: 55,
  },
  {
    id: 'upside',
    label: 'Upside Risk',
    title: 'AI Productivity Disinflation',
    description:
      'Core PCE cools from 3.3% toward 2.3% without job losses; Fed & RBA pivot to cuts in 2H27, lowering USD/SGD hedge costs and lifting equity multiples from 17.1x back toward 19x.',
    winners: 'US & China Growth Equities, Long-Duration US/AU Bonds.',
    defaultProb: 20,
  },
  {
    id: 'downside',
    label: 'Downside Risk',
    title: 'Sticky Inflation / Policy Mistake',
    description:
      'Core PCE stays >3.5%, forcing additional hikes beyond 4.25%; US 10Y breaks 5.25%, HY OAS widens past 500 bps, and private credit borrower interest coverage comes under pressure.',
    winners: 'SG 10Y SGS, Short-Term Treasuries, Gold, Cash/SORA.',
    defaultProb: 25,
  },
];

export const RISK_MATRIX_SEEDS: RiskMatrixSeed[] = [
  {
    id: 'mx-us',
    sleeve: 'US Equities (S&P 500)',
    assetClass: 'equity-growth',
    trendLabel: '-2.4% vs 200D',
    trendScore: 'negative',
    valuationLabel: '17.1x (Below 10Y)',
    valuationPercentile: 36,
  },
  {
    id: 'mx-asia',
    sleeve: 'Asia ex-Japan',
    assetClass: 'equity-growth',
    trendLabel: '-10.4% vs 200D',
    trendScore: 'negative',
    valuationLabel: '11.7x (Discount)',
    valuationPercentile: 18,
  },
  {
    id: 'mx-sg',
    sleeve: 'Singapore (STI)',
    assetClass: 'equity-defensive',
    trendLabel: '-10.9% vs 200D',
    trendScore: 'negative',
    valuationLabel: '11.6x (Div. Buffer)',
    valuationPercentile: 42,
  },
  {
    id: 'mx-hy',
    sleeve: 'US HY Credit',
    assetClass: 'credit-hy',
    trendLabel: '+119 bps 3M (Widening)',
    trendScore: 'negative',
    valuationLabel: '389 bps (Fair)',
    valuationPercentile: 61,
  },
  {
    id: 'mx-gov',
    sleeve: 'Long Govies (US/SG/AU)',
    assetClass: 'sovereign-rates',
    trendLabel: 'MOVE 88 (Stabilizing)',
    trendScore: 'mixed',
    valuationLabel: 'Real 2.84% (Cheap)',
    valuationPercentile: 12,
  },
  {
    id: 'mx-gold',
    sleeve: 'Gold ($3,713)',
    assetClass: 'safe-haven',
    trendLabel: '-14.2% vs 200D',
    trendScore: 'negative',
    valuationLabel: 'Liquidation Watch',
    valuationPercentile: 32,
    isSafeHaven: true,
  },
];

export const BASELINE_ASSETS: AssetDefinition[] = [
  {
    id: 'eq-us',
    sleeve: 'Equities',
    name: 'US Equities',
    sub: 'S&P 500 (7,196.60)',
    defaultTactical: 2,
    defaultMom: 'down',
    defaultStrategic: 'OW',
    ccy: 'USD',
    localYield: null,
    metricLabel: 'Fwd P/E 17.1x • NTM EPS +16.8%',
    defaultDriver:
      'Chip-led +3.2% rebound lifted S&P 500 back toward 200D SMA (-2.4%) at 17.1x Fwd P/E with resilient +16.8% NTM EPS growth.',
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
    sub: 'MSCI APxJ (814.77)',
    defaultTactical: 2,
    defaultMom: 'down',
    defaultStrategic: 'OW',
    ccy: 'USD',
    localYield: null,
    metricLabel: 'Fwd P/E 11.7x • NTM EPS +14.2%',
    defaultDriver:
      'Deep 11.7x valuation discount and AI supply-chain EPS cushion strong USD & regional technical pullback (-10.4% vs 200D).',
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
    defaultMom: 'down',
    defaultStrategic: 'Neutral',
    ccy: 'CNY',
    localYield: null,
    metricLabel: 'Fwd P/E 9.4x • 3M Rev -1.2%',
    defaultDriver:
      'Deep 9.4x value floor, but -14.5% trend below 200D and negative EPS revisions warrant patience pending fiscal follow-through.',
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
    sub: 'STI (4,687.85)',
    defaultTactical: 2,
    defaultMom: 'down',
    defaultStrategic: 'Neutral',
    ccy: 'SGD',
    localYield: null,
    metricLabel: 'Div 4.87% (+273 bps) • Fwd P/E 11.6x',
    defaultDriver:
      'Defensive 4.87% bank/REIT dividend yield cushions downside after bank-led pullback (-10.9% vs 200D) and benign 1.5% SG Core CPI.',
    baseFactors: { macro: 0.2, fundamentals: 0.53, valuation: 0.5, momentum: -0.65 },
    growthBeta: 0.55,
    inflationBeta: -0.05,
    liquidityBeta: 0.3,
    crisisBeta: -0.5,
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
    localYield: 4.99,
    metricLabel: '4.99% USD',
    defaultDriver:
      'Compelling 2.84% real yield near 5.0% nominal, but ~2.75% 1Y USD hedge cost keeps SGD-hedged yield near SG 10Y SGS.',
    baseFactors: { macro: -0.2, fundamentals: 0.29, valuation: 1.33, momentum: -0.69 },
    growthBeta: -0.6,
    inflationBeta: 0.75,
    liquidityBeta: 0.35,
    crisisBeta: 0.7,
    scenarioReturns: { base: 2.1, upside: 9.5, downside: -4.5 },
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
    localYield: 2.14,
    metricLabel: '2.14% SGD',
    defaultDriver:
      'Zero FX hedge drag, AAA ballast, and cooling 1.50% SG Core CPI (+0.64% real yield) keep SGS competitive vs. hedged foreign govies.',
    baseFactors: { macro: 0.8, fundamentals: 0.75, valuation: 0.45, momentum: 0.4 },
    growthBeta: -0.4,
    inflationBeta: 0.55,
    liquidityBeta: 0.3,
    crisisBeta: 0.85,
    scenarioReturns: { base: 3.1, upside: 6.5, downside: -1.8 },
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
    localYield: 4.81,
    metricLabel: '4.81% AUD',
    defaultDriver:
      'RBA 4.85% hold (Dec 8) creates steep AUD/SGD hedge drag (~2.90%), pushing multiplicative hedged yield (~1.77%) well below SG 10Y SGS.',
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
    sub: 'US / Global IG (OAS 104 bps)',
    defaultTactical: 2,
    defaultMom: 'flat',
    defaultStrategic: 'OW',
    ccy: 'USD',
    localYield: 5.91,
    metricLabel: '5.91% USD • OAS 104 bps',
    defaultDriver:
      'Quality carry delivers ~+85 bps SGD-hedged pickup over SG 10Y SGS after -2.75% 1Y USD hedge cost, with OAS at 104 bps.',
    baseFactors: { macro: 0.9, fundamentals: 1.6, valuation: 0.77, momentum: 0.67 },
    growthBeta: 0.25,
    inflationBeta: 0.45,
    liquidityBeta: 0.3,
    crisisBeta: -0.3,
    scenarioReturns: { base: 3.2, upside: 8.5, downside: -3.5 },
  },
  {
    id: 'cr-hy',
    sleeve: 'Credit',
    name: 'High Yield Credit',
    sub: 'US / Global HY (OAS 389 bps)',
    defaultTactical: 2,
    defaultMom: 'down',
    defaultStrategic: 'Neutral',
    ccy: 'USD',
    localYield: 8.6,
    metricLabel: '8.60% USD • OAS 389 bps',
    defaultDriver:
      'Solid hedged carry, but +119 bps 3M OAS widening to 389 bps warrants selectivity post-FOMC hike.',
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
    defaultTactical: 2,
    defaultMom: 'flat',
    defaultStrategic: 'OW',
    ccy: 'USD',
    localYield: 9.55,
    isFloatingRate: true,
    floatingSpreadBps: 500,
    metricLabel: '9.55% Gross USD (1Y SOFR+500) • ICR 1.78x',
    defaultDriver:
      'Top SGD-hedged income sleeve (~6.53% hedged, +439 bps vs SG 10Y) with tenor-matched floating SOFR+500 protection and resilient 1.78x ICR.',
    baseFactors: { macro: 0.37, fundamentals: 0.44, valuation: 0.68, momentum: -1.08 },
    growthBeta: 0.35,
    inflationBeta: -0.05,
    liquidityBeta: 0.15,
    crisisBeta: -0.45,
    scenarioReturns: { base: 6.5, upside: 5.4, downside: 2.2 },
  },
];
