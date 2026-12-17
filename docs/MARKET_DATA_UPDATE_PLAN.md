# Market Data Update Plan & Repeatable Refresh Runbook

> **Dashboard:** Singapore Multi-Asset CIO House View Dashboard (`cio-singapore-dashboard`)  
> **Current Verified Baseline:** **Dec 16, 2026** (`2026-12-16`)  
> **Parity Enforcement:** 25 Automated Cross-File & Script Invariants (`src/tests/marketDataParity.test.ts`)

This document is the authoritative, repeatable runbook for refreshing all **~85 market data points** across the 5 dashboard pillars, ingestion scripts, domain documentation, and test suites—with zero shadow hardcodes and zero cross-file drift.

---

## 1. Architecture & Data Flow

```mermaid
flowchart LR
    API["Public Market APIs<br/>(FRED / Yahoo Finance / MAS / SingStat)"] --> Orchestrator["scripts/refreshAllMarketData.ts<br/>(npm run refresh:all)"]
    Manual["scripts/manualMarketInputs.json<br/>(PMIs / IBES / OIS / Private Credit)"] --> Orchestrator
    Orchestrator --> Data["5 Committed Data Modules<br/>(src/data/*Dec2026.ts)"]
    Data --> Models["5 Pure TypeScript Pillar Models<br/>+ Zustand Persist v3 Migration"]
    Data --> Guard["src/tests/marketDataParity.test.ts<br/>(25 Parity Invariants)"]
    Orchestrator --> Guard
    Manual --> Guard
```

### Files Updated on Every Market Data Refresh

| Layer | File | Role |
| :--- | :--- | :--- |
| **Manual Overlay** | [`scripts/manualMarketInputs.json`](../scripts/manualMarketInputs.json) | Surveys, consensus EPS/P/E, Private Credit, and interdealer 1M–1Y OIS/CCS basis |
| **Refresh Scripts** | [`scripts/refreshMacroData.ts`](../scripts/refreshMacroData.ts), [`refreshRiskData.ts`](../scripts/refreshRiskData.ts), [`refreshHouseViewData.ts`](../scripts/refreshHouseViewData.ts), [`refreshFxData.ts`](../scripts/refreshFxData.ts), [`refreshAllMarketData.ts`](../scripts/refreshAllMarketData.ts) | Automated live ingestion + verified `--dry-run` baseline templates |
| **Core Anchors & Assets** | [`src/data/baselineDec2026.ts`](../src/data/baselineDec2026.ts) | 25 `MarketAnchors`, `DEFAULT_FX`, `SCENARIO_DEFINITIONS`, `RISK_MATRIX_SEEDS`, 10 `BASELINE_ASSETS` |
| **Pillar 1 Macro** | [`src/data/regimeIndicatorsDec2026.ts`](../src/data/regimeIndicatorsDec2026.ts) | 16 Macro, Inflation (Level + Impulse), Earnings, and Liquidity indicators |
| **Pillar 2 Risk** | [`src/data/riskGaugeIndicatorsDec2026.ts`](../src/data/riskGaugeIndicatorsDec2026.ts) | 6 Systemic Stress (2A) + 8 ex-Gold RORO (2B) + 1 Gold Decoupling Monitor |
| **Pillar 3 House View** | [`src/data/houseViewIndicatorsDec2026.ts`](../src/data/houseViewIndicatorsDec2026.ts) | 32 editable asset-level indicators (+ 4 live-derived companions) |
| **Pillar 4 FX Curve** | [`src/data/fxCurveDec2026.ts`](../src/data/fxCurveDec2026.ts) | 20 live OIS/basis quotes (1M/3M/6M/1Y) + trailing 12M history endpoint |
| **Standards Doc** | [`.agents/skills/cio-singapore-standards/SKILL.md`](../.agents/skills/cio-singapore-standards/SKILL.md) | §1 SG 10Y benchmark & §4 baseline market data parity summary |
| **Tests** | [`src/tests/marketDataParity.test.ts`](../src/tests/marketDataParity.test.ts) + `src/pillars/*/model.test.ts` + `src/store/cioStore.test.ts` | 25 parity invariants + baseline-coupled assertions (historical acid tests stay untouched) |

> **Important:** Filename suffixes (`*Dec2026.ts`) are intentionally preserved to avoid import churn across the app. Only the data values, `asOf` / `asOfIso` stamps, and test expectations change. When `BASELINE_ANCHORS.asOfIso` advances, Zustand persist (`version: 3` in [`src/store/cioStore.ts`](../src/store/cioStore.ts)) automatically resets stale client-side `fx`, indicator overrides, `oisCurveOverrides`, and unmodified default drivers while preserving user `snapshots`, `auditLog`, explicit `tacticalOverride` pins, and `strategic` stances.

---

## 2. Repeatable Refresh Procedure

### Track A — Automated Refresh (Recommended, requires free `FRED_API_KEY`)

1. **Update institutional consensus & OIS overlay** in [`scripts/manualMarketInputs.json`](../scripts/manualMarketInputs.json):
   - Update `asOf` (e.g. `"Dec 16, 2026"`) and `asOfIso` (e.g. `"2026-12-16"`).
   - Refresh `anchors` (`rba`, `sneerBandPct`, `nyFedRecessionOdds`, `auGdpYoY`, `msciApxj`), `p1Macro` (PMIs, IBES EPS/revisions/margin), `p3HouseView` (Fwd P/E, NTM EPS, STI Div Yield, AU 10Y Real Yield, PC Spread & ICR), and `p4Ois` (20 OIS & CCS basis quotes).
2. **Fetch live consolidated snapshot:**
   ```bash
   FRED_API_KEY=your_fred_key npm run refresh:all -- --out market_snapshot.json
   ```
   Confirm `"parityVerified": true` in the JSON output.
3. **Commit updated values** into the 5 `src/data/*Dec2026.ts` files and sync the 4 `scripts/refresh*.ts` dry-run baseline constants (`MACRO_DRY_RUN_BASELINE`, `RISK_DRY_RUN_BASELINE`, `HOUSE_VIEW_DRY_RUN_BASELINE`, `FX_DRY_RUN_SPOT_BASELINE`) so `--dry-run` never drifts from `src/data/`.
4. **Recompute & align `defaultTactical` stances:** Run the verification one-liner below to check `computeHouseViewRows()` at the new baseline and ensure every `BASELINE_ASSETS[i].defaultTactical === row.modelStance`:
   ```bash
   node --input-type=module -e "import { createServer } from 'vite'; const s = await createServer({ server: { middlewareMode: true }, appType: 'custom' }); const m = await s.ssrLoadModule('/src/store/cioStore.ts'); const d = m.deriveCioModels(m.useCioStore.getState()); console.log('P1:', d.regime.activeRegime, d.regime.macroGrowthScore, d.regime.inflationPolicyScore, d.regime.microEarningsScore, d.regime.liquidityRealRatesScore); console.log('P2:', d.crisis.score, d.roro.score); console.log('P4 1Y:', d.fxState.usdSgd.exactReturnPct.toFixed(4), d.fxState.audSgd.exactReturnPct.toFixed(4)); console.table(d.houseViewRows.map(r => ({ id: r.asset.id, defaultTactical: r.asset.defaultTactical, modelStance: r.modelStance, comp: Number(r.compositeScore.toFixed(3)), hedged: r.hedgedYield?.hedgedYieldPct.toFixed(2), pickupBps: r.hedgedYield?.pickupVsSg10yBps }))); await s.close();"
   ```
5. **Update narrative copy & docs:**
   - Refresh `SCENARIO_DEFINITIONS` Base Case (`US PMI`, `USD/SGD 1Y hedge cost`), `RISK_MATRIX_SEEDS`, and `BASELINE_ASSETS[*].defaultDriver` / `metricLabel` / `sub` in `baselineDec2026.ts`.
   - Update `FX_MONTHLY_OIS_HISTORY_2026` final month entry (`2026-12`) to match `FX_OIS_CURVE_DEC2026` verbatim.
   - Update `.agents/skills/cio-singapore-standards/SKILL.md` §1 (`SG 10Y SGS`) and §4.
6. **Update baseline-coupled unit tests & run full verification** (see Section 5).

### Track B — Zero-API-Key / Web-Verified Refresh

When running without a `FRED_API_KEY`:
1. Gather synchronized trading closes from authoritative primary sources:
   - **Rates & Credit:** FRED (`DGS10`, `DFII10`, `T5YIFR`, `SOFR`, `BAMLC0A0CMEY`, `BAMLC0A0CM`, `BAMLH0A0HYM2EY`, `BAMLH0A0HYM2`, `BAMLEMHBHYCRPIOAS`, `DCPF3M`, `DGS3MO`), MAS Open Data (`SGS 10Y`, `3M SORA`), RBA / Investing.com (`AU 10Y ACGB`).
   - **Equities, Vol & Commodities:** Yahoo Finance / S&P / SGX (`^GSPC`, `AAXJ`, `MCHI`, `^STI`, `^VIX`, `^VIX3M`, `^MOVE`, `SPHB`, `SPLV`, `HG=F`, `GC=F`, `BKLN`, `BIZD`).
   - **FX & OIS Curve:** Investing.com / FXEmpire (`USD/SGD`, `AUD/SGD` spot & 1Y forward points), BlueGamma (`SOFR` & `SORA` 1M–1Y OIS), MacroMicro / RBA (`AONIA` 1M–1Y OIS), MAS S$NEER band estimates.
   - **Macro & Consensus:** S&P Global PMI (Final & Flash), SIPMM SG PMI, BEA Core PCE, BLS CPI, MAS/SingStat Core CPI, FactSet Earnings Insight / LSEG IBES, Cliffwater / Lincoln Private Credit.
2. Follow Steps 1 and 3–6 from Track A, preserving authentic publication dates on weekly/monthly/quarterly indicators (never overwrite a monthly release like `Oct 2026` or Friday FactSet print with a mid-week daily close date).

---

## 3. Master Market Data Inventory (Verified Dec 16, 2026 Baseline)

### 3A. Executive Header & Global Anchors (`src/data/baselineDec2026.ts`)

| Field | Current Value (Dec 16, 2026) | Source / Series | Cadence | Synced With |
| :--- | :--- | :--- | :--- | :--- |
| `asOf` / `asOfIso` | `'Dec 16, 2026'` / `'2026-12-16'` | Global Trading Close | Daily | All daily P1/P2/P3 stamps, `manualMarketInputs.json`, `scripts/refresh*.ts` |
| `us10y` | `4.90%` | `FRED:DGS10` | Daily | `BASELINE_ASSETS['fi-us'].localYield`, P3 `us10y-yield` |
| `sg10y` | `2.13%` | `MAS:SGS_10Y` | Daily | `BASELINE_ASSETS['fi-sg'].localYield`, P3 `sg10y-yield`, `SKILL.md` §1 |
| `au10y` | `4.71%` | RBA / `FRED:IRLTLT01AUM156N` | Daily | `BASELINE_ASSETS['fi-au'].localYield`, P3 `au10y-yield` |
| `usdSgdSpot` / `usdSgd5dRange` | `1.3001` (`1.2914 – 1.3001`) | `YAHOO:SGD=X` | Daily | `refreshFxData.ts` dry-run spot |
| `audSgdSpot` / `audSgd5dRange` | `0.8359` (`0.8359 – 0.8524`) | `YAHOO:AUDSGD=X` | Daily | `refreshFxData.ts` dry-run spot |
| `sofr` | `4.20%` | `FRED:SOFR` (O/N) | Daily | `DEFAULT_FX.sofr`, `refreshFxData.ts` |
| `sora` | `1.48%` | `MAS:SORA_3M` | Daily | `DEFAULT_FX.sora`, P1 `sg-sora`, `refreshFxData.ts` |
| `rba` | `4.85%` | RBA Cash Rate Target (Dec 8 Hold) | Policy | `DEFAULT_FX.rba`, `manualMarketInputs.json` |
| `sp500` / `sp500FwdPe` | `6,974.08` / `16.6x` | `YAHOO:^GSPC` / FactSet | Daily / Weekly | `eq-us.sub`, P3 `us-fwd-pe` |
| `msciApxj` | `797.11` | MSCI Asia ex-Japan | Daily | `eq-asia.sub`, `manualMarketInputs.json` |
| `sgSti` | `4,754.80` | `YAHOO:^STI` | Daily | `eq-sg.sub` |
| `vix` | `23.77` | `FRED:VIXCLS` | Daily | P2 `vix` |
| `usHyOasBps` | `391 bps` | `FRED:BAMLH0A0HYM2` | Daily | P1 `us-hy-oas`, P2 `us-hy-oas`, P3 `hy-oas`, `cr-hy.sub` |
| `nyFedRecessionOdds` | `0.8%` | NY Fed 12M Prob. Model | Monthly | `manualMarketInputs.json` |
| `us10yRealTips` | `2.77%` | `FRED:DFII10` | Daily | P1 `us-10y-real`, P3 `us10y-real-tips` |
| `goldPrice` | `$3,638.80` | `YAHOO:GC=F` | Daily | P2 `GOLD_MONITOR_INDICATOR.name`, `RISK_MATRIX_SEEDS['mx-gold']` |
| `dxy` | `106.62` | ICE US Dollar Index (`DX-Y.NYB`) | Daily | Executive Header Ticker |
| `usPmi` | `51.3` | S&P Global US Composite PMI (Dec Flash) | Monthly (Flash+Final) | P1 `us-pmi`, Base Case narrative, `manualMarketInputs.json` |
| `auGdpYoY` | `1.9%` | ABS Quarterly National Accounts | Quarterly | `manualMarketInputs.json` |
| `sgCpi` | `1.5%` | MAS / SingStat Core CPI YoY | Monthly | P1 `sg-core-cpi`, P3 derived SG 10Y Real Yield |
| `usCorePce` | `3.3%` | `FRED:PCEPILFE` YoY | Monthly | P1 `us-core-pce` |

### 3B. Pillar 1 — Macro & Micro Regime (`src/data/regimeIndicatorsDec2026.ts` — 16 Indicators)

| Sub-Score | Indicator ID | Dec 16 Baseline | `asOf` Stamp | Source / Automation |
| :--- | :--- | :--- | :--- | :--- |
| **Growth** (`74/100`) | `global-pmi` | `52.4` | `Nov 2026` | `manualMarketInputs.json` (J.P. Morgan / S&P Global) |
| | `us-pmi` | `51.3` | `Dec 2026 (Flash)` | `manualMarketInputs.json` (S&P Global Dec 16 Flash) |
| | `us-cfnai` | `-0.05` | `Oct 2026` | Auto: `FRED:CFNAIMA3` |
| | `sg-sipmm-pmi` | `51.5` | `Nov 2026` | `manualMarketInputs.json` (SIPMM) |
| **Inflation & Policy** (`29/100`) | `us-core-pce` | `3.3%` | `Oct 2026` | Auto: `FRED:PCEPILFE` (12M YoY) |
| | `us-infl-impulse` | `+1.0 pp` | `Nov 2026` | Auto: `FRED:CPIAUCSL` (ΔYoY) |
| | `us-5y5y` | `2.11%` | `Dec 16, 2026` | Auto: `FRED:T5YIFR` |
| | `sg-core-cpi` | `1.5%` | `Oct 2026` | Auto: SingStat `M213801` |
| **Micro / Earnings** (`82/100`) | `sp500-ntm-eps` | `+16.8%` | `Dec 11, 2026` | `manualMarketInputs.json` (FactSet Friday release) |
| | `sp500-eps-rev` | `+4.2%` | `Dec 11, 2026` | `manualMarketInputs.json` (FactSet Friday release) |
| | `sp500-op-margin` | `13.4%` | `Q3 2026` | `manualMarketInputs.json` (S&P DJI / FactSet) |
| | `apxj-eps-rev` | `-0.4%` | `Dec 11, 2026` | `manualMarketInputs.json` (LSEG IBES) |
| **Liquidity & Real Rates** (`21/100`) | `us-10y-real` | `2.77%` | `Dec 16, 2026` | Auto: `FRED:DFII10` |
| | `broad-usd` | `125.2` | `Dec 16, 2026` | Auto: `FRED:DTWEXBGS` |
| | `us-hy-oas` | `391 bps` | `Dec 16, 2026` | Auto: `FRED:BAMLH0A0HYM2` |
| | `sg-sora` | `1.48%` | `Dec 16, 2026` | Auto: `MAS:SORA_3M` |

*Recomputed Dec 16 Pillar 1 Output:* **Reflation / Late-Cycle** (`74G / 29I / 82E / 21L`; Inflation Pressure Y = `71`; 6M Velocity: `-8G / +0I • Growth momentum moderating`).

### 3C. Pillar 2 — Overall Risk Gauge (`src/data/riskGaugeIndicatorsDec2026.ts` — 15 Indicators, 100% Automated)

| Engine | Indicator ID | Dec 16 Baseline | `asOf` Stamp | Automated Feed |
| :--- | :--- | :--- | :--- | :--- |
| **2A Stress** (`25/100`, Low Stress) | `vix` | `23.77` | `Dec 16, 2026` | `FRED:VIXCLS` |
| | `vix-term` | `0.97x` | `Dec 16, 2026` | `FRED:VIXCLS / VXVCLS` |
| | `move` | `86.6` | `Dec 16, 2026` | `YAHOO:^MOVE` |
| | `us-hy-oas` | `391 bps` | `Dec 16, 2026` | `FRED:BAMLH0A0HYM2` |
| | `asia-hy-oas` | `442 bps` | `Dec 16, 2026` | `FRED:BAMLEMHBHYCRPIOAS` |
| | `usd-sgd-funding` | `15 bps` | `Dec 16, 2026` | `FRED:DCPF3M - DGS3MO` (+ live P4 basis) |
| **2B RORO** (`2/100`, Deep Risk-Off) | `spx-200d` | `-5.4%` | `Dec 16, 2026` | `FRED:SP500` vs 200D SMA |
| | `cyclical-def` | `-12.0%` | `Dec 16, 2026` | `YAHOO:SPHB / SPLV` 3M rel. |
| | `apxj-200d` | `-12.3%` | `Dec 16, 2026` | `YAHOO:AAXJ` vs 200D SMA |
| | `sti-200d` | `-9.6%` | `Dec 16, 2026` | `YAHOO:^STI` vs 200D SMA |
| | `hy-oas-3m` | `+121 bps` | `Dec 16, 2026` | `FRED:BAMLH0A0HYM2` 3M Δ |
| | `copper-3m` | `-20.7%` | `Dec 16, 2026` | `YAHOO:HG=F` 3M return |
| | `aud-jpy-3m` | `-6.4%` | `Dec 16, 2026` | `FRED:DEXUSAL * DEXJPUS` 3M return |
| | `dxy-3m` | `+5.2%` | `Dec 16, 2026` | `FRED:DTWEXBGS` 3M return |
| **Gold Monitor** | `gold-200d` | `-15.9%` | `Dec 16, 2026` | `YAHOO:GC=F` vs 200D SMA (`Liquidation / Real-Rate Hedge Failure`) |

### 3D. Pillar 3 — CIO House View Matrix (`src/data/houseViewIndicatorsDec2026.ts` — 32 Editable + 4 Derived)

| Asset (`id`) | Model Stance (`defaultTactical`) | Factor Indicators & Dec 16 Baselines | Live SGD-Hedged Yield & Pickup |
| :--- | :--- | :--- | :--- |
| **US Equities** (`eq-us`) | Neutral (`2`) | `us-ntm-eps: +16.8%`, `us-eps-rev: +4.2%`, `us-fwd-pe: 16.6x`, `us-spx-200d: -5.4%` (+ derived US ERP) | n/a |
| **Asia ex-JP Equities** (`eq-asia`) | Neutral (`2`) | `asia-ntm-eps: +14.2%`, `asia-eps-rev: -0.4%`, `asia-fwd-pe: 11.4x`, `asia-apxj-200d: -12.3%` | n/a |
| **China Equities** (`eq-china`) | Neutral (`2`) | `cn-eps-rev: -1.2%`, `cn-fwd-pe: 9.4x`, `cn-csi-200d: -14.5%` | n/a |
| **Singapore Equities** (`eq-sg`) | Neutral (`2`) | `sg-sti-ntm-eps: +4.0%`, `sg-sti-pe: 11.8x`, `sg-sti-div-yield: 4.80%`, `sg-sti-200d: -9.6%` (+ derived APAC cycle) | n/a |
| **US 10Y Treasury** (`fi-us`) | Neutral (`2`) | `us10y-yield: 4.90%`, `us10y-real-tips: 2.77%`, `us10y-3m-chg: -5 bps` | `2.06%` (`-7 bps` vs SG 10Y) |
| **SG 10Y SGS** (`fi-sg`) | Neutral (`2`) | `sg10y-yield: 2.13%`, `sg10y-3m-chg: -13 bps` (+ derived SG 10Y Real Yield `+0.63%`) | `2.13%` (`0 bps` benchmark) |
| **AU 10Y ACGB** (`fi-au`) | UW (`1`) | `au10y-yield: 4.71%`, `au10y-real-yield: 0.91%`, `au10y-3m-chg: -45 bps` | `1.69%` (`-44 bps` vs SG 10Y) |
| **US / Global IG** (`cr-ig`) | Neutral (`2`) | `ig-yield: 5.86%`, `ig-oas: 103 bps`, `ig-oas-3m: +25 bps` | `2.99%` (`+86 bps` vs SG 10Y) |
| **US / Global HY** (`cr-hy`) | Neutral (`2`) | `hy-yield: 8.57%`, `hy-oas: 391 bps`, `hy-oas-3m: +121 bps` | `5.63%` (`+350 bps` vs SG 10Y) |
| **Sr. Direct Lending** (`pc-sdl`) | Neutral (`2`) | `pc-spread-sofr: 500 bps`, `pc-icr: 1.78x`, `pc-loan-200d: -3.9%` (+ derived Illiq. Premium `+109 bps`) | `6.53%` (`+440 bps` vs SG 10Y; `9.50%` floating gross) |

### 3E. Pillar 4 — Multi-Tenor OIS Curve & Cross-Currency Basis (`src/data/fxCurveDec2026.ts` — 20 Quotes)

| Tenor | US SOFR OIS | AU AONIA OIS | SG SORA OIS | USD/SGD Basis | AUD/SGD Basis | Exact USD/SGD CIP (Pips) | Exact AUD/SGD CIP (Pips) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1M** | `4.19%` | `4.84%` | `1.70%` | `-15 bps` | `-10 bps` | `-2.60%` (`-28 pips`) | `-3.19%` (`-22 pips`) |
| **3M** | `4.31%` | `4.86%` | `1.79%` | `-12 bps` | `-8 bps` | `-2.59%` (`-85 pips`) | `-3.07%` (`-65 pips`) |
| **6M** | `4.41%` | `4.84%` | `1.80%` | `-13 bps` | `-7 bps` | `-2.68%` (`-175 pips`) | `-3.01%` (`-127 pips`) |
| **1Y** | `4.50%` | `4.78%` | `1.82%` | `-15 bps` | `-6 bps` | **`-2.71%` (`-352 pips`)** | **`-2.88%` (`-241 pips`)** |

*MAS S$NEER Overlay:* `+1.10%` (Upper-Mid Band → `18%` Dynamic Equity Hedge Ratio; FI/PC `100%` Locked).  
*Execution Guidance:* USD/SGD **Roll 3M Forward** | AUD/SGD **Lock 1Y Forward**.

---

## 4. The 25 Enforced Cross-File Parity Invariants

Every single invariant below is enforced automatically by [`src/tests/marketDataParity.test.ts`](../src/tests/marketDataParity.test.ts):

1. **Unified Daily `asOf` Stamps:** All daily P1 (`5`), P2 (`15`), and P3 (`15`) series equal `BASELINE_ANCHORS.asOf`; zero stale `"Dec 5"` stamps anywhere.
2. **US 10Y Yield:** `BASELINE_ANCHORS.us10y === BASELINE_ASSETS['fi-us'].localYield === P3['us10y-yield']`.
3. **SG 10Y Yield:** `BASELINE_ANCHORS.sg10y === BASELINE_ASSETS['fi-sg'].localYield === P3['sg10y-yield']`.
4. **AU 10Y Yield:** `BASELINE_ANCHORS.au10y === BASELINE_ASSETS['fi-au'].localYield === P3['au10y-yield']`.
5. **US 10Y Real TIPS:** `BASELINE_ANCHORS.us10yRealTips === P1['us-10y-real'] === P3['us10y-real-tips']`.
6. **US HY OAS (3-way):** `BASELINE_ANCHORS.usHyOasBps === P1['us-hy-oas'] === P2['us-hy-oas'] === P3['hy-oas']`.
7. **US HY OAS 3M Δ:** `P2['hy-oas-3m'] === P3['hy-oas-3m']`.
8. **US IG Yield & OAS:** `BASELINE_ASSETS['cr-ig'].localYield === P3['ig-yield']` and `cr-ig.sub` displays `P3['ig-oas']`.
9. **US HY Yield & OAS:** `BASELINE_ASSETS['cr-hy'].localYield === P3['hy-yield']` and `cr-hy.sub` displays `P3['hy-oas']`.
10. **Senior Direct Lending Floating Parity:** `pc-sdl.floatingSpreadBps === P3['pc-spread-sofr']` and `pc-sdl.localYield === 1Y SOFR OIS + spread/100`.
11. **CBOE VIX:** `BASELINE_ANCHORS.vix === P2['vix']`.
12. **S&P 500 Fwd P/E:** `BASELINE_ANCHORS.sp500FwdPe === P3['us-fwd-pe']`.
13. **S&P 500 NTM EPS:** `P1['sp500-ntm-eps'] === P3['us-ntm-eps']`.
14. **S&P 500 3M EPS Rev:** `P1['sp500-eps-rev'] === P3['us-eps-rev']`.
15. **Asia ex-JP 3M EPS Rev:** `P1['apxj-eps-rev'] === P3['asia-eps-rev']`.
16. **Equity 200D SMA Deviations (3 indices):** `P2['spx-200d'] === P3['us-spx-200d']`, `P2['apxj-200d'] === P3['asia-apxj-200d']`, `P2['sti-200d'] === P3['sg-sti-200d']`.
17. **Macro Policy & Inflation Anchors:** `usPmi === P1['us-pmi']`, `usCorePce === P1['us-core-pce']`, `sgCpi === P1['sg-core-cpi']`, `sora === P1['sg-sora']`.
18. **`DEFAULT_FX` Parity:** `sofr`, `rba`, `sora` match `BASELINE_ANCHORS`.
19. **`DEFAULT_OIS_INPUT_VALUES` Parity:** All 20 OIS/basis keys mirror `FX_OIS_CURVE_DEC2026`.
20. **FX 12M Monthly History Trailing Endpoint:** `FX_MONTHLY_OIS_HISTORY_2026[11]` strictly equals `FX_OIS_CURVE_DEC2026` across all 4 tenors and cites `formatShortAsOf()`.
21. **Gold Monitor & Matrix Seed:** Both dynamically/explicitly match `Math.round(BASELINE_ANCHORS.goldPrice)`.
22. **Equity Subtitles:** `eq-us.sub`, `eq-asia.sub`, and `eq-sg.sub` match `sp500`, `msciApxj`, and `sgSti`.
23. **`scripts/manualMarketInputs.json` Parity:** `asOf`, `asOfIso`, `anchors`, `p1Macro`, `p3HouseView`, and `p4Ois` strictly match `src/data/*`.
24. **Refresh Script Dry-Run Parity:** `MACRO_DRY_RUN_BASELINE`, `RISK_DRY_RUN_BASELINE`, `HOUSE_VIEW_DRY_RUN_BASELINE`, and `FX_DRY_RUN_SPOT_BASELINE` across all 4 `scripts/refresh*.ts` files strictly match `src/data/*`.
25. **Base Case Narrative Parity:** `SCENARIO_DEFINITIONS['base'].description` matches live rounded 1Y USD/SGD CIP hedge cost and `BASELINE_ANCHORS.usPmi`.

---

## 5. Pre-Push Verification Checklist

Run all checks below before committing and pushing to GitHub:

```bash
# 1. Full test suite (8 files, 114 tests, 25 parity invariants + 39 historical acid tests)
npm run test

# 2. Production TypeScript type-check & Vite bundle
npm run build

# 3. Verify all 5 CLI refresh dry-runs exit 0 with parityVerified: true
npm run refresh:macro -- --dry-run
npm run refresh:risk -- --dry-run
npm run refresh:house-view -- --dry-run
npm run refresh:fx -- --dry-run
npm run refresh:all -- --dry-run

# 4. Audit for stale date literals in runtime code, scripts, and SKILL.md
grep -rn "Dec 5" src/ scripts/ .agents/skills/cio-singapore-standards/
```

### Browser Visual & Interactive Gate
1. Start `npm run dev` and open `http://localhost:5173/cio-singapore-dashboard/`.
2. Confirm **0 console errors** and the Executive Header displays the target `asOf` date and refreshed tickers.
3. Adjust Pillar 4 tenor/OIS inputs and confirm Pillar 3 SGD-hedged yields recalculate live.
4. Drag Pillar 5 scenario sliders and confirm probabilities sum to `100%` and update Pillar 3 `12M E[R]` badges.
5. Open **Generate CIO Brief** and confirm the Markdown export reflects the target `asOf` date and live edits.

### GitHub Commit & Push
```bash
git status
git add docs/MARKET_DATA_UPDATE_PLAN.md src/ scripts/ .agents/skills/cio-singapore-standards/SKILL.md
git commit -m "Add market data update runbook and sync Dec 16, 2026 parity"
git push origin main
```
