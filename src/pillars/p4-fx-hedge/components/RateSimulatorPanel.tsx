import { useCioStore } from '../../../store/cioStore';
import type { MasSneerSignal } from '../model';

interface RateSimulatorPanelProps {
  sneer: MasSneerSignal;
}

const BAND_TONE: Record<MasSneerSignal['bandTone'], string> = {
  emerald: 'text-emerald-700',
  slate: 'text-slate-700',
  amber: 'text-amber-700',
};

export function RateSimulatorPanel({ sneer }: RateSimulatorPanelProps) {
  const fx = useCioStore((s) => s.fx);
  const setFxParam = useCioStore((s) => s.setFxParam);

  const curveSlopeShockBps = fx.curveSlopeShockBps ?? 0;

  return (
    <div className="space-y-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80 tabular-nums">
      <div className="text-xs font-semibold text-slate-900">
        Sub-Section 4C • Spot O/N Rates, OIS Slope &amp; S$NEER Simulator
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <label htmlFor="fx-sofr" className="text-slate-600">
            US SOFR (O/N Anchor)
          </label>
          <span data-testid="val-fx-sofr" className="font-bold text-slate-900">
            {fx.sofr.toFixed(2)}%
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
            AU RBA Cash (O/N Anchor)
          </label>
          <span className="font-bold text-slate-900">{fx.rba.toFixed(2)}%</span>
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
            SG SORA (O/N Anchor)
          </label>
          <span className="font-bold text-slate-900">{fx.sora.toFixed(2)}%</span>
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
            Cross-Currency Basis (Parallel)
          </label>
          <span className="font-bold text-slate-900">
            {fx.basisBps >= 0 ? '+' : ''}
            {fx.basisBps} bps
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

      <div>
        <div className="flex justify-between text-xs mb-1">
          <label htmlFor="fx-slope" className="text-slate-600">
            Foreign OIS Curve Slope Shock (12M)
          </label>
          <span
            data-testid="val-fx-slope"
            className={`font-bold ${
              curveSlopeShockBps < 0
                ? 'text-emerald-700'
                : curveSlopeShockBps > 0
                ? 'text-rose-700'
                : 'text-slate-900'
            }`}
          >
            {curveSlopeShockBps >= 0 ? '+' : ''}
            {curveSlopeShockBps} bps
          </span>
        </div>
        <input
          id="fx-slope"
          data-testid="slider-fx-slope"
          type="range"
          min={-75}
          max={75}
          step={5}
          value={curveSlopeShockBps}
          onChange={(e) =>
            setFxParam('curveSlopeShockBps', parseInt(e.target.value, 10))
          }
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-400">
          <span>-75 bps Cut Pricing</span>
          <span>0 Market OIS</span>
          <span>+75 bps Hikes</span>
        </div>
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
