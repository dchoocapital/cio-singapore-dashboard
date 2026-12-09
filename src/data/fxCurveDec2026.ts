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
  /** Exact observable AUD OIS / BBSW rate (%) */
  rbaOisPct: number;
  /** Exact observable SGD SORA OIS rate (%) */
  soraOisPct: number;
  /** Exact observable USD/SGD cross-currency basis (bps) */
  usdSgdBasisBps: number;
  /** Exact observable AUD/SGD cross-currency basis (bps) */
  audSgdBasisBps: number;
}

/**
 * Explicit Dec 5, 2026 Market OIS Curve & Cross-Currency Basis Quotes (1M, 3M, 6M, 1Y).
 * No O/N bootstrapping: every tenor computes CIP directly from its own observable OIS & basis quote.
 */
export const FX_OIS_CURVE_DEC2026: readonly TenorOisQuote[] = [
  {
    tenor: '1M',
    label: '1M OIS / Fwd',
    shortNote: 'Dec 10 FOMC + Dec 31 Turn',
    months: 1,
    yearFraction: 1 / 12,
    sofrOisPct: 3.91,
    rbaOisPct: 4.84,
    soraOisPct: 1.42,
    usdSgdBasisBps: -10,
    audSgdBasisBps: -8,
  },
  {
    tenor: '3M',
    label: '3M OIS / Fwd',
    shortNote: 'Q1 2027 Roll Benchmark',
    months: 3,
    yearFraction: 0.25,
    sofrOisPct: 3.87,
    rbaOisPct: 4.82,
    soraOisPct: 1.4,
    usdSgdBasisBps: -5,
    audSgdBasisBps: -5,
  },
  {
    tenor: '6M',
    label: '6M OIS / Fwd',
    shortNote: 'Mid-2027 Policy Path',
    months: 6,
    yearFraction: 0.5,
    sofrOisPct: 3.81,
    rbaOisPct: 4.8,
    soraOisPct: 1.37,
    usdSgdBasisBps: -4,
    audSgdBasisBps: -4,
  },
  {
    tenor: '1Y',
    label: '1Y OIS / Fwd',
    shortNote: '1Y OIS Lock-In Anchor',
    months: 12,
    yearFraction: 1.0,
    sofrOisPct: 3.73,
    rbaOisPct: 4.75,
    soraOisPct: 1.33,
    usdSgdBasisBps: -6,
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
      label: `AU RBA ${q.tenor} OIS`,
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
 * Each month stores observable (1M, 3M, 6M, 1Y) OIS & basis quotes so every monthly
 * hedge cost trend point is computed directly through the exact CIP formula.
 * Dec 2026 matches FX_OIS_CURVE_DEC2026 at baseline and updates live with What-If edits.
 */
export const FX_MONTHLY_OIS_HISTORY_2026: readonly MonthlyOisSnapshot[] = [
  {
    monthIso: '2026-01',
    label: 'Jan 26',
    policyNote: 'Fed holds 4.40%; SORA easing gradually post-2025 cuts',
    quotes: {
      '1M': { sofrOisPct: 4.38, rbaOisPct: 4.86, soraOisPct: 2.18, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 4.34, rbaOisPct: 4.85, soraOisPct: 2.14, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 4.26, rbaOisPct: 4.82, soraOisPct: 2.09, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '1Y': { sofrOisPct: 4.18, rbaOisPct: 4.78, soraOisPct: 2.03, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-02',
    label: 'Feb 26',
    policyNote: 'US data resilient; SGD liquidity abundant, pulling SORA lower',
    quotes: {
      '1M': { sofrOisPct: 4.37, rbaOisPct: 4.86, soraOisPct: 2.05, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '3M': { sofrOisPct: 4.33, rbaOisPct: 4.84, soraOisPct: 2.01, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 4.27, rbaOisPct: 4.82, soraOisPct: 1.96, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '1Y': { sofrOisPct: 4.19, rbaOisPct: 4.78, soraOisPct: 1.91, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-03',
    label: 'Mar 26',
    policyNote: 'Fed dot plot retains 2 cuts; 6M–1Y SOFR OIS inverts deeper',
    quotes: {
      '1M': { sofrOisPct: 4.36, rbaOisPct: 4.86, soraOisPct: 1.94, usdSgdBasisBps: -6, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 4.28, rbaOisPct: 4.84, soraOisPct: 1.90, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 4.16, rbaOisPct: 4.81, soraOisPct: 1.85, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '1Y': { sofrOisPct: 4.02, rbaOisPct: 4.77, soraOisPct: 1.80, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-04',
    label: 'Apr 26',
    policyNote: 'MAS Apr MPS holds gentle S$NEER slope; SORA slips toward 1.80%',
    quotes: {
      '1M': { sofrOisPct: 4.35, rbaOisPct: 4.86, soraOisPct: 1.82, usdSgdBasisBps: -5, audSgdBasisBps: -5 },
      '3M': { sofrOisPct: 4.26, rbaOisPct: 4.84, soraOisPct: 1.79, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 4.15, rbaOisPct: 4.82, soraOisPct: 1.75, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '1Y': { sofrOisPct: 4.03, rbaOisPct: 4.78, soraOisPct: 1.70, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-05',
    label: 'May 26',
    policyNote: 'Sticky US core PCE delays cut expectations; 1Y SOFR OIS backs up',
    quotes: {
      '1M': { sofrOisPct: 4.36, rbaOisPct: 4.87, soraOisPct: 1.74, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 4.31, rbaOisPct: 4.86, soraOisPct: 1.71, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 4.22, rbaOisPct: 4.84, soraOisPct: 1.67, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '1Y': { sofrOisPct: 4.12, rbaOisPct: 4.81, soraOisPct: 1.63, usdSgdBasisBps: -6, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-06',
    label: 'Jun 26',
    policyNote: 'Fed delivers -25 bps cut; RBA holds 4.85%, widening AUD hedge drag',
    quotes: {
      '1M': { sofrOisPct: 4.14, rbaOisPct: 4.86, soraOisPct: 1.68, usdSgdBasisBps: -7, audSgdBasisBps: -7 },
      '3M': { sofrOisPct: 4.08, rbaOisPct: 4.85, soraOisPct: 1.65, usdSgdBasisBps: -5, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 3.99, rbaOisPct: 4.83, soraOisPct: 1.61, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '1Y': { sofrOisPct: 3.90, rbaOisPct: 4.79, soraOisPct: 1.57, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-07',
    label: 'Jul 26',
    policyNote: 'Cooler US payrolls steepen Fed easing curve; 1Y USD hedge drag eases',
    quotes: {
      '1M': { sofrOisPct: 4.12, rbaOisPct: 4.85, soraOisPct: 1.62, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 4.01, rbaOisPct: 4.84, soraOisPct: 1.59, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 3.86, rbaOisPct: 4.81, soraOisPct: 1.55, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '1Y': { sofrOisPct: 3.72, rbaOisPct: 4.76, soraOisPct: 1.52, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-08',
    label: 'Aug 26',
    policyNote: 'Brief cross-asset risk-off widens USD/SGD & AUD/SGD funding basis',
    quotes: {
      '1M': { sofrOisPct: 4.10, rbaOisPct: 4.85, soraOisPct: 1.58, usdSgdBasisBps: -14, audSgdBasisBps: -13 },
      '3M': { sofrOisPct: 3.99, rbaOisPct: 4.83, soraOisPct: 1.55, usdSgdBasisBps: -12, audSgdBasisBps: -12 },
      '6M': { sofrOisPct: 3.85, rbaOisPct: 4.80, soraOisPct: 1.51, usdSgdBasisBps: -10, audSgdBasisBps: -11 },
      '1Y': { sofrOisPct: 3.74, rbaOisPct: 4.75, soraOisPct: 1.48, usdSgdBasisBps: -11, audSgdBasisBps: -12 },
    },
  },
  {
    monthIso: '2026-09',
    label: 'Sep 26',
    policyNote: 'Fed cuts -25 bps to ~3.93%; funding basis normalizes across tenors',
    quotes: {
      '1M': { sofrOisPct: 3.92, rbaOisPct: 4.85, soraOisPct: 1.52, usdSgdBasisBps: -6, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 3.86, rbaOisPct: 4.83, soraOisPct: 1.49, usdSgdBasisBps: -5, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 3.77, rbaOisPct: 4.80, soraOisPct: 1.45, usdSgdBasisBps: -4, audSgdBasisBps: -4 },
      '1Y': { sofrOisPct: 3.68, rbaOisPct: 4.74, soraOisPct: 1.42, usdSgdBasisBps: -6, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-10',
    label: 'Oct 26',
    policyNote: 'MAS Oct MPS steady; fiscal & inflation premia nudge 1Y SOFR OIS higher',
    quotes: {
      '1M': { sofrOisPct: 3.93, rbaOisPct: 4.85, soraOisPct: 1.46, usdSgdBasisBps: -5, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 3.90, rbaOisPct: 4.83, soraOisPct: 1.43, usdSgdBasisBps: -4, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 3.84, rbaOisPct: 4.81, soraOisPct: 1.40, usdSgdBasisBps: -4, audSgdBasisBps: -4 },
      '1Y': { sofrOisPct: 3.79, rbaOisPct: 4.76, soraOisPct: 1.37, usdSgdBasisBps: -6, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-11',
    label: 'Nov 26',
    policyNote: 'Higher-for-longer repricing lifts 6M–1Y SOFR while SORA stays near 1.35%',
    quotes: {
      '1M': { sofrOisPct: 3.93, rbaOisPct: 4.85, soraOisPct: 1.44, usdSgdBasisBps: -6, audSgdBasisBps: -6 },
      '3M': { sofrOisPct: 3.91, rbaOisPct: 4.84, soraOisPct: 1.41, usdSgdBasisBps: -5, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 3.86, rbaOisPct: 4.81, soraOisPct: 1.38, usdSgdBasisBps: -4, audSgdBasisBps: -4 },
      '1Y': { sofrOisPct: 3.82, rbaOisPct: 4.77, soraOisPct: 1.35, usdSgdBasisBps: -6, audSgdBasisBps: -6 },
    },
  },
  {
    monthIso: '2026-12',
    label: 'Dec 26',
    policyNote: 'Dec 5 live OIS curve: Dec 10 FOMC + Dec 31 year-end 1M funding turn',
    quotes: {
      '1M': { sofrOisPct: 3.91, rbaOisPct: 4.84, soraOisPct: 1.42, usdSgdBasisBps: -10, audSgdBasisBps: -8 },
      '3M': { sofrOisPct: 3.87, rbaOisPct: 4.82, soraOisPct: 1.40, usdSgdBasisBps: -5, audSgdBasisBps: -5 },
      '6M': { sofrOisPct: 3.81, rbaOisPct: 4.80, soraOisPct: 1.37, usdSgdBasisBps: -4, audSgdBasisBps: -4 },
      '1Y': { sofrOisPct: 3.73, rbaOisPct: 4.75, soraOisPct: 1.33, usdSgdBasisBps: -6, audSgdBasisBps: -6 },
    },
  },
] as const;
