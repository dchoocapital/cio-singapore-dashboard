import {
  BASELINE_ANCHORS,
  DEFAULT_FX,
  RISK_MATRIX_SEEDS,
  type RiskMatrixSeed,
} from '../../data/baselineDec2026';
import {
  ALL_RISK_INDICATORS,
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
import { normalCdf } from '../p1-regime/model';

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
}

export interface ComputedRiskIndicator {
  def: RiskIndicatorDef;
  value: number;
  baselineValue: number;
  formattedValue: string;
  formattedMean10Y: string;
  rawZ: number;
  clampedZ: number;
  weightedContribution: number;
  statusLabel: string;
  tone: StressTone | 'slate' | 'blue';
  isOverridden: boolean;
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
  hasOverrides: boolean;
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

export interface GoldDecouplingStatus {
  active: boolean;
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

export interface RiskMatrixRow {
  id: string;
  sleeve: string;
  trendLabel: string;
  trendScore: 'positive' | 'mixed' | 'negative';
  valuationLabel: string;
  valuationPercentile: number;
  valuationBucket: ValuationBucket;
  signal: string;
  signalTone: 'emerald' | 'amber' | 'blue' | 'slate' | 'rose';
  crisisOverridden: boolean;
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
const RORO_Z_MIN = -2.5;
const RORO_Z_MAX = 2.5;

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
  if (score <= 40) return { band: 'Low Stress', tone: 'emerald' };
  if (score <= 65) return { band: 'Policy Watch', tone: 'amber' };
  return { band: 'Systemic Crisis', tone: 'rose' };
}

export function classifyRoroRegime(score: number): {
  regimeLabel: RoroRegimeLabel;
  tone: RoroTone;
} {
  if (score <= 24) return { regimeLabel: 'Deep Risk-Off', tone: 'rose' };
  if (score <= 42) return { regimeLabel: 'Risk-Off', tone: 'amber' };
  if (score <= 57) return { regimeLabel: 'Neutral / Selective', tone: 'slate' };
  if (score <= 77) return { regimeLabel: 'Constructive Risk-On', tone: 'emerald' };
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
  const hedgeCostPct = Math.max(0, -usdSgdHedgeReturnPct);
  const valueText = `${usdSgdHedgeReturnPct >= 0 ? '+' : '-'}${Math.abs(
    usdSgdHedgeReturnPct
  ).toFixed(2)}%`;

  if (hedgeCostPct >= 3.0) {
    return {
      hedgeReturnPct: usdSgdHedgeReturnPct,
      hedgeCostPct,
      valueText,
      statusLabel: 'Severe Carry Drag',
      tone: 'rose',
    };
  }
  if (hedgeCostPct >= 1.8) {
    return {
      hedgeReturnPct: usdSgdHedgeReturnPct,
      hedgeCostPct,
      valueText,
      statusLabel: 'High Policy Drag',
      tone: 'amber',
    };
  }
  return {
    hedgeReturnPct: usdSgdHedgeReturnPct,
    hedgeCostPct,
    valueText,
    statusLabel: hedgeCostPct >= 0.75 ? 'Moderate Carry' : 'Benign Carry',
    tone: 'emerald',
  };
}

/**
 * Engine 2A — Systemic Crisis Stress Index (0–100)
 * Log-normal & linear Z-score standardization across 6 pure market-stress
 * plumbing channels + right-shifted Normal CDF + Contagion Breadth Amplifier.
 */
export function computeSystemicStress(
  overrides: Record<string, number> = {},
  fxContext: Pillar2FxContext = {
    usdSgdHedgeReturnPct:
      ((1 + DEFAULT_FX.sora / 100) / (1 + DEFAULT_FX.sofr / 100) - 1) * 100 +
      DEFAULT_FX.basisBps / 100,
    basisBps: DEFAULT_FX.basisBps,
  },
  indicatorDefs: RiskIndicatorDef[] = STRESS_INDICATORS
): CrisisModelOutput {
  const negBasisAddon = Math.max(0, -fxContext.basisBps);
  let compositeZ = 0;
  let breachedCount = 0;
  let overrideCount = 0;

  const indicators: ComputedRiskIndicator[] = indicatorDefs.map((def) => {
    const rawOverride = overrides[def.id];
    const hasManualOverride = Number.isFinite(rawOverride);
    const baseVal = hasManualOverride ? rawOverride : def.currentValue;
    const isFunding = def.id === 'usd-sgd-funding';
    const effectiveValue = isFunding
      ? Math.min(def.max, Math.max(def.min, baseVal + negBasisAddon))
      : Math.min(def.max, Math.max(def.min, baseVal));

    const isOverridden =
      (hasManualOverride && Math.abs(baseVal - def.currentValue) > 1e-6) ||
      (isFunding && negBasisAddon > 0);
    if (hasManualOverride && Math.abs(baseVal - def.currentValue) > 1e-6) {
      overrideCount += 1;
    }

    const { rawZ, clampedZ } = computeRiskIndicatorZ(effectiveValue, def);
    const weightedContribution = Number((def.weight * clampedZ).toFixed(4));
    compositeZ += weightedContribution;
    if (clampedZ >= 1.0) {
      breachedCount += 1;
    }

    const { statusLabel, tone } = classifyStressChannelTone(clampedZ);

    return {
      def,
      value: effectiveValue,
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
      basisAddonBps: isFunding ? negBasisAddon : undefined,
    };
  });

  const baseScore = Math.max(
    0,
    Math.min(100, Math.round(100 * normalCdf(compositeZ - STRESS_CDF_SHIFT)))
  );
  const contagionBonus =
    breachedCount >= 3 ? Math.min(12, 3 * (breachedCount - 2)) : 0;
  const score = Math.max(0, Math.min(100, baseScore + contagionBonus));
  const { band, tone } = classifyStressBand(score);

  const contagionLabel =
    breachedCount >= 3
      ? `Broad Contagion (${breachedCount}/${indicators.length} >1σ, +${contagionBonus})`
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
    sgdCarryWatch: computeSgdCarryWatch(fxContext.usdSgdHedgeReturnPct),
    hasOverrides: overrideCount > 0 || negBasisAddon > 0,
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
    };
  });

  const score = Math.max(0, Math.min(100, Math.round(100 * normalCdf(compositeZ))));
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
    tone: goldValue >= 8 ? 'amber' : goldValue <= -5 ? 'slate' : 'emerald',
    isOverridden: goldOverridden,
  };

  const decouplingActive = score >= 52 && goldValue >= 8.0;
  const goldDecoupling: GoldDecouplingStatus = {
    active: decouplingActive,
    goldVs200dPct: goldValue,
    formattedValue: goldMonitor.formattedValue,
    label: decouplingActive ? 'Gold Decoupling Active' : 'Gold Aligned w/ RORO',
    detail: decouplingActive
      ? `Gold (${goldMonitor.formattedValue} vs 200D) is rallying alongside resilient risk appetite — signals fiscal/geopolitical hedge demand rather than growth panic.`
      : `Gold trend (${goldMonitor.formattedValue} vs 200D) is behaving consistently with current cross-asset risk appetite.`,
    isOverridden: goldOverridden,
  };

  return {
    score,
    compositeZ: Number(compositeZ.toFixed(3)),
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
  if (percentile <= 35) return 'Cheap';
  if (percentile <= 65) return 'Fair';
  return 'Rich';
}

export function deriveMatrixSignal(
  seed: RiskMatrixSeed,
  isSystemicCrisis = false,
  isRatesVolShock = false
): {
  signal: string;
  signalTone: RiskMatrixRow['signalTone'];
  crisisOverridden: boolean;
} {
  const bucket = classifyValuationBucket(seed.valuationPercentile);

  if (seed.isSafeHaven) {
    if (isSystemicCrisis) {
      return { signal: 'Crisis Ballast', signalTone: 'emerald', crisisOverridden: true };
    }
    if (seed.trendScore === 'positive') {
      return { signal: 'Core Ballast', signalTone: 'emerald', crisisOverridden: false };
    }
    return { signal: 'Hedge Hold', signalTone: 'slate', crisisOverridden: false };
  }

  // Systemic Crisis Override Gate for non-safe-haven sleeves
  if (isSystemicCrisis) {
    if (seed.id === 'mx-gov') {
      if (isRatesVolShock) {
        return {
          signal: 'Short Dur. / Cash',
          signalTone: 'amber',
          crisisOverridden: true,
        };
      }
      return { signal: 'Flight-to-Quality', signalTone: 'blue', crisisOverridden: true };
    }
    if (seed.trendScore === 'negative') {
      return { signal: 'Risk-Off / Preserve', signalTone: 'rose', crisisOverridden: true };
    }
    return { signal: 'Crisis Caution', signalTone: 'rose', crisisOverridden: true };
  }

  // Even outside full Systemic Crisis, severe rates volatility (MOVE >= 125) guards against buying long duration
  if (seed.id === 'mx-gov' && isRatesVolShock) {
    return { signal: 'Short Dur. / Cash', signalTone: 'amber', crisisOverridden: false };
  }

  if (seed.trendScore === 'positive') {
    if (bucket === 'Cheap')
      return { signal: 'Constructive', signalTone: 'emerald', crisisOverridden: false };
    if (bucket === 'Fair')
      return { signal: 'Risk-On', signalTone: 'emerald', crisisOverridden: false };
    return {
      signal: 'Neutral / Selective',
      signalTone: 'amber',
      crisisOverridden: false,
    };
  }

  if (seed.trendScore === 'mixed') {
    if (bucket === 'Cheap')
      return {
        signal: 'Selective Risk-On',
        signalTone: 'emerald',
        crisisOverridden: false,
      };
    if (bucket === 'Fair')
      return { signal: 'Defensive Carry', signalTone: 'slate', crisisOverridden: false };
    return { signal: 'Cautious', signalTone: 'amber', crisisOverridden: false };
  }

  // trendScore === 'negative'
  if (bucket === 'Cheap')
    return { signal: 'Favor Belly / SG', signalTone: 'blue', crisisOverridden: false };
  if (bucket === 'Fair')
    return { signal: 'Underweight', signalTone: 'amber', crisisOverridden: false };
  return { signal: 'Risk-Off', signalTone: 'rose', crisisOverridden: false };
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
  return Math.max(5, Math.min(95, Math.round(raw)));
}

/**
 * Engine 2C — Dynamic 6-Sleeve Risk-On / Risk-Off Matrix
 * Connects live Engine 2A (Systemic Stress), Engine 2B (Cross-Asset RORO),
 * and live Pillar 1 / Pillar 3 valuation inputs into sleeve-level trend,
 * 10Y valuation percentile, and a rate-shock-aware Crisis Override Gate.
 */
export function computeDynamicRiskMatrix(
  stress: CrisisModelOutput,
  roro: RoroModelOutput,
  valuationContext: Pillar2ValuationContext = {}
): RiskMatrixRow[] {
  const isCrisis = stress.score >= 66;
  const getVal = (id: string, fallback: number): number => {
    const found =
      roro.indicators.find((i) => i.def.id === id) ??
      stress.indicators.find((i) => i.def.id === id) ??
      (id === roro.goldMonitor.def.id ? roro.goldMonitor : undefined);
    return found ? found.value : fallback;
  };

  const spx200d = getVal('spx-200d', 4.2);
  const apxj200d = getVal('apxj-200d', 6.5);
  const sti200d = getVal('sti-200d', 2.1);
  const hyOas = getVal('us-hy-oas', BASELINE_ANCHORS.usHyOasBps);
  const hy3mDelta = getVal('hy-oas-3m', 18);
  const moveIdx = getVal('move', 102);
  const gold200d = getVal('gold-200d', 14.5);
  const isRatesVolShock = moveIdx >= 125;

  const usFwdPe = Number.isFinite(valuationContext.usFwdPe)
    ? (valuationContext.usFwdPe as number)
    : BASELINE_ANCHORS.sp500FwdPe;
  const asiaFwdPe = Number.isFinite(valuationContext.asiaFwdPe)
    ? (valuationContext.asiaFwdPe as number)
    : 12.4;
  const sgStiPe = Number.isFinite(valuationContext.sgStiPe)
    ? (valuationContext.sgStiPe as number)
    : 11.6;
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
      trendLabel: fmtPct(spx200d),
      trendScore: classifyTrendFromDelta(spx200d, 5.0, -2.0),
      valuationLabel: `${usFwdPe.toFixed(1)}x (${usValTag})`,
      valuationPercentile: usValPct,
    },
    {
      id: 'mx-asia',
      sleeve: 'Asia ex-Japan',
      trendLabel: fmtPct(apxj200d),
      trendScore: classifyTrendFromDelta(apxj200d, 4.0, -2.0),
      valuationLabel: `${asiaFwdPe.toFixed(1)}x (${asiaValTag})`,
      valuationPercentile: asiaValPct,
    },
    {
      id: 'mx-sg',
      sleeve: 'Singapore (STI)',
      trendLabel: fmtPct(sti200d),
      trendScore: classifyTrendFromDelta(sti200d, 4.0, -2.0),
      valuationLabel: `${sgStiPe.toFixed(1)}x (${sgValTag})`,
      valuationPercentile: sgValPct,
    },
    {
      id: 'mx-hy',
      sleeve: 'US HY Credit',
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
      trendLabel:
        moveIdx >= 125
          ? `MOVE ${moveIdx.toFixed(0)} (Vol Shock)`
          : moveIdx >= 98
          ? `MOVE ${moveIdx.toFixed(0)} (Pressured)`
          : `MOVE ${moveIdx.toFixed(0)} (Stabilizing)`,
      trendScore: moveIdx >= 98 ? 'negative' : moveIdx <= 80 ? 'positive' : 'mixed',
      valuationLabel: `Real ${us10yRealTips.toFixed(2)}% (${govValTag})`,
      valuationPercentile: govValPct,
    },
    {
      id: 'mx-gold',
      sleeve: `Gold ($${BASELINE_ANCHORS.goldPrice.toLocaleString('en-US', {
        maximumFractionDigits: 0,
      })})`,
      trendLabel: fmtPct(gold200d),
      trendScore: classifyTrendFromDelta(gold200d, 4.0, -3.0),
      valuationLabel: gold200d >= 10 ? 'Extended / Hedge' : 'Balanced Hedge',
      valuationPercentile: gold200d >= 10 ? 82 : 52,
      isSafeHaven: true,
    },
  ];

  return dynamicSeeds.map((seed) => {
    const valuationBucket = classifyValuationBucket(seed.valuationPercentile);
    const { signal, signalTone, crisisOverridden } = deriveMatrixSignal(
      seed,
      isCrisis,
      isRatesVolShock
    );
    return {
      id: seed.id,
      sleeve: seed.sleeve,
      trendLabel: seed.trendLabel,
      trendScore: seed.trendScore,
      valuationLabel: seed.valuationLabel,
      valuationPercentile: seed.valuationPercentile,
      valuationBucket,
      signal,
      signalTone,
      crisisOverridden,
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
  return seeds.map((seed) => {
    const valuationBucket = classifyValuationBucket(seed.valuationPercentile);
    const { signal, signalTone, crisisOverridden } = deriveMatrixSignal(
      seed,
      isSystemicCrisis
    );
    return {
      id: seed.id,
      sleeve: seed.sleeve,
      trendLabel: seed.trendLabel,
      trendScore: seed.trendScore,
      valuationLabel: seed.valuationLabel,
      valuationPercentile: seed.valuationPercentile,
      valuationBucket,
      signal,
      signalTone,
      crisisOverridden,
    };
  });
}

/**
 * Runs all curated historical episodes (Dec '25, Aug '24, Oct '22, Mar '20)
 * through the exact same Engine 2A & Engine 2B mathematical models.
 */
export function evaluateHistoricalRiskEpisodes(
  fxContext: Pillar2FxContext = { usdSgdHedgeReturnPct: -2.41, basisBps: 0 },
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
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const sourceObj =
        parsed &&
        typeof parsed.indicators === 'object' &&
        parsed.indicators !== null &&
        !Array.isArray(parsed.indicators)
          ? (parsed.indicators as Record<string, unknown>)
          : parsed;
      for (const [k, v] of Object.entries(sourceObj)) {
        const num = typeof v === 'number' ? v : Number(v);
        if (Number.isFinite(num)) {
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
      const key = parts[0].replace(/^["']|["']$/g, '');
      const num = Number(parts[1].replace(/^["']|["']$/g, ''));
      if (key.toLowerCase() === 'id' || key.toLowerCase() === 'indicator') continue;
      if (Number.isFinite(num)) {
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
