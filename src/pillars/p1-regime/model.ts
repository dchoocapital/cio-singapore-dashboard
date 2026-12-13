import {
  BASELINE_ANCHORS,
  formatMonthShort,
  formatShortAsOf,
  REGIME_HISTORY_POINTS,
  type RegimeZScoreInputs,
} from '../../data/baselineDec2026';
import {
  DEFAULT_REGIME_INDICATOR_VALUES,
  formatIndicatorValue,
  REGIME_HISTORICAL_ANCHORS,
  REGIME_HISTORICAL_SNAPSHOTS,
  REGIME_INDICATORS,
  type HistoricalRegimeAnchor,
  type HistoricalRegimeSnapshot,
  type IndicatorScale,
  type MacroIndicatorDef,
  type RegimeSubScoreId,
} from '../../data/regimeIndicatorsDec2026';

export type RegimeLabel =
  | 'Goldilocks'
  | 'Reflation / Late-Cycle'
  | 'Stagflation'
  | 'Slowdown';

export interface WeightedZInput {
  z: number;
  weight: number;
}

export interface QuadrantPoint {
  id: '3y' | '2y' | '1y' | '6m' | 'today' | string;
  label: string;
  shortLabel: string;
  dateLabel: string;
  x: number;
  y: number;
  regime: RegimeLabel;
  narrative: string;
}

export interface ComputedIndicator {
  def: MacroIndicatorDef;
  value: number;
  formattedValue: string;
  formattedThreeYearAgo: string;
  formattedMean10Y: string;
  rawZ: number;
  clampedZ: number;
  weightedContribution: number;
  isOverridden: boolean;
  baselineValue: number;
  /** Optional model guardrail explanation when polarity or impulse caps are active */
  guardReason?: string;
}

export interface RegimeSubScore {
  id: RegimeSubScoreId;
  label: string;
  score: number;
  threeYearAgoScore: number;
  threeYearDelta: number;
  zScore: number;
  subtitle: string;
  tone: 'emerald' | 'amber' | 'rose';
  indicators: ComputedIndicator[];
  hasOverrides: boolean;
}

export interface RegimeProbabilities {
  goldilocks: number;
  reflation: number;
  stagflation: number;
  slowdown: number;
}

export interface RegimeVelocity {
  dx: number;
  dy: number;
  fromLabel: string;
  fromRegime: RegimeLabel;
  summary: string;
}

export interface RegimeModelOutput {
  subScores: RegimeSubScore[];
  macroGrowthScore: number;
  inflationPolicyScore: number;
  microEarningsScore: number;
  liquidityRealRatesScore: number;
  inflationPressureY: number;
  trajectory: QuadrantPoint[];
  historicalAnchors: QuadrantPoint[];
  baselinePoint: { x: number; y: number };
  activeRegime: RegimeLabel;
  regimeTone: 'emerald' | 'amber' | 'rose' | 'slate';
  /** True when Growth X or Inflation Pressure Y sits within 50 ± 3 transitional deadband */
  isBorderline: boolean;
  regimeProbabilities: RegimeProbabilities;
  velocity3Y: RegimeVelocity;
  velocity6M: RegimeVelocity;
  bottomUpSignal: {
    label: string;
    detail: string;
    tone: 'emerald' | 'amber' | 'rose' | 'slate';
  };
  hasOverrides: boolean;
  overrideCount: number;
}

/**
 * Calibrated correlation-adjusted composite standard deviation scaling factors (sigma_c = sqrt(w^T Sigma w)).
 * Restores composite variance so extreme regimes reach <15 and >85 without over-amplifying collinear PMIs.
 */
export const COMPOSITE_SIGMA_C: Record<RegimeSubScoreId, number> = {
  growth: 0.88,
  inflationPolicy: 0.78,
  microEarnings: 0.78,
  liquidityRealRates: 0.72,
};

export const BORDERLINE_DEADBAND = 3;

export function clampZ(z: number, min = -2.5, max = 2.5): number {
  if (!Number.isFinite(z)) return 0;
  return Math.min(max, Math.max(min, z));
}

/**
 * Standard Normal CDF via Abramowitz & Stegun 7.1.26 erf approximation (max error < 1.5e-7).
 */
export function normalCdf(x: number): number {
  if (Number.isNaN(x)) return 0.5;
  if (x === Infinity) return 1;
  if (x === -Infinity) return 0;
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * absX);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const poly = ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t;
  const erf = sign * (1 - poly * Math.exp(-absX * absX));
  return 0.5 * (1 + erf);
}

/**
 * Composite Z-Score Diffusion mapped via Normal CDF:
 * Score = 100 * Phi(sum(w_i * clamp(z_i, -2.5, 2.5)))
 */
export function computeDiffusionScore(items: WeightedZInput[]): number {
  const weightedSum = items.reduce(
    (acc, item) =>
      acc + (Number.isFinite(item.weight) ? item.weight : 0) * clampZ(item.z),
    0
  );
  const raw = 100 * normalCdf(weightedSum);
  return Math.max(0, Math.min(100, Math.round(raw)));
}

/**
 * Polarity-adjusted standardization against structural cycle / central-bank mandate anchors.
 * Supports linear (default) and log-normal scaling for right-skewed credit spreads.
 */
export function computeIndicatorZScore(
  value: number,
  mean10Y: number,
  std10Y: number,
  polarity: 1 | -1,
  scale: IndicatorScale = 'linear'
): { rawZ: number; clampedZ: number } {
  if (
    !Number.isFinite(value) ||
    !Number.isFinite(mean10Y) ||
    !Number.isFinite(std10Y) ||
    std10Y <= 0
  ) {
    return { rawZ: 0, clampedZ: 0 };
  }
  const rawZ =
    scale === 'log'
      ? polarity * (Math.log(Math.max(1e-4, value) / Math.max(1e-4, mean10Y)) / std10Y)
      : polarity * ((value - mean10Y) / std10Y);
  return {
    rawZ: Number(rawZ.toFixed(4)),
    clampedZ: Number(clampZ(rawZ).toFixed(4)),
  };
}

export function classifyRegime(
  growthX: number,
  inflationPressureY: number
): { label: RegimeLabel; tone: 'emerald' | 'amber' | 'rose' | 'slate' } {
  const safeX = Number.isFinite(growthX) ? growthX : 50;
  const safeY = Number.isFinite(inflationPressureY) ? inflationPressureY : 50;
  if (safeX >= 50 && safeY < 50) {
    return { label: 'Goldilocks', tone: 'emerald' };
  }
  if (safeX >= 50 && safeY >= 50) {
    return { label: 'Reflation / Late-Cycle', tone: 'amber' };
  }
  if (safeX < 50 && safeY >= 50) {
    return { label: 'Stagflation', tone: 'rose' };
  }
  return { label: 'Slowdown', tone: 'slate' };
}

/**
 * Continuous Z-space regime classification aligned strictly with `computeRegimeProbabilities`
 * so activeRegime label and regime probability argmax NEVER contradict on integer rounding boundaries.
 */
export function classifyRegimeFromZ(
  growthZ: number,
  inflationPolicyZ: number
): { label: RegimeLabel; tone: 'emerald' | 'amber' | 'rose' | 'slate' } {
  const safeGrowthZ = Number.isFinite(growthZ) ? growthZ : 0;
  const safeInflationZ = Number.isFinite(inflationPolicyZ) ? inflationPolicyZ : 0;
  if (safeGrowthZ >= 0 && safeInflationZ > 0) {
    return { label: 'Goldilocks', tone: 'emerald' };
  }
  if (safeGrowthZ >= 0 && safeInflationZ <= 0) {
    return { label: 'Reflation / Late-Cycle', tone: 'amber' };
  }
  if (safeGrowthZ < 0 && safeInflationZ <= 0) {
    return { label: 'Stagflation', tone: 'rose' };
  }
  return { label: 'Slowdown', tone: 'slate' };
}

/**
 * Soft quadrant membership probabilities (Model C — boundary awareness)
 * using bivariate normal CDF around the (50, 50) regime boundary with bandwidth tau = 0.55.
 * Always sums strictly to 100% and guards against non-finite Zs or tau <= 0.
 */
export function computeRegimeProbabilities(
  growthZ: number,
  inflationPolicyZ: number,
  tau = 0.55
): RegimeProbabilities {
  const safeGrowthZ = Number.isFinite(growthZ) ? growthZ : 0;
  const safeInflationZ = Number.isFinite(inflationPolicyZ) ? inflationPolicyZ : 0;
  const safeTau = Number.isFinite(tau) && tau > 0 ? tau : 0.55;

  const pGrowthHigh = normalCdf(safeGrowthZ / safeTau);
  // Higher inflationPolicyZ means lower inflation pressure; negate for inflation >= 50 probability
  const pInflationHigh = normalCdf(-safeInflationZ / safeTau);

  const raw = {
    reflation: pGrowthHigh * pInflationHigh * 100,
    goldilocks: pGrowthHigh * (1 - pInflationHigh) * 100,
    stagflation: (1 - pGrowthHigh) * pInflationHigh * 100,
    slowdown: (1 - pGrowthHigh) * (1 - pInflationHigh) * 100,
  };

  // Largest-remainder rounding to guarantee exact integer sum === 100
  const keys = ['reflation', 'goldilocks', 'stagflation', 'slowdown'] as const;
  const floors = keys.map((k) => ({
    key: k,
    val: Math.floor(raw[k]),
    rem: raw[k] - Math.floor(raw[k]),
  }));
  let remainder = 100 - floors.reduce((sum, item) => sum + item.val, 0);
  floors.sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remainder; i++) {
    floors[i].val += 1;
  }

  const out: RegimeProbabilities = {
    goldilocks: 0,
    reflation: 0,
    stagflation: 0,
    slowdown: 0,
  };
  for (const item of floors) {
    out[item.key] = item.val;
  }
  return out;
}

function getSubScoreTone(score: number): 'emerald' | 'amber' | 'rose' {
  if (score >= 60) return 'emerald';
  if (score >= 35) return 'amber';
  return 'rose';
}

interface SubScoreBasketResult {
  score: number;
  compositeZ: number;
  indicators: ComputedIndicator[];
  hasOverrides: boolean;
}

interface BasketEvalContext {
  macroGrowthScore?: number;
}

function evaluateSubScoreBasket(
  subScoreId: RegimeSubScoreId,
  valueMap: Record<string, number>,
  baselineMap: Record<string, number>,
  indicatorDefs: MacroIndicatorDef[],
  context?: BasketEvalContext
): SubScoreBasketResult {
  const defs = indicatorDefs.filter((d) => d.subScoreId === subScoreId);
  let rawCompositeZ = 0;
  let hasOverrides = false;

  // Cross-indicator guard contexts:
  // P1-5: Cap positive disinflation impulse credit when US Core PCE remains acutely elevated (> 3.5%)
  const usCorePceRaw = valueMap['us-core-pce'];
  const usCorePceValue = Number.isFinite(usCorePceRaw)
    ? usCorePceRaw
    : (baselineMap['us-core-pce'] ?? DEFAULT_REGIME_INDICATOR_VALUES['us-core-pce']);
  const isHighInflationLevel = usCorePceValue > 3.5;

  // P0-6: Condition positive liquidity credit from plunging US 10Y Real Yield & SORA on credit/growth health
  const usHyOasRaw = valueMap['us-hy-oas'];
  const usHyOasValue = Number.isFinite(usHyOasRaw)
    ? usHyOasRaw
    : (baselineMap['us-hy-oas'] ?? DEFAULT_REGIME_INDICATOR_VALUES['us-hy-oas']);
  const isLiquidityStress =
    usHyOasValue > 550 ||
    (context?.macroGrowthScore !== undefined && context.macroGrowthScore < 40);

  const indicators: ComputedIndicator[] = defs.map((def) => {
    const baselineValue = baselineMap[def.id] ?? def.currentValue;
    const rawVal = valueMap[def.id];
    const value = Number.isFinite(rawVal) ? rawVal : baselineValue;
    const isOverridden = Math.abs(value - baselineValue) > 1e-6;
    if (isOverridden) hasOverrides = true;

    const { rawZ, clampedZ: baseClampedZ } = computeIndicatorZScore(
      value,
      def.mean10Y,
      def.std10Y,
      def.polarity,
      def.scale
    );

    let effectiveZ = baseClampedZ;
    let guardReason: string | undefined;

    if (
      subScoreId === 'inflationPolicy' &&
      def.id === 'us-infl-impulse' &&
      isHighInflationLevel &&
      effectiveZ > 0
    ) {
      effectiveZ = 0;
      guardReason = 'Disinflation credit capped (Core PCE > 3.5%)';
    }

    if (subScoreId === 'liquidityRealRates' && isLiquidityStress) {
      if (def.id === 'us-10y-real') {
        if (value < 0) {
          // Deflationary ZLB panic: negative real yields under stress receive a mild penalty instead of bullish credit
          const deflationPenalty = Number(clampZ(value * 0.8).toFixed(4));
          effectiveZ = Math.min(0, effectiveZ, deflationPenalty);
          guardReason = 'Deflationary ZLB penalty under stress';
        } else if (effectiveZ > 0) {
          effectiveZ = 0;
          guardReason = 'Real-yield liquidity credit capped under stress';
        }
      } else if (def.id === 'sg-sora' && effectiveZ > 0) {
        effectiveZ = 0;
        guardReason = 'SORA liquidity credit capped under stress';
      }
    }

    const weightedContribution = Number((def.weight * effectiveZ).toFixed(4));
    rawCompositeZ += weightedContribution;

    return {
      def,
      value,
      formattedValue: formatIndicatorValue(value, def.unit, def.decimals, def.signed),
      formattedThreeYearAgo: formatIndicatorValue(
        def.threeYearAgoValue,
        def.unit,
        def.decimals,
        def.signed
      ),
      formattedMean10Y: formatIndicatorValue(
        def.mean10Y,
        def.unit,
        def.decimals,
        def.signed
      ),
      rawZ,
      clampedZ: effectiveZ,
      weightedContribution,
      isOverridden,
      baselineValue,
      ...(guardReason ? { guardReason } : {}),
    };
  });

  // P1-6: Correlation-adjusted composite standard deviation scaling (sigma_c)
  const sigmaC = COMPOSITE_SIGMA_C[subScoreId] ?? 1.0;
  const scaledZ = rawCompositeZ / sigmaC;
  const compositeZ = Math.abs(scaledZ) < 1e-9 ? 0 : Number(scaledZ.toFixed(4));
  const score = Math.max(0, Math.min(100, Math.round(100 * normalCdf(compositeZ))));
  return {
    score,
    compositeZ,
    indicators,
    hasOverrides,
  };
}

function buildDynamicSubtitle(indicators: ComputedIndicator[]): string {
  return indicators
    .slice(0, 3)
    .map((ind) => `${ind.def.shortName} ${ind.formattedValue}`)
    .join(' • ');
}

function buildVelocity(
  fromPoint: QuadrantPoint,
  toX: number,
  toY: number,
  horizonTag: string
): RegimeVelocity {
  const dx = toX - fromPoint.x;
  const dy = toY - fromPoint.y;
  const fmtSigned = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

  let driftNote = 'Regime holding steady';
  if (dx < -3 && dy > 3) {
    driftNote = 'Drifting toward Stagflation watch';
  } else if (dx > 3 && dy > 3) {
    driftNote = 'Reflationary expansion impulse';
  } else if (dx > 3 && dy < -3) {
    driftNote = 'Rotating toward Goldilocks';
  } else if (dx < -3 && dy < -3) {
    driftNote = 'Cooling toward Disinflation / Slowdown';
  } else if (dy > 3) {
    driftNote = 'Inflation pressure building';
  } else if (dy < -3) {
    driftNote = 'Disinflation easing policy pressure';
  } else if (dx < -3) {
    driftNote = 'Growth momentum moderating';
  } else if (dx > 3) {
    driftNote = 'Growth momentum accelerating';
  }

  return {
    dx,
    dy,
    fromLabel: fromPoint.shortLabel,
    fromRegime: fromPoint.regime,
    summary: `${horizonTag}: ${fmtSigned(dx)}G / ${fmtSigned(dy)}I • ${driftNote}`,
  };
}

function deriveBottomUpSignal(
  microScore: number,
  liquidityScore: number
): RegimeModelOutput['bottomUpSignal'] {
  if (microScore >= 65 && liquidityScore >= 55) {
    return {
      label: 'Constructive Earnings + Liquidity',
      detail: 'Broad corporate earnings strength backed by benign real-rate & SGD liquidity.',
      tone: 'emerald',
    };
  }
  if (microScore >= 65 && liquidityScore < 55) {
    return {
      label: 'Earnings-Supported / Tight Global Real Rates',
      detail:
        'Strong corporate earnings & margins offset tight US real TIPS & Broad USD; favor quality carry & earnings breadth over multiple expansion.',
      tone: 'amber',
    };
  }
  if (microScore < 45 && liquidityScore < 45) {
    return {
      label: 'Double Headwind (Earnings & Liquidity)',
      detail: 'Both bottom-up earnings momentum and global real-rate conditions are restrictive.',
      tone: 'rose',
    };
  }
  return {
    label: 'Balanced Micro / Liquidity Backdrop',
    detail: 'Selective positioning across quality IG credit, SGD rates, and dividend ballast.',
    tone: 'slate',
  };
}

let cachedDefaultHistoricalAnchors: QuadrantPoint[] | null = null;

/**
 * Computes multi-cycle historical validation anchors (Apr '20, Dec '20, Dec '21, Dec '22)
 * lazily and caches the default set once across render cycles.
 */
export function computeHistoricalAnchors(
  indicatorDefs: MacroIndicatorDef[] = REGIME_INDICATORS,
  historicalAnchorDefs: HistoricalRegimeAnchor[] = REGIME_HISTORICAL_ANCHORS
): QuadrantPoint[] {
  const isDefault =
    indicatorDefs === REGIME_INDICATORS &&
    historicalAnchorDefs === REGIME_HISTORICAL_ANCHORS;
  if (isDefault && cachedDefaultHistoricalAnchors) {
    return cachedDefaultHistoricalAnchors;
  }

  const baselineMap: Record<string, number> = Object.fromEntries(
    indicatorDefs.map((d) => [d.id, d.currentValue])
  );
  const anchors: QuadrantPoint[] = historicalAnchorDefs.map((anchor) => {
    const anchorGrowth = evaluateSubScoreBasket(
      'growth',
      anchor.values,
      baselineMap,
      indicatorDefs
    );
    const anchorInfl = evaluateSubScoreBasket(
      'inflationPolicy',
      anchor.values,
      baselineMap,
      indicatorDefs
    );
    const x = anchorGrowth.score;
    const y = Math.max(0, Math.min(100, 100 - anchorInfl.score));
    const { label } = classifyRegimeFromZ(
      anchorGrowth.compositeZ,
      anchorInfl.compositeZ
    );
    return {
      id: anchor.id,
      label: anchor.label,
      shortLabel: anchor.shortLabel,
      dateLabel: anchor.dateLabel,
      x,
      y,
      regime: label,
      narrative: anchor.narrative,
    };
  });

  if (isDefault) {
    cachedDefaultHistoricalAnchors = anchors;
  }
  return anchors;
}

/**
 * Primary Pillar 1 Model Engine:
 * Computes all 4 diffusion sub-scores, 3Y Ago -> 2Y Ago -> 1Y Ago -> 6M Ago -> Today trajectory,
 * soft regime probabilities, velocity vectors, and bottom-up Micro/Liquidity signal
 * directly from the 16 underlying macro & micro indicators.
 */
export function computeRegimeFromIndicators(
  indicatorOverrides: Record<string, number> = {},
  indicatorDefs: MacroIndicatorDef[] = REGIME_INDICATORS,
  historicalSnapshots: HistoricalRegimeSnapshot[] = REGIME_HISTORICAL_SNAPSHOTS,
  historicalAnchorDefs: HistoricalRegimeAnchor[] = REGIME_HISTORICAL_ANCHORS
): RegimeModelOutput {
  const baselineMap: Record<string, number> = Object.fromEntries(
    indicatorDefs.map((d) => [d.id, d.currentValue])
  );
  const currentMap: Record<string, number> = { ...baselineMap };
  for (const [id, val] of Object.entries(indicatorOverrides)) {
    if (id in baselineMap && typeof val === 'number' && Number.isFinite(val)) {
      currentMap[id] = val;
    }
  }

  // Evaluate baseline (for ghost comparison when What-If shocks are active)
  const baseGrowth = evaluateSubScoreBasket('growth', baselineMap, baselineMap, indicatorDefs);
  const baseInflation = evaluateSubScoreBasket(
    'inflationPolicy',
    baselineMap,
    baselineMap,
    indicatorDefs
  );
  const baselinePoint = {
    x: baseGrowth.score,
    y: Math.max(0, Math.min(100, 100 - baseInflation.score)),
  };

  // Evaluate 3Y Ago snapshot for 3Y sub-score comparison badges
  const threeYearSnapshot = historicalSnapshots[0]?.values ?? baselineMap;
  const threeYearGrowthScore = evaluateSubScoreBasket(
    'growth',
    threeYearSnapshot,
    baselineMap,
    indicatorDefs
  ).score;
  const threeYearScores: Record<RegimeSubScoreId, number> = {
    growth: threeYearGrowthScore,
    inflationPolicy: evaluateSubScoreBasket(
      'inflationPolicy',
      threeYearSnapshot,
      baselineMap,
      indicatorDefs
    ).score,
    microEarnings: evaluateSubScoreBasket(
      'microEarnings',
      threeYearSnapshot,
      baselineMap,
      indicatorDefs
    ).score,
    liquidityRealRates: evaluateSubScoreBasket(
      'liquidityRealRates',
      threeYearSnapshot,
      baselineMap,
      indicatorDefs,
      { macroGrowthScore: threeYearGrowthScore }
    ).score,
  };

  // Evaluate Today (with any active CIO What-If indicator edits)
  const growthRes = evaluateSubScoreBasket('growth', currentMap, baselineMap, indicatorDefs);
  const inflationRes = evaluateSubScoreBasket(
    'inflationPolicy',
    currentMap,
    baselineMap,
    indicatorDefs
  );
  const microRes = evaluateSubScoreBasket(
    'microEarnings',
    currentMap,
    baselineMap,
    indicatorDefs
  );
  const liquidityRes = evaluateSubScoreBasket(
    'liquidityRealRates',
    currentMap,
    baselineMap,
    indicatorDefs,
    { macroGrowthScore: growthRes.score }
  );

  const inflationPressureY = Math.max(0, Math.min(100, 100 - inflationRes.score));
  const { label: activeRegime, tone: regimeTone } = classifyRegimeFromZ(
    growthRes.compositeZ,
    inflationRes.compositeZ
  );
  const isBorderline =
    Math.abs(growthRes.score - 50) <= BORDERLINE_DEADBAND ||
    Math.abs(inflationPressureY - 50) <= BORDERLINE_DEADBAND;
  const regimeProbabilities = computeRegimeProbabilities(
    growthRes.compositeZ,
    inflationRes.compositeZ
  );

  // Compute every historical checkpoint (3Y -> 2Y -> 1Y -> 6M) using the exact same engine
  const historicalPoints: QuadrantPoint[] = historicalSnapshots.map((snap) => {
    const snapGrowth = evaluateSubScoreBasket('growth', snap.values, baselineMap, indicatorDefs);
    const snapInfl = evaluateSubScoreBasket(
      'inflationPolicy',
      snap.values,
      baselineMap,
      indicatorDefs
    );
    const x = snapGrowth.score;
    const y = Math.max(0, Math.min(100, 100 - snapInfl.score));
    const { label } = classifyRegimeFromZ(snapGrowth.compositeZ, snapInfl.compositeZ);
    return {
      id: snap.id,
      label: snap.label,
      shortLabel: snap.shortLabel,
      dateLabel: snap.dateLabel,
      x,
      y,
      regime: label,
      narrative: snap.narrative,
    };
  });

  const overrideCount = [
    ...growthRes.indicators,
    ...inflationRes.indicators,
    ...microRes.indicators,
    ...liquidityRes.indicators,
  ].filter((ind) => ind.isOverridden).length;
  const hasOverrides = overrideCount > 0;

  const shortAsOf = formatShortAsOf(BASELINE_ANCHORS.asOf);
  const monthShort = formatMonthShort(BASELINE_ANCHORS.asOfIso);
  const baseGlobalPmi = baselineMap['global-pmi'] ?? DEFAULT_REGIME_INDICATOR_VALUES['global-pmi'];
  const baseInflImpulse =
    baselineMap['us-infl-impulse'] ?? DEFAULT_REGIME_INDICATOR_VALUES['us-infl-impulse'];
  const fmtImpulse = `${baseInflImpulse >= 0 ? '+' : ''}${baseInflImpulse.toFixed(1)} pp`;

  const todayPoint: QuadrantPoint = {
    id: 'today',
    label: hasOverrides ? 'Today (What-If)' : `Today (${monthShort})`,
    shortLabel: hasOverrides ? 'What-If' : 'Today',
    dateLabel: BASELINE_ANCHORS.asOf,
    x: growthRes.score,
    y: inflationPressureY,
    regime: activeRegime,
    narrative: hasOverrides
      ? `Simulated What-If regime (${overrideCount} indicator${overrideCount > 1 ? 's' : ''} adjusted vs. ${shortAsOf} baseline).`
      : `Observed ${BASELINE_ANCHORS.asOf} baseline: Global PMI at ${baseGlobalPmi.toFixed(1)} with ${fmtImpulse} YoY US CPI impulse (${activeRegime}).`,
  };

  const trajectory: QuadrantPoint[] = [...historicalPoints, todayPoint];

  const point3Y = trajectory[0];
  const point6M = trajectory.find((pt) => pt.id === '6m') ?? trajectory[trajectory.length - 2];
  const velocity3Y = buildVelocity(point3Y, todayPoint.x, todayPoint.y, '3Y');
  const velocity6M = buildVelocity(point6M, todayPoint.x, todayPoint.y, '6M');

  const subScores: RegimeSubScore[] = [
    {
      id: 'growth',
      label: 'Macro Growth',
      score: growthRes.score,
      threeYearAgoScore: threeYearScores.growth,
      threeYearDelta: growthRes.score - threeYearScores.growth,
      zScore: growthRes.compositeZ,
      subtitle: buildDynamicSubtitle(growthRes.indicators),
      tone: getSubScoreTone(growthRes.score),
      indicators: growthRes.indicators,
      hasOverrides: growthRes.hasOverrides,
    },
    {
      id: 'inflationPolicy',
      label: 'Inflation & Policy',
      score: inflationRes.score,
      threeYearAgoScore: threeYearScores.inflationPolicy,
      threeYearDelta: inflationRes.score - threeYearScores.inflationPolicy,
      zScore: inflationRes.compositeZ,
      subtitle: buildDynamicSubtitle(inflationRes.indicators),
      tone: getSubScoreTone(inflationRes.score),
      indicators: inflationRes.indicators,
      hasOverrides: inflationRes.hasOverrides,
    },
    {
      id: 'microEarnings',
      label: 'Micro / Earnings',
      score: microRes.score,
      threeYearAgoScore: threeYearScores.microEarnings,
      threeYearDelta: microRes.score - threeYearScores.microEarnings,
      zScore: microRes.compositeZ,
      subtitle: buildDynamicSubtitle(microRes.indicators),
      tone: getSubScoreTone(microRes.score),
      indicators: microRes.indicators,
      hasOverrides: microRes.hasOverrides,
    },
    {
      id: 'liquidityRealRates',
      label: 'Liquidity & Real Rates',
      score: liquidityRes.score,
      threeYearAgoScore: threeYearScores.liquidityRealRates,
      threeYearDelta: liquidityRes.score - threeYearScores.liquidityRealRates,
      zScore: liquidityRes.compositeZ,
      subtitle: buildDynamicSubtitle(liquidityRes.indicators),
      tone: getSubScoreTone(liquidityRes.score),
      indicators: liquidityRes.indicators,
      hasOverrides: liquidityRes.hasOverrides,
    },
  ];

  return {
    subScores,
    macroGrowthScore: growthRes.score,
    inflationPolicyScore: inflationRes.score,
    microEarningsScore: microRes.score,
    liquidityRealRatesScore: liquidityRes.score,
    inflationPressureY,
    trajectory,
    get historicalAnchors(): QuadrantPoint[] {
      return computeHistoricalAnchors(indicatorDefs, historicalAnchorDefs);
    },
    baselinePoint,
    activeRegime,
    regimeTone,
    isBorderline,
    regimeProbabilities,
    velocity3Y,
    velocity6M,
    bottomUpSignal: deriveBottomUpSignal(microRes.score, liquidityRes.score),
    hasOverrides,
    overrideCount,
  };
}

/**
 * Strictly parses a finite numeric value, rejecting null, undefined, booleans,
 * empty/whitespace strings, objects, and NaN/Infinity (never coercing them to 0).
 */
export function parseStrictFiniteNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

/**
 * Parses a pasted JSON object (`{ "us-pmi": 51.2, ... }`) or CSV lines (`us-pmi,51.2`)
 * into validated Pillar 1 indicator overrides.
 */
export function parseImportedIndicatorPayload(
  rawText: string,
  indicatorDefs: MacroIndicatorDef[] = REGIME_INDICATORS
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
      error: 'Paste JSON (e.g. {"us-pmi": 52.0}) or CSV lines (e.g. us-pmi,52.0).',
    };
  }

  const validDefs = new Map(indicatorDefs.map((d) => [d.id, d]));
  const rawEntries: Array<[string, number]> = [];

  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {
          values: {},
          matchedCount: 0,
          unknownKeys: [],
          error: 'Invalid JSON format. Expected key-value pairs like {"us-pmi": 52.0}.',
        };
      }
      const parsedRecord = parsed as Record<string, unknown>;
      const sourceObj =
        parsedRecord.indicators &&
        typeof parsedRecord.indicators === 'object' &&
        !Array.isArray(parsedRecord.indicators)
          ? (parsedRecord.indicators as Record<string, unknown>)
          : parsedRecord;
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
        error: 'Invalid JSON format. Expected key-value pairs like {"us-pmi": 52.0}.',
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
      const rawVal = parts[1].replace(/^["']|["']$/g, '');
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
      error: `No recognized indicator IDs found. Valid IDs include: ${indicatorDefs
        .slice(0, 4)
        .map((d) => d.id)
        .join(', ')}…`,
    };
  }

  return { values, matchedCount, unknownKeys, error: null };
}

/**
 * Legacy helper preserved for backward compatibility with direct Z-score callers.
 */
export function computeRegimeState(inputs: RegimeZScoreInputs): RegimeModelOutput {
  const macroGrowthScore = computeDiffusionScore([{ z: inputs.growth, weight: 1.0 }]);
  const inflationPolicyScore = computeDiffusionScore([
    { z: inputs.inflationPolicy, weight: 1.0 },
  ]);
  const microEarningsScore = computeDiffusionScore([
    { z: inputs.microEarnings, weight: 1.0 },
  ]);
  const liquidityRealRatesScore = computeDiffusionScore([
    { z: inputs.liquidityRealRates, weight: 1.0 },
  ]);

  const inflationPressureY = Math.max(0, Math.min(100, 100 - inflationPolicyScore));
  const clampedGrowthZ = clampZ(inputs.growth);
  const clampedInflationZ = clampZ(inputs.inflationPolicy);
  const { label: activeRegime, tone: regimeTone } = classifyRegimeFromZ(
    clampedGrowthZ,
    clampedInflationZ
  );
  const isBorderline =
    Math.abs(macroGrowthScore - 50) <= BORDERLINE_DEADBAND ||
    Math.abs(inflationPressureY - 50) <= BORDERLINE_DEADBAND;
  const regimeProbabilities = computeRegimeProbabilities(
    clampedGrowthZ,
    clampedInflationZ
  );

  const trajectory: QuadrantPoint[] = [
    ...REGIME_HISTORY_POINTS.map((p, idx) => ({
      id: `hist-${idx}`,
      label: p.label,
      shortLabel: p.label,
      dateLabel: p.label,
      x: p.x,
      y: p.y,
      regime: classifyRegime(p.x, p.y).label,
      narrative: '',
    })),
    {
      id: 'today',
      label: `Today (${formatMonthShort(BASELINE_ANCHORS.asOfIso)})`,
      shortLabel: 'Today',
      dateLabel: BASELINE_ANCHORS.asOf,
      x: macroGrowthScore,
      y: inflationPressureY,
      regime: activeRegime,
      narrative: '',
    },
  ];

  const baseModel = computeRegimeFromIndicators(DEFAULT_REGIME_INDICATOR_VALUES);

  return {
    ...baseModel,
    macroGrowthScore,
    inflationPolicyScore,
    microEarningsScore,
    liquidityRealRatesScore,
    inflationPressureY,
    trajectory,
    activeRegime,
    regimeTone,
    isBorderline,
    regimeProbabilities,
    subScores: baseModel.subScores.map((s) => {
      if (s.id === 'growth') {
        return { ...s, score: macroGrowthScore, zScore: clampZ(inputs.growth) };
      }
      if (s.id === 'inflationPolicy') {
        return {
          ...s,
          score: inflationPolicyScore,
          zScore: clampZ(inputs.inflationPolicy),
        };
      }
      if (s.id === 'microEarnings') {
        return {
          ...s,
          score: microEarningsScore,
          zScore: clampZ(inputs.microEarnings),
        };
      }
      return {
        ...s,
        score: liquidityRealRatesScore,
        zScore: clampZ(inputs.liquidityRealRates),
      };
    }),
  };
}

/**
 * Computed Dec 5, 2026 baseline constants exported for cross-pillar sync (Pillar 3 M_Regime).
 */
export const BASELINE_REGIME_OUTPUT = computeRegimeFromIndicators();
export const BASELINE_GROWTH_SCORE = BASELINE_REGIME_OUTPUT.macroGrowthScore;
export const BASELINE_INFLATION_POLICY_SCORE =
  BASELINE_REGIME_OUTPUT.inflationPolicyScore;
export const BASELINE_LIQUIDITY_SCORE =
  BASELINE_REGIME_OUTPUT.liquidityRealRatesScore;
