import { describe, expect, it } from 'vitest';
import { BASELINE_ASSETS, DEFAULT_FX } from '../../data/baselineDec2026';
import {
  buildHedgedYieldRows,
  computeAssetHedgedYield,
  computeExactCipHedgeReturnPct,
  computeFxHedgeState,
  computeLinearHedgeReturnPct,
  computeMasSneerOverlay,
} from './model';

describe('Pillar 4 — Currency & FX Hedge Cost Model (Exact CIP)', () => {
  it('computes exact compounding CIP hedge return correctly for USD->SGD and AUD->SGD', () => {
    // ((1 + 0.0143) / (1 + 0.0393) - 1) * 100 = -2.405465...%
    const usdExact = computeExactCipHedgeReturnPct(1.43, 3.93, 0);
    expect(usdExact).toBeCloseTo(-2.4055, 3);

    // ((1 + 0.0143) / (1 + 0.0485) - 1) * 100 = -3.261802...%
    const audExact = computeExactCipHedgeReturnPct(1.43, 4.85, 0);
    expect(audExact).toBeCloseTo(-3.2618, 3);

    // Basis adds linearly in bps/10000 -> bps/100 percentage points
    const usdWithBasis = computeExactCipHedgeReturnPct(1.43, 3.93, -25);
    expect(usdWithBasis).toBeCloseTo(usdExact - 0.25, 4);
  });

  it('tracks compounding difference vs. linear spread approximation', () => {
    const linearUsd = computeLinearHedgeReturnPct(1.43, 3.93, 0);
    expect(linearUsd).toBeCloseTo(-2.5, 4);

    const state = computeFxHedgeState(DEFAULT_FX);
    // Exact (-2.41%) is ~9 bps less drag than linear (-2.50%) due to 1/(1+r_foreign) discounting
    expect(state.usdSgd.compoundingDiffBps).toBe(9);
    expect(state.audSgd.compoundingDiffBps).toBe(16);
  });

  it('applies zero hedge drag for SGD assets and benchmarks pickup vs SG 10Y SGS (2.23%)', () => {
    const state = computeFxHedgeState(DEFAULT_FX);

    const sg = computeAssetHedgedYield(2.23, 'SGD', state)!;
    expect(sg.hedgeReturnPct).toBe(0);
    expect(sg.hedgedYieldPct).toBe(2.23);
    expect(sg.pickupVsSg10yBps).toBe(0);

    const au = computeAssetHedgedYield(4.86, 'AUD', state)!;
    expect(au.hedgedYieldPct).toBeCloseTo(4.86 - 3.2618, 3);
    expect(au.beatsSg10y).toBe(false);
    expect(au.pickupVsSg10yBps).toBeLessThan(0);

    const ig = computeAssetHedgedYield(5.92, 'USD', state)!;
    expect(ig.beatsSg10y).toBe(true);
    expect(ig.pickupVsSg10yBps).toBeGreaterThan(120);

    const rows = buildHedgedYieldRows(BASELINE_ASSETS, state);
    expect(rows).toHaveLength(6);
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
