import type { RegimeZScoreInputs } from './baselineDec2026';

export type RegimeSubScoreId = keyof RegimeZScoreInputs;
export type RegimeHorizon = '3y' | '1y';

export interface MacroIndicatorDef {
  id: string;
  subScoreId: RegimeSubScoreId;
  name: string;
  shortName: string;
  region: 'US' | 'SG' | 'AU' | 'APAC' | 'Global';
  unit: '%' | 'pts' | 'bps' | 'x' | 'idx';
  decimals: number;
  /** Whether positive values should display an explicit leading '+' sign */
  signed?: boolean;
  /** Observed baseline reading as of Dec 5, 2026 */
  currentValue: number;
  /** Historical reading 3 years ago (Dec 2023) */
  threeYearAgoValue: number;
  /** 10-year structural cycle mean (mu) */
  mean10Y: number;
  /** 10-year structural cycle standard deviation (sigma) */
  std10Y: number;
  /** +1 = higher value is supportive/bullish; -1 = higher value is restrictive/inflationary */
  polarity: 1 | -1;
  /** Weight within its sub-score (weights per subScoreId sum to 1.0) */
  weight: number;
  /** Interactive What-If bounds */
  min: number;
  max: number;
  step: number;
  source: string;
  seriesCode: string;
  asOf: string;
}

export interface HistoricalRegimeSnapshot {
  id: '3y' | '2y' | '1y' | '6m';
  label: string;
  shortLabel: string;
  dateLabel: string;
  narrative: string;
  values: Record<string, number>;
}

/**
 * 16 actual macro, inflation, corporate earnings, and liquidity indicators
 * anchored to Dec 5, 2026 (SGD Multi-Asset CIO Lens).
 *
 * Calibrated so weighted Composite Z-Score Normal-CDF Diffusion reproduces
 * exact Dec 5, 2026 baseline parity:
 *   Macro Growth = 66 | Inflation & Policy = 38 (Y = 62) | Micro/Earnings = 78 | Liquidity = 44
 */
export const REGIME_INDICATORS: MacroIndicatorDef[] = [
  // ── 1. Macro Growth (drives 2x2 Quadrant X-Axis) ──
  {
    id: 'us-pmi',
    subScoreId: 'growth',
    name: 'US Composite / Mfg PMI',
    shortName: 'US PMI',
    region: 'US',
    unit: 'pts',
    decimals: 1,
    currentValue: 54.6,
    threeYearAgoValue: 50.9,
    mean10Y: 52.0,
    std10Y: 4.0,
    polarity: 1,
    weight: 0.35,
    min: 40,
    max: 65,
    step: 0.1,
    source: 'ISM / S&P Global',
    seriesCode: 'ISM_COMP_PMI',
    asOf: 'Nov 2026',
  },
  {
    id: 'sg-gdp',
    subScoreId: 'growth',
    name: 'Singapore Real GDP YoY',
    shortName: 'SG GDP',
    region: 'SG',
    unit: '%',
    decimals: 1,
    currentValue: 3.6,
    threeYearAgoValue: 2.2,
    mean10Y: 2.6,
    std10Y: 2.1,
    polarity: 1,
    weight: 0.2,
    min: -3,
    max: 8,
    step: 0.1,
    source: 'MTI / SingStat',
    seriesCode: 'SINGSTAT_M015791',
    asOf: 'Q3 2026',
  },
  {
    id: 'au-gdp',
    subScoreId: 'growth',
    name: 'Australia Real GDP YoY',
    shortName: 'AU GDP',
    region: 'AU',
    unit: '%',
    decimals: 1,
    currentValue: 1.9,
    threeYearAgoValue: 1.6,
    mean10Y: 2.3,
    std10Y: 1.2,
    polarity: 1,
    weight: 0.2,
    min: -2,
    max: 6,
    step: 0.1,
    source: 'ABS National Accounts',
    seriesCode: 'ABS_GDP_YOY',
    asOf: 'Q3 2026',
  },
  {
    id: 'asia-pmi',
    subScoreId: 'growth',
    name: 'Asia ex-JP Composite PMI',
    shortName: 'Asia PMI',
    region: 'APAC',
    unit: 'pts',
    decimals: 1,
    currentValue: 52.3,
    threeYearAgoValue: 52.0,
    mean10Y: 51.0,
    std10Y: 2.2,
    polarity: 1,
    weight: 0.25,
    min: 42,
    max: 60,
    step: 0.1,
    source: 'S&P Global / Caixin',
    seriesCode: 'SPG_APXJ_PMI',
    asOf: 'Nov 2026',
  },

  // ── 2. Inflation & Policy Comfort (100 - Score drives 2x2 Quadrant Y-Axis) ──
  {
    id: 'us-core-pce',
    subScoreId: 'inflationPolicy',
    name: 'US Core PCE Inflation YoY',
    shortName: 'US Core PCE',
    region: 'US',
    unit: '%',
    decimals: 1,
    currentValue: 3.2,
    threeYearAgoValue: 2.9,
    mean10Y: 2.4,
    std10Y: 1.2,
    polarity: -1,
    weight: 0.35,
    min: 1.0,
    max: 6.0,
    step: 0.1,
    source: 'BEA / FRED',
    seriesCode: 'FRED:PCEPILFE',
    asOf: 'Oct 2026',
  },
  {
    id: 'sg-core-cpi',
    subScoreId: 'inflationPolicy',
    name: 'Singapore Core CPI YoY',
    shortName: 'SG Core CPI',
    region: 'SG',
    unit: '%',
    decimals: 1,
    currentValue: 1.9,
    threeYearAgoValue: 3.3,
    mean10Y: 2.1,
    std10Y: 1.3,
    polarity: -1,
    weight: 0.25,
    min: -0.5,
    max: 6.0,
    step: 0.1,
    source: 'MAS / SingStat',
    seriesCode: 'SINGSTAT_M213801',
    asOf: 'Oct 2026',
  },
  {
    id: 'us-5y5y',
    subScoreId: 'inflationPolicy',
    name: 'US 5Y5Y Forward Breakeven',
    shortName: 'US 5Y5Y BEI',
    region: 'US',
    unit: '%',
    decimals: 2,
    currentValue: 2.33,
    threeYearAgoValue: 2.21,
    mean10Y: 2.25,
    std10Y: 0.3,
    polarity: -1,
    weight: 0.2,
    min: 1.5,
    max: 3.5,
    step: 0.02,
    source: 'FRED',
    seriesCode: 'FRED:T5YIFR',
    asOf: 'Dec 5, 2026',
  },
  {
    id: 'policy-bias',
    subScoreId: 'inflationPolicy',
    name: '1Y Policy Path Bias (2Y − SOFR)',
    shortName: 'Policy Bias',
    region: 'US',
    unit: 'bps',
    decimals: 0,
    signed: true,
    currentValue: 5,
    threeYearAgoValue: -115,
    mean10Y: -15,
    std10Y: 65,
    polarity: -1,
    weight: 0.2,
    min: -200,
    max: 150,
    step: 5,
    source: 'US Treasury / OIS',
    seriesCode: 'FRED:DGS2-SOFR',
    asOf: 'Dec 5, 2026',
  },

  // ── 3. Micro / Corporate Earnings (Bottom-Up Confirmation) ──
  {
    id: 'sp500-eps-yoy',
    subScoreId: 'microEarnings',
    name: 'S&P 500 Quarterly EPS YoY',
    shortName: 'S&P EPS YoY',
    region: 'US',
    unit: '%',
    decimals: 1,
    currentValue: 32.9,
    threeYearAgoValue: 4.2,
    mean10Y: 10.0,
    std10Y: 18.0,
    polarity: 1,
    weight: 0.25,
    min: -25,
    max: 45,
    step: 0.5,
    source: 'FactSet Earnings Insight',
    seriesCode: 'FACTSET_SPX_EPS_YOY',
    asOf: 'Q3 2026',
  },
  {
    id: 'sp500-eps-beat',
    subScoreId: 'microEarnings',
    name: 'S&P 500 EPS Beat Rate',
    shortName: 'EPS Beat %',
    region: 'US',
    unit: '%',
    decimals: 1,
    currentValue: 84.0,
    threeYearAgoValue: 75.0,
    mean10Y: 77.0,
    std10Y: 7.0,
    polarity: 1,
    weight: 0.25,
    min: 55,
    max: 95,
    step: 0.5,
    source: 'FactSet Earnings Insight',
    seriesCode: 'FACTSET_SPX_BEAT',
    asOf: 'Q3 2026',
  },
  {
    id: 'sp500-fwd-pe',
    subScoreId: 'microEarnings',
    name: 'S&P 500 Forward 12M P/E',
    shortName: 'S&P Fwd P/E',
    region: 'US',
    unit: 'x',
    decimals: 1,
    currentValue: 17.1,
    threeYearAgoValue: 19.5,
    mean10Y: 19.8,
    std10Y: 3.2,
    polarity: -1,
    weight: 0.25,
    min: 12,
    max: 26,
    step: 0.1,
    source: 'FactSet / Bloomberg',
    seriesCode: 'SPX_NTM_PE',
    asOf: 'Dec 5, 2026',
  },
  {
    id: 'apxj-eps-rev',
    subScoreId: 'microEarnings',
    name: 'Asia ex-JP 3M EPS Revision Breadth',
    shortName: 'APxJ EPS Rev',
    region: 'APAC',
    unit: '%',
    decimals: 1,
    signed: true,
    currentValue: 0.3,
    threeYearAgoValue: -4.5,
    mean10Y: 0.5,
    std10Y: 9.0,
    polarity: 1,
    weight: 0.25,
    min: -25,
    max: 25,
    step: 0.5,
    source: 'MSCI / LSEG IBES',
    seriesCode: 'IBES_APXJ_REV3M',
    asOf: 'Nov 2026',
  },

  // ── 4. Liquidity & Real Rates (Global + SGD Financial Conditions) ──
  {
    id: 'us-10y-real',
    subScoreId: 'liquidityRealRates',
    name: 'US 10Y Real TIPS Yield',
    shortName: 'US 10Y Real',
    region: 'US',
    unit: '%',
    decimals: 2,
    currentValue: 2.78,
    threeYearAgoValue: 1.72,
    mean10Y: 1.25,
    std10Y: 1.15,
    polarity: -1,
    weight: 0.25,
    min: -1.0,
    max: 4.0,
    step: 0.05,
    source: 'FRED',
    seriesCode: 'FRED:DFII10',
    asOf: 'Dec 5, 2026',
  },
  {
    id: 'dxy',
    subScoreId: 'liquidityRealRates',
    name: 'US Dollar Index (DXY)',
    shortName: 'DXY',
    region: 'Global',
    unit: 'idx',
    decimals: 2,
    currentValue: 104.68,
    threeYearAgoValue: 101.33,
    mean10Y: 99.5,
    std10Y: 6.5,
    polarity: -1,
    weight: 0.25,
    min: 88,
    max: 116,
    step: 0.25,
    source: 'ICE / FRED',
    seriesCode: 'FRED:DTWEXBGS',
    asOf: 'Dec 5, 2026',
  },
  {
    id: 'us-hy-oas',
    subScoreId: 'liquidityRealRates',
    name: 'US High Yield Credit OAS',
    shortName: 'US HY OAS',
    region: 'US',
    unit: 'bps',
    decimals: 0,
    currentValue: 368,
    threeYearAgoValue: 334,
    mean10Y: 435,
    std10Y: 115,
    polarity: -1,
    weight: 0.25,
    min: 220,
    max: 850,
    step: 5,
    source: 'ICE BofA / FRED',
    seriesCode: 'FRED:BAMLH0A0HYM2',
    asOf: 'Dec 5, 2026',
  },
  {
    id: 'sg-sora',
    subScoreId: 'liquidityRealRates',
    name: 'Singapore 3M Compounded SORA',
    shortName: 'SG SORA',
    region: 'SG',
    unit: '%',
    decimals: 2,
    currentValue: 1.43,
    threeYearAgoValue: 3.71,
    mean10Y: 2.45,
    std10Y: 1.1,
    polarity: -1,
    weight: 0.25,
    min: 0.25,
    max: 4.5,
    step: 0.05,
    source: 'MAS Open Data',
    seriesCode: 'MAS:SORA_3M',
    asOf: 'Dec 5, 2026',
  },
];

export const DEFAULT_REGIME_INDICATOR_VALUES: Record<string, number> =
  Object.fromEntries(REGIME_INDICATORS.map((ind) => [ind.id, ind.currentValue]));

/**
 * Curated 3-Year Historical Macro Snapshots (3Y Ago -> 2Y Ago -> 1Y Ago -> 6M Ago).
 * Each snapshot runs through the exact same Z-Score Diffusion engine as Today,
 * guaranteeing 100% methodological consistency along the 2x2 quadrant trajectory.
 */
export const REGIME_HISTORICAL_SNAPSHOTS: HistoricalRegimeSnapshot[] = [
  {
    id: '3y',
    label: "3Y Ago (Dec '23)",
    shortLabel: '3Y Ago',
    dateLabel: 'Dec 2023',
    narrative:
      'Post-hike stagflation exit: global PMIs bottoming near 50 with still-elevated SG Core CPI (3.3%) & US Core PCE (2.9%) as Fed pivot pricing begins.',
    values: {
      'us-pmi': 50.9,
      'sg-gdp': 2.2,
      'au-gdp': 1.6,
      'asia-pmi': 52.0,
      'us-core-pce': 2.9,
      'sg-core-cpi': 3.3,
      'us-5y5y': 2.21,
      'policy-bias': -115,
      'sp500-eps-yoy': 4.2,
      'sp500-eps-beat': 75.0,
      'sp500-fwd-pe': 19.5,
      'apxj-eps-rev': -4.5,
      'us-10y-real': 1.72,
      dxy: 101.33,
      'us-hy-oas': 334,
      'sg-sora': 3.71,
    },
  },
  {
    id: '2y',
    label: "2Y Ago (Dec '24)",
    shortLabel: '2Y Ago',
    dateLabel: 'Dec 2024',
    narrative:
      'Goldilocks soft landing: resilient US & Singapore growth paired with cooling core inflation and initial central bank easing.',
    values: {
      'us-pmi': 53.5,
      'sg-gdp': 4.3,
      'au-gdp': 1.3,
      'asia-pmi': 52.4,
      'us-core-pce': 2.8,
      'sg-core-cpi': 1.8,
      'us-5y5y': 2.24,
      'policy-bias': -45,
      'sp500-eps-yoy': 14.8,
      'sp500-eps-beat': 78.0,
      'sp500-fwd-pe': 21.4,
      'apxj-eps-rev': 1.2,
      'us-10y-real': 2.21,
      dxy: 108.48,
      'us-hy-oas': 292,
      'sg-sora': 3.07,
    },
  },
  {
    id: '1y',
    label: "1Y Ago (Dec '25)",
    shortLabel: '1Y Ago',
    dateLabel: 'Dec 2025',
    narrative:
      'Early Reflation shift: AI capex & fiscal impulse lift US/APAC PMIs while sticky services inflation stalls rate cuts.',
    values: {
      'us-pmi': 55.2,
      'sg-gdp': 3.8,
      'au-gdp': 2.1,
      'asia-pmi': 52.5,
      'us-core-pce': 2.9,
      'sg-core-cpi': 2.0,
      'us-5y5y': 2.29,
      'policy-bias': -20,
      'sp500-eps-yoy': 19.5,
      'sp500-eps-beat': 80.5,
      'sp500-fwd-pe': 20.6,
      'apxj-eps-rev': 2.8,
      'us-10y-real': 2.38,
      dxy: 105.2,
      'us-hy-oas': 318,
      'sg-sora': 2.15,
    },
  },
  {
    id: '6m',
    label: "6M Ago (Jun '26)",
    shortLabel: '6M Ago',
    dateLabel: 'Jun 2026',
    narrative:
      'Peak cycle expansion: broad PMI acceleration pushes Growth to cycle highs as hawkish Fed/RBA holds lift inflation pressure.',
    values: {
      'us-pmi': 56.2,
      'sg-gdp': 4.1,
      'au-gdp': 2.2,
      'asia-pmi': 52.9,
      'us-core-pce': 3.0,
      'sg-core-cpi': 2.0,
      'us-5y5y': 2.31,
      'policy-bias': -5,
      'sp500-eps-yoy': 26.4,
      'sp500-eps-beat': 82.0,
      'sp500-fwd-pe': 19.2,
      'apxj-eps-rev': 3.1,
      'us-10y-real': 2.52,
      dxy: 103.9,
      'us-hy-oas': 338,
      'sg-sora': 1.68,
    },
  },
];

export function formatIndicatorValue(
  value: number,
  unit: MacroIndicatorDef['unit'],
  decimals: number,
  signed = false
): string {
  const prefix = signed && value > 0 ? '+' : '';
  const fixed = `${prefix}${value.toFixed(decimals)}`;
  switch (unit) {
    case '%':
      return `${fixed}%`;
    case 'bps':
      return `${prefix}${Math.round(value)} bps`;
    case 'x':
      return `${fixed}x`;
    case 'pts':
    case 'idx':
    default:
      return fixed;
  }
}
