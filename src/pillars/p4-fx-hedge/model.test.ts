import { describe, expect, it } from 'vitest';
import {
  BASELINE_ANCHORS,
  BASELINE_ASSETS,
  DEFAULT_FX,
} from '../../data/baselineDec2026';
import { normalizeFxTenor } from '../../data/fxCurveDec2026';
import {
  buildHedgedYieldRows,
  computeAssetHedgedYield,
  computeExactCipHedgeReturnPct,
  computeFxHedgeState,
  computeLinearHedgeReturnPct,
  computeMasSneerOverlay,
  parseImportedOisPayload,
} from './model';

describe('Pillar 4 — Direct (1M, 3M, 6M, 1Y) OIS CIP & 12-Month Trend Model', () => {
  it('computes exact compounding CIP hedge return correctly for 1Y and sub-year tenors', () => {
    // 1Y flat: ((1 + 0.0143) / (1 + 0.0393) - 1) * 100 = -2.405465...%
    const usdExact = computeExactCipHedgeReturnPct(1.43, 3.93, 0);
    expect(usdExact).toBeCloseTo(-2.4055, 3);

    // 1Y flat AUD: ((1 + 0.0143) / (1 + 0.0485) - 1) * 100 = -3.261802...%
    const audExact = computeExactCipHedgeReturnPct(1.43, 4.85, 0);
    expect(audExact).toBeCloseTo(-3.2618, 3);

    // Basis adds linearly in bps/10000 -> bps/100 percentage points
    const usdWithBasis = computeExactCipHedgeReturnPct(1.43, 3.93, -25);
    expect(usdWithBasis).toBeCloseTo(usdExact - 0.25, 4);

    // Sub-year compounding (3M, T = 0.25) has smaller compounding relief than 1Y
    const usd3mFlat = computeExactCipHedgeReturnPct(1.43, 3.93, 0, 0.25);
    expect(usd3mFlat).toBeLessThan(usdExact);
    expect(usd3mFlat).toBeGreaterThan(-2.5);
  });

  it('computes each tenor (1M, 3M, 6M, 1Y) directly from explicit OIS rates without O/N bootstrapping', () => {
    const linearUsd = computeLinearHedgeReturnPct(1.43, 3.93, 0);
    expect(linearUsd).toBeCloseTo(-2.5, 4);

    const base = computeFxHedgeState(DEFAULT_FX);
    expect(base.activeTenor).toBe('1Y');
    expect(base.usdSgdCurve.map((p) => p.tenor)).toEqual(['1M', '3M', '6M', '1Y']);
    expect(base.audSgdCurve.map((p) => p.tenor)).toEqual(['1M', '3M', '6M', '1Y']);

    // 1M explicit OIS quotes (SOFR 3.91%, SORA 1.42%, basis -10 bps) -> -2.5819% (-28 pips)
    const usd1m = base.usdSgdCurve[0];
    expect(usd1m.foreignRatePct).toBeCloseTo(3.91, 4);
    expect(usd1m.soraPct).toBeCloseTo(1.42, 4);
    expect(usd1m.basisBps).toBe(-10);
    expect(usd1m.exactReturnPct).toBeCloseTo(-2.5819, 3);
    expect(usd1m.forwardPointsPips).toBe(-28);

    // 1Y explicit OIS quotes (SOFR 3.73%, SORA 1.33%, basis -6 bps) -> -2.3737% (-308 pips)
    expect(base.usdSgd.tenor).toBe('1Y');
    expect(base.usdSgd.foreignRatePct).toBeCloseTo(3.73, 4);
    expect(base.usdSgd.exactReturnPct).toBeCloseTo(-2.3737, 3);
    expect(base.usdSgd.compoundingDiffBps).toBe(9);
    expect(base.usdSgd.forwardPointsPips).toBe(-308);
    expect(base.usdSgd.breakEvenSpot).toBeCloseTo(1.2649, 4);

    // AUD/SGD 1Y explicit OIS quotes (RBA 4.75%, SORA 1.33%, basis -6 bps) -> -3.3249% (-284 pips)
    expect(base.audSgd.exactReturnPct).toBeCloseTo(-3.3249, 3);
    expect(base.audSgd.compoundingDiffBps).toBe(16);
    expect(base.audSgd.forwardPointsPips).toBe(-284);

    // Direct per-tenor isolation: overriding ONLY sofr-1y alters 1Y while leaving 1M, 3M, 6M untouched
    const edited1y = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y', {
      'sofr-1y': 4.35,
    });
    expect(edited1y.oisOverrideCount).toBe(1);
    expect(edited1y.usdSgdCurve[0].exactReturnPct).toBeCloseTo(base.usdSgdCurve[0].exactReturnPct, 6);
    expect(edited1y.usdSgdCurve[1].exactReturnPct).toBeCloseTo(base.usdSgdCurve[1].exactReturnPct, 6);
    expect(edited1y.usdSgdCurve[2].exactReturnPct).toBeCloseTo(base.usdSgdCurve[2].exactReturnPct, 6);
    expect(edited1y.usdSgdCurve[3].foreignRatePct).toBeCloseTo(4.35, 4);
    expect(edited1y.usdSgdCurve[3].foreignOverridden).toBe(true);
    expect(edited1y.usdSgdCurve[3].exactReturnPct).toBeLessThan(base.usdSgdCurve[3].exactReturnPct - 0.5);
  });

  it('applies uniform parallel shifts across all 4 tenors and flips 1Y vs 3M execution signal on curve shape changes', () => {
    const base = computeFxHedgeState(DEFAULT_FX);
    expect(base.usdExecution.recommendation).toBe('Lock 1Y Forward');
    expect(base.usdExecution.lockIn1yVsRoll3mBps).toBeGreaterThanOrEqual(8);
    expect(base.audExecution.recommendation).toBe('Lock 1Y Forward');

    // Parallel shift (+50 bps SOFR across all 4 tenors)
    const parallelUp = computeFxHedgeState({
      ...DEFAULT_FX,
      sofr: DEFAULT_FX.sofr + 0.5,
    });
    expect(parallelUp.parallelShiftsBps.sofrBps).toBe(50);
    for (let i = 0; i < 4; i++) {
      expect(parallelUp.usdSgdCurve[i].foreignRatePct).toBeCloseTo(
        base.usdSgdCurve[i].foreignRatePct + 0.5,
        4
      );
    }

    // Raising 1Y SOFR OIS directly above 3M OIS flips execution to Roll 3M Forward
    const steeper1y = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y', {
      'sofr-1y': 4.3,
      'rba-1y': 5.25,
    });
    expect(steeper1y.usdExecution.recommendation).toBe('Roll 3M Forward');
    expect(steeper1y.usdExecution.lockIn1yVsRoll3mBps).toBeLessThan(-8);
    expect(steeper1y.audExecution.recommendation).toBe('Roll 3M Forward');
  });

  it('computes 12-month monthly hedge cost trends (Jan–Dec 2026) across all 4 tenors with live Dec sync', () => {
    const base = computeFxHedgeState(DEFAULT_FX);
    expect(base.usdMonthlyTrend.points).toHaveLength(12);
    expect(base.audMonthlyTrend.points).toHaveLength(12);
    expect(base.usdMonthlyTrend.points[0].label).toBe('Jan 26');
    expect(base.usdMonthlyTrend.points[11].label).toBe('Dec 26');
    expect(base.usdMonthlyTrend.points[11].isLiveCurrentMonth).toBe(true);

    // Dec 26 live point matches live curve exactly across all 4 tenors
    for (const pt of base.usdSgdCurve) {
      expect(
        base.usdMonthlyTrend.points[11].ratesByTenor[pt.tenor].exactReturnPct
      ).toBeCloseTo(pt.exactReturnPct, 6);
    }

    // Stats verify min <= avg <= max and accurate MoM bps vs Nov 26
    const usd1yStats = base.usdMonthlyTrend.statsByTenor['1Y'];
    expect(usd1yStats.min12mPct).toBeLessThanOrEqual(usd1yStats.avg12mPct);
    expect(usd1yStats.avg12mPct).toBeLessThanOrEqual(usd1yStats.max12mPct);
    expect(usd1yStats.latestPct).toBeCloseTo(base.usdSgd.exactReturnPct, 6);
    expect(usd1yStats.momChangeBps).toBe(
      Math.round((usd1yStats.latestPct - usd1yStats.priorMonthPct) * 100)
    );

    // Live What-If on sofr-1y updates ONLY Dec 26's 1Y point on the trend chart
    const shocked = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y', {
      'sofr-1y': 4.5,
    });
    expect(shocked.usdMonthlyTrend.points[10].ratesByTenor['1Y'].exactReturnPct).toBeCloseTo(
      base.usdMonthlyTrend.points[10].ratesByTenor['1Y'].exactReturnPct,
      6
    );
    expect(shocked.usdMonthlyTrend.points[11].ratesByTenor['1Y'].exactReturnPct).toBeCloseTo(
      shocked.usdSgd.exactReturnPct,
      6
    );
    expect(shocked.usdMonthlyTrend.points[11].ratesByTenor['3M'].exactReturnPct).toBeCloseTo(
      base.usdMonthlyTrend.points[11].ratesByTenor['3M'].exactReturnPct,
      6
    );
  });

  it('switches activeTenor cleanly, migrates legacy 12M -> 1Y, and benchmarks pickup vs SG 10Y SGS', () => {
    expect(normalizeFxTenor('12M')).toBe('1Y');
    expect(normalizeFxTenor('3M')).toBe('3M');

    const state1y = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y');
    const state3m = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '3M');

    expect(state3m.activeTenor).toBe('3M');
    expect(state3m.usdSgd.exactReturnPct).toBeCloseTo(-2.4963, 3);
    expect(state3m.usdSgd.forwardPointsPips).toBe(-81);

    const sg = computeAssetHedgedYield(2.23, 'SGD', state1y)!;
    expect(sg.hedgeReturnPct).toBe(0);
    expect(sg.hedgedYieldPct).toBe(2.23);
    expect(sg.pickupVsSg10yBps).toBe(0);

    const au = computeAssetHedgedYield(4.86, 'AUD', state1y)!;
    expect(au.beatsSg10y).toBe(false);
    expect(au.pickupVsSg10yBps).toBeLessThan(0);

    const ig1y = computeAssetHedgedYield(5.92, 'USD', state1y)!;
    const ig3m = computeAssetHedgedYield(5.92, 'USD', state3m)!;
    expect(ig3m.activeTenor).toBe('3M');
    expect(ig3m.hedgedYieldPct).toBeLessThan(ig1y.hedgedYieldPct);

    const rows = buildHedgedYieldRows(BASELINE_ASSETS, state1y);
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.activeTenor === '1Y')).toBe(true);
  });

  it('parses JSON and CSV OIS curve snapshots with bounds clamping and validation', () => {
    const jsonRes = parseImportedOisPayload(
      JSON.stringify({ 'sofr-1y': 3.45, 'sora-1y': 1.25, 'usd-basis-1m': -200 })
    );
    expect(jsonRes.error).toBeNull();
    expect(jsonRes.values['sofr-1y']).toBe(3.45);
    expect(jsonRes.values['sora-1y']).toBe(1.25);
    expect(jsonRes.values['usd-basis-1m']).toBe(-150); // clamped to min

    const csvRes = parseImportedOisPayload('rba-3m,4.60\naud-basis-1y,-12');
    expect(csvRes.error).toBeNull();
    expect(csvRes.values['rba-3m']).toBe(4.6);
    expect(csvRes.values['aud-basis-1y']).toBe(-12);

    const badRes = parseImportedOisPayload('{"unknown-key": 123}');
    expect(badRes.error).not.toBeNull();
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
  });
});
