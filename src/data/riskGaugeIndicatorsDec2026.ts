import { BASELINE_ANCHORS } from './baselineDec2026';

export type RiskEngineId = 'stress' | 'roro' | 'monitor';
export type RoroDomainId = 'equityInternals' | 'apacAppetite' | 'creditCyclicals' | 'fxHavens';

export interface RiskIndicatorDef {
  id: string;
  engine: RiskEngineId;
  domainId?: RoroDomainId;
  name: string;
  shortName: string;
  channel: string;
  region: 'US' | 'SG' | 'APAC' | 'Global';
  unit: '%' | 'bps' | 'idx' | 'ratio';
  decimals: number;
  signed?: boolean;
  /** 'log' uses ln(x) standardization for right-skewed positive stress metrics */
  scale: 'linear' | 'log';
  /** Observed baseline reading for current snapshot */
  currentValue: number;
  /** Structural 20Y/10Y cycle mean (raw level for linear; raw median/mean for log -> ln(mean10Y)) */
  mean10Y: number;
  /** Structural 20Y/10Y cycle std (in raw units for linear; in log units for log) */
  std10Y: number;
  /**
   * For engine='stress': +1 = higher value means HIGHER stress.
   * For engine='roro': +1 = higher value means MORE Risk-On; -1 = higher value means MORE Risk-Off.
   */
  polarity: 1 | -1;
  /** Weight within its engine (stress sums to 1.0; roro sums to 1.0; monitor = 0) */
  weight: number;
  min: number;
  max: number;
  step: number;
  source: string;
  seriesCode: string;
  asOf: string;
}

export interface HistoricalRiskEpisode {
  id:
    | 'dec-2025'
    | 'nov-2021'
    | 'aug-2024'
    | 'mar-2023'
    | 'oct-2022'
    | 'mar-2020'
    | 'oct-2008';
  label: string;
  shortLabel: string;
  dateLabel: string;
  narrative: string;
  values: Record<string, number>;
}

/**
 * Engine 2A — 6 Pure Market-Stress Plumbing Indicators (OFR FSI / STLFSI4 aligned),
 * calibrated to full 20-year structural cycle volatility (including GFC & COVID).
 * Uses tenor-matched 3M Financial CP minus 3M T-Bill + live Pillar 4 negative CCS basis.
 */
export const STRESS_INDICATORS: RiskIndicatorDef[] = [
  {
    id: 'vix',
    engine: 'stress',
    name: 'CBOE Volatility Index (VIX)',
    shortName: 'CBOE VIX',
    channel: 'Equity Vol',
    region: 'US',
    unit: 'idx',
    decimals: 2,
    scale: 'log',
    currentValue: 23.77,
    mean10Y: 17.5,
    std10Y: 0.36,
    polarity: 1,
    weight: 0.22,
    min: 9,
    max: 85,
    step: 0.25,
    source: 'CBOE / FRED',
    seriesCode: 'FRED:VIXCLS',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'vix-term',
    engine: 'stress',
    name: 'VIX / VIX3M Term Structure Ratio',
    shortName: 'VIX/VIX3M',
    channel: 'Vol Curve',
    region: 'US',
    unit: 'ratio',
    decimals: 2,
    scale: 'linear',
    currentValue: 0.97,
    mean10Y: 0.89,
    std10Y: 0.1,
    polarity: 1,
    weight: 0.13,
    min: 0.7,
    max: 1.45,
    step: 0.01,
    source: 'CBOE / FRED',
    seriesCode: 'FRED:VIXCLS/VXVCLS',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'move',
    engine: 'stress',
    name: 'ICE BofA MOVE Index (Rates Vol)',
    shortName: 'MOVE Idx',
    channel: 'Rates Vol',
    region: 'US',
    unit: 'idx',
    decimals: 1,
    scale: 'log',
    currentValue: 86.6,
    mean10Y: 82.0,
    std10Y: 0.32,
    polarity: 1,
    weight: 0.2,
    min: 45,
    max: 200,
    step: 1,
    source: 'ICE BofA',
    seriesCode: 'YAHOO:^MOVE',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'us-hy-oas',
    engine: 'stress',
    name: 'US High Yield Credit OAS',
    shortName: 'US HY OAS',
    channel: 'DM Credit',
    region: 'US',
    unit: 'bps',
    decimals: 0,
    scale: 'log',
    currentValue: 391,
    mean10Y: 420,
    std10Y: 0.35,
    polarity: 1,
    weight: 0.2,
    min: 220,
    max: 1800,
    step: 5,
    source: 'ICE BofA / FRED',
    seriesCode: 'FRED:BAMLH0A0HYM2',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'asia-hy-oas',
    engine: 'stress',
    name: 'EM / Asia HY Corporate OAS',
    shortName: 'EM/Asia HY',
    channel: 'APAC Credit',
    region: 'APAC',
    unit: 'bps',
    decimals: 0,
    scale: 'log',
    currentValue: 442,
    mean10Y: 510,
    std10Y: 0.34,
    polarity: 1,
    weight: 0.1,
    min: 260,
    max: 1200,
    step: 5,
    source: 'ICE BofA / JACI',
    seriesCode: 'FRED:BAMLEMHBHYCRPIOAS',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'usd-sgd-funding',
    engine: 'stress',
    name: 'USD/SGD Funding Stress (3M CP−TBill + Neg. CCS Basis)',
    shortName: 'USD/SGD Fund.',
    channel: 'FX Plumbing',
    region: 'SG',
    unit: 'bps',
    decimals: 0,
    scale: 'linear',
    currentValue: 15,
    mean10Y: 18,
    std10Y: 22,
    polarity: 1,
    weight: 0.15,
    min: 0,
    max: 140,
    step: 2,
    source: 'Fed / MAS + P4 Basis',
    seriesCode: 'FRED:DCPF3M-DGS3MO+CCS',
    asOf: 'Dec 16, 2026',
  },
];

/**
 * Engine 2B — 8 Cross-Asset Risk-On / Risk-Off (RORO) Appetite Indicators
 * (Goldman Sachs RAI ex-Gold & Chari-Stedman-Lundblad RORO aligned).
 */
export const RORO_INDICATORS: RiskIndicatorDef[] = [
  // 1. Equity Internals (30%)
  {
    id: 'spx-200d',
    engine: 'roro',
    domainId: 'equityInternals',
    name: 'S&P 500 Distance vs. 200D SMA',
    shortName: 'SPX vs 200D',
    channel: 'DM Trend',
    region: 'US',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: -5.4,
    mean10Y: 3.8,
    std10Y: 7.5,
    polarity: 1,
    weight: 0.18,
    min: -25,
    max: 25,
    step: 0.5,
    source: 'S&P / FRED',
    seriesCode: 'FRED:SP500_200D',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'cyclical-def',
    engine: 'roro',
    domainId: 'equityInternals',
    name: 'US High-Beta vs. Low-Vol (SPHB/SPLV 3M Rel.)',
    shortName: 'Beta/LowV 3M',
    channel: 'Risk Breadth',
    region: 'US',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: -12.0,
    mean10Y: 0.5,
    std10Y: 6.0,
    polarity: 1,
    weight: 0.12,
    min: -18,
    max: 18,
    step: 0.5,
    source: 'Invesco / S&P',
    seriesCode: 'YAHOO:SPHB/SPLV_3M',
    asOf: 'Dec 16, 2026',
  },

  // 2. APAC / EM Risk Appetite (20%)
  {
    id: 'apxj-200d',
    engine: 'roro',
    domainId: 'apacAppetite',
    name: 'MSCI Asia ex-JP vs. 200D SMA',
    shortName: 'APxJ vs 200D',
    channel: 'APAC Trend',
    region: 'APAC',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: -12.3,
    mean10Y: 1.5,
    std10Y: 8.5,
    polarity: 1,
    weight: 0.12,
    min: -25,
    max: 25,
    step: 0.5,
    source: 'MSCI / iShares',
    seriesCode: 'YAHOO:AAXJ_200D',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'sti-200d',
    engine: 'roro',
    domainId: 'apacAppetite',
    name: 'Singapore STI vs. 200D SMA',
    shortName: 'STI vs 200D',
    channel: 'SG Equity',
    region: 'SG',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: -9.6,
    mean10Y: 1.0,
    std10Y: 6.0,
    polarity: 1,
    weight: 0.08,
    min: -20,
    max: 20,
    step: 0.5,
    source: 'SGX / FTSE',
    seriesCode: 'YAHOO:^STI_200D',
    asOf: 'Dec 16, 2026',
  },

  // 3. Credit & Real-Economy Cyclicals (25%)
  {
    id: 'hy-oas-3m',
    engine: 'roro',
    domainId: 'creditCyclicals',
    name: 'US HY OAS 3M Spread Change',
    shortName: 'HY OAS 3M Δ',
    channel: 'Credit Mom.',
    region: 'US',
    unit: 'bps',
    decimals: 0,
    signed: true,
    scale: 'linear',
    currentValue: 121,
    mean10Y: 0,
    std10Y: 65,
    polarity: -1,
    weight: 0.13,
    min: -200,
    max: 350,
    step: 5,
    source: 'ICE BofA / FRED',
    seriesCode: 'FRED:BAMLH0A0HYM2_3M',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'copper-3m',
    engine: 'roro',
    domainId: 'creditCyclicals',
    name: 'Copper Futures 3M Return (ex-Gold Cyclical)',
    shortName: 'Copper 3M',
    channel: 'Global Growth',
    region: 'Global',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: -20.7,
    mean10Y: 1.0,
    std10Y: 8.5,
    polarity: 1,
    weight: 0.12,
    min: -30,
    max: 30,
    step: 0.5,
    source: 'COMEX Futures',
    seriesCode: 'YAHOO:HG=F_3M',
    asOf: 'Dec 16, 2026',
  },

  // 4. FX Carry & Safe-Haven Flows (25%)
  {
    id: 'aud-jpy-3m',
    engine: 'roro',
    domainId: 'fxHavens',
    name: 'AUD / JPY 3M Return (FX Carry)',
    shortName: 'AUD/JPY 3M',
    channel: 'FX Carry',
    region: 'APAC',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: -6.4,
    mean10Y: 0.5,
    std10Y: 5.0,
    polarity: 1,
    weight: 0.13,
    min: -18,
    max: 18,
    step: 0.5,
    source: 'FRED FX Cross',
    seriesCode: 'FRED:DEXUSAL*DEXJPUS',
    asOf: 'Dec 16, 2026',
  },
  {
    id: 'dxy-3m',
    engine: 'roro',
    domainId: 'fxHavens',
    name: 'Fed Broad Trade-Weighted USD 3M Change',
    shortName: 'Broad USD 3M Δ',
    channel: 'Safe Haven',
    region: 'Global',
    unit: '%',
    decimals: 1,
    signed: true,
    scale: 'linear',
    currentValue: 5.2,
    mean10Y: 0.3,
    std10Y: 2.5,
    polarity: -1,
    weight: 0.12,
    min: -12,
    max: 12,
    step: 0.2,
    source: 'Federal Reserve / FRED',
    seriesCode: 'FRED:DTWEXBGS_3M',
    asOf: 'Dec 16, 2026',
  },
];

/**
 * Gold Safe-Haven Decoupling Monitor (GS "RAI ex-Gold" insight).
 * Kept outside RORO weighted sum so geopolitical/fiscal bullion rallies don't
 * distort cyclical risk appetite while still triggering a decoupling alert.
 */
export const GOLD_MONITOR_INDICATOR: RiskIndicatorDef = {
  id: 'gold-200d',
  engine: 'monitor',
  name: `Gold ($${Math.round(BASELINE_ANCHORS.goldPrice).toLocaleString('en-US')}) vs. 200D SMA`,
  shortName: 'Gold vs 200D',
  channel: 'Safe Haven',
  region: 'Global',
  unit: '%',
  decimals: 1,
  signed: true,
  scale: 'linear',
  currentValue: -15.9,
  mean10Y: 4.0,
  std10Y: 7.5,
  polarity: 1,
  weight: 0,
  min: -20,
  max: 30,
  step: 0.5,
  source: 'LBMA / COMEX',
  seriesCode: 'YAHOO:GC=F_200D',
  asOf: 'Dec 16, 2026',
};

export const ALL_RISK_INDICATORS: RiskIndicatorDef[] = [
  ...STRESS_INDICATORS,
  ...RORO_INDICATORS,
  GOLD_MONITOR_INDICATOR,
];

export const DEFAULT_RISK_INDICATOR_VALUES: Record<string, number> = Object.fromEntries(
  ALL_RISK_INDICATORS.map((ind) => [ind.id, ind.currentValue])
);

export const RORO_DOMAIN_META: Record<
  RoroDomainId,
  { label: string; weightPct: number }
> = {
  equityInternals: { label: 'Equity Internals', weightPct: 30 },
  apacAppetite: { label: 'APAC / EM Appetite', weightPct: 20 },
  creditCyclicals: { label: 'Credit & Cyclicals', weightPct: 25 },
  fxHavens: { label: 'FX Carry & Havens', weightPct: 25 },
};

/**
 * 7 Curated Historical Risk Regime Benchmarks spanning 20 years of market cycles
 * (Euphoria, Constructive Risk-On, Vol/Carry Unwind, Regional Bank Stress, Rate Shock, COVID, GFC),
 * all run through the exact same Engine 2A (Systemic Stress) and Engine 2B (Cross-Asset RORO) models.
 */
export const RISK_HISTORICAL_EPISODES: HistoricalRiskEpisode[] = [
  {
    id: 'dec-2025',
    label: "Dec '25 (1Y Ago)",
    shortLabel: "Dec '25",
    dateLabel: 'Dec 2025',
    narrative:
      'Early-reflation constructive Risk-On: tight HY spreads, low equity/rates volatility, and broad APAC + cyclical leadership.',
    values: {
      vix: 14.8,
      'vix-term': 0.85,
      move: 88.0,
      'us-hy-oas': 318,
      'asia-hy-oas': 395,
      'usd-sgd-funding': 10,
      'spx-200d': 8.4,
      'cyclical-def': 3.5,
      'apxj-200d': 5.8,
      'sti-200d': 4.6,
      'hy-oas-3m': -28,
      'copper-3m': 5.5,
      'aud-jpy-3m': 3.8,
      'dxy-3m': -1.1,
      'gold-200d': 9.2,
    },
  },
  {
    id: 'nov-2021',
    label: "Nov '21 (Euphoria)",
    shortLabel: "Nov '21",
    dateLabel: 'Nov 2021',
    narrative:
      'Late-cycle complacent euphoria: calm credit and rates plumbing paired with stretched high-beta equity, copper, and FX carry leadership.',
    values: {
      vix: 16.5,
      'vix-term': 0.86,
      move: 68.0,
      'us-hy-oas': 305,
      'asia-hy-oas': 420,
      'usd-sgd-funding': 8,
      'spx-200d': 11.5,
      'cyclical-def': 8.5,
      'apxj-200d': 2.5,
      'sti-200d': 6.5,
      'hy-oas-3m': -35,
      'copper-3m': 7.5,
      'aud-jpy-3m': 7.2,
      'dxy-3m': -1.5,
      'gold-200d': 1.5,
    },
  },
  {
    id: 'aug-2024',
    label: "Aug '24 (Yen Carry)",
    shortLabel: "Aug '24",
    dateLabel: 'Aug 2024',
    narrative:
      'Acute vol & FX carry unwind (VIX curve inversion + AUD/JPY drop), but DM/APAC credit spreads stayed contained — Policy Watch, not Systemic Crisis.',
    values: {
      vix: 32.0,
      'vix-term': 1.1,
      move: 112.0,
      'us-hy-oas': 375,
      'asia-hy-oas': 435,
      'usd-sgd-funding': 20,
      'spx-200d': 2.5,
      'cyclical-def': -4.2,
      'apxj-200d': -1.8,
      'sti-200d': -0.9,
      'hy-oas-3m': 52,
      'copper-3m': -7.5,
      'aud-jpy-3m': -9.4,
      'dxy-3m': -1.8,
      'gold-200d': 11.4,
    },
  },
  {
    id: 'mar-2023',
    label: "Mar '23 (SVB Stress)",
    shortLabel: "Mar '23",
    dateLabel: 'Mar 2023',
    narrative:
      'US regional bank / rates-vol shock (MOVE spike & CP funding stress) contained by Fed BTFP backstop while broad equities held above 200D SMA — Policy Watch.',
    values: {
      vix: 23.0,
      'vix-term': 1.01,
      move: 165.0,
      'us-hy-oas': 485,
      'asia-hy-oas': 520,
      'usd-sgd-funding': 38,
      'spx-200d': 1.8,
      'cyclical-def': -3.5,
      'apxj-200d': 0.5,
      'sti-200d': 0.4,
      'hy-oas-3m': 40,
      'copper-3m': 2.0,
      'aud-jpy-3m': -2.2,
      'dxy-3m': -0.8,
      'gold-200d': 7.5,
    },
  },
  {
    id: 'oct-2022',
    label: "Oct '22 (Rate Shock)",
    shortLabel: "Oct '22",
    dateLabel: 'Oct 2022',
    narrative:
      'Sovereign rate bear market (MOVE surge, UK Gilt stress, Broad USD jump) driving Deep Risk-Off without systemic bank/credit freeze — elevated Policy Watch.',
    values: {
      vix: 28.5,
      'vix-term': 0.99,
      move: 148.0,
      'us-hy-oas': 515,
      'asia-hy-oas': 680,
      'usd-sgd-funding': 34,
      'spx-200d': -11.5,
      'cyclical-def': -5.8,
      'apxj-200d': -16.2,
      'sti-200d': -4.8,
      'hy-oas-3m': 85,
      'copper-3m': -8.5,
      'aud-jpy-3m': -2.5,
      'dxy-3m': 7.4,
      'gold-200d': -7.8,
    },
  },
  {
    id: 'mar-2020',
    label: "Mar '20 (COVID Shock)",
    shortLabel: "Mar '20",
    dateLabel: 'Mar 2020',
    narrative:
      'Full 6/6 systemic liquidity contagion: VIX backwardation, MOVE spike, HY blowout, and severe USD funding squeeze — Deep Risk-Off capitulation.',
    values: {
      vix: 65.0,
      'vix-term': 1.28,
      move: 138.0,
      'us-hy-oas': 880,
      'asia-hy-oas': 920,
      'usd-sgd-funding': 85,
      'spx-200d': -19.5,
      'cyclical-def': -14.0,
      'apxj-200d': -18.4,
      'sti-200d': -19.0,
      'hy-oas-3m': 340,
      'copper-3m': -19.5,
      'aud-jpy-3m': -15.2,
      'dxy-3m': 6.8,
      'gold-200d': 6.5,
    },
  },
  {
    id: 'oct-2008',
    label: "Oct '08 (GFC)",
    shortLabel: "Oct '08",
    dateLabel: 'Oct 2008',
    narrative:
      'Global Financial Crisis 6/6 systemic plumbing freeze: extreme VIX/MOVE, HY OAS >1,600 bps, and 3M CP funding breakdown — maximum capital preservation.',
    values: {
      vix: 70.0,
      'vix-term': 1.32,
      move: 185.0,
      'us-hy-oas': 1650,
      'asia-hy-oas': 1150,
      'usd-sgd-funding': 140,
      'spx-200d': -24.5,
      'cyclical-def': -17.5,
      'apxj-200d': -25.0,
      'sti-200d': -20.0,
      'hy-oas-3m': 350,
      'copper-3m': -28.0,
      'aud-jpy-3m': -18.0,
      'dxy-3m': 11.5,
      'gold-200d': -8.0,
    },
  },
];

export function formatRiskIndicatorValue(
  value: number,
  unit: RiskIndicatorDef['unit'],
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
    case 'ratio':
      return `${fixed}x`;
    case 'idx':
    default:
      return fixed;
  }
}
