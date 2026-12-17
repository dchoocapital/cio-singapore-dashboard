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
  unit: '%' | 'pp' | 'pts' | 'bps' | 'x' | 'idx';
  decimals: number;
  /** Whether positive values should display an explicit leading '+' sign */
  signed?: boolean;
  /** Standardization scale: linear (default) or log-normal for right-skewed spreads */
  scale: IndicatorScale;
  /** Observed baseline reading for current snapshot */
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
  id: 'apr-2020' | 'dec-2020' | 'dec-2021' | 'dec-2022';
  label: string;
  shortLabel: string;
  dateLabel: string;
  expectedRegime: 'Goldilocks' | 'Slowdown' | 'Reflation / Late-Cycle' | 'Stagflation';
  narrative: string;
  values: Record<string, number>;
}

/**
 * 16 institutional macro, inflation (Level + Impulse), corporate earnings, and liquidity indicators
 * anchored to the current Late 2026 baseline (SGD Multi-Asset CIO Lens).
 *
 * Calibrated so:
 * - Growth PMIs center on the literal 50.0 expansion/contraction threshold (with CFNAI at 0.00).
 * - Inflation blends 75% Level (vs Fed 2.0% / MAS 1.8% norms) + 25% 12M Impulse (ΔYoY vs 0.0 pp),
 *   preventing transient base-effect disinflation from masking sticky high inflation levels.
 * - Standalone China macro is excluded (China equity fundamentals remain isolated in Pillar 3).
 */
export const REGIME_INDICATORS: MacroIndicatorDef[] = [
  // ── A. Macro Growth (subScoreId: 'growth' — drives 2x2 Quadrant X-Axis) ──
  {
    id: 'global-pmi',
    subScoreId: 'growth',
    name: 'J.P. Morgan Global Composite PMI',
    shortName: 'Global PMI',
    region: 'Global',
    unit: 'pts',
    decimals: 1,
    scale: 'linear',
    currentValue: 52.4,
    threeYearAgoValue: 51.0,
    mean10Y: 50.0,
    std10Y: 3.0,
    anchorBasis: 'Global Expansion = 50.0',
    polarity: 1,
    weight: 0.3,
    min: 25,
    max: 62,
    step: 0.1,
    source: 'J.P. Morgan / S&P Global',
    seriesCode: 'JPM_GLOBAL_COMP_PMI',
    asOf: 'Nov 2026',
  },
  {
    id: 'us-pmi',
    subScoreId: 'growth',
    name: 'S&P Global US Composite PMI',
    shortName: 'US PMI',
    region: 'US',
    unit: 'pts',
    decimals: 1,
    scale: 'linear',
    currentValue: 51.3,
    threeYearAgoValue: 50.9,
    mean10Y: 50.0,
    std10Y: 3.5,
    anchorBasis: 'US Expansion = 50.0',
    polarity: 1,
    weight: 0.25,
    min: 25,
    max: 68,
    step: 0.1,
    source: 'S&P Global',
    seriesCode: 'SPG_US_COMP_PMI',
    asOf: 'Dec 2026 (Flash)',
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
    currentValue: -0.05,
    threeYearAgoValue: -0.08,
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
    id: 'sg-sipmm-pmi',
    subScoreId: 'growth',
    name: 'Singapore SIPMM Manufacturing PMI',
    shortName: 'SG SIPMM PMI',
    region: 'SG',
    unit: 'pts',
    decimals: 1,
    scale: 'linear',
    currentValue: 51.5,
    threeYearAgoValue: 50.5,
    mean10Y: 50.0,
    std10Y: 1.2,
    anchorBasis: 'SG Expansion = 50.0',
    polarity: 1,
    weight: 0.2,
    min: 44,
    max: 56,
    step: 0.1,
    source: 'SIPMM / SingStat',
    seriesCode: 'SIPMM_SG_MFG_PMI',
    asOf: 'Nov 2026',
  },

  // ── B. Inflation & Policy Pressure (75% Level + 25% Impulse; 100 - Score drives Y-Axis) ──
  {
    id: 'us-core-pce',
    subScoreId: 'inflationPolicy',
    name: 'US Core PCE Inflation YoY',
    shortName: 'US Core PCE',
    region: 'US',
    unit: '%',
    decimals: 1,
    scale: 'linear',
    currentValue: 3.3,
    threeYearAgoValue: 2.9,
    mean10Y: 2.0,
    std10Y: 1.0,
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
    id: 'us-infl-impulse',
    subScoreId: 'inflationPolicy',
    name: 'US CPI 12M Inflation Impulse (ΔYoY)',
    shortName: 'Infl. Impulse',
    region: 'US',
    unit: 'pp',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: 1.0,
    threeYearAgoValue: -3.1,
    mean10Y: 0.0,
    std10Y: 1.5,
    anchorBasis: 'Disinfl. < 0 < Re-Accel',
    polarity: -1,
    weight: 0.25,
    min: -4.5,
    max: 6.0,
    step: 0.1,
    source: 'BLS / FRED',
    seriesCode: 'FRED:CPIAUCSL_DYOY',
    asOf: 'Nov 2026',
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
    currentValue: 2.11,
    threeYearAgoValue: 2.24,
    mean10Y: 2.25,
    std10Y: 0.25,
    anchorBasis: '2.0% PCE Equiv. Anchor',
    polarity: -1,
    weight: 0.2,
    min: 1.4,
    max: 3.5,
    step: 0.02,
    source: 'FRED',
    seriesCode: 'FRED:T5YIFR',
    asOf: 'Dec 16, 2026',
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
    currentValue: 1.5,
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
    currentValue: 16.8,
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
    asOf: 'Dec 11, 2026',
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
    currentValue: 4.2,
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
    asOf: 'Dec 11, 2026',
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
    currentValue: -0.4,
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
    asOf: 'Dec 11, 2026',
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
    currentValue: 2.77,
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
    asOf: 'Dec 16, 2026',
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
    currentValue: 125.2,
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
    asOf: 'Dec 16, 2026',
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
    currentValue: 391,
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
    asOf: 'Dec 16, 2026',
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
    currentValue: 1.48,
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
    asOf: 'Dec 16, 2026',
  },
];

export const DEFAULT_REGIME_INDICATOR_VALUES: Record<string, number> =
  Object.fromEntries(REGIME_INDICATORS.map((ind) => [ind.id, ind.currentValue]));

/**
 * Curated 3-Year Historical Macro Snapshots (3Y Ago -> 2Y Ago -> 1Y Ago -> 6M Ago).
 * Tracks the 2023-2026 disinflation-to-reflation trajectory using observed level + impulse data:
 *   Dec '23 Disinflationary Reflation -> Dec '24 Services Expansion ->
 *   Dec '25 Borderline Equilibrium -> Jun '26 Reflation -> Late '26 Reflation-Strain / Stagflation-Lite.
 */
export const REGIME_HISTORICAL_SNAPSHOTS: HistoricalRegimeSnapshot[] = [
  {
    id: '3y',
    label: "3Y Ago (Dec '23)",
    shortLabel: '3Y Ago',
    dateLabel: 'Dec 2023',
    narrative:
      'Disinflationary Late-Cycle: Global PMI back in expansion (51.0) with sharp -3.1 pp YoY disinflation, though Core PCE (2.9%) & SG Core CPI (3.3%) remained above mandate.',
    values: {
      'global-pmi': 51.0,
      'us-pmi': 50.9,
      'us-cfnai': -0.08,
      'sg-sipmm-pmi': 50.5,
      'us-core-pce': 2.9,
      'us-infl-impulse': -3.1,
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
      'Services-Led Expansion: Global PMI firmed to 52.6 on US services & Asian export front-loading while sticky US Core PCE (2.8%) kept inflation mildly above target.',
    values: {
      'global-pmi': 52.6,
      'us-pmi': 55.4,
      'us-cfnai': 0.06,
      'sg-sipmm-pmi': 51.1,
      'us-core-pce': 2.8,
      'us-infl-impulse': -0.5,
      'us-5y5y': 2.22,
      'sg-core-cpi': 1.8,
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
      'Benign Equilibrium (Borderline Goldilocks): Global PMI held steady at 52.0 (+3.5% global GDP) as US Core PCE (2.4%) & SG Core CPI (1.5%) converged near central-bank norms.',
    values: {
      'global-pmi': 52.0,
      'us-pmi': 53.0,
      'us-cfnai': 0.08,
      'sg-sipmm-pmi': 50.6,
      'us-core-pce': 2.4,
      'us-infl-impulse': -0.2,
      'us-5y5y': 2.2,
      'sg-core-cpi': 1.5,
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
      'Reflation breakout: AI/tech capex expansion lifted Global PMI near 52.9 as rising energy & services pressures pushed inflation back onto an upward impulse (+0.5 pp YoY).',
    values: {
      'global-pmi': 52.9,
      'us-pmi': 54.0,
      'us-cfnai': 0.14,
      'sg-sipmm-pmi': 50.9,
      'us-core-pce': 2.9,
      'us-infl-impulse': 0.5,
      'us-5y5y': 2.29,
      'sg-core-cpi': 1.8,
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
 * 4 canonical 2020-2022 multi-cycle validation anchors evaluated through the exact same
 * Pillar 1 model to prove quadrant calibration across the entire clockwise macro loop.
 */
export const REGIME_HISTORICAL_ANCHORS: HistoricalRegimeAnchor[] = [
  {
    id: 'apr-2020',
    label: "Apr 2020 (COVID Sudden Stop)",
    shortLabel: "Apr '20",
    dateLabel: 'Apr 2020',
    expectedRegime: 'Slowdown',
    narrative:
      'Global lockdown sudden stop (Global PMI 26.2, US PMI 27.0, CFNAI -6.0) paired with acute disinflationary demand shock (-1.7 pp CPI impulse, SG Core CPI -0.3%).',
    values: {
      'global-pmi': 26.2,
      'us-pmi': 27.0,
      'us-cfnai': -6.0,
      'sg-sipmm-pmi': 44.7,
      'us-core-pce': 1.0,
      'us-infl-impulse': -1.7,
      'us-5y5y': 1.45,
      'sg-core-cpi': -0.3,
    },
  },
  {
    id: 'dec-2020',
    label: "Dec 2020 (Goldilocks Recovery)",
    shortLabel: "Dec '20",
    dateLabel: 'Dec 2020',
    expectedRegime: 'Goldilocks',
    narrative:
      'Post-lockdown vaccine recovery (Global PMI 52.7, US PMI 55.3) with subdued inflation (US CPI 1.4%, -0.9 pp YoY impulse) and maximally stimulative policy.',
    values: {
      'global-pmi': 52.7,
      'us-pmi': 55.3,
      'us-cfnai': 0.42,
      'sg-sipmm-pmi': 50.5,
      'us-core-pce': 1.6,
      'us-infl-impulse': -0.9,
      'us-5y5y': 2.02,
      'sg-core-cpi': -0.3,
    },
  },
  {
    id: 'dec-2021',
    label: "Dec 2021 (Reflation / Overheating)",
    shortLabel: "Dec '21",
    dateLabel: 'Dec 2021',
    expectedRegime: 'Reflation / Late-Cycle',
    narrative:
      'Stimulus-fueled goods boom (Global PMI 54.3) colliding with supply bottlenecks & energy surge (US CPI 7.0%, +5.6 pp YoY impulse); central banks retired "transitory".',
    values: {
      'global-pmi': 54.3,
      'us-pmi': 57.0,
      'us-cfnai': 0.45,
      'sg-sipmm-pmi': 50.7,
      'us-core-pce': 5.0,
      'us-infl-impulse': 5.6,
      'us-5y5y': 2.26,
      'sg-core-cpi': 2.1,
    },
  },
  {
    id: 'dec-2022',
    label: "Dec 2022 (Stagflation Shock)",
    shortLabel: "Dec '22",
    dateLabel: 'Dec 2022',
    expectedRegime: 'Stagflation',
    narrative:
      'Ukraine energy shock & steepest synchronized tightening in 40 years pushed Global PMI into contraction (48.2) while US CPI (6.5%) & MAS Core CPI (5.1%) stayed acutely restrictive.',
    values: {
      'global-pmi': 48.2,
      'us-pmi': 45.0,
      'us-cfnai': -0.25,
      'sg-sipmm-pmi': 49.7,
      'us-core-pce': 4.9,
      'us-infl-impulse': -0.5,
      'us-5y5y': 2.28,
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
    case 'pp':
      return `${fixed} pp`;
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
