import {
  BASELINE_ANCHORS,
  DEFAULT_FX,
  RISK_MATRIX_SEEDS,
  type MatrixAssetClass,
  type RiskMatrixSeed,
} from '../../data/baselineDec2026';

export type { MatrixAssetClass };
import {
  ALL_RISK_INDICATORS,
  DEFAULT_RISK_INDICATOR_VALUES,
  GOLD_MONITOR_INDICATOR,
  RISK_HISTORICAL_EPISODES,
  RORO_DOMAIN_META,
  RORO_INDICATORS,
  STRESS_INDICATORS,
  formatRiskIndicatorValue,
  type HistoricalRiskEpisode,
  type RiskIndicatorDef,
  type RoroDomainId,
} from '../../data/riskGaugeIndicatorsDec2026';
import { DEFAULT_HOUSE_VIEW_INDICATOR_VALUES } from '../../data/houseViewIndicatorsDec2026';
import { normalCdf } from '../p1-regime/model';
import { computeFxHedgeState } from '../p4-fx-hedge/model';

export type StressBand = 'Low Stress' | 'Policy Watch' | 'Systemic Crisis';
export type StressTone = 'emerald' | 'amber' | 'rose';
export type RoroRegimeLabel =
  | 'Deep Risk-Off'
  | 'Risk-Off'
  | 'Neutral / Selective'
  | 'Constructive Risk-On'
  | 'Stretched Euphoria';
export type RoroTone = 'rose' | 'amber' | 'slate' | 'emerald' | 'blue';
export type ValuationBucket = 'Cheap' | 'Fair' | 'Rich';

export interface Pillar2FxContext {
  /** Signed 1Y exact CIP USD/SGD hedge return in % (e.g., -2.41) */
  usdSgdHedgeReturnPct: number;
  /** USD/SGD cross-currency basis in bps from Pillar 4 (negative = USD funding squeeze) */
  basisBps: number;
}

export interface Pillar2ValuationContext {
  /** S&P 500 Forward 12M P/E (default 17.1x from Pillar 3 'us-fwd-pe') */
  usFwdPe?: number;
  /** MSCI Asia ex-JP Forward 12M P/E (default 12.4x from Pillar 3 'asia-fwd-pe') */
  asiaFwdPe?: number;
  /** Singapore STI Forward 12M P/E (default 11.6x from Pillar 3 'sg-sti-pe') */
  sgStiPe?: number;
  /** US 10Y Real TIPS Yield in % (default 2.78% from Pillar 1 'us-10y-real') */
  us10yRealTips?: number;
  /** Pillar 1 Inflation & Policy score (0–100; <40 = inflationary rate-shock regime) */
  inflationPolicyScore?: number;
  /** Pillar 3 US 10Y Yield 3M change in bps (negative <= -20 = deflationary bond rally) */
  us10y3mChgBps?: number;
}

export interface ComputedRiskIndicator {
  def: RiskIndicatorDef;
  /** Effective clamped value used by the model (includes Pillar 4 negative CCS basis add-on on usd-sgd-funding) */
  value: number;
  /** Pre-addon clamped slider value (never corrupted when value + basisAddonBps hits def.max) */
  baseValue: number;
  baselineValue: number;
  formattedValue: string;
  formattedMean10Y: string;
  rawZ: number;
  clampedZ: number;
  weightedContribution: number;
  statusLabel: string;
  tone: StressTone | 'slate' | 'blue';
  isOverridden: boolean;
  /** True ONLY when this indicator has an active manual override different from its baseline */
  hasManualOverride: boolean;
  /** Non-zero only on usd-sgd-funding when Pillar 4 negative CCS basis adds live stress */
  basisAddonBps?: number;
}

export interface TripwireStatus {
  id: string;
  label: string;
  channel: string;
  valueText: string;
  statusLabel: string;
  stressContribution: number;
  zScore: number;
  tone: StressTone;
  isOverridden: boolean;
}

export interface SgdCarryWatch {
  hedgeReturnPct: number;
  hedgeCostPct: number;
  valueText: string;
  statusLabel: string;
  tone: StressTone;
}

export interface CrisisModelOutput {
  score: number;
  baseScore: number;
  contagionBonus: number;
  breachedCount: number;
  totalChannels: number;
  contagionLabel: string;
  compositeZ: number;
  band: StressBand;
  tone: StressTone;
  tripwires: TripwireStatus[];
  indicators: ComputedRiskIndicator[];
  sgdCarryWatch: SgdCarryWatch;
  /** True when either manual Pillar 2 stress overrides or external Pillar 4 basis stress is active */
  hasOverrides: boolean;
  /** True ONLY when manual Pillar 2 stress overrides are active (resettable inside Pillar 2) */
  hasManualOverrides: boolean;
  /** True when Pillar 4 negative CCS basis is adding live funding stress */
  hasExternalBasisShock: boolean;
  overrideCount: number;
}

export interface RoroDomainScore {
  id: RoroDomainId;
  label: string;
  weightPct: number;
  score: number;
  zScore: number;
  tone: RoroTone;
  indicators: ComputedRiskIndicator[];
  hasOverrides: boolean;
}

export type GoldRegimeState =
  | 'fiscal-geo-decoupling'
  | 'liquidation-hedge-failure'
  | 'aligned-safe-haven';

export interface GoldDecouplingStatus {
  active: boolean;
  state: GoldRegimeState;
  tone: 'amber' | 'rose' | 'slate';
  goldVs200dPct: number;
  formattedValue: string;
  label: string;
  detail: string;
  isOverridden: boolean;
}

export interface RoroModelOutput {
  score: number;
  compositeZ: number;
  regimeLabel: RoroRegimeLabel;
  tone: RoroTone;
  breadth: {
    riskOnCount: number;
    neutralCount: number;
    riskOffCount: number;
    total: number;
    summary: string;
  };
  domains: RoroDomainScore[];
  indicators: ComputedRiskIndicator[];
  goldMonitor: ComputedRiskIndicator;
  goldDecoupling: GoldDecouplingStatus;
  hasOverrides: boolean;
  overrideCount: number;
}

export interface RiskPostureOutput {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate' | 'blue';
  isDivergence: boolean;
  guidance: string;
}

export const ASSET_CLASS_LABELS: Record<MatrixAssetClass, string> = {
  'equity-growth': 'DM/EM Equity',
  'equity-defensive': 'Div. Equity',
  'credit-hy': 'HY Credit',
  'sovereign-rates': 'Gov Rates',
  'safe-haven': 'Safe Haven',
};

export interface MatrixSignalContext {
  stressBand: StressBand;
  isRatesVolShock?: boolean;
  isGoldLiquidation?: boolean;
  isGoldFiscalDecoupling?: boolean;
}

export interface RiskMatrixRow {
  id: string;
  sleeve: string;
  assetClass: MatrixAssetClass;
  assetClassLabel: string;
  stressBand: StressBand;
  trendLabel: string;
  trendScore: 'positive' | 'mixed' | 'negative';
  valuationLabel: string;
  valuationPercentile: number;
  valuationBucket: ValuationBucket;
  signal: string;
  signalTone: 'emerald' | 'amber' | 'blue' | 'slate' | 'rose';
  crisisOverridden: boolean;
  rationale: string;
}

export interface EvaluatedRiskEpisode {
  id: HistoricalRiskEpisode['id'];
  label: string;
  shortLabel: string;
  dateLabel: string;
  narrative: string;
  stressScore: number;
  stressBand: StressBand;
  stressTone: StressTone;
  roroScore: number;
  roroRegime: RoroRegimeLabel;
  roroTone: RoroTone;
  breachedCount: number;
}

/** Right-shift inflection for one-sided stress CDF calibrated to 20Y historical crisis thresholds */
const STRESS_CDF_SHIFT = 0.9;
const STRESS_Z_MIN = -2.5;
const STRESS_Z_MAX = 3.0;
/** Floor negative stress channel contributions so calm channels cannot dilute extreme tail crises */
const STRESS_NEGATIVE_CONTRIBUTION_FLOOR = -0.5;
/** Convex tail severity escalator weight on max(0, clampedZ - 1.5)^2 */
const STRESS_TAIL_ESCALATOR_WEIGHT = 0.65;
/** Hard Systemic Crisis floor when >=2 channels breach 2.5σ or any single channel breaches 3.5σ raw */
const STRESS_EXTREME_TAIL_FLOOR = 68;

const RORO_Z_MIN = -2.5;
const RORO_Z_MAX = 2.5;
/** Correlation-adjusted composite sigma (σ_c = sqrt(w^T Σ w), ρ ≈ 0.66) restoring full 0–100 RORO dispersion */
const RORO_COMPOSITE_SIGMA = 0.84;

/** Live Dec 5, 2026 Pillar 4 1Y CIP USD/SGD hedge context (-2.75%, basis delta 0 bps) */
const DEFAULT_P2_FX_STATE = computeFxHedgeState(DEFAULT_FX);
export const DEFAULT_P2_FX_CONTEXT: Pillar2FxContext = {
  usdSgdHedgeReturnPct: DEFAULT_P2_FX_STATE.usdSgd.exactReturnPct,
  basisBps: DEFAULT_P2_FX_STATE.activeUsdBasisDeltaBps,
};

/** Strictly parses finite numeric inputs, rejecting null, empty/whitespace strings, and booleans */
export function parseStrictFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function computeRiskIndicatorZ(
  value: number,
  def: RiskIndicatorDef
): { rawZ: number; clampedZ: number } {
  if (!Number.isFinite(value) || !Number.isFinite(def.std10Y) || def.std10Y <= 0) {
    return { rawZ: 0, clampedZ: 0 };
  }

  let rawZ: number;
  if (def.scale === 'log') {
    const safeVal = Math.max(1e-4, value);
    const safeMean = Math.max(1e-4, def.mean10Y);
    rawZ = def.polarity * (Math.log(safeVal / safeMean) / def.std10Y);
  } else {
    rawZ = def.polarity * ((value - def.mean10Y) / def.std10Y);
  }

  const minZ = def.engine === 'stress' ? STRESS_Z_MIN : RORO_Z_MIN;
  const maxZ = def.engine === 'stress' ? STRESS_Z_MAX : RORO_Z_MAX;
  const clampedZ = Math.min(maxZ, Math.max(minZ, rawZ));

  return {
    rawZ: Number(rawZ.toFixed(4)),
    clampedZ: Number(clampedZ.toFixed(4)),
  };
}

export function classifyStressBand(score: number): { band: StressBand; tone: StressTone } {
  const safeScore = Number.isFinite(score) ? score : 22;
  if (safeScore <= 40) return { band: 'Low Stress', tone: 'emerald' };
  if (safeScore <= 65) return { band: 'Policy Watch', tone: 'amber' };
  return { band: 'Systemic Crisis', tone: 'rose' };
}

export function classifyRoroRegime(score: number): {
  regimeLabel: RoroRegimeLabel;
  tone: RoroTone;
} {
  const safeScore = Number.isFinite(score) ? score : 50;
  if (safeScore <= 24) return { regimeLabel: 'Deep Risk-Off', tone: 'rose' };
  if (safeScore <= 42) return { regimeLabel: 'Risk-Off', tone: 'amber' };
  if (safeScore <= 57) return { regimeLabel: 'Neutral / Selective', tone: 'slate' };
  if (safeScore <= 77) return { regimeLabel: 'Constructive Risk-On', tone: 'emerald' };
  return { regimeLabel: 'Stretched Euphoria', tone: 'blue' };
}

function classifyStressChannelTone(z: number): {
  statusLabel: string;
  tone: StressTone;
} {
  if (z >= 1.25) return { statusLabel: 'Crisis Alert', tone: 'rose' };
  if (z >= 1.0) return { statusLabel: 'Stress (>1σ)', tone: 'rose' };
  if (z >= 0.35) return { statusLabel: 'Elevated Watch', tone: 'amber' };
  return { statusLabel: 'Calm', tone: 'emerald' };
}

function classifyRoroSignalTone(z: number): {
  statusLabel: string;
  tone: RoroTone;
} {
  if (z >= 1.25) return { statusLabel: 'Stretched On', tone: 'blue' };
  if (z >= 0.25) return { statusLabel: 'Risk-On', tone: 'emerald' };
  if (z <= -1.0) return { statusLabel: 'Deep Off', tone: 'rose' };
  if (z <= -0.25) return { statusLabel: 'Risk-Off', tone: 'amber' };
  return { statusLabel: 'Neutral', tone: 'slate' };
}

function computeSgdCarryWatch(usdSgdHedgeReturnPct: number): SgdCarryWatch {
  const safeReturnPct = Number.isFinite(usdSgdHedgeReturnPct)
    ? usdSgdHedgeReturnPct
    : DEFAULT_P2_FX_CONTEXT.usdSgdHedgeReturnPct;
  const normalizedRet = Math.abs(safeReturnPct) < 0.005 ? 0 : safeReturnPct;
  const hedgeCostPct = Math.max(0, -safeReturnPct);
  const valueText = `${normalizedRet >= 0 ? '+' : '-'}${Math.abs(normalizedRet).toFixed(2)}%`;

  if (hedgeCostPct >= 3.0) {
    return {
      hedgeReturnPct: safeReturnPct,
      hedgeCostPct,
      valueText,
      statusLabel: 'Severe Carry Drag',
      tone: 'rose',
    };
  }
  if (hedgeCostPct >= 1.8) {
    return {
      hedgeReturnPct: safeReturnPct,
      hedgeCostPct,
      valueText,
      statusLabel: 'High Policy Drag',
      tone: 'amber',
    };
  }
  return {
    hedgeReturnPct: safeReturnPct,
    hedgeCostPct,
    valueText,
    statusLabel: hedgeCostPct >= 0.75 ? 'Moderate Carry' : 'Benign Carry',
    tone: 'emerald',
  };
}

/**
 * Engine 2A — Systemic Crisis Stress Index (0–100)
 * Log-normal & linear Z-score standardization across 6 pure market-stress
 * plumbing channels + negative-Z floor (-0.50) + convex tail severity escalator
 * + right-shifted Normal CDF + Contagion Breadth & Extreme-Tail Crisis Gate.
 */
export function computeSystemicStress(
  overrides: Record<string, number> = {},
  fxContext: Pillar2FxContext = DEFAULT_P2_FX_CONTEXT,
  indicatorDefs: RiskIndicatorDef[] = STRESS_INDICATORS
): CrisisModelOutput {
  const safeBasisBps = Number.isFinite(fxContext?.basisBps) ? fxContext.basisBps : 0;
  const safeHedgeReturnPct = Number.isFinite(fxContext?.usdSgdHedgeReturnPct)
    ? fxContext.usdSgdHedgeReturnPct
    : DEFAULT_P2_FX_CONTEXT.usdSgdHedgeReturnPct;
  const negBasisAddon = Math.max(0, -safeBasisBps);

  let linearCompositeZ = 0;
  let tailEscalatorZ = 0;
  let breachedCount = 0;
  let extremeTailCount = 0;
  let maxRawZ = -Infinity;
  let overrideCount = 0;

  const indicators: ComputedRiskIndicator[] = indicatorDefs.map((def) => {
    const rawOverride = overrides[def.id];
    const hasFiniteOverride = Number.isFinite(rawOverride);
    const baseValue = hasFiniteOverride
      ? Math.min(def.max, Math.max(def.min, rawOverride))
      : def.currentValue;
    const isFunding = def.id === 'usd-sgd-funding';
    const effectiveValue = isFunding
      ? Math.min(def.max, Math.max(def.min, baseValue + negBasisAddon))
      : baseValue;

    const hasManualOverride =
      hasFiniteOverride && Math.abs(baseValue - def.currentValue) > 1e-6;
    const isOverridden = hasManualOverride || (isFunding && negBasisAddon > 0);
    if (hasManualOverride) {
      overrideCount += 1;
    }

    const { rawZ, clampedZ } = computeRiskIndicatorZ(effectiveValue, def);
    // Floor negative channel Z-contributions at -0.50 so calm channels cannot award unlimited anti-stress credits
    const effectiveZ = Math.max(STRESS_NEGATIVE_CONTRIBUTION_FLOOR, clampedZ);
    const weightedContribution = Number((def.weight * effectiveZ).toFixed(4));
    linearCompositeZ += weightedContribution;

    const tailExcess = Math.max(0, clampedZ - 1.5);
    tailEscalatorZ += def.weight * tailExcess * tailExcess;

    if (clampedZ >= 1.0) {
      breachedCount += 1;
    }
    if (clampedZ >= 2.5) {
      extremeTailCount += 1;
    }
    if (rawZ > maxRawZ) {
      maxRawZ = rawZ;
    }

    const { statusLabel, tone } = classifyStressChannelTone(clampedZ);

    return {
      def,
      value: effectiveValue,
      baseValue,
      baselineValue: def.currentValue,
      formattedValue: formatRiskIndicatorValue(
        effectiveValue,
        def.unit,
        def.decimals,
        def.signed
      ),
      formattedMean10Y: formatRiskIndicatorValue(
        def.mean10Y,
        def.unit,
        def.decimals,
        def.signed
      ),
      rawZ,
      clampedZ,
      weightedContribution,
      statusLabel,
      tone,
      isOverridden,
      hasManualOverride,
      basisAddonBps: isFunding ? negBasisAddon : undefined,
    };
  });

  const compositeZ = linearCompositeZ + STRESS_TAIL_ESCALATOR_WEIGHT * tailEscalatorZ;
  const baseScore = Math.max(
    0,
    Math.min(100, Math.round(100 * normalCdf(compositeZ - STRESS_CDF_SHIFT)))
  );
  const contagionBonus =
    breachedCount >= 3 ? Math.min(12, 3 * (breachedCount - 2)) : 0;
  const tailFloorTriggered = extremeTailCount >= 2 || maxRawZ >= 3.5;
  const rawScore = Math.max(0, Math.min(100, baseScore + contagionBonus));
  const score = tailFloorTriggered
    ? Math.max(STRESS_EXTREME_TAIL_FLOOR, rawScore)
    : rawScore;
  const { band, tone } = classifyStressBand(score);

  const contagionLabel =
    breachedCount >= 3
      ? `Broad Contagion (${breachedCount}/${indicators.length} >1σ, +${contagionBonus})`
      : tailFloorTriggered
      ? `Tail Breach (${breachedCount}/${indicators.length} >1σ • Convex Gate)`
      : breachedCount >= 1
      ? `Isolated Watch (${breachedCount}/${indicators.length} >1σ)`
      : `No Contagion (0/${indicators.length} >1σ)`;

  const tripwires: TripwireStatus[] = indicators.map((ind) => {
    const channelStress = Math.max(
      0,
      Math.min(100, Math.round(100 * normalCdf(ind.clampedZ - STRESS_CDF_SHIFT)))
    );
    return {
      id: ind.def.id,
      label: ind.def.shortName,
      channel: ind.def.channel,
      valueText: ind.formattedValue,
      statusLabel: ind.statusLabel,
      stressContribution: channelStress,
      zScore: ind.clampedZ,
      tone: ind.tone as StressTone,
      isOverridden: ind.isOverridden,
    };
  });

  return {
    score,
    baseScore,
    contagionBonus,
    breachedCount,
    totalChannels: indicators.length,
    contagionLabel,
    compositeZ: Number(compositeZ.toFixed(3)),
    band,
    tone,
    tripwires,
    indicators,
    sgdCarryWatch: computeSgdCarryWatch(safeHedgeReturnPct),
    hasOverrides: overrideCount > 0 || negBasisAddon > 0,
    hasManualOverrides: overrideCount > 0,
    hasExternalBasisShock: negBasisAddon > 0,
    overrideCount,
  };
}

/**
 * Engine 2B — Cross-Asset Risk-On / Risk-Off (RORO) Appetite Index (0–100)
 * Bidirectional diffusion model across 8 cross-asset signals (4 sleeves)
 * plus a standalone Gold Safe-Haven Decoupling monitor (GS RAI ex-Gold lens).
 */
export function computeRoroAppetite(
  overrides: Record<string, number> = {},
  indicatorDefs: RiskIndicatorDef[] = RORO_INDICATORS,
  goldDef: RiskIndicatorDef = GOLD_MONITOR_INDICATOR
): RoroModelOutput {
  let compositeZ = 0;
  let riskOnCount = 0;
  let riskOffCount = 0;
  let neutralCount = 0;
  let overrideCount = 0;

  const indicators: ComputedRiskIndicator[] = indicatorDefs.map((def) => {
    const rawOverride = overrides[def.id];
    const hasManualOverride = Number.isFinite(rawOverride);
    const value = hasManualOverride
      ? Math.min(def.max, Math.max(def.min, rawOverride))
      : def.currentValue;
    const isOverridden = hasManualOverride && Math.abs(value - def.currentValue) > 1e-6;
    if (isOverridden) overrideCount += 1;

    const { rawZ, clampedZ } = computeRiskIndicatorZ(value, def);
    const weightedContribution = Number((def.weight * clampedZ).toFixed(4));
    compositeZ += weightedContribution;

    if (clampedZ > 0.15) riskOnCount += 1;
    else if (clampedZ < -0.15) riskOffCount += 1;
    else neutralCount += 1;

    const { statusLabel, tone } = classifyRoroSignalTone(clampedZ);

    return {
      def,
      value,
      baseValue: value,
      baselineValue: def.currentValue,
      formattedValue: formatRiskIndicatorValue(value, def.unit, def.decimals, def.signed),
      formattedMean10Y: formatRiskIndicatorValue(
        def.mean10Y,
        def.unit,
        def.decimals,
        def.signed
      ),
      rawZ,
      clampedZ,
      weightedContribution,
      statusLabel,
      tone,
      isOverridden,
      hasManualOverride: isOverridden,
    };
  });

  const scaledCompositeZ = compositeZ / RORO_COMPOSITE_SIGMA;
  const score = Math.max(0, Math.min(100, Math.round(100 * normalCdf(scaledCompositeZ))));
  const { regimeLabel, tone } = classifyRoroRegime(score);

  const domainIds: RoroDomainId[] = [
    'equityInternals',
    'apacAppetite',
    'creditCyclicals',
    'fxHavens',
  ];

  const domains: RoroDomainScore[] = domainIds.map((domId) => {
    const domInds = indicators.filter((ind) => ind.def.domainId === domId);
    const weightSum = domInds.reduce((acc, i) => acc + i.def.weight, 0) || 1;
    const domZ = domInds.reduce(
      (acc, i) => acc + (i.def.weight / weightSum) * i.clampedZ,
      0
    );
    const domScore = Math.max(0, Math.min(100, Math.round(100 * normalCdf(domZ))));
    const { tone: domTone } = classifyRoroRegime(domScore);
    return {
      id: domId,
      label: RORO_DOMAIN_META[domId].label,
      weightPct: RORO_DOMAIN_META[domId].weightPct,
      score: domScore,
      zScore: Number(domZ.toFixed(2)),
      tone: domTone,
      indicators: domInds,
      hasOverrides: domInds.some((i) => i.isOverridden),
    };
  });

  // Evaluate standalone Gold Safe-Haven Monitor (GS RAI ex-Gold lens)
  const rawGold = overrides[goldDef.id];
  const goldValue = Number.isFinite(rawGold)
    ? Math.min(goldDef.max, Math.max(goldDef.min, rawGold))
    : goldDef.currentValue;
  const goldOverridden =
    Number.isFinite(rawGold) && Math.abs(goldValue - goldDef.currentValue) > 1e-6;
  if (goldOverridden) overrideCount += 1;

  const goldZ = computeRiskIndicatorZ(goldValue, goldDef);
  const goldMonitor: ComputedRiskIndicator = {
    def: goldDef,
    value: goldValue,
    baseValue: goldValue,
    baselineValue: goldDef.currentValue,
    formattedValue: formatRiskIndicatorValue(
      goldValue,
      goldDef.unit,
      goldDef.decimals,
      goldDef.signed
    ),
    formattedMean10Y: formatRiskIndicatorValue(
      goldDef.mean10Y,
      goldDef.unit,
      goldDef.decimals,
      goldDef.signed
    ),
    rawZ: goldZ.rawZ,
    clampedZ: goldZ.clampedZ,
    weightedContribution: 0,
    statusLabel: goldValue >= 8 ? 'Strong Bid' : goldValue <= -5 ? 'Unwinding' : 'Balanced',
    tone: goldValue >= 8 ? 'amber' : goldValue <= -5 ? 'rose' : 'emerald',
    isOverridden: goldOverridden,
    hasManualOverride: goldOverridden,
  };

  // 3-State Gold Safe-Haven Regime:
  // (a) Fiscal/Geo Hedge Decoupling (RORO >= 52 && gold >= +8%)
  // (b) Liquidation / Real-Rate Hedge Failure (RORO <= 35 && gold <= -4%)
  // (c) Aligned Safe-Haven otherwise
  const isFiscalGeoDecoupling = score >= 52 && goldValue >= 8.0;
  const isLiquidationHedgeFailure = score <= 35 && goldValue <= -4.0;
  const goldState: GoldRegimeState = isFiscalGeoDecoupling
    ? 'fiscal-geo-decoupling'
    : isLiquidationHedgeFailure
    ? 'liquidation-hedge-failure'
    : 'aligned-safe-haven';
  const goldDecoupling: GoldDecouplingStatus = {
    active: goldState !== 'aligned-safe-haven',
    state: goldState,
    tone:
      goldState === 'liquidation-hedge-failure'
        ? 'rose'
        : goldState === 'fiscal-geo-decoupling'
        ? 'amber'
        : 'slate',
    goldVs200dPct: goldValue,
    formattedValue: goldMonitor.formattedValue,
    label:
      goldState === 'fiscal-geo-decoupling'
        ? 'Fiscal/Geo Hedge Decoupling'
        : goldState === 'liquidation-hedge-failure'
        ? 'Liquidation / Real-Rate Hedge Failure'
        : 'Aligned Safe-Haven',
    detail:
      goldState === 'fiscal-geo-decoupling'
        ? `Gold (${goldMonitor.formattedValue} vs 200D) is rallying alongside resilient risk appetite — signals fiscal/geopolitical hedge demand rather than growth panic.`
        : goldState === 'liquidation-hedge-failure'
        ? `Gold (${goldMonitor.formattedValue} vs 200D) is selling off during Risk-Off stress — signals forced cash liquidation or real-rate shock undermining safe-haven ballast.`
        : `Gold trend (${goldMonitor.formattedValue} vs 200D) is behaving consistently with current cross-asset risk appetite.`,
    isOverridden: goldOverridden,
  };

  return {
    score,
    compositeZ: Number(scaledCompositeZ.toFixed(3)),
    regimeLabel,
    tone,
    breadth: {
      riskOnCount,
      neutralCount,
      riskOffCount,
      total: indicators.length,
      summary: `${riskOnCount}/${indicators.length} Risk-On • ${riskOffCount} Risk-Off`,
    },
    domains,
    indicators,
    goldMonitor,
    goldDecoupling,
    hasOverrides: overrideCount > 0,
    overrideCount,
  };
}

/**
 * 2D Executive Risk Posture Synthesis (Engine 2A Systemic Stress × Engine 2B RORO Appetite)
 */
export function synthesizeRiskPosture(
  stress: CrisisModelOutput,
  roro: RoroModelOutput
): RiskPostureOutput {
  if (stress.score >= 66) {
    return {
      label: 'Systemic Crisis / Capital Preservation',
      tone: 'rose',
      isDivergence: roro.score >= 58,
      guidance:
        'Multi-channel stress contagion active. Preserve SGD liquidity & AAA SGS ballast; avoid catching falling knives until volatility curve normalizes.',
    };
  }

  if (stress.score >= 41) {
    if (roro.score >= 58) {
      return {
        label: 'Fragile Divergence Warning',
        tone: 'rose',
        isDivergence: true,
        guidance:
          'Vol/rates/credit stress is rising into Policy Watch while risk appetite stays Risk-On. Tighten stops and hedge equity tail risk.',
      };
    }
    return {
      label: 'Orderly De-Risking / Policy Watch',
      tone: 'amber',
      isDivergence: false,
      guidance:
        'Elevated rate or vol friction without systemic credit breakdown. Tilt toward SG 10Y SGS, quality IG carry, and Gold ballast.',
    };
  }

  // stress.score <= 40 (Low Stress)
  if (roro.score >= 78) {
    return {
      label: 'Complacent Euphoria (Tail-Hedge Zone)',
      tone: 'blue',
      isDivergence: false,
      guidance:
        'Cross-asset risk appetite is stretched in calm markets. Keep core exposure but monetize cheap vol / tighten risk budgets.',
    };
  }
  if (roro.score >= 58) {
    return {
      label: 'Healthy Risk-On',
      tone: 'emerald',
      isDivergence: false,
      guidance:
        'Calm market plumbing paired with broad pro-cyclical leadership. Constructive for US/APxJ equities, IG/HY carry, and private credit.',
    };
  }
  if (roro.score >= 43) {
    return {
      label: 'Selective / Rotational (Low Stress)',
      tone: 'slate',
      isDivergence: false,
      guidance:
        'Benign systemic stress with mixed cross-asset momentum. Favor valuation discipline, quality income carry, and selective regional tilts.',
    };
  }
  return {
    label: 'Early Defensive Rotation',
    tone: 'amber',
    isDivergence: false,
    guidance:
      'Risk appetite is softening despite calm credit/funding plumbing. Monitor HY spreads and VIX term structure for confirmation.',
  };
}

export function classifyValuationBucket(percentile: number): ValuationBucket {
  const safePct = Number.isFinite(percentile) ? percentile : 50;
  if (safePct <= 35) return 'Cheap';
  if (safePct <= 65) return 'Fair';
  return 'Rich';
}

export function resolveMatrixAssetClass(seed: RiskMatrixSeed): MatrixAssetClass {
  if (seed.assetClass) return seed.assetClass;
  if (seed.isSafeHaven || seed.id === 'mx-gold') return 'safe-haven';
  if (seed.id === 'mx-gov') return 'sovereign-rates';
  if (seed.id === 'mx-hy') return 'credit-hy';
  if (seed.id === 'mx-sg') return 'equity-defensive';
  return 'equity-growth';
}

export function deriveMatrixSignal(
  seed: RiskMatrixSeed,
  contextOrCrisis: MatrixSignalContext | boolean = false,
  isRatesVolShockArg = false,
  isGoldLiquidationArg = false
): {
  signal: string;
  signalTone: RiskMatrixRow['signalTone'];
  crisisOverridden: boolean;
  rationale: string;
} {
  const bucket = classifyValuationBucket(seed.valuationPercentile);
  const assetClass = resolveMatrixAssetClass(seed);
  const stressBand: StressBand =
    typeof contextOrCrisis === 'boolean'
      ? contextOrCrisis
        ? 'Systemic Crisis'
        : 'Low Stress'
      : contextOrCrisis.stressBand;
  const isRatesVolShock =
    typeof contextOrCrisis === 'boolean'
      ? isRatesVolShockArg
      : Boolean(contextOrCrisis.isRatesVolShock);
  const isGoldLiquidation =
    typeof contextOrCrisis === 'boolean'
      ? isGoldLiquidationArg
      : Boolean(contextOrCrisis.isGoldLiquidation);
  const isGoldFiscalDecoupling =
    typeof contextOrCrisis === 'boolean'
      ? false
      : Boolean(contextOrCrisis.isGoldFiscalDecoupling);

  // 1. Safe Haven (Gold)
  if (assetClass === 'safe-haven') {
    if (stressBand === 'Systemic Crisis') {
      if (isGoldLiquidation) {
        return {
          signal: 'Liquidation / Watch',
          signalTone: 'amber',
          crisisOverridden: true,
          rationale:
            'Systemic Crisis with forced cash-raising bullion selloff; wait for liquidation to clear before adding ballast.',
        };
      }
      return {
        signal: 'Crisis Ballast',
        signalTone: 'emerald',
        crisisOverridden: true,
        rationale:
          'Systemic Crisis stress regime; gold serves as primary non-credit safe-haven portfolio ballast.',
      };
    }

    if (stressBand === 'Policy Watch') {
      if (isGoldLiquidation) {
        return {
          signal: 'Liquidation Watch',
          signalTone: 'amber',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with sharp bullion drawdown; monitor real-rate shock before adding safe-haven exposure.',
        };
      }
      if (isRatesVolShock) {
        return {
          signal: 'Inflation Ballast',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Policy Watch under sovereign rate volatility; gold hedges stock-bond correlation breakdown.',
        };
      }
      if (seed.trendScore === 'positive') {
        return {
          signal: 'Add Safe-Haven',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with confirmed positive bullion trend; add safe-haven ballast against tail risk.',
        };
      }
      return {
        signal: 'Core Ballast',
        signalTone: 'slate',
        crisisOverridden: false,
        rationale:
          'Policy Watch stress with neutral/mixed bullion trend; maintain core strategic hedge allocation.',
      };
    }

    // Low Stress — safe-haven
    if (isGoldLiquidation) {
      return {
        signal: 'Liquidation Watch',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low systemic stress but sharp bullion trend breakdown; watch for real-rate headwinds before adding.',
      };
    }
    if (seed.trendScore === 'positive' && isGoldFiscalDecoupling) {
      return {
        signal: 'Geo / Fiscal Hedge',
        signalTone: 'emerald',
        crisisOverridden: false,
        rationale:
          'Bullion rallying alongside calm risk markets; signals structural fiscal or geopolitical reserve demand.',
      };
    }
    if (seed.trendScore === 'positive') {
      return {
        signal: 'Core Ballast',
        signalTone: 'emerald',
        crisisOverridden: false,
        rationale:
          'Low Stress backdrop with positive bullion momentum; retain as core portfolio tail-risk ballast.',
      };
    }
    if (seed.trendScore === 'mixed') {
      return {
        signal: 'Strategic Hedge',
        signalTone: 'slate',
        crisisOverridden: false,
        rationale:
          'Low Stress backdrop with range-bound bullion trend; maintain baseline strategic hedge weight.',
      };
    }
    return {
      signal: 'Hedge Hold',
      signalTone: 'slate',
      crisisOverridden: false,
      rationale:
        'Low Stress backdrop with soft bullion trend; hold core insurance without chasing weakness.',
    };
  }

  // 2. Sovereign Rates (Long Govies)
  if (assetClass === 'sovereign-rates') {
    if (stressBand === 'Systemic Crisis') {
      if (isRatesVolShock) {
        return {
          signal: 'Short Dur. / Cash',
          signalTone: 'amber',
          crisisOverridden: true,
          rationale:
            'Systemic Crisis with inflationary rate-volatility shock (MOVE >= 125); avoid long duration and hold SORA/cash.',
        };
      }
      return {
        signal: 'Flight-to-Quality',
        signalTone: 'blue',
        crisisOverridden: true,
        rationale:
          'Systemic Crisis deflationary/credit shock; high-grade sovereign duration acts as primary flight-to-quality hedge.',
      };
    }

    if (stressBand === 'Policy Watch') {
      if (isRatesVolShock) {
        return {
          signal: 'Short Dur. / Cash',
          signalTone: 'amber',
          crisisOverridden: false,
          rationale:
            'Policy Watch with severe rate-volatility shock (MOVE >= 125); stay defensive at the front end.',
        };
      }
      if (bucket === 'Rich') {
        return {
          signal: 'Hold Hedge Dur.',
          signalTone: 'slate',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with rich real-yield pricing; hold existing duration ballast without adding aggressively.',
        };
      }
      return {
        signal: 'Add SGS / Belly',
        signalTone: 'blue',
        crisisOverridden: false,
        rationale:
          'Policy Watch stress with attractive real yields and contained rate vol; add belly/SGS duration ballast.',
      };
    }

    // Low Stress — sovereign-rates
    if (isRatesVolShock) {
      return {
        signal: 'Short Dur. / Cash',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Severe bond volatility (MOVE >= 125) in an inflationary backdrop; avoid extending duration.',
      };
    }
    if (seed.trendScore === 'positive') {
      if (bucket === 'Cheap')
        return {
          signal: 'Add Duration',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Low Stress with positive bond trend and cheap real yields; extend sovereign duration.',
        };
      if (bucket === 'Fair')
        return {
          signal: 'Constructive Dur.',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Low Stress with positive bond trend and fair real yields; maintain constructive duration tilt.',
        };
      return {
        signal: 'Neutral Duration',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with positive bond trend but rich real-yield valuation; keep duration neutral.',
      };
    }
    if (seed.trendScore === 'mixed') {
      if (bucket === 'Cheap')
        return {
          signal: 'Accumulate / SG',
          signalTone: 'blue',
          crisisOverridden: false,
          rationale:
            'Low Stress with stabilizing rates vol and cheap real yields; accumulate belly/SG 10Y SGS carry.',
        };
      if (bucket === 'Fair')
        return {
          signal: 'Defensive Carry',
          signalTone: 'slate',
          crisisOverridden: false,
          rationale:
            'Low Stress with mixed rates momentum and fair real yields; clip sovereign carry.',
        };
      return {
        signal: 'Cautious Dur.',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with mixed rates momentum and rich valuation; stay cautious on long duration.',
      };
    }
    // negative trend in Low Stress
    if (bucket === 'Cheap')
      return {
        signal: 'Favor Belly / SG',
        signalTone: 'blue',
        crisisOverridden: false,
        rationale:
          'Low Stress with pressured bond trend but cheap real yields; favor curve belly and unhedged SG 10Y SGS.',
      };
    if (bucket === 'Fair')
      return {
        signal: 'Underweight Dur.',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with negative bond trend and fair valuation; underweight long-end duration.',
      };
    return {
      signal: 'Avoid Long Dur.',
      signalTone: 'rose',
      crisisOverridden: false,
      rationale:
        'Low Stress with negative bond trend and rich real-yield pricing; avoid long duration.',
    };
  }

  // 3. High Yield Credit
  if (assetClass === 'credit-hy') {
    if (stressBand === 'Systemic Crisis') {
      if (seed.trendScore === 'negative') {
        return {
          signal: 'Exit HY / Up to IG',
          signalTone: 'rose',
          crisisOverridden: true,
          rationale:
            'Systemic Crisis with widening credit spreads; exit lower-tier HY risk and rotate up to IG/cash.',
        };
      }
      if (bucket === 'Cheap') {
        return {
          signal: 'Distressed Watch / IG',
          signalTone: 'amber',
          crisisOverridden: true,
          rationale:
            'Systemic Crisis with wide HY spreads; await liquidity backstop before entering and favor IG quality.',
        };
      }
      return {
        signal: 'Avoid Spread Risk',
        signalTone: 'rose',
        crisisOverridden: true,
        rationale:
          'Systemic Crisis without cheap spread cushion; avoid high-yield spread duration.',
      };
    }

    if (stressBand === 'Policy Watch') {
      if (seed.trendScore === 'negative') {
        return {
          signal: 'De-Risk HY / IG',
          signalTone: 'rose',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with widening spread momentum; de-risk HY toward Investment Grade credit.',
        };
      }
      if (seed.trendScore === 'positive') {
        if (bucket === 'Cheap') {
          return {
            signal: 'Tactical BB Carry',
            signalTone: 'emerald',
            crisisOverridden: false,
            rationale:
              'Policy Watch stress with tightening spreads and wide OAS cushion; favor higher-quality BB carry.',
          };
        }
        return {
          signal: 'Up-in-Quality (IG)',
          signalTone: 'amber',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with tight HY spreads; upgrade credit quality toward IG.',
        };
      }
      if (bucket === 'Cheap') {
        return {
          signal: 'Selective IG / BB',
          signalTone: 'slate',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with mixed spread trend and cheap OAS; stay selective in BB/IG.',
        };
      }
      return {
        signal: 'Trim HY / Favor IG',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Policy Watch stress with insufficient spread cushion; trim HY and rotate into IG.',
      };
    }

    // Low Stress — credit-hy
    if (seed.trendScore === 'positive') {
      if (bucket === 'Cheap')
        return {
          signal: 'Overweight Carry',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Low Stress with tightening spreads and wide OAS cushion; overweight HY credit carry.',
        };
      if (bucket === 'Fair')
        return {
          signal: 'Constructive Carry',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Low Stress with tightening spreads and fair OAS; constructive on HY income carry.',
        };
      return {
        signal: 'Clip Carry / BB Tilt',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with tightening spreads but rich/tight OAS; clip carry with a BB quality tilt.',
      };
    }
    if (seed.trendScore === 'mixed') {
      if (bucket === 'Cheap')
        return {
          signal: 'Selective BB Carry',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Low Stress with stable spreads and wide OAS cushion; add selective BB carry.',
        };
      if (bucket === 'Fair')
        return {
          signal: 'Neutral Carry',
          signalTone: 'slate',
          crisisOverridden: false,
          rationale:
            'Low Stress with stable spreads and fair OAS valuation; hold neutral HY carry.',
        };
      return {
        signal: 'Up-in-Quality (IG)',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with stable spreads but rich/tight OAS; favor Investment Grade carry over HY.',
      };
    }
    // negative trend in Low Stress
    if (bucket === 'Cheap')
      return {
        signal: 'Wait Spread Peak',
        signalTone: 'blue',
        crisisOverridden: false,
        rationale:
          'Low Stress with widening spreads despite cheap OAS; wait for spread widening to peak before adding.',
      };
    if (bucket === 'Fair')
      return {
        signal: 'Up-in-Quality (IG)',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with widening HY spreads and fair valuation; upgrade into IG carry.',
      };
    return {
      signal: 'Avoid Spread Risk',
      signalTone: 'rose',
      crisisOverridden: false,
      rationale:
        'Low Stress with widening HY spreads from tight/rich levels; avoid spread compression risk.',
    };
  }

  // 4. Defensive / Dividend Equities (SG STI)
  if (assetClass === 'equity-defensive') {
    if (stressBand === 'Systemic Crisis') {
      if (seed.trendScore === 'negative') {
        return {
          signal: 'Defensive / Cash',
          signalTone: 'rose',
          crisisOverridden: true,
          rationale:
            'Systemic Crisis with negative equity trend; prioritize SGD cash and SGS preservation over dividend beta.',
        };
      }
      return {
        signal: 'Crisis Caution',
        signalTone: 'rose',
        crisisOverridden: true,
        rationale:
          'Systemic Crisis regime; cap equity exposure despite dividend yield buffer.',
      };
    }

    if (stressBand === 'Policy Watch') {
      if (seed.trendScore === 'negative') {
        if (bucket === 'Cheap') {
          return {
            signal: 'Defensive Watch',
            signalTone: 'amber',
            crisisOverridden: false,
            rationale:
              'Policy Watch stress with negative trend and cheap dividend valuation; watch for trend stabilization.',
          };
        }
        return {
          signal: 'Rotate to SGS',
          signalTone: 'rose',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with negative trend and non-cheap valuation; rotate into SG 10Y SGS.',
        };
      }
      if (bucket === 'Rich') {
        return {
          signal: 'Trim / Favor SGS',
          signalTone: 'amber',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with rich defensive equity multiples; trim into sovereign SGS carry.',
        };
      }
      return {
        signal: 'Income Ballast',
        signalTone: 'slate',
        crisisOverridden: false,
        rationale:
          'Policy Watch stress with supportive trend and valuation cushion; retain as defensive dividend ballast.',
      };
    }

    // Low Stress — equity-defensive
    if (seed.trendScore === 'positive') {
      if (bucket === 'Cheap')
        return {
          signal: 'Overweight Income',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Low Stress with positive trend and cheap dividend valuation; overweight income equities.',
        };
      if (bucket === 'Fair')
        return {
          signal: 'Core Income OW',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Low Stress with positive trend and fair valuation; hold core income overweight.',
        };
      return {
        signal: 'Clip Div. / Neutral',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with positive trend but rich valuation; clip dividends at neutral weight.',
      };
    }
    if (seed.trendScore === 'mixed') {
      if (bucket === 'Cheap')
        return {
          signal: 'Accumulate Yield',
          signalTone: 'emerald',
          crisisOverridden: false,
          rationale:
            'Low Stress with consolidating trend and cheap valuation; accumulate defensive yield.',
        };
      if (bucket === 'Fair')
        return {
          signal: 'Defensive Carry',
          signalTone: 'slate',
          crisisOverridden: false,
          rationale:
            'Low Stress with consolidating trend and fair dividend buffer; hold for defensive carry.',
        };
      return {
        signal: 'Hold / Neutral',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with consolidating trend and rich valuation; stay neutral.',
      };
    }
    // negative trend in Low Stress
    if (bucket === 'Cheap')
      return {
        signal: 'Value Div. Watch',
        signalTone: 'blue',
        crisisOverridden: false,
        rationale:
          'Low Stress with soft price trend but cheap dividend valuation; wait for momentum turn.',
      };
    if (bucket === 'Fair')
      return {
        signal: 'Hold Div. Cushion',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Low Stress with soft price trend cushioned by fair bank/REIT dividend yield.',
      };
    return {
      signal: 'Underweight',
      signalTone: 'rose',
      crisisOverridden: false,
      rationale:
        'Low Stress with negative trend and rich multiple; underweight defensive equities.',
    };
  }

  // 5. Growth / Cyclical Equities (DM & EM/APAC)
  if (stressBand === 'Systemic Crisis') {
    if (seed.trendScore === 'negative') {
      return {
        signal: 'Risk-Off / Preserve',
        signalTone: 'rose',
        crisisOverridden: true,
        rationale:
          'Systemic Crisis with negative equity trend; cut cyclical beta and preserve capital.',
      };
    }
    return {
      signal: 'Crisis Caution / Hedge',
      signalTone: 'rose',
      crisisOverridden: true,
      rationale:
        'Systemic Crisis contagion active; cap cyclical equity risk and maintain tail hedges.',
    };
  }

  if (stressBand === 'Policy Watch') {
    if (seed.trendScore === 'positive') {
      if (bucket === 'Rich') {
        return {
          signal: 'Trim Beta / Hedge',
          signalTone: 'amber',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with rich multiples despite positive trend; trim beta and hedge tails.',
        };
      }
      return {
        signal: 'Quality Tilt / Hedge',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Policy Watch stress with positive equity trend; rotate toward quality balance sheets and add hedges.',
      };
    }
    if (seed.trendScore === 'mixed') {
      if (bucket === 'Cheap') {
        return {
          signal: 'Selective Quality',
          signalTone: 'slate',
          crisisOverridden: false,
          rationale:
            'Policy Watch stress with mixed momentum and cheap valuation; stay selective in quality names.',
        };
      }
      return {
        signal: 'Defensive UW',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Policy Watch stress with mixed momentum and non-cheap multiples; tilt defensively underweight.',
      };
    }
    // negative trend in Policy Watch
    if (bucket === 'Cheap') {
      return {
        signal: 'Patience / No Knife',
        signalTone: 'amber',
        crisisOverridden: false,
        rationale:
          'Policy Watch stress with negative trend despite cheap valuation; do not catch falling knives.',
      };
    }
    return {
      signal: 'Reduce Equity Beta',
      signalTone: 'rose',
      crisisOverridden: false,
      rationale:
        'Policy Watch stress with negative trend and uncompelling valuation; reduce cyclical equity beta.',
    };
  }

  // Low Stress — equity-growth
  if (seed.trendScore === 'positive') {
    if (bucket === 'Cheap')
      return {
        signal: 'Overweight Beta',
        signalTone: 'emerald',
        crisisOverridden: false,
        rationale:
          'Low Stress with positive trend and cheap valuation; overweight cyclical equity beta.',
      };
    if (bucket === 'Fair')
      return {
        signal: 'Constructive Risk-On',
        signalTone: 'emerald',
        crisisOverridden: false,
        rationale:
          'Low Stress with positive trend and fair valuation; maintain constructive Risk-On stance.',
      };
    return {
      signal: 'Selective / Trail Stops',
      signalTone: 'amber',
      crisisOverridden: false,
      rationale:
        'Low Stress with positive trend but rich valuation; stay selective and trail stops.',
    };
  }
  if (seed.trendScore === 'mixed') {
    if (bucket === 'Cheap')
      return {
        signal: 'Selective Risk-On',
        signalTone: 'emerald',
        crisisOverridden: false,
        rationale:
          'Low Stress with mixed momentum and cheap multiples; add selectively to quality growth.',
      };
    if (bucket === 'Fair')
      return {
        signal: 'Neutral / Quality Tilt',
        signalTone: 'slate',
        crisisOverridden: false,
        rationale:
          'Low Stress with mixed momentum and fair valuation; hold neutral beta with quality tilt.',
      };
    return {
      signal: 'Cautious / Trim Beta',
      signalTone: 'amber',
      crisisOverridden: false,
      rationale:
        'Low Stress with mixed momentum and rich multiples; trim extended cyclical beta.',
    };
  }
  // negative trend in Low Stress
  if (bucket === 'Cheap')
    return {
      signal: 'Value Watch / Wait',
      signalTone: 'blue',
      crisisOverridden: false,
      rationale:
        'Low Stress with negative trend and cheap valuation; keep on value watchlist until 200D trend stabilizes.',
    };
  if (bucket === 'Fair')
    return {
      signal: 'Underweight Beta',
      signalTone: 'amber',
      crisisOverridden: false,
      rationale:
        'Low Stress with negative equity trend and fair valuation; stay underweight cyclical beta.',
    };
  return {
    signal: 'Risk-Off / Avoid',
    signalTone: 'rose',
    crisisOverridden: false,
    rationale:
      'Low Stress with negative equity trend and rich valuation; avoid cyclical equity drawdown.',
  };
}

function classifyTrendFromDelta(
  pctVs200d: number,
  positiveCutoff = 4.5,
  negativeCutoff = -2.5
): 'positive' | 'mixed' | 'negative' {
  if (pctVs200d >= positiveCutoff) return 'positive';
  if (pctVs200d <= negativeCutoff) return 'negative';
  return 'mixed';
}

function clampPercentile(raw: number): number {
  if (!Number.isFinite(raw)) return 50;
  return Math.max(5, Math.min(95, Math.round(raw)));
}

/**
 * Engine 2C — Dynamic 6-Sleeve Risk-On / Risk-Off Matrix
 * Connects live Engine 2A (Systemic Stress), Engine 2B (Cross-Asset RORO),
 * and live Pillar 1 / Pillar 3 valuation & macro context into sleeve-level trend,
 * 10Y valuation percentile, and a directional rate-shock-aware Crisis Override Gate.
 */
export function computeDynamicRiskMatrix(
  stress: CrisisModelOutput,
  roro: RoroModelOutput,
  valuationContext: Pillar2ValuationContext = {}
): RiskMatrixRow[] {
  const getVal = (id: string, fallback: number): number => {
    const found =
      roro.indicators.find((i) => i.def.id === id) ??
      stress.indicators.find((i) => i.def.id === id) ??
      (id === roro.goldMonitor.def.id ? roro.goldMonitor : undefined);
    return found ? found.value : fallback;
  };

  const spx200d = getVal('spx-200d', DEFAULT_RISK_INDICATOR_VALUES['spx-200d']);
  const apxj200d = getVal('apxj-200d', DEFAULT_RISK_INDICATOR_VALUES['apxj-200d']);
  const sti200d = getVal('sti-200d', DEFAULT_RISK_INDICATOR_VALUES['sti-200d']);
  const hyOas = getVal('us-hy-oas', BASELINE_ANCHORS.usHyOasBps);
  const hy3mDelta = getVal('hy-oas-3m', DEFAULT_RISK_INDICATOR_VALUES['hy-oas-3m']);
  const moveIdx = getVal('move', DEFAULT_RISK_INDICATOR_VALUES['move']);
  const vixVal = getVal('vix', BASELINE_ANCHORS.vix);
  const gold200d = getVal('gold-200d', DEFAULT_RISK_INDICATOR_VALUES['gold-200d']);

  // Directional rate-shock gate: MOVE >= 125 only flags "Short Dur. / Cash" in inflationary
  // bond selloffs — NOT in deflationary flight-to-quality crashes (Oct '08, Mar '20, or 10Y rallies).
  const inflationPolicyScore = Number.isFinite(valuationContext.inflationPolicyScore)
    ? (valuationContext.inflationPolicyScore as number)
    : undefined;
  const us10y3mChgBps = Number.isFinite(valuationContext.us10y3mChgBps)
    ? (valuationContext.us10y3mChgBps as number)
    : undefined;
  const isInflationaryRegime =
    inflationPolicyScore !== undefined ? inflationPolicyScore < 40 : true;
  const isDeflationaryYieldRally =
    us10y3mChgBps !== undefined && us10y3mChgBps <= -20;
  const isDeflationaryLiquidityCrash = hyOas >= 850 && vixVal >= 60;
  const isRatesVolShock =
    moveIdx >= 125 &&
    isInflationaryRegime &&
    !isDeflationaryYieldRally &&
    !isDeflationaryLiquidityCrash;
  const isGoldLiquidation = gold200d <= -5.0;

  const usFwdPe = Number.isFinite(valuationContext.usFwdPe)
    ? (valuationContext.usFwdPe as number)
    : BASELINE_ANCHORS.sp500FwdPe;
  const asiaFwdPe = Number.isFinite(valuationContext.asiaFwdPe)
    ? (valuationContext.asiaFwdPe as number)
    : DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['asia-fwd-pe'];
  const sgStiPe = Number.isFinite(valuationContext.sgStiPe)
    ? (valuationContext.sgStiPe as number)
    : DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['sg-sti-pe'];
  const us10yRealTips = Number.isFinite(valuationContext.us10yRealTips)
    ? (valuationContext.us10yRealTips as number)
    : BASELINE_ANCHORS.us10yRealTips;

  const fmtPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}% vs 200D`;

  // Dynamic 10Y Valuation Percentiles (0 = cheapest, 100 = richest)
  const usValPct = clampPercentile(((usFwdPe - 13.5) / 11.0) * 100);
  const usValTag =
    usValPct <= 35 ? 'Below 10Y' : usValPct >= 66 ? 'Rich vs 10Y' : 'Near 10Y Avg';

  const asiaValPct = clampPercentile(((asiaFwdPe - 10.5) / 6.0) * 100);
  const asiaValTag =
    asiaValPct <= 35 ? 'Discount' : asiaValPct >= 66 ? 'Extended' : 'Fair';

  const sgValPct = clampPercentile(((sgStiPe - 9.5) / 5.0) * 100);
  const sgValTag =
    sgValPct <= 35 ? 'Deep Value' : sgValPct >= 66 ? 'Full Multiple' : 'Div. Buffer';

  // Dynamic HY valuation percentile: tighter OAS = richer (higher percentile)
  const hyValPct = clampPercentile(100 - ((hyOas - 250) / (700 - 250)) * 100);
  const hyValBucketLabel =
    hyValPct >= 66 ? 'Tight / Rich' : hyValPct <= 35 ? 'Wide / Cheap' : 'Fair';

  // Dynamic Long Govies valuation percentile (inverted: higher Real TIPS = cheaper bonds)
  const govValPct = clampPercentile(((3.25 - us10yRealTips) / 3.75) * 100);
  const govValTag =
    govValPct <= 35 ? 'Cheap' : govValPct >= 66 ? 'Rich / Low Real' : 'Fair';

  const dynamicSeeds: RiskMatrixSeed[] = [
    {
      id: 'mx-us',
      sleeve: 'US Equities (S&P 500)',
      assetClass: 'equity-growth',
      trendLabel: fmtPct(spx200d),
      trendScore: classifyTrendFromDelta(spx200d, 5.0, -2.0),
      valuationLabel: `${usFwdPe.toFixed(1)}x (${usValTag})`,
      valuationPercentile: usValPct,
    },
    {
      id: 'mx-asia',
      sleeve: 'Asia ex-Japan',
      assetClass: 'equity-growth',
      trendLabel: fmtPct(apxj200d),
      trendScore: classifyTrendFromDelta(apxj200d, 4.0, -2.0),
      valuationLabel: `${asiaFwdPe.toFixed(1)}x (${asiaValTag})`,
      valuationPercentile: asiaValPct,
    },
    {
      id: 'mx-sg',
      sleeve: 'Singapore (STI)',
      assetClass: 'equity-defensive',
      trendLabel: fmtPct(sti200d),
      trendScore: classifyTrendFromDelta(sti200d, 4.0, -2.0),
      valuationLabel: `${sgStiPe.toFixed(1)}x (${sgValTag})`,
      valuationPercentile: sgValPct,
    },
    {
      id: 'mx-hy',
      sleeve: 'US HY Credit',
      assetClass: 'credit-hy',
      trendLabel:
        hy3mDelta <= -10
          ? `${Math.round(hy3mDelta)} bps 3M (Tightening)`
          : hy3mDelta >= 45
          ? `+${Math.round(hy3mDelta)} bps 3M (Widening)`
          : `${hy3mDelta >= 0 ? '+' : ''}${Math.round(hy3mDelta)} bps 3M (Stable)`,
      trendScore: hy3mDelta <= 25 ? 'positive' : hy3mDelta >= 60 ? 'negative' : 'mixed',
      valuationLabel: `${Math.round(hyOas)} bps (${hyValBucketLabel})`,
      valuationPercentile: hyValPct,
    },
    {
      id: 'mx-gov',
      sleeve: 'Long Govies (US/SG/AU)',
      assetClass: 'sovereign-rates',
      trendLabel:
        moveIdx >= 125
          ? isRatesVolShock
            ? `MOVE ${moveIdx.toFixed(0)} (Vol Shock)`
            : `MOVE ${moveIdx.toFixed(0)} (Safety Vol)`
          : moveIdx >= 98
          ? `MOVE ${moveIdx.toFixed(0)} (Pressured)`
          : `MOVE ${moveIdx.toFixed(0)} (Stabilizing)`,
      trendScore: isRatesVolShock
        ? 'negative'
        : moveIdx >= 125
        ? 'mixed'
        : moveIdx >= 98
        ? 'negative'
        : moveIdx <= 80
        ? 'positive'
        : 'mixed',
      valuationLabel: `Real ${us10yRealTips.toFixed(2)}% (${govValTag})`,
      valuationPercentile: govValPct,
    },
    {
      id: 'mx-gold',
      sleeve: `Gold ($${BASELINE_ANCHORS.goldPrice.toLocaleString('en-US', {
        maximumFractionDigits: 0,
      })})`,
      assetClass: 'safe-haven',
      trendLabel: fmtPct(gold200d),
      trendScore: classifyTrendFromDelta(gold200d, 4.0, -3.0),
      valuationLabel:
        gold200d >= 10
          ? 'Extended / Hedge'
          : isGoldLiquidation
          ? 'Liquidation Watch'
          : 'Balanced Hedge',
      valuationPercentile: gold200d >= 10 ? 82 : isGoldLiquidation ? 30 : 52,
      isSafeHaven: true,
    },
  ];

  const isGoldFiscalDecoupling = roro.goldDecoupling.state === 'fiscal-geo-decoupling';

  return dynamicSeeds.map((seed) => {
    const assetClass = resolveMatrixAssetClass(seed);
    const valuationBucket = classifyValuationBucket(seed.valuationPercentile);
    const { signal, signalTone, crisisOverridden, rationale } = deriveMatrixSignal(
      seed,
      {
        stressBand: stress.band,
        isRatesVolShock,
        isGoldLiquidation,
        isGoldFiscalDecoupling,
      }
    );
    return {
      id: seed.id,
      sleeve: seed.sleeve,
      assetClass,
      assetClassLabel: ASSET_CLASS_LABELS[assetClass],
      stressBand: stress.band,
      trendLabel: seed.trendLabel,
      trendScore: seed.trendScore,
      valuationLabel: seed.valuationLabel,
      valuationPercentile: seed.valuationPercentile,
      valuationBucket,
      signal,
      signalTone,
      crisisOverridden,
      rationale,
    };
  });
}

/**
 * Legacy-signature helper preserved for static seed callers.
 */
export function computeRiskOnMatrix(
  seeds: RiskMatrixSeed[] = RISK_MATRIX_SEEDS,
  isSystemicCrisis = false
): RiskMatrixRow[] {
  const stressBand: StressBand = isSystemicCrisis ? 'Systemic Crisis' : 'Low Stress';
  return seeds.map((seed) => {
    const assetClass = resolveMatrixAssetClass(seed);
    const valuationBucket = classifyValuationBucket(seed.valuationPercentile);
    const { signal, signalTone, crisisOverridden, rationale } = deriveMatrixSignal(
      seed,
      stressBand === 'Systemic Crisis'
    );
    return {
      id: seed.id,
      sleeve: seed.sleeve,
      assetClass,
      assetClassLabel: ASSET_CLASS_LABELS[assetClass],
      stressBand,
      trendLabel: seed.trendLabel,
      trendScore: seed.trendScore,
      valuationLabel: seed.valuationLabel,
      valuationPercentile: seed.valuationPercentile,
      valuationBucket,
      signal,
      signalTone,
      crisisOverridden,
      rationale,
    };
  });
}

/**
 * Runs all curated historical episodes (Dec '25, Aug '24, Oct '22, Mar '20)
 * through the exact same Engine 2A & Engine 2B mathematical models.
 */
export function evaluateHistoricalRiskEpisodes(
  fxContext: Pillar2FxContext = DEFAULT_P2_FX_CONTEXT,
  episodes: HistoricalRiskEpisode[] = RISK_HISTORICAL_EPISODES
): EvaluatedRiskEpisode[] {
  return episodes.map((ep) => {
    // Evaluate historical episodes with neutral basis (basis stress is baked into episode's usd-sgd-funding)
    const epStress = computeSystemicStress(ep.values, {
      usdSgdHedgeReturnPct: fxContext.usdSgdHedgeReturnPct,
      basisBps: 0,
    });
    const epRoro = computeRoroAppetite(ep.values);
    return {
      id: ep.id,
      label: ep.label,
      shortLabel: ep.shortLabel,
      dateLabel: ep.dateLabel,
      narrative: ep.narrative,
      stressScore: epStress.score,
      stressBand: epStress.band,
      stressTone: epStress.tone,
      roroScore: epRoro.score,
      roroRegime: epRoro.regimeLabel,
      roroTone: epRoro.tone,
      breachedCount: epStress.breachedCount,
    };
  });
}

/**
 * Parses a pasted JSON object (`{ "vix": 28, "move": 125 }`) or CSV lines (`vix,28`)
 * into validated Pillar 2 Stress & RORO overrides.
 */
export function parseImportedRiskPayload(
  rawText: string,
  indicatorDefs: RiskIndicatorDef[] = ALL_RISK_INDICATORS
): {
  values: Record<string, number>;
  matchedCount: number;
  unknownKeys: string[];
  error: string | null;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      values: {},
      matchedCount: 0,
      unknownKeys: [],
      error: 'Paste JSON (e.g. {"vix": 28, "move": 120}) or CSV lines (e.g. vix,28).',
    };
  }

  const validDefs = new Map(indicatorDefs.map((d) => [d.id, d]));
  const rawEntries: Array<[string, number]> = [];

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {
          values: {},
          matchedCount: 0,
          unknownKeys: [],
          error: 'Invalid JSON format. Expected key-value pairs like {"vix": 28, "move": 120}.',
        };
      }
      const parsedObj = parsed as Record<string, unknown>;
      const sourceObj =
        typeof parsedObj.indicators === 'object' &&
        parsedObj.indicators !== null &&
        !Array.isArray(parsedObj.indicators)
          ? (parsedObj.indicators as Record<string, unknown>)
          : parsedObj;
      for (const [k, v] of Object.entries(sourceObj)) {
        const num = parseStrictFiniteNumber(v);
        if (num !== null) {
          rawEntries.push([k.trim(), num]);
        }
      }
    } catch {
      return {
        values: {},
        matchedCount: 0,
        unknownKeys: [],
        error: 'Invalid JSON format. Expected key-value pairs like {"vix": 28, "move": 120}.',
      };
    }
  } else {
    const lines = trimmed.split(/\r?\n/);
    for (const line of lines) {
      const clean = line.trim();
      if (!clean || clean.startsWith('#')) continue;
      const parts = clean.split(/[,\t]/).map((p) => p.trim());
      if (parts.length < 2) continue;
      const key = parts[0].replace(/^["']|["']$/g, '').trim();
      const rawVal = parts[1].replace(/^["']|["']$/g, '').trim();
      if (key.toLowerCase() === 'id' || key.toLowerCase() === 'indicator') continue;
      const num = parseStrictFiniteNumber(rawVal);
      if (num !== null) {
        rawEntries.push([key, num]);
      }
    }
  }

  const values: Record<string, number> = {};
  const unknownKeys: string[] = [];

  for (const [key, num] of rawEntries) {
    const def = validDefs.get(key);
    if (!def) {
      unknownKeys.push(key);
      continue;
    }
    values[key] = Math.min(def.max, Math.max(def.min, num));
  }

  const matchedCount = Object.keys(values).length;
  if (matchedCount === 0) {
    return {
      values: {},
      matchedCount: 0,
      unknownKeys,
      error: `No recognized Pillar 2 indicator IDs found. Valid IDs include: ${indicatorDefs
        .slice(0, 5)
        .map((d) => d.id)
        .join(', ')}…`,
    };
  }

  return { values, matchedCount, unknownKeys, error: null };
}

/** Exact Dec 5, 2026 baseline scores exported so Pillar 3 stays locked to Pillar 2 parity */
export const BASELINE_CRISIS_SCORE = computeSystemicStress().score;
export const BASELINE_RORO_SCORE = computeRoroAppetite().score;
