import {
  BASELINE_ANCHORS,
  type AssetDefinition,
  type CurrencyCode,
  type FxParameters,
} from '../../data/baselineDec2026';

export interface HedgeReturnBreakdown {
  pair: 'USD/SGD' | 'AUD/SGD';
  /** Exact compounding CIP hedge return in percentage points (negative = hedge cost) */
  exactReturnPct: number;
  /** Simple linear approximation (r_SORA - r_Foreign) + basis in percentage points */
  linearReturnPct: number;
  /** Exact minus linear difference in basis points */
  compoundingDiffBps: number;
  foreignRatePct: number;
  soraPct: number;
  basisBps: number;
}

export interface MasSneerSignal {
  bandPositionPct: number;
  bandLabel: string;
  bandTone: 'emerald' | 'slate' | 'amber';
  equityHedgeRatioPct: number;
  equityHedgeGuidance: string;
  fiPrivateCreditGuidance: string;
}

export interface HedgedYieldRow {
  assetId: string;
  label: string;
  ccy: CurrencyCode;
  localYieldPct: number;
  hedgeReturnPct: number;
  hedgedYieldPct: number;
  pickupVsSg10yBps: number;
  beatsSg10y: boolean;
}

export interface FxModelOutput {
  usdSgd: HedgeReturnBreakdown;
  audSgd: HedgeReturnBreakdown;
  sneer: MasSneerSignal;
  sg10yBenchmarkPct: number;
}

/**
 * Exact Compounding CIP Hedge Return (Foreign -> SGD):
 * HedgeReturn = ((1 + r_SORA) / (1 + r_Foreign) - 1) + basisBps / 10000
 * Returns value in percentage points (e.g., -2.41 means -2.41% p.a.).
 */
export function computeExactCipHedgeReturnPct(
  soraPct: number,
  foreignRatePct: number,
  basisBps: number
): number {
  const rSora = soraPct / 100;
  const rForeign = foreignRatePct / 100;
  const exactDecimal = (1 + rSora) / (1 + rForeign) - 1 + basisBps / 10000;
  return exactDecimal * 100;
}

/**
 * Linear spread approximation for side-by-side comparison:
 * LinearReturn = (r_SORA - r_Foreign) + basisBps / 100
 */
export function computeLinearHedgeReturnPct(
  soraPct: number,
  foreignRatePct: number,
  basisBps: number
): number {
  return soraPct - foreignRatePct + basisBps / 100;
}

export function computeMasSneerOverlay(sneerBandPct: number): MasSneerSignal {
  const clamped = Math.max(-2.0, Math.min(2.0, sneerBandPct));

  // Near top of MAS band (+2.0%), SGD appreciation room is capped -> lower equity hedge (0%).
  // Near bottom of MAS band (-2.0%), SGD rebound risk is highest -> higher equity hedge (50%).
  const equityHedgeRatioPct = Math.max(
    0,
    Math.min(50, Math.round(25 - clamped * 12.5))
  );

  let bandLabel: string;
  let bandTone: MasSneerSignal['bandTone'];
  if (clamped >= 0.4) {
    bandLabel = `Upper Half (+${clamped.toFixed(1)}%)`;
    bandTone = 'emerald';
  } else if (clamped <= -0.4) {
    bandLabel = `Lower Half (${clamped.toFixed(1)}%)`;
    bandTone = 'amber';
  } else {
    bandLabel = `Mid-Band (${clamped >= 0 ? '+' : ''}${clamped.toFixed(1)}%)`;
    bandTone = 'slate';
  }

  const equityHedgeGuidance = `${equityHedgeRatioPct}% Dynamic (0–50% Band)`;

  return {
    bandPositionPct: clamped,
    bandLabel,
    bandTone,
    equityHedgeRatioPct,
    equityHedgeGuidance,
    fiPrivateCreditGuidance: '90–100% Hedged',
  };
}

export function computeFxHedgeState(
  fx: FxParameters,
  sg10yBenchmarkPct: number = BASELINE_ANCHORS.sg10y
): FxModelOutput {
  const usdExact = computeExactCipHedgeReturnPct(fx.sora, fx.sofr, fx.basisBps);
  const usdLinear = computeLinearHedgeReturnPct(fx.sora, fx.sofr, fx.basisBps);

  const audExact = computeExactCipHedgeReturnPct(fx.sora, fx.rba, fx.basisBps);
  const audLinear = computeLinearHedgeReturnPct(fx.sora, fx.rba, fx.basisBps);

  return {
    usdSgd: {
      pair: 'USD/SGD',
      exactReturnPct: usdExact,
      linearReturnPct: usdLinear,
      compoundingDiffBps: Math.round((usdExact - usdLinear) * 100),
      foreignRatePct: fx.sofr,
      soraPct: fx.sora,
      basisBps: fx.basisBps,
    },
    audSgd: {
      pair: 'AUD/SGD',
      exactReturnPct: audExact,
      linearReturnPct: audLinear,
      compoundingDiffBps: Math.round((audExact - audLinear) * 100),
      foreignRatePct: fx.rba,
      soraPct: fx.sora,
      basisBps: fx.basisBps,
    },
    sneer: computeMasSneerOverlay(fx.sneerBandPct),
    sg10yBenchmarkPct,
  };
}

export function getHedgeReturnForCurrency(
  ccy: CurrencyCode,
  fxState: FxModelOutput
): number {
  if (ccy === 'SGD') return 0;
  if (ccy === 'USD') return fxState.usdSgd.exactReturnPct;
  if (ccy === 'AUD') return fxState.audSgd.exactReturnPct;
  return 0;
}

export function computeAssetHedgedYield(
  localYieldPct: number | null,
  ccy: CurrencyCode,
  fxState: FxModelOutput
): {
  hedgedYieldPct: number;
  hedgeReturnPct: number;
  pickupVsSg10yBps: number;
  beatsSg10y: boolean;
} | null {
  if (localYieldPct === null) return null;
  const hedgeReturnPct = getHedgeReturnForCurrency(ccy, fxState);
  const hedgedYieldPct = localYieldPct + hedgeReturnPct;
  const pickupVsSg10yBps = Math.round(
    (hedgedYieldPct - fxState.sg10yBenchmarkPct) * 100
  );
  return {
    hedgedYieldPct,
    hedgeReturnPct,
    pickupVsSg10yBps,
    beatsSg10y: hedgedYieldPct >= fxState.sg10yBenchmarkPct,
  };
}

const CHART_YIELD_ASSET_ORDER: Array<{ id: string; shortLabel: string }> = [
  { id: 'fi-sg', shortLabel: 'SG 10Y SGS' },
  { id: 'fi-us', shortLabel: 'US 10Y UST' },
  { id: 'fi-au', shortLabel: 'AU 10Y ACGB' },
  { id: 'cr-ig', shortLabel: 'US IG Credit' },
  { id: 'cr-hy', shortLabel: 'US HY Credit' },
  { id: 'pc-sdl', shortLabel: 'Sr. Direct Lending' },
];

export function buildHedgedYieldRows(
  assets: AssetDefinition[],
  fxState: FxModelOutput
): HedgedYieldRow[] {
  return CHART_YIELD_ASSET_ORDER.map(({ id, shortLabel }) => {
    const asset = assets.find((a) => a.id === id);
    if (!asset || asset.localYield === null) {
      return null;
    }
    const calc = computeAssetHedgedYield(asset.localYield, asset.ccy, fxState);
    if (!calc) return null;
    return {
      assetId: asset.id,
      label: shortLabel,
      ccy: asset.ccy,
      localYieldPct: asset.localYield,
      hedgeReturnPct: calc.hedgeReturnPct,
      hedgedYieldPct: calc.hedgedYieldPct,
      pickupVsSg10yBps: calc.pickupVsSg10yBps,
      beatsSg10y: calc.beatsSg10y,
    };
  }).filter((row): row is HedgedYieldRow => row !== null);
}
