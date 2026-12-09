import type { RegimeZScoreInputs } from './baselineDec2026';

export type RegimeSubScoreId = keyof RegimeZScoreInputs;
export type RegimeHorizon = '3y' | '1y';
export type IndicatorScale = 'linear' | 'log';

export interface MacroIndicatorDef {
  id: string;
  subScoreId: RegimeSubScoreId;
  name: string;
  shortName: string;
  region: 'US' | 'SG' | 'APAC' | 'Global';
  unit: '%' | 'pts' | 'bps' | 'x' | 'idx';
  decimals: number;
  /** Whether positive values should display an explicit leading '+' sign */
  signed?: boolean;
  /** Standardization scale: linear (default) or log-normal for right-skewed spreads */
  scale: IndicatorScale;
  /** Observed baseline reading as of Dec 5, 2026 */
  currentValue: number;
  /** Historical reading 3 years ago (Dec 2023) */
  threeYearAgoValue: number;
  /** Structural cycle / central-bank mandate anchor (mu) */
  mean10Y: number;
  /** Structural standard deviation (sigma; log-space sigma when scale === 'log') */
  std10Y: number;
  /** Provenance label explaining the structural anchor (e.g. 'Fed 2.0% Mandate') */
  anchorBasis: string;
  /** +1 = higher value is supportive/bullish; -1 = higher value is restrictive/inflationary */
  polarity: 1 | -1;
  /** Weight within its sub-score (weights per subScoreId sum strictly to 1.0) */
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

export interface HistoricalRegimeAnchor {
  id: 'dec-2017' | 'apr-2020' | 'jun-2021' | 'oct-2022';
  label: string;
  shortLabel: string;
  dateLabel: string;
  expectedRegime: 'Goldilocks' | 'Slowdown' | 'Reflation / Late-Cycle' | 'Stagflation';
  narrative: string;
  values: Record<string, number>;
}

/**
 * 16 institutional macro, inflation, corporate earnings, and liquidity indicators
 * anchored to Dec 5, 2026 (SGD Multi-Asset CIO Lens).
 *
 * Calibrated to central-bank mandates and 15Y–20Y structural norms rather than
 * COVID-distorted 10Y means; standalone China macro is excluded (isolated in Pillar 3).
 */
export const REGIME_INDICATORS: MacroIndicatorDef[] = [
  // ── A. Macro Growth (subScoreId: 'growth' — drives 2x2 Quadrant X-Axis) ──
  {
    id: 'us-pmi',
    subScoreId: 'growth',
    name: 'S&P Global US Composite PMI',
    shortName: 'US PMI',
    region: 'US',
    unit: 'pts',
    decimals: 1,
    scale: 'linear',
    currentValue: 54.6,
    threeYearAgoValue: 50.9,
    mean10Y: 51.5,
    std10Y: 3.2,
    anchorBasis: '20Y Expansion Norm',
    polarity: 1,
    weight: 0.25,
    min: 25,
    max: 68,
    step: 0.1,
    source: 'S&P Global',
    seriesCode: 'SPG_US_COMP_PMI',
    asOf: 'Nov 2026',
  },
  {
    id: 'us-cfnai',
    subScoreId: 'growth',
    name: 'Chicago Fed National Activity (3M Avg)',
    shortName: 'US CFNAI',
    region: 'US',
    unit: 'idx',
    decimals: 2,
    signed: true,
    scale: 'linear',
    currentValue: 0.22,
    threeYearAgoValue: -0.12,
    mean10Y: 0.0,
    std10Y: 0.45,
    anchorBasis: 'US Trend = 0.00',
    polarity: 1,
    weight: 0.25,
    min: -2.5,
    max: 2.0,
    step: 0.02,
    source: 'Chicago Fed / FRED',
    seriesCode: 'FRED:CFNAIMA3',
    asOf: 'Oct 2026',
  },
  {
    id: 'dm-ex-us-pmi',
    subScoreId: 'growth',
    name: 'DM ex-US Composite PMI (EZ/JP/UK)',
    shortName: 'DM ex-US PMI',
    region: 'Global',
    unit: 'pts',
    decimals: 1,
    scale: 'linear',
    currentValue: 51.8,
    threeYearAgoValue: 48.2,
    mean10Y: 51.0,
    std10Y: 3.0,
    anchorBasis: '20Y DM Expansion Norm',
    polarity: 1,
    weight: 0.25,
    min: 20,
    max: 65,
    step: 0.1,
    source: 'S&P Global / HCOB',
    seriesCode: 'SPG_DM_EX_US_PMI',
    asOf: 'Nov 2026',
  },
  {
    id: 'sg-sipmm-pmi',
    subScoreId: 'growth',
    name: 'Singapore SIPMM Manufacturing PMI',
    shortName: 'SG SIPMM PMI',
    region: 'SG',
    unit: 'pts',
    decimals: 1,
    scale: 'linear',
    currentValue: 50.8,
    threeYearAgoValue: 50.5,
    mean10Y: 50.2,
    std10Y: 1.2,
    anchorBasis: '20Y SG Mfg Norm',
    polarity: 1,
    weight: 0.25,
    min: 44,
    max: 56,
    step: 0.1,
    source: 'SIPMM / SingStat',
    seriesCode: 'SIPMM_SG_MFG_PMI',
    asOf: 'Nov 2026',
  },

  // ── B. Inflation & Policy Pressure (100 - Score drives 2x2 Quadrant Y-Axis) ──
  {
    id: 'us-core-pce',
    subScoreId: 'inflationPolicy',
    name: 'US Core PCE Inflation YoY',
    shortName: 'US Core PCE',
    region: 'US',
    unit: '%',
    decimals: 1,
    scale: 'linear',
    currentValue: 3.2,
    threeYearAgoValue: 2.9,
    mean10Y: 2.0,
    std10Y: 0.9,
    anchorBasis: 'Fed 2.0% Mandate',
    polarity: -1,
    weight: 0.35,
    min: 0.5,
    max: 6.5,
    step: 0.1,
    source: 'BEA / FRED',
    seriesCode: 'FRED:PCEPILFE',
    asOf: 'Oct 2026',
  },
  {
    id: 'us-core-pce-3m',
    subScoreId: 'inflationPolicy',
    name: 'US Core PCE 3M Annualized (SAAR)',
    shortName: 'US PCE 3M',
    region: 'US',
    unit: '%',
    decimals: 1,
    scale: 'linear',
    currentValue: 3.1,
    threeYearAgoValue: 2.2,
    mean10Y: 2.0,
    std10Y: 1.1,
    anchorBasis: 'Fed 2.0% Mandate (Mom.)',
    polarity: -1,
    weight: 0.2,
    min: -2.0,
    max: 7.5,
    step: 0.1,
    source: 'BEA / FRED',
    seriesCode: 'FRED:PCEPILFE_3M_SAAR',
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
    scale: 'linear',
    currentValue: 2.33,
    threeYearAgoValue: 2.24,
    mean10Y: 2.25,
    std10Y: 0.25,
    anchorBasis: '2.0% PCE Equiv. Anchor',
    polarity: -1,
    weight: 0.25,
    min: 1.4,
    max: 3.5,
    step: 0.02,
    source: 'FRED',
    seriesCode: 'FRED:T5YIFR',
    asOf: 'Dec 5, 2026',
  },
  {
    id: 'sg-core-cpi',
    subScoreId: 'inflationPolicy',
    name: 'Singapore MAS Core CPI YoY',
    shortName: 'SG Core CPI',
    region: 'SG',
    unit: '%',
    decimals: 1,
    scale: 'linear',
    currentValue: 1.9,
    threeYearAgoValue: 3.3,
    mean10Y: 1.8,
    std10Y: 0.9,
    anchorBasis: 'MAS Structural Norm',
    polarity: -1,
    weight: 0.2,
    min: -1.0,
    max: 6.0,
    step: 0.1,
    source: 'MAS / SingStat',
    seriesCode: 'SINGSTAT_M213801',
    asOf: 'Oct 2026',
  },

  // ── C. Micro / Corporate Earnings (Bottom-Up Confirmation) ──
  {
    id: 'sp500-ntm-eps',
    subScoreId: 'microEarnings',
    name: 'S&P 500 NTM Forward EPS Growth',
    shortName: 'S&P NTM EPS',
    region: 'US',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: 15.8,
    threeYearAgoValue: 10.6,
    mean10Y: 9.5,
    std10Y: 5.5,
    anchorBasis: '15Y Consensus Norm',
    polarity: 1,
    weight: 0.3,
    min: -15,
    max: 30,
    step: 0.2,
    source: 'FactSet / IBES',
    seriesCode: 'IBES_SPX_NTM_EPS',
    asOf: 'Dec 5, 2026',
  },
  {
    id: 'sp500-eps-rev',
    subScoreId: 'microEarnings',
    name: 'S&P 500 3M EPS Revision Breadth',
    shortName: 'S&P EPS Rev',
    region: 'US',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: 4.8,
    threeYearAgoValue: -1.8,
    mean10Y: 0.5,
    std10Y: 5.5,
    anchorBasis: '15Y Revision Neutral',
    polarity: 1,
    weight: 0.3,
    min: -20,
    max: 20,
    step: 0.2,
    source: 'FactSet / IBES',
    seriesCode: 'IBES_SPX_REV3M',
    asOf: 'Nov 2026',
  },
  {
    id: 'sp500-op-margin',
    subScoreId: 'microEarnings',
    name: 'S&P 500 Operating Profit Margin',
    shortName: 'S&P Op Margin',
    region: 'US',
    unit: '%',
    decimals: 1,
    scale: 'linear',
    currentValue: 13.4,
    threeYearAgoValue: 11.7,
    mean10Y: 12.0,
    std10Y: 1.4,
    anchorBasis: '15Y Structural Margin',
    polarity: 1,
    weight: 0.15,
    min: 7.0,
    max: 16.5,
    step: 0.1,
    source: 'S&P Dow Jones / FactSet',
    seriesCode: 'SPX_OP_MARGIN',
    asOf: 'Q3 2026',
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
    scale: 'linear',
    currentValue: 0.3,
    threeYearAgoValue: -4.5,
    mean10Y: 0.5,
    std10Y: 9.0,
    anchorBasis: '15Y Revision Neutral',
    polarity: 1,
    weight: 0.25,
    min: -25,
    max: 25,
    step: 0.5,
    source: 'MSCI / LSEG IBES',
    seriesCode: 'IBES_APXJ_REV3M',
    asOf: 'Nov 2026',
  },

  // ── D. Liquidity & Financial Conditions (Global + SGD Funding) ──
  {
    id: 'us-10y-real',
    subScoreId: 'liquidityRealRates',
    name: 'US 10Y Real TIPS Yield',
    shortName: 'US 10Y Real',
    region: 'US',
    unit: '%',
    decimals: 2,
    scale: 'linear',
    currentValue: 2.78,
    threeYearAgoValue: 1.72,
    mean10Y: 1.25,
    std10Y: 1.0,
    anchorBasis: '20Y Structural Real Rate',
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
    id: 'broad-usd',
    subScoreId: 'liquidityRealRates',
    name: 'Fed Broad Trade-Weighted USD',
    shortName: 'Broad USD',
    region: 'Global',
    unit: 'idx',
    decimals: 1,
    scale: 'linear',
    currentValue: 124.5,
    threeYearAgoValue: 119.8,
    mean10Y: 115.0,
    std10Y: 7.0,
    anchorBasis: '15Y Trade-Weighted Avg',
    polarity: -1,
    weight: 0.25,
    min: 95,
    max: 140,
    step: 0.5,
    source: 'Federal Reserve / FRED',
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
    scale: 'log',
    currentValue: 368,
    threeYearAgoValue: 334,
    mean10Y: 420,
    std10Y: 0.35,
    anchorBasis: '20Y Log-Normal Median',
    polarity: -1,
    weight: 0.25,
    min: 220,
    max: 950,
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
    scale: 'linear',
    currentValue: 1.43,
    threeYearAgoValue: 3.71,
    mean10Y: 2.0,
    std10Y: 1.1,
    anchorBasis: 'Spliced 15Y SGD Norm',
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
      'Post-hike stagflation exit: DM ex-US PMI in contraction (48.2) & still-elevated SG Core CPI (3.3%) / US Core PCE (2.9%) as 3M momentum begins cooling.',
    values: {
      'us-pmi': 50.9,
      'us-cfnai': -0.12,
      'dm-ex-us-pmi': 48.2,
      'sg-sipmm-pmi': 50.5,
      'us-core-pce': 2.9,
      'us-core-pce-3m': 2.2,
      'us-5y5y': 2.24,
      'sg-core-cpi': 3.3,
      'sp500-ntm-eps': 10.6,
      'sp500-eps-rev': -1.8,
      'sp500-op-margin': 11.7,
      'apxj-eps-rev': -4.5,
      'us-10y-real': 1.72,
      'broad-usd': 119.8,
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
      'Disinflationary soft landing: US & SG PMIs expand while SG Core CPI cools to 1.7% and 3M US Core PCE eases below 2.0%, relieving policy stress.',
    values: {
      'us-pmi': 53.8,
      'us-cfnai': 0.04,
      'dm-ex-us-pmi': 49.8,
      'sg-sipmm-pmi': 51.1,
      'us-core-pce': 2.6,
      'us-core-pce-3m': 1.9,
      'us-5y5y': 2.18,
      'sg-core-cpi': 1.7,
      'sp500-ntm-eps': 13.4,
      'sp500-eps-rev': 1.8,
      'sp500-op-margin': 12.6,
      'apxj-eps-rev': 1.2,
      'us-10y-real': 2.21,
      'broad-usd': 127.8,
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
      'Reflation transition: AI capex & fiscal impulse lift US/DM activity above trend while sticky services inflation lifts Core PCE back toward 2.9%.',
    values: {
      'us-pmi': 54.8,
      'us-cfnai': 0.18,
      'dm-ex-us-pmi': 51.4,
      'sg-sipmm-pmi': 50.8,
      'us-core-pce': 2.9,
      'us-core-pce-3m': 2.6,
      'us-5y5y': 2.26,
      'sg-core-cpi': 1.8,
      'sp500-ntm-eps': 14.5,
      'sp500-eps-rev': 3.2,
      'sp500-op-margin': 13.0,
      'apxj-eps-rev': 2.8,
      'us-10y-real': 2.38,
      'broad-usd': 124.2,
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
      'Peak cycle expansion: broad US, DM ex-US, and SG manufacturing momentum push Growth to cycle highs as hawkish holds keep inflation elevated.',
    values: {
      'us-pmi': 55.9,
      'us-cfnai': 0.34,
      'dm-ex-us-pmi': 52.4,
      'sg-sipmm-pmi': 51.1,
      'us-core-pce': 3.0,
      'us-core-pce-3m': 2.9,
      'us-5y5y': 2.29,
      'sg-core-cpi': 1.9,
      'sp500-ntm-eps': 15.2,
      'sp500-eps-rev': 4.1,
      'sp500-op-margin': 13.2,
      'apxj-eps-rev': 3.1,
      'us-10y-real': 2.52,
      'broad-usd': 123.4,
      'us-hy-oas': 338,
      'sg-sora': 1.68,
    },
  },
];

/**
 * 4 multi-cycle historical anchor episodes evaluated through the exact same
 * Pillar 1 model to validate quadrant calibration across all 4 macro regimes.
 */
export const REGIME_HISTORICAL_ANCHORS: HistoricalRegimeAnchor[] = [
  {
    id: 'dec-2017',
    label: "Dec 2017 (Goldilocks Anchor)",
    shortLabel: "Dec '17",
    dateLabel: 'Dec 2017',
    expectedRegime: 'Goldilocks',
    narrative:
      'Synchronized global expansion (US/DM ex-US/SG PMIs booming) paired with benign sub-mandate US Core PCE (1.6%) and MAS Core CPI (1.3%).',
    values: {
      'us-pmi': 54.5,
      'us-cfnai': 0.35,
      'dm-ex-us-pmi': 56.5,
      'sg-sipmm-pmi': 52.8,
      'us-core-pce': 1.6,
      'us-core-pce-3m': 1.7,
      'us-5y5y': 2.05,
      'sg-core-cpi': 1.3,
    },
  },
  {
    id: 'apr-2020',
    label: "Apr 2020 (COVID Sudden Stop)",
    shortLabel: "Apr '20",
    dateLabel: 'Apr 2020',
    expectedRegime: 'Slowdown',
    narrative:
      'Global lockdown sudden stop (US/DM PMIs collapsed <30, CFNAI -6.0) with acute disinflationary demand shock (3M Core PCE -1.5%, SG Core CPI -0.3%).',
    values: {
      'us-pmi': 27.0,
      'us-cfnai': -6.0,
      'dm-ex-us-pmi': 18.0,
      'sg-sipmm-pmi': 44.7,
      'us-core-pce': 1.0,
      'us-core-pce-3m': -1.5,
      'us-5y5y': 1.45,
      'sg-core-cpi': -0.3,
    },
  },
  {
    id: 'jun-2021',
    label: "Jun 2021 (Post-COVID Reflation)",
    shortLabel: "Jun '21",
    dateLabel: 'Jun 2021',
    expectedRegime: 'Reflation / Late-Cycle',
    narrative:
      'Reopening boom (US PMI 63.7, DM ex-US 58.5, CFNAI +0.85) colliding with supply bottlenecks and surging US Core PCE (3.6% YoY / 5.2% 3M SAAR).',
    values: {
      'us-pmi': 63.7,
      'us-cfnai': 0.85,
      'dm-ex-us-pmi': 58.5,
      'sg-sipmm-pmi': 50.8,
      'us-core-pce': 3.6,
      'us-core-pce-3m': 5.2,
      'us-5y5y': 2.3,
      'sg-core-cpi': 0.6,
    },
  },
  {
    id: 'oct-2022',
    label: "Oct 2022 (Stagflation Shock)",
    shortLabel: "Oct '22",
    dateLabel: 'Oct 2022',
    expectedRegime: 'Stagflation',
    narrative:
      'Contractionary global PMIs (US 48.2, DM ex-US 47.5, SG SIPMM 49.7) colliding with multi-decade peak inflation (US Core PCE 5.2%, MAS Core CPI 5.1%).',
    values: {
      'us-pmi': 48.2,
      'us-cfnai': -0.15,
      'dm-ex-us-pmi': 47.5,
      'sg-sipmm-pmi': 49.7,
      'us-core-pce': 5.2,
      'us-core-pce-3m': 4.8,
      'us-5y5y': 2.38,
      'sg-core-cpi': 5.1,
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
