export type FxTenor = '1M' | '3M' | '6M' | '12M';

export const FX_TENORS: readonly FxTenor[] = ['1M', '3M', '6M', '12M'] as const;

export interface FxTenorDefinition {
  tenor: FxTenor;
  label: string;
  shortNote: string;
  months: number;
  /** Exact money-market year fraction (T = months / 12 so 12M = 1.0 exact) */
  yearFraction: number;
  /** Forward slope sensitivity weight applied to Curve Slope Shock relative to O/N anchor */
  slopeWeight: number;
  /** Baseline Market OIS forward offset vs Overnight (O/N) policy rate in bps */
  sofrOffsetBps: number;
  rbaOffsetBps: number;
  soraOffsetBps: number;
  /** Baseline cross-currency basis term offset vs O/N spot basis in bps */
  usdSgdBasisOffsetBps: number;
  audSgdBasisOffsetBps: number;
}

/**
 * Dec 5, 2026 Market OIS Forward Curve & Cross-Currency Basis Term Structure.
 *
 * True 0 bps anchor: Overnight (O/N) policy & funding rates (SOFR 3.93%, RBA 4.85%, SORA 1.43%).
 * Every tenor (1M, 3M, 6M, 12M) is a genuine forward point:
 *  - 1M spans the Dec 10 FOMC meeting and Dec 31 year-end USD/AUD balance-sheet turn.
 *  - 3M/6M/12M project forward along modest 2H27 OIS cut pricing and normal term cross-currency basis.
 */
export const FX_TENOR_CURVE_DEC2026: readonly FxTenorDefinition[] = [
  {
    tenor: '1M',
    label: '1M Forward',
    shortNote: 'Dec 10 FOMC + Dec 31 Turn',
    months: 1,
    yearFraction: 1 / 12,
    slopeWeight: 0.08,
    sofrOffsetBps: -2, // 3.91%
    rbaOffsetBps: -1, // 4.84%
    soraOffsetBps: -1, // 1.42%
    usdSgdBasisOffsetBps: -10, // Year-end USD liquidity turn
    audSgdBasisOffsetBps: -8, // Year-end AUD liquidity turn
  },
  {
    tenor: '3M',
    label: '3M Forward',
    shortNote: 'Q1 2027 Roll Benchmark',
    months: 3,
    yearFraction: 0.25,
    slopeWeight: 0.25,
    sofrOffsetBps: -6, // 3.87%
    rbaOffsetBps: -3, // 4.82%
    soraOffsetBps: -3, // 1.40%
    usdSgdBasisOffsetBps: -5,
    audSgdBasisOffsetBps: -5,
  },
  {
    tenor: '6M',
    label: '6M Forward',
    shortNote: 'Mid-2027 Policy Path',
    months: 6,
    yearFraction: 0.5,
    slopeWeight: 0.55,
    sofrOffsetBps: -12, // 3.81%
    rbaOffsetBps: -5, // 4.80%
    soraOffsetBps: -6, // 1.37%
    usdSgdBasisOffsetBps: -4,
    audSgdBasisOffsetBps: -4,
  },
  {
    tenor: '12M',
    label: '12M Forward',
    shortNote: '1Y OIS Lock-In Anchor',
    months: 12,
    yearFraction: 1.0,
    slopeWeight: 1.0,
    sofrOffsetBps: -20, // 3.73%
    rbaOffsetBps: -10, // 4.75%
    soraOffsetBps: -10, // 1.33%
    usdSgdBasisOffsetBps: -6,
    audSgdBasisOffsetBps: -6,
  },
] as const;

export const DEFAULT_FX_TENOR: FxTenor = '12M';
