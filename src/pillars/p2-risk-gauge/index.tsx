import { AlertTriangle, History, RotateCcw } from 'lucide-react';
import { useCioStore, type SubSectionState } from '../../store/cioStore';
import { CrisisMeterCard } from './components/CrisisMeterCard';
import { RiskOnMatrixCard } from './components/RiskOnMatrixCard';
import { RoroAppetiteCard } from './components/RoroAppetiteCard';
import type {
  CrisisModelOutput,
  EvaluatedRiskEpisode,
  RiskMatrixRow,
  RiskPostureOutput,
  RoroModelOutput,
  RoroTone,
  StressTone,
} from './model';

interface Pillar2RiskGaugeProps {
  crisis: CrisisModelOutput;
  roro: RoroModelOutput;
  riskPosture: RiskPostureOutput;
  riskMatrix: RiskMatrixRow[];
  riskEpisodes: EvaluatedRiskEpisode[];
}

const STRESS_BADGE: Record<StressTone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
};

const RORO_BADGE: Record<RoroTone, string> = {
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
};

const POSTURE_BANNER: Record<RiskPostureOutput['tone'], string> = {
  emerald: 'bg-emerald-50/70 border-emerald-200 text-emerald-900',
  amber: 'bg-amber-50/70 border-amber-200 text-amber-900',
  rose: 'bg-rose-50 border-rose-200 text-rose-900',
  slate: 'bg-slate-50 border-slate-200 text-slate-800',
  blue: 'bg-blue-50/70 border-blue-200 text-blue-900',
};

const P2_SUBS: Array<{ id: SubSectionState['p2']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'crisis', label: '2A Stress' },
  { id: 'roro', label: '2B RORO' },
  { id: 'matrix', label: '2C Matrix' },
];

export function Pillar2RiskGauge({
  crisis,
  roro,
  riskPosture,
  riskMatrix,
  riskEpisodes,
}: Pillar2RiskGaugeProps) {
  const subView = useCioStore((s) => s.subSections.p2);
  const setSubSection = useCioStore((s) => s.setSubSection);
  const activeEpisodeId = useCioStore((s) => s.activeRiskEpisodeId);
  const applyRiskEpisodePreset = useCioStore((s) => s.applyRiskEpisodePreset);
  const resetRiskGauge = useCioStore((s) => s.resetRiskGauge);

  const totalOverrides = crisis.overrideCount + roro.overrideCount;
  const hasManualOverrides = crisis.hasManualOverrides || roro.hasOverrides;
  const canResetRiskGauge = hasManualOverrides || activeEpisodeId !== null;
  const hasExternalBasisShock = crisis.hasExternalBasisShock;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
      <div className="space-y-3">
        {/* Header Row */}
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 text-white shrink-0">
                02 · Risk
              </span>
              <h2 className="text-sm font-semibold text-slate-900">
                Overall Risk Gauge (Stress &amp; RORO)
              </h2>
              {canResetRiskGauge && (
                <span
                  data-testid="p2-override-badge"
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200"
                >
                  {activeEpisodeId
                    ? `Replay`
                    : `What-If${totalOverrides > 0 ? ` (${totalOverrides})` : ''}`}
                </span>
              )}
              {hasExternalBasisShock && (
                <span
                  data-testid="p2-external-basis-badge"
                  title="Live negative USD/SGD cross-currency basis from Section 04 FX Hedge is adding stress to USD/SGD Funding. Reset inside Section 04."
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                >
                  04 Basis Active
                </span>
              )}
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0 tabular-nums">
              <span
                data-testid="p2-stress-badge"
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STRESS_BADGE[crisis.tone]}`}
              >
                Stress: {crisis.score}/100 • {crisis.band}
              </span>
              <span
                data-testid="p2-roro-badge"
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${RORO_BADGE[roro.tone]}`}
              >
                RORO: {roro.score}/100 • {roro.regimeLabel}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Separates{' '}
            <span className="font-medium text-slate-700">Systemic Stress</span>{' '}
            (market plumbing &amp; crisis tail-risk) from{' '}
            <span className="font-medium text-slate-700">RORO Appetite</span>{' '}
            (directional risk-taking across equities, credit, and FX) — because markets can rally while hidden stress builds, or pull back without systemic breakdown.
          </p>
        </div>

        {/* Sub-Section Tabs + Historical Episode Replay Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {P2_SUBS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubSection('p2', tab.id)}
                className={`px-2 py-0.5 rounded text-[11px] transition ${
                  subView === tab.id
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 flex-wrap text-[10.5px]">
            <span className="inline-flex items-center gap-1 text-slate-400 mr-0.5">
              <History className="w-3 h-3" />
              <span>Benchmarks:</span>
            </span>
            {riskEpisodes.map((ep) => (
              <button
                key={ep.id}
                type="button"
                data-testid={`btn-episode-${ep.id}`}
                onClick={() => applyRiskEpisodePreset(ep.id)}
                title={`${ep.label}: Stress ${ep.stressScore}/100, RORO ${ep.roroScore}/100 — ${ep.narrative}`}
                className={`px-1.5 py-0.5 rounded border transition tabular-nums ${
                  activeEpisodeId === ep.id
                    ? 'bg-red-600 text-white border-red-600 font-semibold'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 font-medium'
                }`}
              >
                {ep.shortLabel}
              </button>
            ))}
            {canResetRiskGauge && (
              <button
                type="button"
                data-testid="btn-reset-risk-gauge"
                onClick={resetRiskGauge}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 font-semibold transition"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* 2D Risk Posture Synthesis Banner */}
        <div
          data-testid="p2-risk-posture-banner"
          className={`rounded-lg border px-3 py-2 text-[11px] leading-snug flex items-start gap-2 ${POSTURE_BANNER[riskPosture.tone]}`}
        >
          {riskPosture.isDivergence && (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
          )}
          <div>
            <span className="font-semibold">2D Risk Posture:</span>{' '}
            <span className="font-bold">{riskPosture.label}</span> —{' '}
            <span className="opacity-90">{riskPosture.guidance}</span>
          </div>
        </div>
      </div>

      {(subView === 'all' || subView === 'crisis') && (
        <CrisisMeterCard crisis={crisis} episodes={riskEpisodes} />
      )}

      {(subView === 'all' || subView === 'roro') && <RoroAppetiteCard roro={roro} />}

      {(subView === 'all' || subView === 'matrix') && (
        <RiskOnMatrixCard
          rows={riskMatrix}
          stressBand={crisis.band}
          isSystemicCrisis={crisis.score >= 66}
        />
      )}
    </div>
  );
}
