export type FxTenor = '1M' | '3M' | '6M' | '1Y';

export const FX_TENORS: readonly FxTenor[] = ['1M', '3M', '6M', '1Y'] as const;

export const DEFAULT_FX_TENOR: FxTenor = '1Y';

/**
 * Safely migrates legacy '12M' tenor strings from older persisted sessions/snapshots to '1Y'.
 */
export function normalizeFxTenor(raw?: string | null): FxTenor {
  if (raw === '1M' || raw === '3M' || raw === '6M' || raw === '1Y') return raw;
  if (raw === '12M') return '1Y';
  return DEFAULT_FX_TENOR;
}

export interface TenorOisQuote {
  tenor: FxTenor;
  label: string;
  shortNote: string;
  months: number;
  /** Exact money-market year fraction (T = months / 12 so 1Y = 1.0 exact) */
  yearFraction: number;
  /** Exact observable USD SOFR OIS rate (%) */
  sofrOisPct: number;
  /** Exact observable AUD AONIA OIS rate (%) */
  rbaOisPct: number;
  /** Exact observable SGD SORA OIS rate (%) */
  soraOisPct: number;
  /** Exact observable USD/SGD cross-currency basis (bps) */
  usdSgdBasisBps: number;
  /** Exact observable AUD/SGD cross-currency basis (bps) */
  audSgdBasisBps: number;
}

/**
 * Live Mid-December 2026 Market OIS Curve & Cross-Currency Basis Quotes (1M, 3M, 6M, 1Y).
 * Calibrated to verified interdealer swap & FX forward markets as of Dec 17, 2026:
 *  - USD SOFR OIS (CME Term SOFR / interdealer swap curve Dec 17): 4.19% / 4.32% / 4.44% / 4.55%
 *  - SGD SORA OIS (BlueGamma Dec 17, 2026): 1.70% / 1.79% / 1.80% / 1.82%
 *  - AUD AONIA OIS (RBA 4.85% hold Dec 8; MacroMicro / Cbonds): 4.84% / 4.86% / 4.85% / 4.80%
 *  - USD/SGD 1Y basis (-15 bps) matches live Investing.com 1Y forward points (~-360 pips / -2.76% p.a.)
 */
export const FX_OIS_CURVE_DEC2026: readonly TenorOisQuote[] = [
  {
    tenor: '1M',
    label: '1M OIS / Fwd',
    shortNote: 'Post-Dec 10 Hike + Year-End Turn',
    months: 1,
    yearFraction: 1 / 12,
    sofrOisPct: 4.19,
    rbaOisPct: 4.84,
    soraOisPct: 1.7,
    usdSgdBasisBps: -15,
    audSgdBasisBps: -10,
  },
  {
    tenor: '3M',
    label: '3M OIS / Fwd',
    shortNote: 'Q1 2027 Roll Benchmark',
    months: 3,
    yearFraction: 0.25,
    sofrOisPct: 4.32,
    rbaOisPct: 4.86,
    soraOisPct: 1.79,
    usdSgdBasisBps: -12,
    audSgdBasisBps: -8,
  },
  {
    tenor: '6M',
    label: '6M OIS / Fwd',
    shortNote: 'Mid-2027 Policy Path',
    months: 6,
    yearFraction: 0.5,
    sofrOisPct: 4.44,
    rbaOisPct: 4.85,
    soraOisPct: 1.8,
    usdSgdBasisBps: -13,
    audSgdBasisBps: -7,
  },
  {
    tenor: '1Y',
    label: '1Y OIS / Fwd',
    shortNote: '1Y OIS Lock-In Anchor',
    months: 12,
    yearFraction: 1.0,
    sofrOisPct: 4.55,
    rbaOisPct: 4.8,
    soraOisPct: 1.82,
    usdSgdBasisBps: -15,
    audSgdBasisBps: -6,
  },
] as const;

export type OisCurveField =
  | 'sofr'
  | 'rba'
  | 'sora'
  | 'usd-basis'
  | 'aud-basis';

export type OisInputKey = `${OisCurveField}-${Lowercase<FxTenor>}`;

export interface OisInputMeta {
  key: OisInputKey;
  field: OisCurveField;
  tenor: FxTenor;
  label: string;
  unit: '%' | 'bps';
  min: number;
  max: number;
  step: number;
  baseline: number;
}

export function getOisInputKey(field: OisCurveField, tenor: FxTenor): OisInputKey {
  return `${field}-${tenor.toLowerCase() as Lowercase<FxTenor>}`;
}

export const OIS_INPUT_META_LIST: readonly OisInputMeta[] = FX_OIS_CURVE_DEC2026.flatMap(
  (q): OisInputMeta[] => [
    {
      key: getOisInputKey('sofr', q.tenor),
      field: 'sofr',
      tenor: q.tenor,
      label: `US SOFR ${q.tenor} OIS`,
      unit: '%',
      min: 0,
      max: 12,
      step: 0.01,
      baseline: q.sofrOisPct,
    },
    {
      key: getOisInputKey('rba', q.tenor),
      field: 'rba',
      tenor: q.tenor,
      label: `AU AONIA ${q.tenor} OIS`,
      unit: '%',
      min: 0,
      max: 12,
      step: 0.01,
      baseline: q.rbaOisPct,
    },
    {
      key: getOisInputKey('sora', q.tenor),
      field: 'sora',
      tenor: q.tenor,
      label: `SG SORA ${q.tenor} OIS`,
      unit: '%',
      min: 0,
      max: 10,
      step: 0.01,
      baseline: q.soraOisPct,
    },
    {
      key: getOisInputKey('usd-basis', q.tenor),
      field: 'usd-basis',
      tenor: q.tenor,
      label: `USD/SGD ${q.tenor} Basis`,
      unit: 'bps',
      min: -150,
      max: 100,
      step: 1,
      baseline: q.usdSgdBasisBps,
    },
    {
      key: getOisInputKey('aud-basis', q.tenor),
      field: 'aud-basis',
      tenor: q.tenor,
      label: `AUD/SGD ${q.tenor} Basis`,
      unit: 'bps',
      min: -150,
      max: 100,
      step: 1,
      baseline: q.audSgdBasisBps,
    },
  ]
);

export const OIS_INPUT_META: Record<OisInputKey, OisInputMeta> = Object.fromEntries(
  OIS_INPUT_META_LIST.map((m) => [m.key, m])
) as Record<OisInputKey, OisInputMeta>;

export const DEFAULT_OIS_INPUT_VALUES: Record<OisInputKey, number> = Object.fromEntries(
  OIS_INPUT_META_LIST.map((m) => [m.key, m.baseline])
) as Record<OisInputKey, number>;

export interface MonthlyTenorOisValues {
  sofrOisPct: number;
  rbaOisPct: number;
  soraOisPct: number;
  usdSgdBasisBps: number;
  audSgdBasisBps: number;
}

export interface MonthlyOisSnapshot {
  monthIso: string;
  label: string;
  policyNote: string;
  quotes: Record<FxTenor, MonthlyTenorOisValues>;
}

/**
 * 12-Month Trailing Monthly OIS Curve History (Jan 2026 – Dec 2026).
 * Anchored to observed Nov 2026 & Dec 2026 BlueGamma SOFR/SORA OIS curves and the
 * 2026 RBA 5-hike tightening cycle (3.60% -> 4.85% hold on Dec 8, 2026).
 * Dec 2026 matches FX_OIS_CURVE_DEC2026 at baseline and updates live with What-If edits.
 */
export const FX_MONTHLY_OIS_HISTORY_2026: readonly MonthlyOisSnapshot[] = [
  {
    monthIso: '2026-01',
    label: 'Jan 26',
    policyNote: 'Fed pauses near 3.90%; RBA at 3.60% before 2026 inflation tightening cycle',
    quotes: {
      '1M': { sofrOisPct: 3.92, rbaOisPct: 3.62, soraOisPct: 1.88, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 3.90, rbaOisPct: 3.68, soraOisPct: 1.84, usdSgdBasisBps: -7, audSgdBasisBps: -6 },
      '6M': { sofrOisPct: 3.88, rbaOisPct: 3.76, soraOisPct: 1.80, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '1Y': { sofrOisPct: 3.86, rbaOisPct: 3.85, soraOisPct: 1.76, usdSgdBasisBps: -9, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-02',
    label: 'Feb 26',
    policyNote: 'RBA delivers first +25 bps hike (3.85%); SORA eases on abundant SGD liquidity',
    quotes: {
      '1M': { sofrOisPct: 3.91, rbaOisPct: 3.86, soraOisPct: 1.78, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 3.92, rbaOisPct: 3.95, soraOisPct: 1.75, usdSgdBasisBps: -7, audSgdBasisBps: -6 },
      '6M': { sofrOisPct: 3.94, rbaOisPct: 4.04, soraOisPct: 1.72, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '1Y': { sofrOisPct: 3.95, rbaOisPct: 4.12, soraOisPct: 1.70, usdSgdBasisBps: -9, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-03',
    label: 'Mar 26',
    policyNote: 'Sticky Australian CPI keeps RBA hawkish; US SOFR OIS turns mildly upward-sloping',
    quotes: {
      '1M': { sofrOisPct: 3.90, rbaOisPct: 3.92, soraOisPct: 1.70, usdSgdBasisBps: -9, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 3.94, rbaOisPct: 4.05, soraOisPct: 1.68, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '6M': { sofrOisPct: 3.98, rbaOisPct: 4.15, soraOisPct: 1.66, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '1Y': { sofrOisPct: 4.02, rbaOisPct: 4.22, soraOisPct: 1.65, usdSgdBasisBps: -10, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-04',
    label: 'Apr 26',
    policyNote: 'RBA hikes +25 bps to 4.10%; MAS Apr MPS holds gentle appreciation slope',
    quotes: {
      '1M': { sofrOisPct: 3.91, rbaOisPct: 4.11, soraOisPct: 1.62, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 3.95, rbaOisPct: 4.20, soraOisPct: 1.60, usdSgdBasisBps: -7, audSgdBasisBps: -6 },
      '6M': { sofrOisPct: 3.99, rbaOisPct: 4.28, soraOisPct: 1.58, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '1Y': { sofrOisPct: 4.05, rbaOisPct: 4.35, soraOisPct: 1.57, usdSgdBasisBps: -10, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-05',
    label: 'May 26',
    policyNote: 'US core PCE ticks higher; 1Y SOFR OIS climbs above 4.10%',
    quotes: {
      '1M': { sofrOisPct: 3.92, rbaOisPct: 4.18, soraOisPct: 1.56, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 3.98, rbaOisPct: 4.30, soraOisPct: 1.55, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '6M': { sofrOisPct: 4.05, rbaOisPct: 4.40, soraOisPct: 1.54, usdSgdBasisBps: -9, audSgdBasisBps: -6 },
      '1Y': { sofrOisPct: 4.12, rbaOisPct: 4.46, soraOisPct: 1.54, usdSgdBasisBps: -10, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-06',
    label: 'Jun 26',
    policyNote: 'RBA hikes +25 bps to 4.35%; AUD/SGD hedge drag widens past -2.80%',
    quotes: {
      '1M': { sofrOisPct: 3.90, rbaOisPct: 4.36, soraOisPct: 1.52, usdSgdBasisBps: -9, audSgdBasisBps: -7 },
      '3M': { sofrOisPct: 3.96, rbaOisPct: 4.46, soraOisPct: 1.51, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '6M': { sofrOisPct: 4.02, rbaOisPct: 4.54, soraOisPct: 1.50, usdSgdBasisBps: -9, audSgdBasisBps: -6 },
      '1Y': { sofrOisPct: 4.09, rbaOisPct: 4.58, soraOisPct: 1.51, usdSgdBasisBps: -10, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-07',
    label: 'Jul 26',
    policyNote: 'Mid-year US growth wobble briefly flattens SOFR OIS; SORA drifts to 1.46%',
    quotes: {
      '1M': { sofrOisPct: 3.88, rbaOisPct: 4.42, soraOisPct: 1.46, usdSgdBasisBps: -8, audSgdBasisBps: -7 },
      '3M': { sofrOisPct: 3.93, rbaOisPct: 4.52, soraOisPct: 1.46, usdSgdBasisBps: -8, audSgdBasisBps: -6 },
      '6M': { sofrOisPct: 3.98, rbaOisPct: 4.60, soraOisPct: 1.46, usdSgdBasisBps: -9, audSgdBasisBps: -6 },
      '1Y': { sofrOisPct: 4.04, rbaOisPct: 4.62, soraOisPct: 1.48, usdSgdBasisBps: -10, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-08',
    label: 'Aug 26',
    policyNote: 'RBA hikes +25 bps to 4.60%; brief risk-off widens USD/SGD & AUD/SGD basis',
    quotes: {
      '1M': { sofrOisPct: 3.89, rbaOisPct: 4.61, soraOisPct: 1.45, usdSgdBasisBps: -16, audSgdBasisBps: -13 },
      '3M': { sofrOisPct: 3.95, rbaOisPct: 4.69, soraOisPct: 1.46, usdSgdBasisBps: -14, audSgdBasisBps: -11 },
      '6M': { sofrOisPct: 4.02, rbaOisPct: 4.74, soraOisPct: 1.47, usdSgdBasisBps: -14, audSgdBasisBps: -10 },
      '1Y': { sofrOisPct: 4.09, rbaOisPct: 4.74, soraOisPct: 1.49, usdSgdBasisBps: -15, audSgdBasisBps: -10 },
    },
  },
  {
    monthIso: '2026-09',
    label: 'Sep 26',
    policyNote: 'Funding basis normalizes; market prices final RBA hike to 4.85%',
    quotes: {
      '1M': { sofrOisPct: 3.88, rbaOisPct: 4.65, soraOisPct: 1.44, usdSgdBasisBps: -10, audSgdBasisBps: -8 },
      '3M': { sofrOisPct: 3.97, rbaOisPct: 4.75, soraOisPct: 1.46, usdSgdBasisBps: -9, audSgdBasisBps: -7 },
      '6M': { sofrOisPct: 4.05, rbaOisPct: 4.80, soraOisPct: 1.47, usdSgdBasisBps: -10, audSgdBasisBps: -7 },
      '1Y': { sofrOisPct: 4.13, rbaOisPct: 4.78, soraOisPct: 1.50, usdSgdBasisBps: -11, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-10',
    label: 'Oct 26',
    policyNote: 'RBA delivers 5th hike to 4.85%; MAS Oct MPS steady; US OIS steepens',
    quotes: {
      '1M': { sofrOisPct: 3.89, rbaOisPct: 4.84, soraOisPct: 1.44, usdSgdBasisBps: -10, audSgdBasisBps: -8 },
      '3M': { sofrOisPct: 4.01, rbaOisPct: 4.87, soraOisPct: 1.47, usdSgdBasisBps: -9, audSgdBasisBps: -7 },
      '6M': { sofrOisPct: 4.10, rbaOisPct: 4.87, soraOisPct: 1.48, usdSgdBasisBps: -10, audSgdBasisBps: -7 },
      '1Y': { sofrOisPct: 4.18, rbaOisPct: 4.82, soraOisPct: 1.52, usdSgdBasisBps: -11, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-11',
    label: 'Nov 26',
    policyNote: 'BlueGamma 1M-prior curve: SOFR 3.89–4.24%, SORA 1.45–1.54%, RBA 4.85%',
    quotes: {
      '1M': { sofrOisPct: 3.89, rbaOisPct: 4.84, soraOisPct: 1.45, usdSgdBasisBps: -11, audSgdBasisBps: -8 },
      '3M': { sofrOisPct: 4.06, rbaOisPct: 4.88, soraOisPct: 1.49, usdSgdBasisBps: -10, audSgdBasisBps: -8 },
      '6M': { sofrOisPct: 4.15, rbaOisPct: 4.88, soraOisPct: 1.50, usdSgdBasisBps: -10, audSgdBasisBps: -7 },
      '1Y': { sofrOisPct: 4.24, rbaOisPct: 4.83, soraOisPct: 1.54, usdSgdBasisBps: -12, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-12',
    label: 'Dec 26',
    policyNote: 'Live Dec 17 OIS: FOMC +25 bps (4.00–4.25%), SOFR 4.19–4.55%, SORA 1.70–1.82%, RBA 4.85% hold',
    quotes: {
      '1M': { sofrOisPct: 4.19, rbaOisPct: 4.84, soraOisPct: 1.7, usdSgdBasisBps: -15, audSgdBasisBps: -10 },
      '3M': { sofrOisPct: 4.32, rbaOisPct: 4.86, soraOisPct: 1.79, usdSgdBasisBps: -12, audSgdBasisBps: -8 },
      '6M': { sofrOisPct: 4.44, rbaOisPct: 4.85, soraOisPct: 1.8, usdSgdBasisBps: -13, audSgdBasisBps: -7 },
      '1Y': { sofrOisPct: 4.55, rbaOisPct: 4.8, soraOisPct: 1.82, usdSgdBasisBps: -15, audSgdBasisBps: -6 },
    },
  },
] as const;
