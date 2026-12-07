import { describe, expect, it } from 'vitest';
import {
  BASELINE_ANCHORS,
  BASELINE_ASSETS,
  DEFAULT_FX,
} from '../../data/baselineDec2026';
import {
  buildHedgedYieldRows,
  computeAssetHedgedYield,
  computeExactCipHedgeReturnPct,
  computeFxHedgeState,
  computeLinearHedgeReturnPct,
  computeMasSneerOverlay,
} from './model';

describe('Pillar 4 — Currency & FX Hedge Cost Model (Multi-Tenor Exact CIP)', () => {
  it('computes exact compounding CIP hedge return correctly for flat 1Y and sub-year tenors', () => {
    // 1Y flat: ((1 + 0.0143) / (1 + 0.0393) - 1) * 100 = -2.405465...%
    const usdExact = computeExactCipHedgeReturnPct(1.43, 3.93, 0);
    expect(usdExact).toBeCloseTo(-2.4055, 3);

    // 1Y flat AUD: ((1 + 0.0143) / (1 + 0.0485) - 1) * 100 = -3.261802...%
    const audExact = computeExactCipHedgeReturnPct(1.43, 4.85, 0);
    expect(audExact).toBeCloseTo(-3.2618, 3);

    // Basis adds linearly in bps/10000 -> bps/100 percentage points
    const usdWithBasis = computeExactCipHedgeReturnPct(1.43, 3.93, -25);
    expect(usdWithBasis).toBeCloseTo(usdExact - 0.25, 4);

    // Sub-year compounding (3M, T = 0.25) has smaller compounding relief than 12M
    const usd3mFlat = computeExactCipHedgeReturnPct(1.43, 3.93, 0, 0.25);
    expect(usd3mFlat).toBeLessThan(usdExact);
    expect(usd3mFlat).toBeGreaterThan(-2.5);
  });

  it('builds O/N-anchored Dec 5, 2026 Market OIS 1M/3M/6M/12M curves with forward points & break-even spots', () => {
    const linearUsd = computeLinearHedgeReturnPct(1.43, 3.93, 0);
    expect(linearUsd).toBeCloseTo(-2.5, 4);

    const state = computeFxHedgeState(DEFAULT_FX);
    expect(state.activeTenor).toBe('12M');
    expect(state.usdSgdCurve).toHaveLength(4);
    expect(state.audSgdCurve).toHaveLength(4);

    // 1M spans Dec 10 FOMC (-2 bps SOFR) + Dec 31 year-end USD turn (-10 bps basis) -> non-zero forward points
    const usd1m = state.usdSgdCurve[0];
    expect(usd1m.tenor).toBe('1M');
    expect(usd1m.foreignRatePct).toBeCloseTo(3.91, 4);
    expect(usd1m.soraPct).toBeCloseTo(1.42, 4);
    expect(usd1m.basisBps).toBe(-10);
    expect(usd1m.exactReturnPct).toBeCloseTo(-2.5819, 3);
    expect(usd1m.forwardPointsPips).toBe(-28);
    expect(usd1m.forwardOutright).toBeCloseTo(
      BASELINE_ANCHORS.usdSgdSpot * (1 + usd1m.periodReturnPct / 100),
      6
    );

    // 12M Market OIS baseline: SOFR 3.73%, SORA 1.33%, basis -6 bps -> -2.3737% (-308 pips)
    expect(state.usdSgd.tenor).toBe('12M');
    expect(state.usdSgd.foreignRatePct).toBeCloseTo(3.73, 4);
    expect(state.usdSgd.exactReturnPct).toBeCloseTo(-2.3737, 3);
    expect(state.usdSgd.compoundingDiffBps).toBe(9);
    expect(state.usdSgd.forwardPointsPips).toBe(-308);
    expect(state.usdSgd.breakEvenSpot).toBeCloseTo(1.2649, 4);

    // AUD/SGD 12M Market OIS baseline: RBA 4.75%, SORA 1.33%, basis -6 bps -> -3.3249% (-284 pips)
    expect(state.audSgd.exactReturnPct).toBeCloseTo(-3.3249, 3);
    expect(state.audSgd.compoundingDiffBps).toBe(16);
    expect(state.audSgd.forwardPointsPips).toBe(-284);
    expect(state.audSgd.breakEvenSpot).toBeCloseTo(0.8245, 4);

    // Compounding benefit increases monotonically with tenor length
    expect(state.usdSgdCurve[0].compoundingDiffBps).toBeLessThan(
      state.usdSgdCurve[3].compoundingDiffBps
    );
    expect(state.audSgdCurve[0].compoundingDiffBps).toBeLessThan(
      state.audSgdCurve[3].compoundingDiffBps
    );
  });

  it('computes Roll-vs-Lock-In execution signal and flips under foreign OIS curve slope shocks', () => {
    const baseState = computeFxHedgeState(DEFAULT_FX);
    // Baseline: 12M (-2.37%) saves +12 bps vs 3M (-2.50%) -> Lock 12M Forward
    expect(baseState.usdExecution.recommendation).toBe('Lock 12M Forward');
    expect(baseState.usdExecution.lockIn12mVsRoll3mBps).toBeGreaterThanOrEqual(8);
    expect(baseState.audExecution.recommendation).toBe('Lock 12M Forward');

    // Deeper Fed/RBA cut pricing (-50 bps slope shock) widens 12M lock-in advantage
    const deeperCuts = computeFxHedgeState({
      ...DEFAULT_FX,
      curveSlopeShockBps: -50,
    });
    expect(deeperCuts.usdExecution.lockIn12mVsRoll3mBps).toBeGreaterThan(
      baseState.usdExecution.lockIn12mVsRoll3mBps + 30
    );
    expect(deeperCuts.usdExecution.recommendation).toBe('Lock 12M Forward');

    // Hawkish hike repricing (+50 bps slope shock) pushes 12M drag deeper than 3M -> Roll 3M Forward
    const hawkishSlope = computeFxHedgeState({
      ...DEFAULT_FX,
      curveSlopeShockBps: 50,
    });
    expect(hawkishSlope.usdExecution.lockIn12mVsRoll3mBps).toBeLessThan(-8);
    expect(hawkishSlope.usdExecution.recommendation).toBe('Roll 3M Forward');
    expect(hawkishSlope.audExecution.recommendation).toBe('Roll 3M Forward');
  });

  it('switches activeTenor cleanly across KPI outputs and hedged yield rows', () => {
    const state12m = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '12M');
    const state3m = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '3M');

    expect(state3m.activeTenor).toBe('3M');
    expect(state3m.usdSgd.tenor).toBe('3M');
    expect(state3m.usdSgd.exactReturnPct).toBeCloseTo(-2.4963, 3);
    expect(state3m.usdSgd.forwardPointsPips).toBe(-81);

    // 3M USD drag is ~12 bps worse than 12M -> US IG 3M hedged yield is slightly lower than 12M
    const ig12m = computeAssetHedgedYield(5.92, 'USD', state12m)!;
    const ig3m = computeAssetHedgedYield(5.92, 'USD', state3m)!;
    expect(ig3m.activeTenor).toBe('3M');
    expect(ig3m.hedgedYieldPct).toBeLessThan(ig12m.hedgedYieldPct);
    expect(ig3m.fxBreakEvenDeprecPct).toBeCloseTo(-state3m.usdSgd.exactReturnPct, 4);
  });

  it('applies zero hedge drag for SGD assets and benchmarks pickup vs SG 10Y SGS (2.23%)', () => {
    const state = computeFxHedgeState(DEFAULT_FX);

    const sg = computeAssetHedgedYield(2.23, 'SGD', state)!;
    expect(sg.hedgeReturnPct).toBe(0);
    expect(sg.hedgedYieldPct).toBe(2.23);
    expect(sg.pickupVsSg10yBps).toBe(0);
    expect(sg.fxBreakEvenDeprecPct).toBe(0);

    const au = computeAssetHedgedYield(4.86, 'AUD', state)!;
    expect(au.hedgedYieldPct).toBeCloseTo(4.86 + state.audSgd.exactReturnPct, 3);
    expect(au.beatsSg10y).toBe(false);
    expect(au.pickupVsSg10yBps).toBeLessThan(0);

    const ig = computeAssetHedgedYield(5.92, 'USD', state)!;
    expect(ig.beatsSg10y).toBe(true);
    expect(ig.pickupVsSg10yBps).toBeGreaterThan(120);

    const rows = buildHedgedYieldRows(BASELINE_ASSETS, state);
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.activeTenor === '12M')).toBe(true);
  });

  it('computes MAS S$NEER dynamic equity hedge ratio within 0-50% while locking FI/PC at 90-100%', () => {
    const upper = computeMasSneerOverlay(2.0);
    expect(upper.equityHedgeRatioPct).toBe(0);
    expect(upper.fiPrivateCreditGuidance).toBe('90–100% Hedged');

    const mid = computeMasSneerOverlay(0.0);
    expect(mid.equityHedgeRatioPct).toBe(25);

    const lower = computeMasSneerOverlay(-2.0);
    expect(lower.equityHedgeRatioPct).toBe(50);

    const baseline = computeMasSneerOverlay(1.1);
    expect(baseline.bandLabel).toBe('Upper Half (+1.1%)');
    expect(baseline.equityHedgeRatioPct).toBeGreaterThanOrEqual(0);
    expect(baseline.equityHedgeRatioPct).toBeLessThanOrEqual(50);
  });
});
