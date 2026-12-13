import { useState } from 'react';
import { Download, History, ShieldAlert } from 'lucide-react';
import { BASELINE_ANCHORS, STANCE_LABELS } from '../../../data/baselineDec2026';
import { normalizeFxTenor } from '../../../data/fxCurveDec2026';
import { useCioStore } from '../../../store/cioStore';

function formatSignedPct(val: number): string {
  const safe = Number.isFinite(val) && Math.abs(val) >= 0.005 ? val : 0;
  return `${safe >= 0 ? '+' : '-'}${Math.abs(safe).toFixed(2)}%`;
}

export function SnapshotHistoryCard() {
  const [tab, setTab] = useState<'snapshots' | 'audit'>('snapshots');
  const snapshots = useCioStore((s) => s.snapshots);
  const auditLog = useCioStore((s) => s.auditLog);
  const activeTenor = useCioStore((s) => s.activeTenor);
  const pcSdlRateMode = useCioStore((s) => s.pcSdlRateMode);
  const masPassThroughEnabled = useCioStore((s) => s.masPassThroughEnabled);
  const fx = useCioStore((s) => s.fx);
  const oisCurveOverrides = useCioStore((s) => s.oisCurveOverrides);
  const scenarios = useCioStore((s) => s.scenarios);
  const regimeIndicatorOverrides = useCioStore((s) => s.regimeIndicatorOverrides);
  const riskIndicatorOverrides = useCioStore((s) => s.riskIndicatorOverrides);
  const houseViewIndicatorOverrides = useCioStore((s) => s.houseViewIndicatorOverrides);
  const assetOverrides = useCioStore((s) => s.assetOverrides);
  const restoreSnapshot = useCioStore((s) => s.restoreSnapshot);
  const deleteSnapshot = useCioStore((s) => s.deleteSnapshot);
  const showToast = useCioStore((s) => s.showToast);

  const handleExportJson = () => {
    const payload = {
      schemaVersion: 2,
      asOf: BASELINE_ANCHORS.asOfIso,
      activeTenor: normalizeFxTenor(activeTenor),
      pcSdlRateMode,
      masPassThroughEnabled,
      fx,
      oisCurveOverrides,
      scenarios,
      regimeIndicatorOverrides,
      riskIndicatorOverrides,
      houseViewIndicatorOverrides,
      assetOverrides,
      auditLog,
      snapshots,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sg_cio_house_view_${BASELINE_ANCHORS.asOfIso}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Exported CIO House View JSON (v2)');
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-3 h-full">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Sub-Section 5B • Governance &amp; History
          </h3>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setTab('snapshots')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition ${
                tab === 'snapshots'
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3 h-3" />
              <span>Views ({snapshots.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition ${
                tab === 'audit'
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="w-3 h-3" />
              <span>Audit ({auditLog.length})</span>
            </button>
          </div>
        </div>

        {tab === 'snapshots' ? (
          <div className="space-y-2 text-xs text-slate-500 max-h-60 overflow-y-auto">
            <p className="text-[11px] text-slate-500">
              Archive dated views locally to compare how stances, scenarios, and CIP hedge assumptions evolve.
            </p>
            {snapshots.length === 0 ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-slate-500">
                No snapshots saved yet. Click <strong>Save View</strong> in the header to store today&apos;s House View.
              </div>
            ) : (
              snapshots.map((s) => {
                const tenor = normalizeFxTenor(s.activeTenor);
                const hasRoro =
                  typeof s.roroScore === 'number' && Number.isFinite(s.roroScore);
                return (
                  <div
                    key={s.id}
                    className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 tabular-nums"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-slate-800">
                          {s.timestamp}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                          {tenor}
                        </span>
                        {s.regimeLabel && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100 truncate">
                            {s.regimeLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        USD/SGD ({tenor}): {formatSignedPct(s.usdHedgeReturnPct)} • Crisis{' '}
                        {s.crisisScore}/100
                        {hasRoro ? ` • RORO ${s.roroScore}/100` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 pt-0.5">
                      <button
                        type="button"
                        onClick={() => restoreSnapshot(s.id)}
                        className="text-blue-700 hover:text-blue-900 font-semibold"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSnapshot(s.id)}
                        className="text-rose-600 hover:text-rose-800"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div
            data-testid="conviction-audit-log"
            className="space-y-2 text-xs text-slate-500 max-h-60 overflow-y-auto"
          >
            <p className="text-[11px] text-slate-500">
              Immutable trail of every manual CIO 5-dot conviction override vs. quantitative Model Baseline.
            </p>
            {auditLog.length === 0 ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-slate-500">
                No overrides logged yet. Click any 5-dot stance in 03 House View to record an audit entry.
              </div>
            ) : (
              auditLog.map((entry) => (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-0.5 tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {entry.assetName}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {entry.timestamp}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {STANCE_LABELS[entry.priorStance] ?? '—'} →{' '}
                    <strong className="text-slate-900">
                      {STANCE_LABELS[entry.newStance] ?? '—'}
                    </strong>{' '}
                    <span className="text-slate-400">
                      (Model: {STANCE_LABELS[entry.modelBaseline] ?? '—'})
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={handleExportJson}
        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Export Full State (JSON)</span>
      </button>
    </div>
  );
}
