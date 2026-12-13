import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {
  BASELINE_ANCHORS,
  BASELINE_ASSETS,
  DEFAULT_FX,
  DEFAULT_SCENARIO_PROBS,
  formatShortAsOf,
  STANCE_LABELS,
  type AssetSleeve,
  type FxParameters,
  type MomDirection,
  type ScenarioProbabilities,
  type StrategicStance,
} from '../data/baselineDec2026';
import {
  DEFAULT_FX_TENOR,
  DEFAULT_OIS_INPUT_VALUES,
  normalizeFxTenor,
  OIS_INPUT_META,
  type FxTenor,
  type OisInputKey,
} from '../data/fxCurveDec2026';
import {
  DEFAULT_REGIME_INDICATOR_VALUES,
  REGIME_INDICATORS,
} from '../data/regimeIndicatorsDec2026';
import {
  DEFAULT_HOUSE_VIEW_INDICATOR_VALUES,
  HOUSE_VIEW_INDICATORS,
} from '../data/houseViewIndicatorsDec2026';
import {
  ALL_RISK_INDICATORS,
  DEFAULT_RISK_INDICATOR_VALUES,
  RISK_HISTORICAL_EPISODES,
  type HistoricalRiskEpisode,
} from '../data/riskGaugeIndicatorsDec2026';
import {
  computeRegimeFromIndicators,
  type RegimeModelOutput,
} from '../pillars/p1-regime/model';
import {
  computeDynamicRiskMatrix,
  computeRoroAppetite,
  computeSystemicStress,
  evaluateHistoricalRiskEpisodes,
  synthesizeRiskPosture,
  type CrisisModelOutput,
  type EvaluatedRiskEpisode,
  type RiskMatrixRow,
  type RiskPostureOutput,
  type RoroModelOutput,
} from '../pillars/p2-risk-gauge/model';
import {
  computeHouseViewRows,
  type AssetOverride,
  type HouseViewComputedRow,
} from '../pillars/p3-house-view/model';
import {
  buildHedgedYieldRows,
  buildParallelCurveShiftOverrides,
  buildQuickCurveShockOverrides,
  computeFxHedgeState,
  MAS_SORA_PASS_THROUGH,
  type FxModelOutput,
  type FxPair,
  type HedgedYieldRow,
  type PcSdlRateMode,
  type QuickCurveShockId,
} from '../pillars/p4-fx-hedge/model';
import {
  computeScenarioMetrics,
  rebalanceScenarioProbabilities,
  type AssetScenarioMetric,
  type ScenarioKey,
} from '../pillars/p5-scenarios/model';

export type ActiveView = 'all' | 'p1' | 'p2' | 'p3' | 'p4' | 'p5';
export type SleeveFilter = 'all' | AssetSleeve;

export interface SubSectionState {
  p1: 'all' | 'quadrant' | 'subscores';
  p2: 'all' | 'crisis' | 'roro' | 'matrix';
  p3: 'all' | 'table' | 'scorecard';
  p4: 'all' | 'kpi' | 'curve' | 'trend' | 'chart';
  p5: 'all' | 'scenarios' | 'history';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  assetId: string;
  assetName: string;
  priorStance: number;
  newStance: number;
  modelBaseline: number;
  action: 'override' | 'reset-to-model' | 'snapshot-restore';
}

export interface SavedSnapshot {
  id: string;
  timestamp: string;
  usdHedgeReturnPct: number;
  activeTenor?: FxTenor;
  regimeLabel: string;
  crisisScore: number;
  roroScore?: number;
  fx: FxParameters;
  oisCurveOverrides?: Record<string, number>;
  scenarios: ScenarioProbabilities;
  regimeIndicatorOverrides?: Record<string, number>;
  riskIndicatorOverrides?: Record<string, number>;
  houseViewIndicatorOverrides?: Record<string, number>;
  activeRiskEpisodeId?: HistoricalRiskEpisode['id'] | null;
  assetOverrides: Record<string, AssetOverride>;
}

export interface DerivedCioState {
  regime: RegimeModelOutput;
  fxState: FxModelOutput;
  crisis: CrisisModelOutput;
  roro: RoroModelOutput;
  riskPosture: RiskPostureOutput;
  riskMatrix: RiskMatrixRow[];
  riskEpisodes: EvaluatedRiskEpisode[];
  scenarioMetrics: Record<string, AssetScenarioMetric>;
  houseViewRows: HouseViewComputedRow[];
  hedgedYieldRows: HedgedYieldRow[];
}

export interface CioStoreState {
  // Persisted domain inputs & overrides
  baselineAsOfIso: string;
  regimeIndicatorOverrides: Record<string, number>;
  riskIndicatorOverrides: Record<string, number>;
  houseViewIndicatorOverrides: Record<string, number>;
  activeRiskEpisodeId: HistoricalRiskEpisode['id'] | null;
  fx: FxParameters;
  oisCurveOverrides: Record<string, number>;
  activeTenor: FxTenor;
  pcSdlRateMode: PcSdlRateMode;
  masPassThroughEnabled: boolean;
  selectedFxPair: FxPair;
  activeQuickShockId: QuickCurveShockId | null;
  showLinearBreakdown: boolean;
  scenarios: ScenarioProbabilities;
  assetOverrides: Record<string, AssetOverride>;
  auditLog: AuditLogEntry[];
  snapshots: SavedSnapshot[];

  // Ephemeral UI state
  activeView: ActiveView;
  sleeveFilter: SleeveFilter;
  subSections: SubSectionState;
  selectedAssetId: string | null;
  briefModalOpen: boolean;
  toastMessage: string | null;
  toastId: number;

  // Actions
  setRegimeIndicator: (indicatorId: string, value: number) => void;
  resetRegimeIndicator: (indicatorId: string) => void;
  importRegimeIndicators: (values: Record<string, number>) => void;
  resetRegime: () => void;

  setRiskIndicator: (indicatorId: string, value: number) => void;
  resetRiskIndicator: (indicatorId: string) => void;
  importRiskIndicators: (values: Record<string, number>) => void;
  applyRiskEpisodePreset: (episodeId: HistoricalRiskEpisode['id']) => void;
  resetRiskGauge: () => void;

  setFxParam: (key: keyof FxParameters, value: number) => void;
  setSneerBandPct: (value: number) => void;
  setFxTenor: (tenor: FxTenor) => void;
  setPcSdlRateMode: (mode: PcSdlRateMode) => void;
  toggleMasPassThrough: () => void;
  setSelectedFxPair: (pair: FxPair) => void;
  setOisQuote: (key: OisInputKey, value: number) => void;
  resetOisQuote: (key: OisInputKey) => void;
  importOisQuotes: (values: Record<string, number>) => void;
  applyQuickCurveShock: (presetId: QuickCurveShockId) => void;
  applyParallelFxShift: (params: {
    sofrDeltaPct?: number;
    rbaDeltaPct?: number;
    soraDeltaPct?: number;
    usdBasisDeltaBps?: number;
  }) => void;
  toggleLinearBreakdown: () => void;
  resetFx: () => void;

  setScenarioProb: (key: ScenarioKey, value: number) => void;
  resetScenarios: () => void;

  setAssetTactical: (assetId: string, nextStance: number) => void;
  resetAssetToModel: (assetId: string) => void;
  setAssetStrategic: (assetId: string, strategic: StrategicStance) => void;
  setAssetDriver: (assetId: string, driver: string) => void;

  setHouseViewIndicator: (indicatorId: string, value: number) => void;
  resetHouseViewIndicator: (indicatorId: string) => void;
  importHouseViewIndicators: (values: Record<string, number>) => void;
  resetHouseViewIndicators: (assetId?: string) => void;

  saveSnapshot: () => void;
  restoreSnapshot: (snapshotId: string) => void;
  deleteSnapshot: (snapshotId: string) => void;

  setActiveView: (view: ActiveView) => void;
  setSleeveFilter: (filter: SleeveFilter) => void;
  setSubSection: <K extends keyof SubSectionState>(
    pillar: K,
    value: SubSectionState[K]
  ) => void;
  setSelectedAssetId: (assetId: string | null) => void;
  setBriefModalOpen: (open: boolean) => void;
  showToast: (msg: string) => void;
  clearToast: () => void;
}

const AUDIT_LOG_MAX_ENTRIES = 500;
const SNAPSHOTS_MAX_ENTRIES = 25;

type PillarKey = 'p1' | 'p2' | 'p3' | 'p4';

interface IndicatorBounds {
  min: number;
  max: number;
  baseline: number;
}

interface SharedSeriesBinding {
  canonicalId: string;
  p1?: string;
  p2?: string;
  p3?: string;
  p4?: OisInputKey;
  /** True when series share a parallel spread offset (e.g. 3M Compounded SORA 1.43% vs 1M SORA OIS 1.62%) */
  syncByDelta?: boolean;
}

/**
 * Canonical Shared Market Series Registry (P0-7):
 * Keeps all 10 duplicated market indicators synchronized atomically across Pillars 1–4.
 */
export const SHARED_MARKET_SERIES: readonly SharedSeriesBinding[] = [
  { canonicalId: 'FRED:BAMLH0A0HYM2', p1: 'us-hy-oas', p2: 'us-hy-oas', p3: 'hy-oas' },
  { canonicalId: 'FRED:BAMLH0A0HYM2_3M', p2: 'hy-oas-3m', p3: 'hy-oas-3m' },
  { canonicalId: 'FRED:DFII10', p1: 'us-10y-real', p3: 'us10y-real-tips' },
  { canonicalId: 'IBES_SPX_NTM_EPS', p1: 'sp500-ntm-eps', p3: 'us-ntm-eps' },
  { canonicalId: 'IBES_SPX_REV3M', p1: 'sp500-eps-rev', p3: 'us-eps-rev' },
  { canonicalId: 'IBES_APXJ_REV3M', p1: 'apxj-eps-rev', p3: 'asia-eps-rev' },
  { canonicalId: 'FRED:SP500_200D', p2: 'spx-200d', p3: 'us-spx-200d' },
  { canonicalId: 'YAHOO:AAXJ_200D', p2: 'apxj-200d', p3: 'asia-apxj-200d' },
  { canonicalId: 'YAHOO:^STI_200D', p2: 'sti-200d', p3: 'sg-sti-200d' },
  { canonicalId: 'MAS:SORA_SHORT', p1: 'sg-sora', p4: 'sora-1m', syncByDelta: true },
] as const;

const P1_BOUNDS = new Map<string, IndicatorBounds>(
  REGIME_INDICATORS.map((d) => [d.id, { min: d.min, max: d.max, baseline: d.currentValue }])
);
const P2_BOUNDS = new Map<string, IndicatorBounds>(
  ALL_RISK_INDICATORS.map((d) => [d.id, { min: d.min, max: d.max, baseline: d.currentValue }])
);
const P3_BOUNDS = new Map<string, IndicatorBounds>(
  HOUSE_VIEW_INDICATORS.map((d) => [d.id, { min: d.min, max: d.max, baseline: d.currentValue }])
);
const P4_BOUNDS = new Map<string, IndicatorBounds>(
  Object.values(OIS_INPUT_META).map((m) => [
    m.key,
    { min: m.min, max: m.max, baseline: m.baseline },
  ])
);

const BOUNDS_BY_PILLAR: Record<PillarKey, Map<string, IndicatorBounds>> = {
  p1: P1_BOUNDS,
  p2: P2_BOUNDS,
  p3: P3_BOUNDS,
  p4: P4_BOUNDS,
};

interface OverrideMaps {
  p1: Record<string, number>;
  p2: Record<string, number>;
  p3: Record<string, number>;
  p4: Record<string, number>;
}

function clampToBounds(value: number, bounds: IndicatorBounds): number {
  return Math.min(bounds.max, Math.max(bounds.min, value));
}

function findSharedBinding(
  pillar: PillarKey,
  id: string
): SharedSeriesBinding | undefined {
  return SHARED_MARKET_SERIES.find((entry) => entry[pillar] === id);
}

function applySyncedOverride(
  maps: OverrideMaps,
  sourcePillar: PillarKey,
  sourceId: string,
  nextValue: number | null
): boolean {
  const sourceBounds = BOUNDS_BY_PILLAR[sourcePillar].get(sourceId);
  if (!sourceBounds) return false;
  if (nextValue !== null && !Number.isFinite(nextValue)) return false;

  const isReset =
    nextValue === null ||
    Math.abs(clampToBounds(nextValue, sourceBounds) - sourceBounds.baseline) <= 1e-6;

  const clampedSource = isReset ? sourceBounds.baseline : clampToBounds(nextValue, sourceBounds);
  if (isReset) {
    delete maps[sourcePillar][sourceId];
  } else {
    maps[sourcePillar][sourceId] = clampedSource;
  }

  const binding = findSharedBinding(sourcePillar, sourceId);
  if (binding) {
    const pillars: PillarKey[] = ['p1', 'p2', 'p3', 'p4'];
    for (const targetPillar of pillars) {
      if (targetPillar === sourcePillar) continue;
      const targetId = binding[targetPillar];
      if (!targetId) continue;
      const targetBounds = BOUNDS_BY_PILLAR[targetPillar].get(targetId);
      if (!targetBounds) continue;

      if (isReset) {
        delete maps[targetPillar][targetId];
      } else {
        const rawTarget = binding.syncByDelta
          ? Number((targetBounds.baseline + (clampedSource - sourceBounds.baseline)).toFixed(2))
          : clampedSource;
        const clampedTarget = clampToBounds(rawTarget, targetBounds);
        if (Math.abs(clampedTarget - targetBounds.baseline) <= 1e-6) {
          delete maps[targetPillar][targetId];
        } else {
          maps[targetPillar][targetId] = clampedTarget;
        }
      }
    }
  }

  return true;
}

function cloneOverrideMaps(state: {
  regimeIndicatorOverrides: Record<string, number>;
  riskIndicatorOverrides: Record<string, number>;
  houseViewIndicatorOverrides: Record<string, number>;
  oisCurveOverrides: Record<string, number>;
}): OverrideMaps {
  return {
    p1: { ...state.regimeIndicatorOverrides },
    p2: { ...state.riskIndicatorOverrides },
    p3: { ...state.houseViewIndicatorOverrides },
    p4: { ...state.oisCurveOverrides },
  };
}

function buildDefaultOverrides(): Record<string, AssetOverride> {
  const map: Record<string, AssetOverride> = {};
  for (const a of BASELINE_ASSETS) {
    map[a.id] = {
      tacticalOverride: null,
      strategic: a.defaultStrategic,
      driver: a.defaultDriver,
      mom: a.defaultMom,
    };
  }
  return map;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function sanitizeNumberMap(
  raw: unknown,
  boundsMap: Map<string, IndicatorBounds>
): Record<string, number> {
  if (!isPlainRecord(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw)) {
    const bounds = boundsMap.get(key);
    if (!bounds || typeof val !== 'number' || !Number.isFinite(val)) continue;
    const clamped = clampToBounds(val, bounds);
    if (Math.abs(clamped - bounds.baseline) > 1e-6) {
      out[key] = clamped;
    }
  }
  return out;
}

function sanitizeScenarios(raw: unknown): ScenarioProbabilities {
  if (!isPlainRecord(raw)) return { ...DEFAULT_SCENARIO_PROBS };
  const base = raw.base;
  const upside = raw.upside;
  const downside = raw.downside;
  if (
    typeof base === 'number' &&
    typeof upside === 'number' &&
    typeof downside === 'number' &&
    Number.isInteger(base) &&
    Number.isInteger(upside) &&
    Number.isInteger(downside) &&
    base >= 0 &&
    base <= 100 &&
    upside >= 0 &&
    upside <= 100 &&
    downside >= 0 &&
    downside <= 100 &&
    base + upside + downside === 100
  ) {
    return { base, upside, downside };
  }
  return { ...DEFAULT_SCENARIO_PROBS };
}

function sanitizeFx(raw: unknown): FxParameters {
  if (!isPlainRecord(raw)) return { ...DEFAULT_FX };
  const clampRate = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(0, Math.min(12, v))
      : fallback;
  const basisBps =
    typeof raw.basisBps === 'number' && Number.isFinite(raw.basisBps)
      ? Math.max(-150, Math.min(100, Math.round(raw.basisBps)))
      : DEFAULT_FX.basisBps;
  const sneerBandPct =
    typeof raw.sneerBandPct === 'number' && Number.isFinite(raw.sneerBandPct)
      ? Number(Math.max(-2.0, Math.min(2.0, raw.sneerBandPct)).toFixed(2))
      : DEFAULT_FX.sneerBandPct;

  return {
    sofr: clampRate(raw.sofr, DEFAULT_FX.sofr),
    rba: clampRate(raw.rba, DEFAULT_FX.rba),
    sora: clampRate(raw.sora, DEFAULT_FX.sora),
    basisBps,
    sneerBandPct,
  };
}

const VALID_STRATEGIC = new Set<StrategicStance>(['UW', 'Neutral', 'OW']);
const VALID_MOM = new Set<MomDirection>(['up', 'down', 'flat']);

function sanitizeAssetOverrides(raw: unknown): Record<string, AssetOverride> {
  const defaults = buildDefaultOverrides();
  if (!isPlainRecord(raw)) return defaults;

  for (const asset of BASELINE_ASSETS) {
    const entry = raw[asset.id];
    if (!isPlainRecord(entry)) continue;
    const rawTactical = entry.tacticalOverride;
    const tacticalOverride =
      typeof rawTactical === 'number' && Number.isFinite(rawTactical)
        ? Math.max(0, Math.min(4, Math.round(rawTactical)))
        : null;
    const strategic = VALID_STRATEGIC.has(entry.strategic as StrategicStance)
      ? (entry.strategic as StrategicStance)
      : defaults[asset.id].strategic;
    const driver =
      typeof entry.driver === 'string' && entry.driver.length > 0
        ? entry.driver
        : defaults[asset.id].driver;
    const mom = VALID_MOM.has(entry.mom as MomDirection)
      ? (entry.mom as MomDirection)
      : defaults[asset.id].mom;

    defaults[asset.id] = {
      tacticalOverride,
      strategic,
      driver,
      mom,
    };
  }
  return defaults;
}

const VALID_AUDIT_ACTIONS = new Set<AuditLogEntry['action']>([
  'override',
  'reset-to-model',
  'snapshot-restore',
]);

function sanitizeAuditLog(raw: unknown): AuditLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const valid: AuditLogEntry[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    if (
      typeof item.id !== 'string' ||
      typeof item.timestamp !== 'string' ||
      typeof item.assetId !== 'string' ||
      typeof item.assetName !== 'string' ||
      typeof item.priorStance !== 'number' ||
      !Number.isFinite(item.priorStance) ||
      typeof item.newStance !== 'number' ||
      !Number.isFinite(item.newStance) ||
      typeof item.modelBaseline !== 'number' ||
      !Number.isFinite(item.modelBaseline)
    ) {
      continue;
    }
    valid.push({
      id: item.id,
      timestamp: item.timestamp,
      assetId: item.assetId,
      assetName: item.assetName,
      priorStance: Math.max(0, Math.min(4, Math.round(item.priorStance))),
      newStance: Math.max(0, Math.min(4, Math.round(item.newStance))),
      modelBaseline: Math.max(0, Math.min(4, Math.round(item.modelBaseline))),
      action: VALID_AUDIT_ACTIONS.has(item.action as AuditLogEntry['action'])
        ? (item.action as AuditLogEntry['action'])
        : 'override',
    });
    if (valid.length >= AUDIT_LOG_MAX_ENTRIES) break;
  }
  return valid;
}

function sanitizeActiveRiskEpisodeId(
  raw: unknown
): HistoricalRiskEpisode['id'] | null {
  if (typeof raw !== 'string') return null;
  return RISK_HISTORICAL_EPISODES.some((ep) => ep.id === raw)
    ? (raw as HistoricalRiskEpisode['id'])
    : null;
}

function sanitizeSnapshots(raw: unknown): SavedSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const valid: SavedSnapshot[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    if (typeof item.id !== 'string' || typeof item.timestamp !== 'string') continue;
    valid.push({
      id: item.id,
      timestamp: item.timestamp,
      usdHedgeReturnPct:
        typeof item.usdHedgeReturnPct === 'number' &&
        Number.isFinite(item.usdHedgeReturnPct)
          ? item.usdHedgeReturnPct
          : 0,
      activeTenor: normalizeFxTenor(
        typeof item.activeTenor === 'string' ? item.activeTenor : undefined
      ),
      regimeLabel:
        typeof item.regimeLabel === 'string' ? item.regimeLabel : 'Reflation / Late-Cycle',
      crisisScore:
        typeof item.crisisScore === 'number' && Number.isFinite(item.crisisScore)
          ? Math.max(0, Math.min(100, Math.round(item.crisisScore)))
          : 0,
      roroScore:
        typeof item.roroScore === 'number' && Number.isFinite(item.roroScore)
          ? Math.max(0, Math.min(100, Math.round(item.roroScore)))
          : undefined,
      fx: sanitizeFx(item.fx),
      oisCurveOverrides: sanitizeNumberMap(item.oisCurveOverrides, P4_BOUNDS),
      scenarios: sanitizeScenarios(item.scenarios),
      regimeIndicatorOverrides: sanitizeNumberMap(
        item.regimeIndicatorOverrides,
        P1_BOUNDS
      ),
      riskIndicatorOverrides: sanitizeNumberMap(
        item.riskIndicatorOverrides,
        P2_BOUNDS
      ),
      houseViewIndicatorOverrides: sanitizeNumberMap(
        item.houseViewIndicatorOverrides,
        P3_BOUNDS
      ),
      activeRiskEpisodeId: sanitizeActiveRiskEpisodeId(item.activeRiskEpisodeId),
      assetOverrides: sanitizeAssetOverrides(item.assetOverrides),
    });
    if (valid.length >= SNAPSHOTS_MAX_ENTRIES) break;
  }
  return valid;
}

function sanitizePersistedSlice(persisted: unknown): Partial<CioStoreState> {
  if (!isPlainRecord(persisted)) return {};
  const persistedAsOf =
    typeof persisted.baselineAsOfIso === 'string' ? persisted.baselineAsOfIso : null;
  const baselineChanged = persistedAsOf !== BASELINE_ANCHORS.asOfIso;

  // When committed market baseline advances to a new date, reset stale baseline-relative
  // overrides/fx/default drivers to the fresh market baseline while preserving user
  // governance history (saved snapshots & conviction audit log) and explicit tactical pins.
  if (baselineChanged) {
    const rawAssets = isPlainRecord(persisted.assetOverrides)
      ? persisted.assetOverrides
      : null;
    const migratedAssets = buildDefaultOverrides();
    if (rawAssets) {
      for (const asset of BASELINE_ASSETS) {
        const entry = rawAssets[asset.id];
        if (!isPlainRecord(entry)) continue;
        if (typeof entry.tacticalOverride === 'number' && Number.isFinite(entry.tacticalOverride)) {
          migratedAssets[asset.id].tacticalOverride = Math.max(
            0,
            Math.min(4, Math.round(entry.tacticalOverride))
          );
        }
        if (VALID_STRATEGIC.has(entry.strategic as StrategicStance)) {
          migratedAssets[asset.id].strategic = entry.strategic as StrategicStance;
        }
      }
    }
    return {
      baselineAsOfIso: BASELINE_ANCHORS.asOfIso,
      regimeIndicatorOverrides: {},
      riskIndicatorOverrides: {},
      houseViewIndicatorOverrides: {},
      activeRiskEpisodeId: null,
      fx: { ...DEFAULT_FX },
      oisCurveOverrides: {},
      activeTenor: normalizeFxTenor(
        typeof persisted.activeTenor === 'string' ? persisted.activeTenor : undefined
      ),
      pcSdlRateMode: persisted.pcSdlRateMode === 'fixed' ? 'fixed' : 'floating',
      masPassThroughEnabled: Boolean(persisted.masPassThroughEnabled),
      showLinearBreakdown: Boolean(persisted.showLinearBreakdown),
      scenarios: sanitizeScenarios(persisted.scenarios),
      assetOverrides: migratedAssets,
      auditLog: sanitizeAuditLog(persisted.auditLog),
      snapshots: sanitizeSnapshots(persisted.snapshots),
    };
  }

  return {
    baselineAsOfIso: BASELINE_ANCHORS.asOfIso,
    regimeIndicatorOverrides: sanitizeNumberMap(
      persisted.regimeIndicatorOverrides,
      P1_BOUNDS
    ),
    riskIndicatorOverrides: sanitizeNumberMap(
      persisted.riskIndicatorOverrides,
      P2_BOUNDS
    ),
    houseViewIndicatorOverrides: sanitizeNumberMap(
      persisted.houseViewIndicatorOverrides,
      P3_BOUNDS
    ),
    activeRiskEpisodeId: sanitizeActiveRiskEpisodeId(persisted.activeRiskEpisodeId),
    fx: sanitizeFx(persisted.fx),
    oisCurveOverrides: sanitizeNumberMap(persisted.oisCurveOverrides, P4_BOUNDS),
    activeTenor: normalizeFxTenor(
      typeof persisted.activeTenor === 'string' ? persisted.activeTenor : undefined
    ),
    pcSdlRateMode: persisted.pcSdlRateMode === 'fixed' ? 'fixed' : 'floating',
    masPassThroughEnabled: Boolean(persisted.masPassThroughEnabled),
    showLinearBreakdown: Boolean(persisted.showLinearBreakdown),
    scenarios: sanitizeScenarios(persisted.scenarios),
    assetOverrides: sanitizeAssetOverrides(persisted.assetOverrides),
    auditLog: sanitizeAuditLog(persisted.auditLog),
    snapshots: sanitizeSnapshots(persisted.snapshots),
  };
}

function formatSgTimestamp(): string {
  return new Date().toLocaleString('en-SG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function nextUniqueId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function deriveCioModels(input: {
  regimeIndicatorOverrides?: Record<string, number>;
  riskIndicatorOverrides?: Record<string, number>;
  houseViewIndicatorOverrides?: Record<string, number>;
  activeRiskEpisodeId?: HistoricalRiskEpisode['id'] | null;
  fx: FxParameters;
  oisCurveOverrides?: Record<string, number>;
  activeTenor?: FxTenor | string;
  pcSdlRateMode?: PcSdlRateMode;
  scenarios: ScenarioProbabilities;
  assetOverrides: Record<string, AssetOverride>;
}): DerivedCioState {
  const regimeOverrides = input.regimeIndicatorOverrides ?? {};
  const riskOverrides = input.riskIndicatorOverrides ?? {};
  const houseViewOverrides = input.houseViewIndicatorOverrides ?? {};

  const regime = computeRegimeFromIndicators(regimeOverrides);
  const sg10yDef = HOUSE_VIEW_INDICATORS.find((d) => d.id === 'sg10y-yield');
  const rawSg10y = houseViewOverrides['sg10y-yield'];
  const effectiveSg10y = Number.isFinite(rawSg10y)
    ? sg10yDef
      ? Math.min(sg10yDef.max, Math.max(sg10yDef.min, rawSg10y))
      : rawSg10y
    : BASELINE_ANCHORS.sg10y;
  const fxState = computeFxHedgeState(
    input.fx,
    effectiveSg10y,
    normalizeFxTenor(input.activeTenor),
    input.oisCurveOverrides ?? {},
    input.pcSdlRateMode ?? 'floating'
  );
  // P2-3: Zero live P4 basis add-on while replaying a historical risk episode to prevent double-counting funding stress
  const isEpisodeReplay =
    input.activeRiskEpisodeId !== undefined && input.activeRiskEpisodeId !== null;
  const p2FxContext = {
    usdSgdHedgeReturnPct: fxState.usdSgd.exactReturnPct,
    basisBps: isEpisodeReplay ? 0 : fxState.activeUsdBasisDeltaBps,
  };
  const crisis = computeSystemicStress(riskOverrides, p2FxContext);
  const roro = computeRoroAppetite(riskOverrides);
  const riskPosture = synthesizeRiskPosture(crisis, roro);
  const effectiveUs10yRealTips = Number.isFinite(regimeOverrides['us-10y-real'])
    ? regimeOverrides['us-10y-real']
    : Number.isFinite(houseViewOverrides['us10y-real-tips'])
    ? houseViewOverrides['us10y-real-tips']
    : DEFAULT_REGIME_INDICATOR_VALUES['us-10y-real'];
  const riskMatrix = computeDynamicRiskMatrix(crisis, roro, {
    usFwdPe: Number.isFinite(houseViewOverrides['us-fwd-pe'])
      ? houseViewOverrides['us-fwd-pe']
      : DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['us-fwd-pe'],
    asiaFwdPe: Number.isFinite(houseViewOverrides['asia-fwd-pe'])
      ? houseViewOverrides['asia-fwd-pe']
      : DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['asia-fwd-pe'],
    sgStiPe: Number.isFinite(houseViewOverrides['sg-sti-pe'])
      ? houseViewOverrides['sg-sti-pe']
      : DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['sg-sti-pe'],
    us10yRealTips: effectiveUs10yRealTips,
    inflationPolicyScore: regime.inflationPolicyScore,
    us10y3mChgBps: Number.isFinite(houseViewOverrides['us10y-3m-chg'])
      ? houseViewOverrides['us10y-3m-chg']
      : DEFAULT_HOUSE_VIEW_INDICATOR_VALUES['us10y-3m-chg'],
  });
  const riskEpisodes = evaluateHistoricalRiskEpisodes(p2FxContext);
  const scenarioMetrics = computeScenarioMetrics(
    BASELINE_ASSETS,
    input.scenarios,
    fxState
  );
  const sgCoreCpiInd = regime.subScores
    .find((s) => s.id === 'inflationPolicy')
    ?.indicators.find((i) => i.def.id === 'sg-core-cpi');
  const sgCoreCpiPct =
    sgCoreCpiInd?.value ?? DEFAULT_REGIME_INDICATOR_VALUES['sg-core-cpi'];
  const houseViewRows = computeHouseViewRows({
    assets: BASELINE_ASSETS,
    overrides: input.assetOverrides,
    macroGrowthScore: regime.macroGrowthScore,
    inflationPolicyScore: regime.inflationPolicyScore,
    liquidityRealRatesScore: regime.liquidityRealRatesScore,
    microEarningsScore: regime.microEarningsScore,
    crisisScore: crisis.score,
    roroScore: roro.score,
    sgCoreCpiPct,
    fxState,
    scenarioMetrics,
    houseViewIndicatorOverrides: houseViewOverrides,
  });
  const hedgedYieldRows = buildHedgedYieldRows(
    BASELINE_ASSETS,
    fxState,
    houseViewOverrides
  );

  return {
    regime,
    fxState,
    crisis,
    roro,
    riskPosture,
    riskMatrix,
    riskEpisodes,
    scenarioMetrics,
    houseViewRows,
    hedgedYieldRows,
  };
}

const memoryFallback = new Map<string, string>();
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(name);
      }
    } catch {
      // Fallback to in-memory storage in restricted iframes / Safari Private Mode
    }
    return memoryFallback.get(name) ?? null;
  },
  setItem: (name, value) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(name, value);
        return;
      }
    } catch {
      // Fallback to in-memory storage when quota exceeded or storage blocked
    }
    memoryFallback.set(name, value);
  },
  removeItem: (name) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(name);
        return;
      }
    } catch {
      // Fallback to in-memory storage
    }
    memoryFallback.delete(name);
  },
};

export const useCioStore = create<CioStoreState>()(
  persist(
    (set, get) => ({
      baselineAsOfIso: BASELINE_ANCHORS.asOfIso,
      regimeIndicatorOverrides: {},
      riskIndicatorOverrides: {},
      houseViewIndicatorOverrides: {},
      activeRiskEpisodeId: null,
      fx: { ...DEFAULT_FX },
      oisCurveOverrides: {},
      activeTenor: DEFAULT_FX_TENOR,
      pcSdlRateMode: 'floating',
      masPassThroughEnabled: false,
      selectedFxPair: 'USD/SGD',
      activeQuickShockId: null,
      showLinearBreakdown: false,
      scenarios: { ...DEFAULT_SCENARIO_PROBS },
      assetOverrides: buildDefaultOverrides(),
      auditLog: [],
      snapshots: [],

      activeView: 'all',
      sleeveFilter: 'all',
      subSections: {
        p1: 'all',
        p2: 'all',
        p3: 'all',
        p4: 'all',
        p5: 'all',
      },
      selectedAssetId: 'eq-us',
      briefModalOpen: false,
      toastMessage: null,
      toastId: 0,

      setRegimeIndicator: (indicatorId, value) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          if (!applySyncedOverride(maps, 'p1', indicatorId, value)) return state;
          const touchedP2 = findSharedBinding('p1', indicatorId)?.p2 !== undefined;
          const touchedP4 = findSharedBinding('p1', indicatorId)?.p4 !== undefined;
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            oisCurveOverrides: maps.p4,
            ...(touchedP2 ? { activeRiskEpisodeId: null } : {}),
            ...(touchedP4 ? { activeQuickShockId: null } : {}),
          };
        }),

      resetRegimeIndicator: (indicatorId) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          if (!applySyncedOverride(maps, 'p1', indicatorId, null)) return state;
          const touchedP2 = findSharedBinding('p1', indicatorId)?.p2 !== undefined;
          const touchedP4 = findSharedBinding('p1', indicatorId)?.p4 !== undefined;
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            oisCurveOverrides: maps.p4,
            ...(touchedP2 ? { activeRiskEpisodeId: null } : {}),
            ...(touchedP4 ? { activeQuickShockId: null } : {}),
          };
        }),

      importRegimeIndicators: (values) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          let applied = 0;
          let touchedP2 = false;
          let touchedP4 = false;
          for (const [id, val] of Object.entries(values)) {
            if (id in DEFAULT_REGIME_INDICATOR_VALUES && Number.isFinite(val)) {
              if (applySyncedOverride(maps, 'p1', id, val)) {
                applied += 1;
                const binding = findSharedBinding('p1', id);
                if (binding?.p2) touchedP2 = true;
                if (binding?.p4) touchedP4 = true;
              }
            }
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            oisCurveOverrides: maps.p4,
            ...(touchedP2 ? { activeRiskEpisodeId: null } : {}),
            ...(touchedP4 ? { activeQuickShockId: null } : {}),
            ...(applied > 0
              ? {
                  toastMessage: `Imported ${applied} macro indicator${applied > 1 ? 's' : ''} into 01 Macro`,
                  toastId: state.toastId + 1,
                }
              : {}),
          };
        }),

      resetRegime: () =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          for (const id of Object.keys(state.regimeIndicatorOverrides)) {
            applySyncedOverride(maps, 'p1', id, null);
          }
          return {
            baselineAsOfIso: BASELINE_ANCHORS.asOfIso,
      regimeIndicatorOverrides: {},
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            oisCurveOverrides: maps.p4,
            toastMessage: `01 Macro indicators reset to ${BASELINE_ANCHORS.asOf} baseline`,
            toastId: state.toastId + 1,
          };
        }),

      setRiskIndicator: (indicatorId, value) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          if (!applySyncedOverride(maps, 'p2', indicatorId, value)) return state;
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            activeRiskEpisodeId: null,
          };
        }),

      resetRiskIndicator: (indicatorId) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          if (!applySyncedOverride(maps, 'p2', indicatorId, null)) return state;
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            activeRiskEpisodeId: null,
          };
        }),

      importRiskIndicators: (values) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          let applied = 0;
          for (const [id, val] of Object.entries(values)) {
            if (id in DEFAULT_RISK_INDICATOR_VALUES && Number.isFinite(val)) {
              if (applySyncedOverride(maps, 'p2', id, val)) {
                applied += 1;
              }
            }
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            activeRiskEpisodeId: null,
            ...(applied > 0
              ? {
                  toastMessage: `Imported ${applied} risk signal${applied > 1 ? 's' : ''} into 02 Risk`,
                  toastId: state.toastId + 1,
                }
              : {}),
          };
        }),

      applyRiskEpisodePreset: (episodeId) =>
        set((state) => {
          const episode = RISK_HISTORICAL_EPISODES.find((ep) => ep.id === episodeId);
          if (!episode) return {};
          const maps = cloneOverrideMaps(state);
          // Clear previous P2 overrides (and their synced shared partners) before applying the new episode
          for (const prevId of Object.keys(state.riskIndicatorOverrides)) {
            applySyncedOverride(maps, 'p2', prevId, null);
          }
          maps.p2 = {};
          for (const [id, val] of Object.entries(episode.values)) {
            applySyncedOverride(maps, 'p2', id, val);
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            activeRiskEpisodeId: episode.id,
            toastMessage: `Replaying historical risk regime: ${episode.label}`,
            toastId: state.toastId + 1,
          };
        }),

      resetRiskGauge: () =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          for (const prevId of Object.keys(state.riskIndicatorOverrides)) {
            applySyncedOverride(maps, 'p2', prevId, null);
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: {},
            houseViewIndicatorOverrides: maps.p3,
            activeRiskEpisodeId: null,
            toastMessage: `02 Risk stress & RORO signals reset to ${BASELINE_ANCHORS.asOf} baseline`,
            toastId: state.toastId + 1,
          };
        }),

      setFxParam: (key, value) =>
        set((state) => {
          if (!Number.isFinite(value)) return state;
          const clamped =
            key === 'sneerBandPct'
              ? Math.max(-2.0, Math.min(2.0, value))
              : key === 'basisBps'
              ? Math.max(-150, Math.min(100, Math.round(value)))
              : Math.max(0, Math.min(12, value));
          return {
            fx: { ...state.fx, [key]: clamped },
            activeQuickShockId: null,
          };
        }),

      setSneerBandPct: (value) =>
        set((state) => {
          if (!Number.isFinite(value)) return state;
          const clamped = Number(Math.max(-2.0, Math.min(2.0, value)).toFixed(2));
          return {
            fx: { ...state.fx, sneerBandPct: clamped },
          };
        }),

      setFxTenor: (activeTenor) => set({ activeTenor: normalizeFxTenor(activeTenor) }),

      setPcSdlRateMode: (pcSdlRateMode) => set({ pcSdlRateMode }),

      toggleMasPassThrough: () =>
        set((state) => ({ masPassThroughEnabled: !state.masPassThroughEnabled })),

      setSelectedFxPair: (selectedFxPair) => set({ selectedFxPair }),

      setOisQuote: (key, value) =>
        set((state) => {
          const meta = OIS_INPUT_META[key];
          if (!meta || !Number.isFinite(value)) return state;
          const maps = cloneOverrideMaps(state);
          applySyncedOverride(maps, 'p4', key, value);

          // Optional MAS BBC empirical 0.55x SORA pass-through when editing SOFR OIS
          if (state.masPassThroughEnabled && meta.field === 'sofr') {
            const soraKey = `sora-${meta.tenor.toLowerCase()}` as OisInputKey;
            const soraMeta = OIS_INPUT_META[soraKey];
            if (soraMeta) {
              const clampedSofr = Math.min(meta.max, Math.max(meta.min, value));
              const deltaSofr = clampedSofr - meta.baseline;
              const nextSora = Number(
                (soraMeta.baseline + deltaSofr * MAS_SORA_PASS_THROUGH).toFixed(2)
              );
              applySyncedOverride(maps, 'p4', soraKey, nextSora);
            }
          }

          return {
            regimeIndicatorOverrides: maps.p1,
            oisCurveOverrides: maps.p4,
            activeQuickShockId: null,
          };
        }),

      resetOisQuote: (key) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          applySyncedOverride(maps, 'p4', key, null);
          return {
            regimeIndicatorOverrides: maps.p1,
            oisCurveOverrides: maps.p4,
            activeQuickShockId: null,
          };
        }),

      importOisQuotes: (values) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          let applied = 0;
          for (const [rawKey, val] of Object.entries(values)) {
            const key = rawKey as OisInputKey;
            if (key in DEFAULT_OIS_INPUT_VALUES && Number.isFinite(val)) {
              if (applySyncedOverride(maps, 'p4', key, val)) {
                applied += 1;
              }
            }
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            oisCurveOverrides: maps.p4,
            activeQuickShockId: null,
            ...(applied > 0
              ? {
                  toastMessage: `Imported ${applied} OIS curve quote${applied > 1 ? 's' : ''} into 04 FX Hedge`,
                  toastId: state.toastId + 1,
                }
              : {}),
          };
        }),

      applyQuickCurveShock: (presetId) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          if ('sora-1m' in state.oisCurveOverrides) {
            applySyncedOverride(maps, 'p4', 'sora-1m', null);
          }
          if (state.activeQuickShockId === presetId) {
            return {
              regimeIndicatorOverrides: maps.p1,
              oisCurveOverrides: {},
              activeQuickShockId: null,
              toastMessage: `Cleared curve shock — restored ${formatShortAsOf()} OIS curve`,
              toastId: state.toastId + 1,
            };
          }
          maps.p4 = {};
          const values = buildQuickCurveShockOverrides(presetId);
          for (const [rawKey, val] of Object.entries(values)) {
            applySyncedOverride(maps, 'p4', rawKey, val);
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            oisCurveOverrides: maps.p4,
            activeQuickShockId: presetId,
            selectedFxPair: presetId === 'rba-cut-50' ? 'AUD/SGD' : 'USD/SGD',
            toastMessage: `Applied quick curve shock (${presetId})`,
            toastId: state.toastId + 1,
          };
        }),

      applyParallelFxShift: (params) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          const values = buildParallelCurveShiftOverrides(params);
          for (const [rawKey, val] of Object.entries(values)) {
            applySyncedOverride(maps, 'p4', rawKey, val);
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            oisCurveOverrides: maps.p4,
            activeQuickShockId: null,
          };
        }),

      toggleLinearBreakdown: () =>
        set((state) => ({ showLinearBreakdown: !state.showLinearBreakdown })),

      resetFx: () =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          if ('sora-1m' in state.oisCurveOverrides) {
            applySyncedOverride(maps, 'p4', 'sora-1m', null);
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            fx: { ...DEFAULT_FX },
            oisCurveOverrides: {},
            activeTenor: DEFAULT_FX_TENOR,
            pcSdlRateMode: 'floating',
            activeQuickShockId: null,
            toastMessage: `OIS curves, MAS S$NEER & tenor reset to ${formatShortAsOf()} market levels`,
            toastId: state.toastId + 1,
          };
        }),

      setScenarioProb: (key, value) =>
        set((state) => ({
          scenarios: rebalanceScenarioProbabilities(state.scenarios, key, value),
        })),

      resetScenarios: () =>
        set((state) => ({
          scenarios: { ...DEFAULT_SCENARIO_PROBS },
          toastMessage: 'Scenario probabilities reset to 55% / 20% / 25%',
          toastId: state.toastId + 1,
        })),

      setAssetTactical: (assetId, nextStance) => {
        if (!Number.isFinite(nextStance)) return;
        const state = get();
        const derived = deriveCioModels(state);
        const row = derived.houseViewRows.find((r) => r.asset.id === assetId);
        if (!row) return;

        const priorStance = row.effectiveStance;
        const clampedNext = Math.max(0, Math.min(4, Math.round(nextStance)));
        // P3-3 / P1-10: Clicking the already-active dot is a no-op (preserves MoM arrow & avoids spurious audit entries)
        if (clampedNext === priorStance) return;

        const nextMom: MomDirection =
          clampedNext > priorStance ? 'up' : 'down';
        const isResetToModel = clampedNext === row.modelStance;

        const existing = state.assetOverrides[assetId] ?? {
          tacticalOverride: null,
          strategic: row.asset.defaultStrategic,
          driver: row.asset.defaultDriver,
          mom: row.asset.defaultMom,
        };

        const logEntry: AuditLogEntry = {
          id: nextUniqueId('aud'),
          timestamp: formatSgTimestamp(),
          assetId,
          assetName: row.asset.name,
          priorStance,
          newStance: clampedNext,
          modelBaseline: row.modelStance,
          action: isResetToModel ? 'reset-to-model' : 'override',
        };

        set({
          assetOverrides: {
            ...state.assetOverrides,
            [assetId]: {
              ...existing,
              tacticalOverride: isResetToModel ? null : clampedNext,
              mom: isResetToModel ? row.asset.defaultMom : nextMom,
            },
          },
          auditLog: [logEntry, ...state.auditLog].slice(0, AUDIT_LOG_MAX_ENTRIES),
          toastMessage: `${row.asset.name} set to ${STANCE_LABELS[clampedNext]}${
            isResetToModel ? ' (Aligned w/ Model)' : ' (CIO Override)'
          }`,
          toastId: state.toastId + 1,
        });
      },

      resetAssetToModel: (assetId) => {
        const state = get();
        const derived = deriveCioModels(state);
        const row = derived.houseViewRows.find((r) => r.asset.id === assetId);
        const existing = state.assetOverrides[assetId];
        const hasPinnedOverride =
          existing !== undefined && existing.tacticalOverride !== null;
        if (!row || (!row.isOverridden && !hasPinnedOverride)) return;

        const logEntry: AuditLogEntry = {
          id: nextUniqueId('aud'),
          timestamp: formatSgTimestamp(),
          assetId,
          assetName: row.asset.name,
          priorStance: row.effectiveStance,
          newStance: row.modelStance,
          modelBaseline: row.modelStance,
          action: 'reset-to-model',
        };

        set({
          assetOverrides: {
            ...state.assetOverrides,
            [assetId]: {
              ...(existing ?? {
                tacticalOverride: null,
                strategic: row.asset.defaultStrategic,
                driver: row.asset.defaultDriver,
                mom: row.asset.defaultMom,
              }),
              tacticalOverride: null,
              // P3-3: Restore baseline MoM indicator cleanly instead of injecting a synthetic direction arrow
              mom: row.asset.defaultMom,
            },
          },
          auditLog: [logEntry, ...state.auditLog].slice(0, AUDIT_LOG_MAX_ENTRIES),
          toastMessage: `${row.asset.name} restored to Model Baseline (${STANCE_LABELS[row.modelStance]})`,
          toastId: state.toastId + 1,
        });
      },

      setAssetStrategic: (assetId, strategic) =>
        set((state) => {
          const asset = BASELINE_ASSETS.find((a) => a.id === assetId);
          if (!asset) return state;
          const existing = state.assetOverrides[assetId] ?? {
            tacticalOverride: null,
            strategic: asset.defaultStrategic,
            driver: asset.defaultDriver,
            mom: asset.defaultMom,
          };
          return {
            assetOverrides: {
              ...state.assetOverrides,
              [assetId]: { ...existing, strategic },
            },
          };
        }),

      setAssetDriver: (assetId, driver) =>
        set((state) => {
          const asset = BASELINE_ASSETS.find((a) => a.id === assetId);
          if (!asset) return state;
          const existing = state.assetOverrides[assetId] ?? {
            tacticalOverride: null,
            strategic: asset.defaultStrategic,
            driver: asset.defaultDriver,
            mom: asset.defaultMom,
          };
          return {
            assetOverrides: {
              ...state.assetOverrides,
              [assetId]: { ...existing, driver },
            },
          };
        }),

      setHouseViewIndicator: (indicatorId, value) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          if (!applySyncedOverride(maps, 'p3', indicatorId, value)) return state;
          const touchedP2 = findSharedBinding('p3', indicatorId)?.p2 !== undefined;
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            ...(touchedP2 ? { activeRiskEpisodeId: null } : {}),
          };
        }),

      resetHouseViewIndicator: (indicatorId) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          if (!applySyncedOverride(maps, 'p3', indicatorId, null)) return state;
          const touchedP2 = findSharedBinding('p3', indicatorId)?.p2 !== undefined;
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            ...(touchedP2 ? { activeRiskEpisodeId: null } : {}),
          };
        }),

      importHouseViewIndicators: (values) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          let applied = 0;
          let touchedP2 = false;
          for (const [id, val] of Object.entries(values)) {
            if (id in DEFAULT_HOUSE_VIEW_INDICATOR_VALUES && Number.isFinite(val)) {
              if (applySyncedOverride(maps, 'p3', id, val)) {
                applied += 1;
                if (findSharedBinding('p3', id)?.p2) touchedP2 = true;
              }
            }
          }
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            ...(touchedP2 ? { activeRiskEpisodeId: null } : {}),
            ...(applied > 0
              ? {
                  toastMessage: `Imported ${applied} asset indicator${applied > 1 ? 's' : ''} into 03 House View`,
                  toastId: state.toastId + 1,
                }
              : {}),
          };
        }),

      resetHouseViewIndicators: (assetId) =>
        set((state) => {
          const maps = cloneOverrideMaps(state);
          let touchedP2 = false;
          if (!assetId) {
            for (const id of Object.keys(state.houseViewIndicatorOverrides)) {
              applySyncedOverride(maps, 'p3', id, null);
              if (findSharedBinding('p3', id)?.p2) touchedP2 = true;
            }
            return {
              regimeIndicatorOverrides: maps.p1,
              riskIndicatorOverrides: maps.p2,
              houseViewIndicatorOverrides: {},
              ...(touchedP2 ? { activeRiskEpisodeId: null } : {}),
              toastMessage: `03 House View asset indicators reset to ${BASELINE_ANCHORS.asOf} baseline`,
              toastId: state.toastId + 1,
            };
          }
          for (const def of HOUSE_VIEW_INDICATORS) {
            if (def.assetId === assetId && def.id in state.houseViewIndicatorOverrides) {
              applySyncedOverride(maps, 'p3', def.id, null);
              if (findSharedBinding('p3', def.id)?.p2) touchedP2 = true;
            }
          }
          const assetName =
            BASELINE_ASSETS.find((a) => a.id === assetId)?.name ?? assetId;
          return {
            regimeIndicatorOverrides: maps.p1,
            riskIndicatorOverrides: maps.p2,
            houseViewIndicatorOverrides: maps.p3,
            ...(touchedP2 ? { activeRiskEpisodeId: null } : {}),
            toastMessage: `${assetName} indicators reset to ${formatShortAsOf()} baseline`,
            toastId: state.toastId + 1,
          };
        }),

      saveSnapshot: () => {
        const state = get();
        const derived = deriveCioModels(state);
        const snap: SavedSnapshot = {
          id: nextUniqueId('snap'),
          timestamp: formatSgTimestamp(),
          usdHedgeReturnPct: derived.fxState.usdSgd.exactReturnPct,
          activeTenor: state.activeTenor,
          regimeLabel: derived.regime.activeRegime,
          crisisScore: derived.crisis.score,
          roroScore: derived.roro.score,
          fx: { ...state.fx },
          oisCurveOverrides: { ...state.oisCurveOverrides },
          scenarios: { ...state.scenarios },
          regimeIndicatorOverrides: { ...state.regimeIndicatorOverrides },
          riskIndicatorOverrides: { ...state.riskIndicatorOverrides },
          houseViewIndicatorOverrides: { ...state.houseViewIndicatorOverrides },
          activeRiskEpisodeId: state.activeRiskEpisodeId,
          assetOverrides: JSON.parse(JSON.stringify(state.assetOverrides)),
        };
        set({
          snapshots: [snap, ...state.snapshots].slice(0, SNAPSHOTS_MAX_ENTRIES),
          toastMessage: 'CIO View snapshot saved',
          toastId: state.toastId + 1,
        });
      },

      restoreSnapshot: (snapshotId) => {
        const state = get();
        const snap = state.snapshots.find((s) => s.id === snapshotId);
        if (!snap) return;

        const restoredFx = sanitizeFx(snap.fx);
        const restoredOis = sanitizeNumberMap(snap.oisCurveOverrides, P4_BOUNDS);
        const restoredTenor = normalizeFxTenor(snap.activeTenor);
        const restoredScenarios = sanitizeScenarios(snap.scenarios);
        const restoredRegime = sanitizeNumberMap(
          snap.regimeIndicatorOverrides,
          P1_BOUNDS
        );
        const restoredRisk = sanitizeNumberMap(snap.riskIndicatorOverrides, P2_BOUNDS);
        const restoredHouseView = sanitizeNumberMap(
          snap.houseViewIndicatorOverrides,
          P3_BOUNDS
        );
        const restoredAssetOverrides = sanitizeAssetOverrides(snap.assetOverrides);
        const restoredEpisodeId = sanitizeActiveRiskEpisodeId(
          snap.activeRiskEpisodeId
        );

        const beforeDerived = deriveCioModels(state);
        const afterDerived = deriveCioModels({
          regimeIndicatorOverrides: restoredRegime,
          riskIndicatorOverrides: restoredRisk,
          houseViewIndicatorOverrides: restoredHouseView,
          activeRiskEpisodeId: restoredEpisodeId,
          fx: restoredFx,
          oisCurveOverrides: restoredOis,
          activeTenor: restoredTenor,
          pcSdlRateMode: state.pcSdlRateMode,
          scenarios: restoredScenarios,
          assetOverrides: restoredAssetOverrides,
        });

        // P1-10: Append snapshot-restore audit entries for governance traceability
        const ts = formatSgTimestamp();
        const restoreAuditEntries: AuditLogEntry[] = [];
        for (const afterRow of afterDerived.houseViewRows) {
          const beforeRow = beforeDerived.houseViewRows.find(
            (r) => r.asset.id === afterRow.asset.id
          );
          if (!beforeRow) continue;
          const beforeOv = state.assetOverrides[afterRow.asset.id]?.tacticalOverride ?? null;
          const afterOv = restoredAssetOverrides[afterRow.asset.id]?.tacticalOverride ?? null;
          if (
            beforeRow.effectiveStance !== afterRow.effectiveStance ||
            beforeOv !== afterOv
          ) {
            restoreAuditEntries.push({
              id: nextUniqueId('aud'),
              timestamp: ts,
              assetId: afterRow.asset.id,
              assetName: `${afterRow.asset.name} (Snapshot ${snap.timestamp})`,
              priorStance: beforeRow.effectiveStance,
              newStance: afterRow.effectiveStance,
              modelBaseline: afterRow.modelStance,
              action: 'snapshot-restore',
            });
          }
        }
        if (restoreAuditEntries.length === 0) {
          restoreAuditEntries.push({
            id: nextUniqueId('aud'),
            timestamp: ts,
            assetId: 'snapshot-restore',
            assetName: `Restored Snapshot (${snap.timestamp})`,
            priorStance: 2,
            newStance: 2,
            modelBaseline: 2,
            action: 'snapshot-restore',
          });
        }

        set({
          fx: restoredFx,
          oisCurveOverrides: restoredOis,
          activeTenor: restoredTenor,
          scenarios: restoredScenarios,
          regimeIndicatorOverrides: restoredRegime,
          riskIndicatorOverrides: restoredRisk,
          houseViewIndicatorOverrides: restoredHouseView,
          activeRiskEpisodeId: restoredEpisodeId,
          activeQuickShockId: null,
          assetOverrides: restoredAssetOverrides,
          auditLog: [...restoreAuditEntries, ...state.auditLog].slice(
            0,
            AUDIT_LOG_MAX_ENTRIES
          ),
          toastMessage: `Restored snapshot from ${snap.timestamp}`,
          toastId: state.toastId + 1,
        });
      },

      deleteSnapshot: (snapshotId) =>
        set((state) => ({
          snapshots: state.snapshots.filter((s) => s.id !== snapshotId),
          toastMessage: 'Snapshot deleted',
          toastId: state.toastId + 1,
        })),

      setActiveView: (activeView) => set({ activeView }),
      setSleeveFilter: (sleeveFilter) => set({ sleeveFilter }),
      setSubSection: (pillar, value) =>
        set((state) => ({
          subSections: { ...state.subSections, [pillar]: value },
        })),
      setSelectedAssetId: (selectedAssetId) => set({ selectedAssetId }),
      setBriefModalOpen: (briefModalOpen) => set({ briefModalOpen }),
      showToast: (toastMessage) =>
        set((state) => ({ toastMessage, toastId: state.toastId + 1 })),
      clearToast: () => set({ toastMessage: null }),
    }),
    {
      name: 'sg_cio_dashboard_v2',
      version: 3,
      storage: createJSONStorage(() => safeStorage),
      migrate: (persistedState) => sanitizePersistedSlice(persistedState),
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...sanitizePersistedSlice(persistedState),
      }),
      partialize: (state) => ({
        baselineAsOfIso: state.baselineAsOfIso,
        regimeIndicatorOverrides: state.regimeIndicatorOverrides,
        riskIndicatorOverrides: state.riskIndicatorOverrides,
        houseViewIndicatorOverrides: state.houseViewIndicatorOverrides,
        activeRiskEpisodeId: state.activeRiskEpisodeId,
        fx: state.fx,
        oisCurveOverrides: state.oisCurveOverrides,
        activeTenor: state.activeTenor,
        pcSdlRateMode: state.pcSdlRateMode,
        masPassThroughEnabled: state.masPassThroughEnabled,
        showLinearBreakdown: state.showLinearBreakdown,
        scenarios: state.scenarios,
        assetOverrides: state.assetOverrides,
        auditLog: state.auditLog,
        snapshots: state.snapshots,
      }),
    }
  )
);
