import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {
  BASELINE_ANCHORS,
  BASELINE_ASSETS,
  DEFAULT_FX,
  DEFAULT_SCENARIO_PROBS,
  STANCE_LABELS,
  type AssetSleeve,
  type FxParameters,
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
  action: 'override' | 'reset-to-model';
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

function formatSgTimestamp(): string {
  return new Date().toLocaleString('en-SG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function deriveCioModels(input: {
  regimeIndicatorOverrides?: Record<string, number>;
  riskIndicatorOverrides?: Record<string, number>;
  houseViewIndicatorOverrides?: Record<string, number>;
  fx: FxParameters;
  oisCurveOverrides?: Record<string, number>;
  activeTenor?: FxTenor | string;
  pcSdlRateMode?: PcSdlRateMode;
  scenarios: ScenarioProbabilities;
  assetOverrides: Record<string, AssetOverride>;
}): DerivedCioState {
  const regime = computeRegimeFromIndicators(input.regimeIndicatorOverrides ?? {});
  const houseViewOverrides = input.houseViewIndicatorOverrides ?? {};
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
  const p2FxContext = {
    usdSgdHedgeReturnPct: fxState.usdSgd.exactReturnPct,
    basisBps: fxState.activeUsdBasisDeltaBps,
  };
  const riskOverrides = input.riskIndicatorOverrides ?? {};
  const regimeOverrides = input.regimeIndicatorOverrides ?? {};
  const crisis = computeSystemicStress(riskOverrides, p2FxContext);
  const roro = computeRoroAppetite(riskOverrides);
  const riskPosture = synthesizeRiskPosture(crisis, roro);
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
    us10yRealTips: Number.isFinite(regimeOverrides['us-10y-real'])
      ? regimeOverrides['us-10y-real']
      : DEFAULT_REGIME_INDICATOR_VALUES['us-10y-real'],
  });
  const riskEpisodes = evaluateHistoricalRiskEpisodes(p2FxContext);
  const scenarioMetrics = computeScenarioMetrics(BASELINE_ASSETS, input.scenarios);
  const sgCoreCpiInd = regime.subScores
    .find((s) => s.id === 'inflationPolicy')
    ?.indicators.find((i) => i.def.id === 'sg-core-cpi');
  const sgCoreCpiPct = sgCoreCpiInd?.value ?? 1.9;
  const houseViewRows = computeHouseViewRows({
    assets: BASELINE_ASSETS,
    overrides: input.assetOverrides,
    macroGrowthScore: regime.macroGrowthScore,
    inflationPolicyScore: regime.inflationPolicyScore,
    liquidityRealRatesScore: regime.liquidityRealRatesScore,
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
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(name);
    }
    return memoryFallback.get(name) ?? null;
  },
  setItem: (name, value) => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(name, value);
    } else {
      memoryFallback.set(name, value);
    }
  },
  removeItem: (name) => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(name);
    } else {
      memoryFallback.delete(name);
    }
  },
};

export const useCioStore = create<CioStoreState>()(
  persist(
    (set, get) => ({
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

      setRegimeIndicator: (indicatorId, value) =>
        set((state) => {
          const def = REGIME_INDICATORS.find((d) => d.id === indicatorId);
          if (!def || !Number.isFinite(value)) return state;
          const clamped = Math.min(def.max, Math.max(def.min, value));
          const next = { ...state.regimeIndicatorOverrides };
          if (Math.abs(clamped - def.currentValue) <= 1e-6) {
            delete next[indicatorId];
          } else {
            next[indicatorId] = clamped;
          }
          return { regimeIndicatorOverrides: next };
        }),

      resetRegimeIndicator: (indicatorId) =>
        set((state) => {
          const next = { ...state.regimeIndicatorOverrides };
          delete next[indicatorId];
          return { regimeIndicatorOverrides: next };
        }),

      importRegimeIndicators: (values) =>
        set((state) => {
          const next = { ...state.regimeIndicatorOverrides };
          let applied = 0;
          for (const [id, val] of Object.entries(values)) {
            if (id in DEFAULT_REGIME_INDICATOR_VALUES && Number.isFinite(val)) {
              const baseline = DEFAULT_REGIME_INDICATOR_VALUES[id];
              if (Math.abs(val - baseline) <= 1e-6) {
                delete next[id];
              } else {
                next[id] = val;
              }
              applied += 1;
            }
          }
          return {
            regimeIndicatorOverrides: next,
            toastMessage:
              applied > 0
                ? `Imported ${applied} macro indicator${applied > 1 ? 's' : ''} into 01 Macro`
                : state.toastMessage,
          };
        }),

      resetRegime: () =>
        set({
          regimeIndicatorOverrides: {},
          toastMessage: '01 Macro indicators reset to Dec 5, 2026 baseline',
        }),

      setRiskIndicator: (indicatorId, value) =>
        set((state) => {
          const def = ALL_RISK_INDICATORS.find((d) => d.id === indicatorId);
          if (!def || !Number.isFinite(value)) return state;
          const clamped = Math.min(def.max, Math.max(def.min, value));
          const next = { ...state.riskIndicatorOverrides };
          if (Math.abs(clamped - def.currentValue) <= 1e-6) {
            delete next[indicatorId];
          } else {
            next[indicatorId] = clamped;
          }
          return { riskIndicatorOverrides: next, activeRiskEpisodeId: null };
        }),

      resetRiskIndicator: (indicatorId) =>
        set((state) => {
          const next = { ...state.riskIndicatorOverrides };
          delete next[indicatorId];
          return { riskIndicatorOverrides: next, activeRiskEpisodeId: null };
        }),

      importRiskIndicators: (values) =>
        set((state) => {
          const next = { ...state.riskIndicatorOverrides };
          let applied = 0;
          for (const [id, val] of Object.entries(values)) {
            if (id in DEFAULT_RISK_INDICATOR_VALUES && Number.isFinite(val)) {
              const baseline = DEFAULT_RISK_INDICATOR_VALUES[id];
              if (Math.abs(val - baseline) <= 1e-6) {
                delete next[id];
              } else {
                next[id] = val;
              }
              applied += 1;
            }
          }
          return {
            riskIndicatorOverrides: next,
            activeRiskEpisodeId: null,
            toastMessage:
              applied > 0
                ? `Imported ${applied} risk signal${applied > 1 ? 's' : ''} into 02 Risk`
                : state.toastMessage,
          };
        }),

      applyRiskEpisodePreset: (episodeId) =>
        set(() => {
          const episode = RISK_HISTORICAL_EPISODES.find((ep) => ep.id === episodeId);
          if (!episode) return {};
          return {
            riskIndicatorOverrides: { ...episode.values },
            activeRiskEpisodeId: episode.id,
            toastMessage: `Replaying historical risk regime: ${episode.label}`,
          };
        }),

      resetRiskGauge: () =>
        set({
          riskIndicatorOverrides: {},
          activeRiskEpisodeId: null,
          toastMessage: '02 Risk stress & RORO signals reset to Dec 5, 2026 baseline',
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
          const clamped = Math.min(meta.max, Math.max(meta.min, value));
          const next = { ...state.oisCurveOverrides };
          if (Math.abs(clamped - meta.baseline) <= 1e-6) {
            delete next[key];
          } else {
            next[key] = clamped;
          }

          // Optional MAS BBC empirical 0.55x SORA pass-through when editing SOFR OIS
          if (state.masPassThroughEnabled && meta.field === 'sofr') {
            const soraKey = `sora-${meta.tenor.toLowerCase()}` as OisInputKey;
            const soraMeta = OIS_INPUT_META[soraKey];
            if (soraMeta) {
              const deltaSofr = clamped - meta.baseline;
              const nextSora = Math.min(
                soraMeta.max,
                Math.max(
                  soraMeta.min,
                  Number((soraMeta.baseline + deltaSofr * MAS_SORA_PASS_THROUGH).toFixed(2))
                )
              );
              if (Math.abs(nextSora - soraMeta.baseline) <= 1e-6) {
                delete next[soraKey];
              } else {
                next[soraKey] = nextSora;
              }
            }
          }

          return { oisCurveOverrides: next, activeQuickShockId: null };
        }),

      resetOisQuote: (key) =>
        set((state) => {
          const next = { ...state.oisCurveOverrides };
          delete next[key];
          return { oisCurveOverrides: next, activeQuickShockId: null };
        }),

      importOisQuotes: (values) =>
        set((state) => {
          const next = { ...state.oisCurveOverrides };
          let applied = 0;
          for (const [rawKey, val] of Object.entries(values)) {
            const key = rawKey as OisInputKey;
            if (key in DEFAULT_OIS_INPUT_VALUES && Number.isFinite(val)) {
              const meta = OIS_INPUT_META[key];
              const clamped = Math.min(meta.max, Math.max(meta.min, val));
              if (Math.abs(clamped - meta.baseline) <= 1e-6) {
                delete next[key];
              } else {
                next[key] = clamped;
              }
              applied += 1;
            }
          }
          return {
            oisCurveOverrides: next,
            activeQuickShockId: null,
            toastMessage:
              applied > 0
                ? `Imported ${applied} OIS curve quote${applied > 1 ? 's' : ''} into 04 FX Hedge`
                : state.toastMessage,
          };
        }),

      applyQuickCurveShock: (presetId) =>
        set((state) => {
          if (state.activeQuickShockId === presetId) {
            return {
              oisCurveOverrides: {},
              activeQuickShockId: null,
              toastMessage: 'Cleared curve shock — restored Dec 5 OIS curve',
            };
          }
          const values = buildQuickCurveShockOverrides(presetId);
          return {
            oisCurveOverrides: values,
            activeQuickShockId: presetId,
            selectedFxPair: presetId === 'rba-cut-50' ? 'AUD/SGD' : 'USD/SGD',
            toastMessage: `Applied quick curve shock (${presetId})`,
          };
        }),

      applyParallelFxShift: (params) =>
        set((state) => {
          const values = buildParallelCurveShiftOverrides(params);
          const next = { ...state.oisCurveOverrides };
          for (const [rawKey, val] of Object.entries(values)) {
            const key = rawKey as OisInputKey;
            const meta = OIS_INPUT_META[key];
            if (!meta) continue;
            if (Math.abs(val - meta.baseline) <= 1e-6) {
              delete next[key];
            } else {
              next[key] = val;
            }
          }
          return { oisCurveOverrides: next, activeQuickShockId: null };
        }),

      toggleLinearBreakdown: () =>
        set((state) => ({ showLinearBreakdown: !state.showLinearBreakdown })),

      resetFx: () =>
        set({
          fx: { ...DEFAULT_FX },
          oisCurveOverrides: {},
          activeTenor: DEFAULT_FX_TENOR,
          pcSdlRateMode: 'floating',
          activeQuickShockId: null,
          toastMessage: 'OIS curves, MAS S$NEER & tenor reset to Dec 5 market levels',
        }),

      setScenarioProb: (key, value) =>
        set((state) => ({
          scenarios: rebalanceScenarioProbabilities(state.scenarios, key, value),
        })),

      resetScenarios: () =>
        set({
          scenarios: { ...DEFAULT_SCENARIO_PROBS },
          toastMessage: 'Scenario probabilities reset to 55% / 20% / 25%',
        }),

      setAssetTactical: (assetId, nextStance) => {
        const state = get();
        const derived = deriveCioModels(state);
        const row = derived.houseViewRows.find((r) => r.asset.id === assetId);
        if (!row) return;

        const priorStance = row.effectiveStance;
        const clampedNext = Math.max(0, Math.min(4, nextStance));
        const nextMom =
          clampedNext > priorStance
            ? 'up'
            : clampedNext < priorStance
            ? 'down'
            : 'flat';
        const isResetToModel = clampedNext === row.modelStance;

        const existing = state.assetOverrides[assetId] ?? {
          tacticalOverride: null,
          strategic: row.asset.defaultStrategic,
          driver: row.asset.defaultDriver,
          mom: row.asset.defaultMom,
        };

        const logEntry: AuditLogEntry = {
          id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
              mom: nextMom,
            },
          },
          auditLog:
            priorStance === clampedNext
              ? state.auditLog
              : [logEntry, ...state.auditLog].slice(0, 100),
          toastMessage: `${row.asset.name} set to ${STANCE_LABELS[clampedNext]}${
            isResetToModel ? ' (Aligned w/ Model)' : ' (CIO Override)'
          }`,
        });
      },

      resetAssetToModel: (assetId) => {
        const state = get();
        const derived = deriveCioModels(state);
        const row = derived.houseViewRows.find((r) => r.asset.id === assetId);
        if (!row || !row.isOverridden) return;

        const existing = state.assetOverrides[assetId];
        const logEntry: AuditLogEntry = {
          id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
              ...existing,
              tacticalOverride: null,
              mom:
                row.modelStance > row.effectiveStance
                  ? 'up'
                  : row.modelStance < row.effectiveStance
                  ? 'down'
                  : 'flat',
            },
          },
          auditLog: [logEntry, ...state.auditLog].slice(0, 100),
          toastMessage: `${row.asset.name} restored to Model Baseline (${STANCE_LABELS[row.modelStance]})`,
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
          const def = HOUSE_VIEW_INDICATORS.find((d) => d.id === indicatorId);
          if (!def || !Number.isFinite(value)) return state;
          const clamped = Math.min(def.max, Math.max(def.min, value));
          const next = { ...state.houseViewIndicatorOverrides };
          if (Math.abs(clamped - def.currentValue) <= 1e-6) {
            delete next[indicatorId];
          } else {
            next[indicatorId] = clamped;
          }
          return { houseViewIndicatorOverrides: next };
        }),

      resetHouseViewIndicator: (indicatorId) =>
        set((state) => {
          const next = { ...state.houseViewIndicatorOverrides };
          delete next[indicatorId];
          return { houseViewIndicatorOverrides: next };
        }),

      importHouseViewIndicators: (values) =>
        set((state) => {
          const next = { ...state.houseViewIndicatorOverrides };
          let applied = 0;
          for (const [id, val] of Object.entries(values)) {
            if (id in DEFAULT_HOUSE_VIEW_INDICATOR_VALUES && Number.isFinite(val)) {
              const baseline = DEFAULT_HOUSE_VIEW_INDICATOR_VALUES[id];
              if (Math.abs(val - baseline) <= 1e-6) {
                delete next[id];
              } else {
                next[id] = val;
              }
              applied += 1;
            }
          }
          return {
            houseViewIndicatorOverrides: next,
            toastMessage:
              applied > 0
                ? `Imported ${applied} asset indicator${applied > 1 ? 's' : ''} into 03 House View`
                : state.toastMessage,
          };
        }),

      resetHouseViewIndicators: (assetId) =>
        set((state) => {
          if (!assetId) {
            return {
              houseViewIndicatorOverrides: {},
              toastMessage: '03 House View asset indicators reset to Dec 5, 2026 baseline',
            };
          }
          const next = { ...state.houseViewIndicatorOverrides };
          for (const def of HOUSE_VIEW_INDICATORS) {
            if (def.assetId === assetId) {
              delete next[def.id];
            }
          }
          const assetName =
            BASELINE_ASSETS.find((a) => a.id === assetId)?.name ?? assetId;
          return {
            houseViewIndicatorOverrides: next,
            toastMessage: `${assetName} indicators reset to Dec 5 baseline`,
          };
        }),

      saveSnapshot: () => {
        const state = get();
        const derived = deriveCioModels(state);
        const snap: SavedSnapshot = {
          id: `snap_${Date.now()}`,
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
          assetOverrides: JSON.parse(JSON.stringify(state.assetOverrides)),
        };
        set({
          snapshots: [snap, ...state.snapshots].slice(0, 25),
          toastMessage: 'CIO View snapshot saved',
        });
      },

      restoreSnapshot: (snapshotId) => {
        const state = get();
        const snap = state.snapshots.find((s) => s.id === snapshotId);
        if (!snap) return;
        set({
          fx: { ...DEFAULT_FX, ...snap.fx },
          oisCurveOverrides: { ...(snap.oisCurveOverrides ?? {}) },
          activeTenor: normalizeFxTenor(snap.activeTenor),
          scenarios: { ...snap.scenarios },
          regimeIndicatorOverrides: { ...(snap.regimeIndicatorOverrides ?? {}) },
          riskIndicatorOverrides: { ...(snap.riskIndicatorOverrides ?? {}) },
          houseViewIndicatorOverrides: { ...(snap.houseViewIndicatorOverrides ?? {}) },
          activeRiskEpisodeId: null,
          assetOverrides: JSON.parse(JSON.stringify(snap.assetOverrides)),
          toastMessage: `Restored snapshot from ${snap.timestamp}`,
        });
      },

      deleteSnapshot: (snapshotId) =>
        set((state) => ({
          snapshots: state.snapshots.filter((s) => s.id !== snapshotId),
          toastMessage: 'Snapshot deleted',
        })),

      setActiveView: (activeView) => set({ activeView }),
      setSleeveFilter: (sleeveFilter) => set({ sleeveFilter }),
      setSubSection: (pillar, value) =>
        set((state) => ({
          subSections: { ...state.subSections, [pillar]: value },
        })),
      setSelectedAssetId: (selectedAssetId) => set({ selectedAssetId }),
      setBriefModalOpen: (briefModalOpen) => set({ briefModalOpen }),
      showToast: (toastMessage) => set({ toastMessage }),
      clearToast: () => set({ toastMessage: null }),
    }),
    {
      name: 'sg_cio_dashboard_v2',
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({
        regimeIndicatorOverrides: state.regimeIndicatorOverrides,
        riskIndicatorOverrides: state.riskIndicatorOverrides,
        houseViewIndicatorOverrides: state.houseViewIndicatorOverrides,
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
