/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import manualInputs from '../../scripts/manualMarketInputs.json';
import refreshFxRaw from '../../scripts/refreshFxData.ts?raw';
import refreshHouseViewRaw from '../../scripts/refreshHouseViewData.ts?raw';
import refreshMacroRaw from '../../scripts/refreshMacroData.ts?raw';
import refreshRiskRaw from '../../scripts/refreshRiskData.ts?raw';
import {
  BASELINE_ANCHORS,
  BASELINE_ASSETS,
  DEFAULT_FX,
  DEFAULT_SCENARIO_PROBS,
  RISK_MATRIX_SEEDS,
  SCENARIO_DEFINITIONS,
  formatShortAsOf,
} from '../data/baselineDec2026';
import {
  DEFAULT_OIS_INPUT_VALUES,
  FX_MONTHLY_OIS_HISTORY_2026,
  FX_OIS_CURVE_DEC2026,
} from '../data/fxCurveDec2026';
import { HOUSE_VIEW_INDICATORS } from '../data/houseViewIndicatorsDec2026';
import { REGIME_INDICATORS } from '../data/regimeIndicatorsDec2026';
import {
  GOLD_MONITOR_INDICATOR,
  RORO_INDICATORS,
  STRESS_INDICATORS,
} from '../data/riskGaugeIndicatorsDec2026';
import { computeFxHedgeState } from '../pillars/p4-fx-hedge/model';
import { generateCioBriefMarkdown } from '../shared/BriefModal';
import { deriveCioModels, useCioStore } from '../store/cioStore';

const p1 = (id: string) => {
  const found = REGIME_INDICATORS.find((d) => d.id === id);
  if (!found) throw new Error(`Missing P1 indicator: ${id}`);
  return found;
};

const p2 = (id: string) => {
  const found = [...STRESS_INDICATORS, ...RORO_INDICATORS, GOLD_MONITOR_INDICATOR].find(
    (d) => d.id === id
  );
  if (!found) throw new Error(`Missing P2 indicator: ${id}`);
  return found;
};

const p3 = (id: string) => {
  const found = HOUSE_VIEW_INDICATORS.find((d) => d.id === id);
  if (!found) throw new Error(`Missing P3 indicator: ${id}`);
  return found;
};

const asset = (id: string) => {
  const found = BASELINE_ASSETS.find((a) => a.id === id);
  if (!found) throw new Error(`Missing baseline asset: ${id}`);
  return found;
};

describe('Market Data Cross-File Parity & Integrity Guard (25 Invariants)', () => {
  it('enforces all 25 cross-file, script, and narrative parity invariants across src/data/* and scripts/*', () => {
    // 1. Unified asOf timestamp across all daily market series and zero stale "Dec 5" stamps
    const asOf = BASELINE_ANCHORS.asOf;
    expect(BASELINE_ANCHORS.asOfIso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const dailyP1Ids = ['us-5y5y', 'us-10y-real', 'us-hy-oas', 'broad-usd', 'sg-sora'];
    for (const id of dailyP1Ids) {
      expect(p1(id).asOf).toBe(asOf);
    }
    expect(REGIME_INDICATORS.every((d) => !d.asOf.includes('Dec 5'))).toBe(true);
    expect(STRESS_INDICATORS.every((d) => d.asOf === asOf)).toBe(true);
    expect(RORO_INDICATORS.every((d) => d.asOf === asOf)).toBe(true);
    expect(GOLD_MONITOR_INDICATOR.asOf).toBe(asOf);
    expect(HOUSE_VIEW_INDICATORS.every((d) => !d.asOf.includes('Dec 5'))).toBe(true);
    const dailyP3Ids = [
      'us-spx-200d',
      'asia-apxj-200d',
      'cn-csi-200d',
      'sg-sti-200d',
      'us10y-yield',
      'us10y-real-tips',
      'sg10y-yield',
      'au10y-yield',
      'au10y-real-yield',
      'au10y-3m-chg',
      'ig-yield',
      'ig-oas',
      'hy-yield',
      'hy-oas',
      'pc-loan-200d',
    ];
    for (const id of dailyP3Ids) {
      expect(p3(id).asOf).toBe(asOf);
    }

    // 2. US 10Y Treasury Yield: BASELINE_ANCHORS.us10y === BASELINE_ASSETS['fi-us'].localYield === P3 us10y-yield
    expect(asset('fi-us').localYield).toBe(BASELINE_ANCHORS.us10y);
    expect(p3('us10y-yield').currentValue).toBe(BASELINE_ANCHORS.us10y);

    // 3. SG 10Y SGS Yield: BASELINE_ANCHORS.sg10y === BASELINE_ASSETS['fi-sg'].localYield === P3 sg10y-yield
    expect(asset('fi-sg').localYield).toBe(BASELINE_ANCHORS.sg10y);
    expect(p3('sg10y-yield').currentValue).toBe(BASELINE_ANCHORS.sg10y);

    // 4. AU 10Y ACGB Yield: BASELINE_ANCHORS.au10y === BASELINE_ASSETS['fi-au'].localYield === P3 au10y-yield
    expect(asset('fi-au').localYield).toBe(BASELINE_ANCHORS.au10y);
    expect(p3('au10y-yield').currentValue).toBe(BASELINE_ANCHORS.au10y);

    // 5. US 10Y Real TIPS Yield: BASELINE_ANCHORS.us10yRealTips === P1 us-10y-real === P3 us10y-real-tips
    expect(p1('us-10y-real').currentValue).toBe(BASELINE_ANCHORS.us10yRealTips);
    expect(p3('us10y-real-tips').currentValue).toBe(BASELINE_ANCHORS.us10yRealTips);

    // 6. US HY OAS (3-way sync): BASELINE_ANCHORS.usHyOasBps === P1 us-hy-oas === P2 us-hy-oas === P3 hy-oas
    expect(p1('us-hy-oas').currentValue).toBe(BASELINE_ANCHORS.usHyOasBps);
    expect(p2('us-hy-oas').currentValue).toBe(BASELINE_ANCHORS.usHyOasBps);
    expect(p3('hy-oas').currentValue).toBe(BASELINE_ANCHORS.usHyOasBps);

    // 7. US HY OAS 3M Change: P2 hy-oas-3m === P3 hy-oas-3m
    expect(p2('hy-oas-3m').currentValue).toBe(p3('hy-oas-3m').currentValue);

    // 8. US IG Yield & OAS: BASELINE_ASSETS['cr-ig'].localYield === P3 ig-yield & sub contains P3 ig-oas
    expect(asset('cr-ig').localYield).toBe(p3('ig-yield').currentValue);
    expect(asset('cr-ig').sub).toContain(`${p3('ig-oas').currentValue} bps`);

    // 9. US HY Yield & OAS: BASELINE_ASSETS['cr-hy'].localYield === P3 hy-yield & sub contains P3 hy-oas
    expect(asset('cr-hy').localYield).toBe(p3('hy-yield').currentValue);
    expect(asset('cr-hy').sub).toContain(`${p3('hy-oas').currentValue} bps`);

    // 10. Senior Direct Lending: localYield === 1Y SOFR OIS + floatingSpreadBps/100 && floatingSpreadBps === P3 pc-spread-sofr
    const sofr1y = FX_OIS_CURVE_DEC2026.find((pt) => pt.tenor === '1Y')!.sofrOisPct;
    expect(asset('pc-sdl').floatingSpreadBps).toBe(p3('pc-spread-sofr').currentValue);
    expect(asset('pc-sdl').localYield).toBeCloseTo(
      sofr1y + p3('pc-spread-sofr').currentValue / 100,
      2
    );

    // 11. CBOE VIX: BASELINE_ANCHORS.vix === P2 vix
    expect(p2('vix').currentValue).toBe(BASELINE_ANCHORS.vix);

    // 12. S&P 500 Forward P/E: BASELINE_ANCHORS.sp500FwdPe === P3 us-fwd-pe
    expect(p3('us-fwd-pe').currentValue).toBe(BASELINE_ANCHORS.sp500FwdPe);

    // 13. S&P 500 NTM EPS YoY: P1 sp500-ntm-eps === P3 us-ntm-eps
    expect(p1('sp500-ntm-eps').currentValue).toBe(p3('us-ntm-eps').currentValue);

    // 14. S&P 500 3M EPS Revisions: P1 sp500-eps-rev === P3 us-eps-rev
    expect(p1('sp500-eps-rev').currentValue).toBe(p3('us-eps-rev').currentValue);

    // 15. Asia ex-Japan 3M EPS Revisions: P1 apxj-eps-rev === P3 asia-eps-rev
    expect(p1('apxj-eps-rev').currentValue).toBe(p3('asia-eps-rev').currentValue);

    // 16. Equity 200D SMA Deviations (3 indices): P2 === P3
    expect(p2('spx-200d').currentValue).toBe(p3('us-spx-200d').currentValue);
    expect(p2('apxj-200d').currentValue).toBe(p3('asia-apxj-200d').currentValue);
    expect(p2('sti-200d').currentValue).toBe(p3('sg-sti-200d').currentValue);

    // 17. Macro Policy & Inflation Anchors: US PMI, US Core PCE, SG Core CPI, SORA
    expect(p1('us-pmi').currentValue).toBe(BASELINE_ANCHORS.usPmi);
    expect(p1('us-core-pce').currentValue).toBe(BASELINE_ANCHORS.usCorePce);
    expect(p1('sg-core-cpi').currentValue).toBe(BASELINE_ANCHORS.sgCpi);
    expect(p1('sg-sora').currentValue).toBe(BASELINE_ANCHORS.sora);

    // 18. DEFAULT_FX parity with BASELINE_ANCHORS spot/policy rates
    expect(DEFAULT_FX.sofr).toBe(BASELINE_ANCHORS.sofr);
    expect(DEFAULT_FX.rba).toBe(BASELINE_ANCHORS.rba);
    expect(DEFAULT_FX.sora).toBe(BASELINE_ANCHORS.sora);

    // 19. DEFAULT_OIS_INPUT_VALUES strictly mirrors FX_OIS_CURVE_DEC2026 across all 20 OIS keys
    for (const pt of FX_OIS_CURVE_DEC2026) {
      const t = pt.tenor.toLowerCase() as '1m' | '3m' | '6m' | '1y';
      expect(DEFAULT_OIS_INPUT_VALUES[`sofr-${t}`]).toBe(pt.sofrOisPct);
      expect(DEFAULT_OIS_INPUT_VALUES[`rba-${t}`]).toBe(pt.rbaOisPct);
      expect(DEFAULT_OIS_INPUT_VALUES[`sora-${t}`]).toBe(pt.soraOisPct);
      expect(DEFAULT_OIS_INPUT_VALUES[`usd-basis-${t}`]).toBe(pt.usdSgdBasisBps);
      expect(DEFAULT_OIS_INPUT_VALUES[`aud-basis-${t}`]).toBe(pt.audSgdBasisBps);
    }

    // 20. FX Monthly History Dec 2026 point === live FX_OIS_CURVE_DEC2026 across all 4 tenors
    const decPoint = FX_MONTHLY_OIS_HISTORY_2026[FX_MONTHLY_OIS_HISTORY_2026.length - 1];
    expect(FX_MONTHLY_OIS_HISTORY_2026).toHaveLength(12);
    expect(decPoint.monthIso).toBe(BASELINE_ANCHORS.asOfIso.slice(0, 7));
    expect(decPoint.policyNote).toContain(formatShortAsOf(asOf));
    for (const pt of FX_OIS_CURVE_DEC2026) {
      const q = decPoint.quotes[pt.tenor];
      expect(q.sofrOisPct).toBe(pt.sofrOisPct);
      expect(q.rbaOisPct).toBe(pt.rbaOisPct);
      expect(q.soraOisPct).toBe(pt.soraOisPct);
      expect(q.usdSgdBasisBps).toBe(pt.usdSgdBasisBps);
      expect(q.audSgdBasisBps).toBe(pt.audSgdBasisBps);
    }

    // 21. Gold monitor & Risk Matrix seed consistency with BASELINE_ANCHORS.goldPrice
    const expectedGoldFormatted = Math.round(BASELINE_ANCHORS.goldPrice).toLocaleString('en-US');
    expect(GOLD_MONITOR_INDICATOR.name).toContain(`$${expectedGoldFormatted}`);
    const goldSeed = RISK_MATRIX_SEEDS.find((s) => s.id === 'mx-gold')!;
    expect(goldSeed.sleeve).toContain(`$${expectedGoldFormatted}`);

    // 22. Asset subtitle anchors match BASELINE_ANCHORS spot index levels
    expect(asset('eq-us').sub).toContain(
      BASELINE_ANCHORS.sp500.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
    expect(asset('eq-asia').sub).toContain(
      BASELINE_ANCHORS.msciApxj.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
    expect(asset('eq-sg').sub).toContain(
      BASELINE_ANCHORS.sgSti.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );

    // 23. scripts/manualMarketInputs.json strictly mirrors src/data/*Dec2026.ts
    expect(manualInputs.asOf).toBe(asOf);
    expect(manualInputs.asOfIso).toBe(BASELINE_ANCHORS.asOfIso);
    expect(manualInputs.anchors.rba).toBe(BASELINE_ANCHORS.rba);
    expect(manualInputs.anchors.sneerBandPct).toBe(DEFAULT_FX.sneerBandPct);
    expect(manualInputs.anchors.nyFedRecessionOdds).toBe(
      BASELINE_ANCHORS.nyFedRecessionOdds
    );
    expect(manualInputs.anchors.auGdpYoY).toBe(BASELINE_ANCHORS.auGdpYoY);
    expect(manualInputs.anchors.msciApxj).toBe(BASELINE_ANCHORS.msciApxj);
    for (const [key, val] of Object.entries(manualInputs.p1Macro)) {
      expect(p1(key).currentValue).toBe(val);
    }
    for (const [key, val] of Object.entries(manualInputs.p3HouseView)) {
      expect(p3(key).currentValue).toBe(val);
    }
    for (const [key, val] of Object.entries(manualInputs.p4Ois)) {
      expect(DEFAULT_OIS_INPUT_VALUES[key as keyof typeof DEFAULT_OIS_INPUT_VALUES]).toBe(val);
    }

    // 24. All 4 scripts/refresh*.ts dry-run baselines strictly match committed src/data/*Dec2026.ts
    const extractNumericRecord = (source: string, constName: string): Record<string, number> => {
      const rx = new RegExp(`export const ${constName}[^=]*=\\s*\\{([\\s\\S]*?)\\};`);
      const match = source.match(rx);
      if (!match) throw new Error(`Could not locate ${constName} in refresh script`);
      const out: Record<string, number> = {};
      for (const line of match[1].split('\n')) {
        const pair = line.match(/^\s*['"]?([a-zA-Z0-9_-]+)['"]?\s*:\s*(-?\d+(?:\.\d+)?)\s*,?/);
        if (pair) out[pair[1]] = Number(pair[2]);
      }
      return out;
    };

    const macroDryRun = extractNumericRecord(refreshMacroRaw, 'MACRO_DRY_RUN_BASELINE');
    expect(refreshMacroRaw).toContain(`asOf: '${BASELINE_ANCHORS.asOfIso}'`);
    expect(Object.keys(macroDryRun)).toHaveLength(REGIME_INDICATORS.length);
    for (const ind of REGIME_INDICATORS) {
      expect(macroDryRun[ind.id]).toBe(ind.currentValue);
    }

    const riskDryRun = extractNumericRecord(refreshRiskRaw, 'RISK_DRY_RUN_BASELINE');
    const allP2 = [...STRESS_INDICATORS, ...RORO_INDICATORS, GOLD_MONITOR_INDICATOR];
    expect(refreshRiskRaw).toContain(`asOf: '${BASELINE_ANCHORS.asOfIso}'`);
    expect(Object.keys(riskDryRun)).toHaveLength(allP2.length);
    for (const ind of allP2) {
      expect(riskDryRun[ind.id]).toBe(ind.currentValue);
    }

    const hvDryRun = extractNumericRecord(refreshHouseViewRaw, 'HOUSE_VIEW_DRY_RUN_BASELINE');
    expect(refreshHouseViewRaw).toContain(`asOf: '${BASELINE_ANCHORS.asOfIso}'`);
    expect(Object.keys(hvDryRun)).toHaveLength(HOUSE_VIEW_INDICATORS.length);
    for (const ind of HOUSE_VIEW_INDICATORS) {
      expect(hvDryRun[ind.id]).toBe(ind.currentValue);
    }

    const fxSpotDryRun = extractNumericRecord(refreshFxRaw, 'FX_DRY_RUN_SPOT_BASELINE');
    expect(refreshFxRaw).toContain(asOf);
    expect(fxSpotDryRun.usdSgdSpot).toBe(BASELINE_ANCHORS.usdSgdSpot);
    expect(fxSpotDryRun.audSgdSpot).toBe(BASELINE_ANCHORS.audSgdSpot);
    expect(fxSpotDryRun.sofr).toBe(BASELINE_ANCHORS.sofr);
    expect(fxSpotDryRun.sora).toBe(BASELINE_ANCHORS.sora);

    // 25. Base Case scenario description matches live 1Y USD/SGD CIP hedge cost & US PMI anchor
    const live1yUsdCost = Math.abs(
      computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y').usdSgd.exactReturnPct
    ).toFixed(2);
    const baseScenario = SCENARIO_DEFINITIONS.find((s) => s.id === 'base')!;
    expect(baseScenario.description).toContain(`~${live1yUsdCost}%`);
    expect(baseScenario.description).toContain(BASELINE_ANCHORS.usPmi.toFixed(1));
  });

  it('enforces finite bounds (min <= currentValue <= max) and weight sums across P1, P2, and P3', () => {
    for (const d of REGIME_INDICATORS) {
      expect(d.std10Y).toBeGreaterThan(0);
      expect(d.currentValue).toBeGreaterThanOrEqual(d.min);
      expect(d.currentValue).toBeLessThanOrEqual(d.max);
    }
    for (const d of [...STRESS_INDICATORS, ...RORO_INDICATORS, GOLD_MONITOR_INDICATOR]) {
      expect(d.std10Y).toBeGreaterThan(0);
      expect(d.currentValue).toBeGreaterThanOrEqual(d.min);
      expect(d.currentValue).toBeLessThanOrEqual(d.max);
    }
    for (const d of HOUSE_VIEW_INDICATORS) {
      expect(d.std10Y).toBeGreaterThan(0);
      expect(d.currentValue).toBeGreaterThanOrEqual(d.min);
      expect(d.currentValue).toBeLessThanOrEqual(d.max);
    }

    expect(STRESS_INDICATORS.reduce((s, d) => s + d.weight, 0)).toBeCloseTo(1.0, 6);
    expect(RORO_INDICATORS.reduce((s, d) => s + d.weight, 0)).toBeCloseTo(1.0, 6);
  });

  it('aligns all 10 BASELINE_ASSETS defaultTactical & localYield with live derived models at baseline', () => {
    const derived = deriveCioModels({
      fx: { ...DEFAULT_FX },
      scenarios: { ...DEFAULT_SCENARIO_PROBS },
      assetOverrides: Object.fromEntries(
        BASELINE_ASSETS.map((a) => [
          a.id,
          {
            tacticalOverride: null,
            strategic: a.defaultStrategic,
            driver: a.defaultDriver,
            mom: a.defaultMom,
          },
        ])
      ),
    });

    for (const row of derived.houseViewRows) {
      expect(row.modelStance).toBe(row.asset.defaultTactical);
      if (row.asset.localYield !== null) {
        expect(row.effectiveLocalYield).toBeCloseTo(row.asset.localYield, 2);
      }
    }

    // Active FX state matches exact OIS 1Y curve
    const directFx = computeFxHedgeState(DEFAULT_FX, BASELINE_ANCHORS.sg10y, '1Y');
    expect(derived.fxState.usdSgd.exactReturnPct).toBeCloseTo(
      directFx.usdSgd.exactReturnPct,
      6
    );
    expect(derived.fxState.audSgd.exactReturnPct).toBeCloseTo(
      directFx.audSgd.exactReturnPct,
      6
    );
  });

  it('migrates stale localStorage v2 payloads when baselineAsOfIso changes while preserving user governance history', () => {
    const migrate = useCioStore.persist.getOptions().migrate;
    expect(migrate).toBeDefined();

    const staleV2Payload = {
      // No baselineAsOfIso (legacy v2 from Dec 5, 2026)
      fx: { sofr: 3.93, rba: 4.85, sora: 1.43, basisBps: -25, sneerBandPct: 1.2 },
      regimeIndicatorOverrides: { 'us-pmi': 52.4 },
      riskIndicatorOverrides: { vix: 19.74 },
      houseViewIndicatorOverrides: { 'us-fwd-pe': 17.1 },
      oisCurveOverrides: { 'sofr-1y': 4.51 },
      activeTenor: '3M',
      pcSdlRateMode: 'fixed',
      scenarios: { base: 50, upside: 25, downside: 25 },
      assetOverrides: {
        'eq-us': {
          tacticalOverride: 4,
          strategic: 'Neutral',
          driver: 'Old Dec 5 default driver text',
          mom: 'up',
        },
        'fi-sg': {
          tacticalOverride: null,
          strategic: 'OW',
          driver: 'Old Dec 5 SGS driver',
          mom: 'flat',
        },
      },
      auditLog: [
        {
          id: 'aud_legacy_1',
          timestamp: 'Dec 5, 10:00 am',
          assetId: 'eq-us',
          assetName: 'US Equities',
          priorStance: 2,
          newStance: 4,
          modelBaseline: 2,
          action: 'override',
        },
      ],
      snapshots: [
        {
          id: 'snap_legacy_1',
          timestamp: 'Dec 5, 10:05 am',
          usdHedgeReturnPct: -2.75,
          activeTenor: '1Y',
          regimeLabel: 'Reflation / Late-Cycle',
          crisisScore: 22,
          roroScore: 56,
          fx: { sofr: 3.93, rba: 4.85, sora: 1.43, basisBps: 0, sneerBandPct: 1.2 },
          scenarios: { base: 55, upside: 20, downside: 25 },
          assetOverrides: {},
        },
      ],
    };

    const migrated = migrate!(staleV2Payload, 2) as Record<string, unknown>;

    // Fresh baseline metadata & reset market overrides
    expect(migrated.baselineAsOfIso).toBe(BASELINE_ANCHORS.asOfIso);
    expect(migrated.fx).toEqual(DEFAULT_FX);
    expect(migrated.regimeIndicatorOverrides).toEqual({});
    expect(migrated.riskIndicatorOverrides).toEqual({});
    expect(migrated.houseViewIndicatorOverrides).toEqual({});
    expect(migrated.oisCurveOverrides).toEqual({});

    // User preferences, explicit tactical pin, strategic stance, auditLog & snapshots preserved
    expect(migrated.activeTenor).toBe('3M');
    expect(migrated.pcSdlRateMode).toBe('fixed');
    expect(migrated.scenarios).toEqual({ base: 50, upside: 25, downside: 25 });
    const migratedAssets = migrated.assetOverrides as Record<
      string,
      { tacticalOverride: number | null; strategic: string; driver: string }
    >;
    expect(migratedAssets['eq-us'].tacticalOverride).toBe(4);
    expect(migratedAssets['eq-us'].strategic).toBe('Neutral');
    // Default drivers refreshed to current baseline rather than frozen on Dec 5 copy
    expect(migratedAssets['eq-us'].driver).toBe(asset('eq-us').defaultDriver);
    expect(migratedAssets['fi-sg'].driver).toBe(asset('fi-sg').defaultDriver);
    expect((migrated.auditLog as unknown[]).length).toBe(1);
    expect((migrated.snapshots as unknown[]).length).toBe(1);
  });

  it('produces zero stale Dec 5 references in generated CIO Brief Markdown', () => {
    const derived = deriveCioModels({
      fx: { ...DEFAULT_FX },
      scenarios: { ...DEFAULT_SCENARIO_PROBS },
      assetOverrides: Object.fromEntries(
        BASELINE_ASSETS.map((a) => [
          a.id,
          {
            tacticalOverride: null,
            strategic: a.defaultStrategic,
            driver: a.defaultDriver,
            mom: a.defaultMom,
          },
        ])
      ),
    });
    const md = generateCioBriefMarkdown(derived, DEFAULT_SCENARIO_PROBS, DEFAULT_FX);
    expect(md).toContain(`Date: ${BASELINE_ANCHORS.asOf}`);
    expect(md).toContain(`Snapshot As Of: ${BASELINE_ANCHORS.asOf}`);
    expect(md).not.toContain('Dec 5');
  });
});
