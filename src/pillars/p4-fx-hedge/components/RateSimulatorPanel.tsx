import { useCioStore } from '../../../store/cioStore';
import type { FxModelOutput } from '../model';

interface RateSimulatorPanelProps {
  fxState: FxModelOutput;
}

const BAND_TONE: Record<FxModelOutput['sneer']['bandTone'], string> = {
  emerald: 'text-emerald-700',
  slate: 'text-slate-700',
  amber: 'text-amber-700',
};

function fmtShiftBps(bps: number): string {
  if (bps === 0) return '0 bps (Market)';
  return `${bps > 0 ? '+' : ''}${bps} bps`;
}

export function RateSimulatorPanel({ fxState }: RateSimulatorPanelProps) {
  const fx = useCioStore((s) => s.fx);
  const setFxParam = useCioStore((s) => s.setFxParam);

  const { sneer, parallelShiftsBps, usdSgdCurve, audSgdCurve } = fxState;
  const usd1y = usdSgdCurve[usdSgdCurve.length - 1];
  const aud1y = audSgdCurve[audSgdCurve.length - 1];

  return (
    <div className="space-y-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80 tabular-nums">
      <div>
        <div className="text-xs font-semibold text-slate-900">
          Sub-Section 4D • Parallel OIS Curve Shifts &amp; S$NEER Simulator
        </div>
        <p className="text-[10.5px] text-slate-500 mt-0.5">
          Applies uniform parallel shifts across all 4 tenors (1M–1Y). Edit individual tenors directly in 4B above.
        </p>
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <label htmlFor="fx-sofr" className="text-slate-600">
            US SOFR OIS Parallel Shift
          </label>
          <span data-testid="val-fx-sofr" className="font-bold text-slate-900">
            {fmtShiftBps(parallelShiftsBps.sofrBps)}{' '}
            <span className="text-[10px] font-medium text-slate-500">
              (1Y: {usd1y.foreignRatePct.toFixed(2)}%)
            </span>
          </span>
        </div>
        <input
          id="fx-sofr"
          data-testid="slider-fx-sofr"
          type="range"
          min={1.5}
          max={6.0}
          step={0.05}
          value={fx.sofr}
          onChange={(e) => setFxParam('sofr', parseFloat(e.target.value))}
          className="w-full cursor-pointer"
        />
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <label htmlFor="fx-rba" className="text-slate-600">
            AU RBA OIS Parallel Shift
          </label>
          <span className="font-bold text-slate-900">
            {fmtShiftBps(parallelShiftsBps.rbaBps)}{' '}
            <span className="text-[10px] font-medium text-slate-500">
              (1Y: {aud1y.foreignRatePct.toFixed(2)}%)
            </span>
          </span>
        </div>
        <input
          id="fx-rba"
          type="range"
          min={2.0}
          max={6.0}
          step={0.05}
          value={fx.rba}
          onChange={(e) => setFxParam('rba', parseFloat(e.target.value))}
          className="w-full cursor-pointer"
        />
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <label htmlFor="fx-sora" className="text-slate-600">
            SG SORA OIS Parallel Shift
          </label>
          <span className="font-bold text-slate-900">
            {fmtShiftBps(parallelShiftsBps.soraBps)}{' '}
            <span className="text-[10px] font-medium text-slate-500">
              (1Y: {usd1y.soraPct.toFixed(2)}%)
            </span>
          </span>
        </div>
        <input
          id="fx-sora"
          type="range"
          min={0.5}
          max={4.0}
          step={0.05}
          value={fx.sora}
          onChange={(e) => setFxParam('sora', parseFloat(e.target.value))}
          className="w-full cursor-pointer"
        />
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <label htmlFor="fx-basis" className="text-slate-600">
            Cross-Currency Basis Shift (Parallel)
          </label>
          <span className="font-bold text-slate-900">
            {fmtShiftBps(parallelShiftsBps.basisBps)}
          </span>
        </div>
        <input
          id="fx-basis"
          type="range"
          min={-40}
          max={40}
          step={5}
          value={fx.basisBps}
          onChange={(e) => setFxParam('basisBps', parseInt(e.target.value, 10))}
          className="w-full cursor-pointer"
        />
      </div>

      <div className="pt-3 border-t border-slate-200 space-y-2.5 text-xs">
        <div className="font-semibold text-slate-800">
          MAS S$NEER Overlay &amp; Hedge Policy
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <label htmlFor="fx-sneer" className="text-slate-600">
              MAS S$NEER Band Position
            </label>
            <span className={`font-semibold ${BAND_TONE[sneer.bandTone]}`}>
              {sneer.bandLabel}
            </span>
          </div>
          <input
            id="fx-sneer"
            type="range"
            min={-2.0}
            max={2.0}
            step={0.1}
            value={fx.sneerBandPct}
            onChange={(e) => setFxParam('sneerBandPct', parseFloat(e.target.value))}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>-2.0% Lower</span>
            <span>0.0% Mid</span>
            <span>+2.0% Upper</span>
          </div>
        </div>

        <div className="flex justify-between">
          <span className="text-slate-600">FI / Private Credit Hedge</span>
          <span className="font-semibold text-slate-900">
            {sneer.fiPrivateCreditGuidance}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Global Equities Hedge</span>
          <span className="font-semibold text-slate-900">
            {sneer.equityHedgeGuidance}
          </span>
        </div>
      </div>
    </div>
  );
}
