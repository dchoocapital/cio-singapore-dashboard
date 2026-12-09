import { describe, expect, it } from 'vitest';
import {
  BASELINE_ANCHORS,
  BASELINE_ASSETS,
  DEFAULT_FX,
} from '../../data/baselineDec2026';
import { normalizeFxTenor } from '../../data/fxCurveDec2026';
import {
  buildHedgedYieldRows,
  buildQuickCurveShockOverrides,
  computeAssetHedgedYield,
  computeExactCipHedgeReturnPct,
  computeFxHedgeState,
  computeLinearHedgeReturnPct,
  parseImportedOisPayload,
  ROLL_3M_FRICTION_BPS,
} from './model';

describe('Pillar 4 — Direct (1M, 3M, 6M, 1Y) Exact OIS CIP & 12-Month Trend Model', () => {
  it('computes exact compounding CIP hedge return with basis inside the SGD numerator', () => {
    // 1Y flat zero basis: ((1 + 0.0143) / (1 + 0.0393) - 1) * 100 = -2.405465...%
    const usdExact = computeExactCipHedgeReturnPct(1.43, 3.93, 0);
    expect(usdExact).toBeCloseTo(-2.4055, 3);

    // 1Y flat AUD: ((1 + 0.0143) / (1 + 0.0485) - 1) * 100 = -3.261802...%
    const audExact = computeExactCipHedgeReturnPct(1.43, 4.85, 0);
    expect(audExact).toBeCloseTo(-3.2618, 3);

    // Basis sits inside domestic numerator: ((1 + 0.0143 - 0.0025) / (1 + 0.0393) - 1) * 100
    const expectedWithBasis = ((1 + 0.0143 - 0.0025) / (1 + 0.0393) - 1) * 100;
    const usdWithBasis = computeExactCipHedgeReturnPct(1.43, 3.93, -25);
    expect(usdWithBasis).toBeCloseTo(expectedWithBasis, 6);

    // Sub-year compounding (3M, T = 0.25) has smaller compounding relief than 1Y
    const usd3mFlat = computeExactCipHedgeReturnPct(1.43, 3.93, 0, 0.25);
    expect(usd3mFlat).toBeLessThan(usdExact);
    expect(usd3mFlat).toBeGreaterThan(-2.5);
  });

  it('computes each tenor (1M, 3M, 6M, 1Y) directly from live Dec 2026 OIS quotes and isolates single-tenor edits', () => {
    const linearUsd = computeLinearHedgeReturnPct(1.43, 3.93, 0);
    expect(linearUsd).toBeCloseTo(-2.5, 4);

    const base = computeFxHedgeState(DEFAULT_FX);
    expect(base.activeTenor).toBe('1Y');
    expect(base.usdSgdCurve.map((p) => p.tenor)).toEqual(['1M', '3M', '6M', '1Y']);
    expect(base.audSgdCurve.map((p) => p.tenor)).toEqual(['1M', '3M', '6M', '1Y']);

    // 1M live Dec 2026 OIS (SOFR 4.19%, SORA 1.62%, basis -14 bps) -> -2.7006% (-29 pips)
    const usd1m = base.usdSgdCurve[0];
    expect(usd1m.foreignRatePct).toBeCloseTo(4.19, 4);
    expect(usd1m.soraPct).toBeCloseTo(1.62, 4);
    expect(usd1m.basisBps).toBe(-14);
    expect(usd1m.exactReturnPct).toBeCloseTo(-2.7006, 3);
    expect(usd1m.forwardPointsPips).toBe(-29);

    // 1Y live Dec 2026 OIS (SOFR 4.51%, SORA 1.77%, basis -13 bps) -> -2.7461% (-356 pips matching FXEmpire)
    expect(base.usdSgd.tenor).toBe('1Y');
    expect(base.usdSgd.foreignRatePct).toBeCloseTo(4.51, 4);
    expect(base.usdSgd.soraPct).toBeCloseTo(1.77, 4);
    expect(base.usdSgd.exactReturnPct).toBeCloseTo(-2.7461, 3);
    expect(base.usdSgd.compoundingDiffBps).toBe(12);
    expect(base.usdSgd.forwardPointsPips).toBe(-356);
    expect(base.usdSgd.breakEvenSpot).toBeCloseTo(1.2601, 4);

    // AUD/SGD 1Y live Dec 2026 OIS (AONIA 4.83%, SORA 1.77%, basis -6 bps) -> -2.9762% (-254 pips)
    expect(base.audSgd.exactReturnPct).toBeCloseTo(-2.9762, 3);
    expect(base.audSgd.compoundingDiffBps).toBe(14);
    expect(base.audSgd.forwardPointsPips).toBe(-254);

    // Direct per-tenor isolation: overriding ONLY sofr-1y alters 1Y while leaving 1M, 3M, 6M untouched
    const edited1y = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y', {
      'sofr-1y': 5.1,
    });
    expect(edited1y.oisOverrideCount).toBe(1);
    expect(edited1y.usdSgdCurve[0].exactReturnPct).toBeCloseTo(base.usdSgdCurve[0].exactReturnPct, 6);
    expect(edited1y.usdSgdCurve[1].exactReturnPct).toBeCloseTo(base.usdSgdCurve[1].exactReturnPct, 6);
    expect(edited1y.usdSgdCurve[2].exactReturnPct).toBeCloseTo(base.usdSgdCurve[2].exactReturnPct, 6);
    expect(edited1y.usdSgdCurve[3].foreignRatePct).toBeCloseTo(5.1, 4);
    expect(edited1y.usdSgdCurve[3].foreignOverridden).toBe(true);
    expect(edited1y.usdSgdCurve[3].exactReturnPct).toBeLessThan(base.usdSgdCurve[3].exactReturnPct - 0.5);
  });

  it('uses exact multiplicative principal+coupon hedged yield (1+y)(1+h)-1 and fixes additive overstatement', () => {
    const state = computeFxHedgeState(DEFAULT_FX);
    const hUsd = state.usdSgd.exactReturnPct;
    const hAud = state.audSgd.exactReturnPct;

    // SGD base benchmark has zero FX drag
    const sg = computeAssetHedgedYield(2.23, 'SGD', state)!;
    expect(sg.hedgeReturnPct).toBe(0);
    expect(sg.hedgedYieldPct).toBe(2.23);
    expect(sg.pickupVsSg10yBps).toBe(0);

    // US IG Credit (5.92%): multiplicative is ~16 bps lower than naive additive at -2.75% hedge cost
    const ig = computeAssetHedgedYield(5.92, 'USD', state)!;
    const expectedIg = ((1 + 0.0592) * (1 + hUsd / 100) - 1) * 100;
    const additiveIg = 5.92 + hUsd;
    expect(ig.hedgedYieldPct).toBeCloseTo(expectedIg, 5);
    expect(additiveIg - ig.hedgedYieldPct).toBeCloseTo(0.16, 2);
    expect(ig.beatsSg10y).toBe(true);
    expect(ig.pickupVsSg10yBps).toBeGreaterThan(70);

    // Senior Direct Lending (8.93%): multiplicative is ~25 bps lower than naive additive at -2.75% hedge cost
    const sdl = computeAssetHedgedYield(8.93, 'USD', state)!;
    const expectedSdl = ((1 + 0.0893) * (1 + hUsd / 100) - 1) * 100;
    const additiveSdl = 8.93 + hUsd;
    expect(sdl.hedgedYieldPct).toBeCloseTo(expectedSdl, 5);
    expect(additiveSdl - sdl.hedgedYieldPct).toBeCloseTo(0.25, 2);

    // AU 10Y ACGB (4.86%): exact multiplicative (~1.74%) remains well below SG 10Y SGS (2.23%)
    const au = computeAssetHedgedYield(4.86, 'AUD', state)!;
    const expectedAu = ((1 + 0.0486) * (1 + hAud / 100) - 1) * 100;
    expect(au.hedgedYieldPct).toBeCloseTo(expectedAu, 5);
    expect(au.beatsSg10y).toBe(false);
    expect(au.pickupVsSg10yBps).toBeLessThan(-40);
  });

  it('wires 4B 1M OIS edits into spotSofrPct/spotSoraPct (floating PC) and active basis widening into activeUsdBasisDeltaBps', () => {
    const base = computeFxHedgeState(DEFAULT_FX);
    expect(base.spotSofrPct).toBeCloseTo(3.93, 4);
    expect(base.spotSoraPct).toBeCloseTo(1.43, 4);
    expect(base.activeUsdBasisDeltaBps).toBe(0);

    // Editing 4B 1M SOFR (-50 bps vs 4.19) & SORA (-28 bps vs 1.62) updates spotSofrPct/spotSoraPct & floating pc-sdl
    const shifted1m = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y', {
      'sofr-1m': 3.69, // -50 bps vs 4.19 baseline
      'sora-1m': 1.34, // -28 bps vs 1.62 baseline
      'usd-basis-1y': -73, // -60 bps wider than -13 baseline
    });
    expect(shifted1m.spotSofrPct).toBeCloseTo(3.43, 4);
    expect(shifted1m.spotSoraPct).toBeCloseTo(1.15, 4);
    expect(shifted1m.activeUsdBasisDeltaBps).toBe(-60);

    const rows = buildHedgedYieldRows(BASELINE_ASSETS, shifted1m);
    const sdlRow = rows.find((r) => r.assetId === 'pc-sdl')!;
    expect(sdlRow.localYieldPct).toBeCloseTo(8.43, 2); // 3.43% spot SOFR + 500 bps spread

    // Quick curve shock builders produce exact expected per-tenor overrides off live Dec 2026 curve
    const fedCut = buildQuickCurveShockOverrides('fed-cut-50');
    expect(fedCut['sofr-1m']).toBeCloseTo(3.69, 2);
    expect(fedCut['sofr-1y']).toBeCloseTo(4.01, 2);
    expect(fedCut['sora-1m']).toBeCloseTo(1.34, 2);
    expect(fedCut['sora-1y']).toBeCloseTo(1.49, 2);

    const squeeze = buildQuickCurveShockOverrides('usd-squeeze-60');
    expect(squeeze['usd-basis-1m']).toBe(-74);
    expect(squeeze['usd-basis-1y']).toBe(-73);
  });

  it('includes 3 bps 3M roll bid-ask friction in 1Y vs 3M execution signal and flips across curve shapes', () => {
    const base = computeFxHedgeState(DEFAULT_FX);
    // Live upward-sloping Dec 2026 USD OIS (3M 4.28% -> 1Y 4.51%): raw -10 bps + 3 bps friction = -7 bps (Tenor Neutral)
    expect(base.usdExecution.recommendation).toBe('Tenor Neutral');
    expect(base.usdExecution.lockIn1yVsRoll3mBps).toBe(
      base.usdExecution.rawCurveDiffBps + ROLL_3M_FRICTION_BPS
    );
    expect(base.usdExecution.rationale).toContain('3 bps 3M roll friction');
    // Live AUD OIS humps at 3M (4.88% -> 4.83% 1Y) while SORA rises -> Lock 1Y Forward (+26 bps net)
    expect(base.audExecution.recommendation).toBe('Lock 1Y Forward');

    // Raising 1Y SOFR & AONIA OIS steeply above 3M flips both pairs to Roll 3M Forward
    const steeper1y = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y', {
      'sofr-1y': 4.85,
      'rba-1y': 5.35,
    });
    expect(steeper1y.usdExecution.recommendation).toBe('Roll 3M Forward');
    expect(steeper1y.usdExecution.lockIn1yVsRoll3mBps).toBeLessThan(-8);
    expect(steeper1y.audExecution.recommendation).toBe('Roll 3M Forward');

    // Lowering 1Y SOFR OIS below 3M flips USD/SGD to Lock 1Y Forward
    const inverted1y = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y', {
      'sofr-1y': 4.1,
    });
    expect(inverted1y.usdExecution.recommendation).toBe('Lock 1Y Forward');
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
      'sofr-1y': 5.1,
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

  it('switches activeTenor cleanly, migrates legacy 12M -> 1Y, and parses JSON/CSV OIS imports', () => {
    expect(normalizeFxTenor('12M')).toBe('1Y');
    expect(normalizeFxTenor('3M')).toBe('3M');

    const state1y = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y');
    const state3m = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '3M');

    expect(state3m.activeTenor).toBe('3M');
    expect(state3m.usdSgd.exactReturnPct).toBeCloseTo(-2.6417, 3);
    expect(state3m.usdSgd.forwardPointsPips).toBe(-86);

    // On upward-sloping live SOFR OIS, 3M drag (-2.64%) is lighter than 1Y (-2.75%), so 3M IG hedged yield > 1Y
    const ig1y = computeAssetHedgedYield(5.92, 'USD', state1y)!;
    const ig3m = computeAssetHedgedYield(5.92, 'USD', state3m)!;
    expect(ig3m.activeTenor).toBe('3M');
    expect(ig3m.hedgedYieldPct).toBeGreaterThan(ig1y.hedgedYieldPct);

    const rows = buildHedgedYieldRows(BASELINE_ASSETS, state1y);
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.activeTenor === '1Y')).toBe(true);

    const jsonRes = parseImportedOisPayload(
      JSON.stringify({ 'sofr-1y': 3.7, 'sora-1y': 1.55, 'usd-basis-1m': -200 })
    );
    expect(jsonRes.error).toBeNull();
    expect(jsonRes.values['sofr-1y']).toBe(3.7);
    expect(jsonRes.values['sora-1y']).toBe(1.55);
    expect(jsonRes.values['usd-basis-1m']).toBe(-150);

    const csvRes = parseImportedOisPayload('rba-3m,4.60\naud-basis-1y,-12');
    expect(csvRes.error).toBeNull();
    expect(csvRes.values['rba-3m']).toBe(4.6);
    expect(csvRes.values['aud-basis-1y']).toBe(-12);

    const badRes = parseImportedOisPayload('{"unknown-key": 123}');
    expect(badRes.error).not.toBeNull();
  });
});
