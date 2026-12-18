---
name: cio-singapore-standards
description: Domain standards, quantitative model formulas, executive visual tokens, and modular architecture rules for the Singapore Multi-Asset CIO House View Dashboard.
---

# Singapore Multi-Asset CIO Dashboard Standards

## 1. Core Architectural & Design Principles
- **Strict Separation of Observation vs. Conviction:** Keep objective market indicators and quantitative model outputs decoupled from manual CIO committee overrides. Display **Model Baseline** vs. **CIO Override** whenever a user edits a stance.
- **Modular Pillar Isolation:** Every pillar lives in its own directory under `src/pillars/<pillar-id>/` with cleanly separated files:
  - `model.ts` (pure TypeScript math, zero React/DOM imports)
  - `model.test.ts` (Vitest unit tests covering edge cases and baseline parity)
  - `components/` (individual sub-section cards that can render standalone or inside the pillar)
  - `index.tsx` (pillar container assembling its sub-sections)
- **Sub-Section Granularity:** Users must be able to view (a) the full Executive Board, (b) a single Pillar, or (c) toggle individual sub-sections within a pillar (e.g., Quadrant Chart vs. Sub-Score Bars; Crisis Meter vs. Risk-On Matrix).
- **SGD Base Investor Lens:** Every foreign fixed income and private credit yield must display both Local Unhedged Yield and **SGD-Hedged Yield** benchmarked in bps against **SG 10Y SGS (2.14%)**.

## 2. Visual & Typography Tokens (Executive Style)
- **Header:** `bg-slate-950 text-white border-b-2 border-red-600 sticky top-0`
- **Primary Accent:** Red (`#dc2626` / `red-600`) for active tabs, Pillar 3 badge, and primary CTA buttons.
- **Surface & Borders:** Page `bg-slate-50`, cards `bg-white rounded-xl border border-slate-200 shadow-sm`.
- **Typography:** `Inter` sans-serif; apply `tabular-nums` to all numeric KPIs, yields, basis points, and tables.
- **5-Dot Conviction Scale (Index 0–4):**
  - `0`: Strong UW (`rose-700 / rose-50 / rose-200`)
  - `1`: UW (`orange-700 / orange-50 / orange-200`)
  - `2`: Neutral (`slate-700 / slate-100 / slate-200`)
  - `3`: OW (`blue-700 / blue-50 / blue-200`)
  - `4`: Strong OW (`emerald-700 / emerald-50 / emerald-200`)

## 3. Quantitative Model Specifications (Pure TypeScript)

### Pillar 1 — Macro & Micro Regime (`src/pillars/p1-regime/model.ts`)
- **Model:** Composite Z-Score Diffusion mapped via Normal CDF:
  $$\text{Score} = 100 \times \Phi\left(\sum w_i \cdot \text{clamp}(z_i, -2.5, 2.5)\right)$$
- **Outputs:** Four 0–100 sub-scores (Macro Growth, Inflation & Policy, Micro/Earnings, Liquidity & Real Rates), 2x2 Quadrant `(x, y)` coordinates for `3M Ago`, `1M Ago`, `Today`, and active regime label (`Goldilocks`, `Reflation / Late-Cycle`, `Stagflation`, `Slowdown`).

### Pillar 2 — Overall Risk Gauge (`src/pillars/p2-risk-gauge/model.ts`)
- **Engine 2A — Systemic Crisis Stress Index (FSI, 0–100):** 20Y-calibrated log-normal & polarity-adjusted Z-score standardization across 6 pure market-stress plumbing channels (`CBOE VIX`, `VIX/VIX3M Term Ratio`, `ICE BofA MOVE Index`, `US HY OAS`, `EM / Asia HY Corporate OAS`, `USD/SGD Funding Stress` via tenor-matched `3M CP - 3M T-Bill` + live Pillar 4 negative Cross-Currency Basis) mapped via right-shifted Normal CDF ($z_0 = +0.90$) + **Contagion Breadth Amplifier** ($+3$ pts per channel above $+1\sigma$ when $\ge 3$ fire simultaneously). Policy carry (`SOFR - SORA`) is tracked transparently in an independent **SGD Carry Watch** badge.
  - Bands: `0–40` Low Stress (Emerald), `41–65` Policy Watch (Amber), `66–100` Systemic Crisis (Rose).
- **Engine 2B — Cross-Asset Risk-On / Risk-Off Appetite (RORO, 0–100):** Bidirectional Composite Z-Score Diffusion across 8 `ex-Gold` cross-asset signals in 4 domains (`Equity Internals [SPX 200D, SPHB/SPLV 3M]`, `APAC/EM Appetite [APxJ/STI 200D]`, `Credit & Cyclicals [HY OAS 3M Δ, Copper 3M]`, `FX Carry & Havens [AUD/JPY 3M, Broad USD 3M Δ]`) plus a standalone **Gold Safe-Haven Decoupling** monitor (GS RAI ex-Gold lens). Synthesizes a 2D Risk Posture (`Stress × RORO`, including `Fragile Divergence Warning`) and wires live into Pillar 3 `T_Momentum`.
  - Bands: `0–24` Deep Risk-Off, `25–42` Risk-Off, `43–57` Neutral / Selective, `58–77` Constructive Risk-On, `78–100` Stretched Euphoria.
- **Engine 2C — Dynamic Sleeve Risk-On / Risk-Off Matrix:** Live 6-sleeve engine combining live Trend/Momentum, live Pillar 1 / Pillar 3 Valuation Percentiles (`Cheap`, `Fair`, `Rich`), and a **rate-shock-aware Systemic Crisis Override Gate** (`Short Dur. / Cash` on Long Govies when `MOVE >= 125`, `Flight-to-Quality` otherwise).

### Pillar 3 — CIO House View Matrix (`src/pillars/p3-house-view/model.ts`)
- **Tactical 6–12M Scorecard:** Bottom-up weighted 4-factor score on `[-2, +2]` powered by **32 editable observable asset-level indicators (+4 live-derived companions)** (`src/data/houseViewIndicatorsDec2026.ts`) + live cross-pillar feeds:
  $$\text{Score} = 0.25 M_{\text{Regime}} + 0.30 F_{\text{Carry/EPS}} + 0.25 V_{\text{Valuation}} + 0.20 T_{\text{Momentum}}$$
  - `M_Regime` is derived purely from neutral centers (`50` for Pillar 1 Growth, Inflation/Policy, Liquidity; `25` for Pillar 2A Systemic Stress) with zero hardcoded macro offsets; `F_Carry/EPS` wires live Pillar 4 SGD-hedged pickup / SG curve roll, 60/40 NTM EPS + 3M Rev for US & APxJ equities, and floating-rate `SOFR + 500 bps` pass-through for Senior Direct Lending (`pc-sdl`); `V_Valuation` uses symmetric 100% log-normal OAS for both IG & HY Credit, live-derived US ERP (`100/PE - US10Y`), live-derived SG 10Y Real Yield (`SG 10Y - P1 Core CPI`), and live-derived PC Illiquidity Premium (`DL Spread - HY OAS`); `T_Momentum` standardizes all 4 equity sleeves + PC Loan/BDC on 200D SMA + live Pillar 2B RORO overlay.
  - Map to 5-dot index: `<-1.0 -> 0`, `[-1.0, -0.35) -> 1`, `[-0.35, 0.35] -> 2`, `(0.35, 1.0] -> 3`, `>1.0 -> 4`, with a live **Portfolio Active-Tilt Balance KPI** (`OW dots / UW dots → Net Active Tilt`) in the Pillar 3 header.
  - Allow manual CIO 5-dot override while preserving the quantitative baseline badge and tracking MoM delta (`up`, `down`, `flat`) plus an immutable **Conviction Audit Log**.
  - Unified indicator controls via `src/shared/IndicatorControlRow.tsx` and `src/shared/IndicatorImportDrawer.tsx` shared with Pillars 1 and 2.

### Pillar 4 — Currency & FX Hedge Cost (`src/pillars/p4-fx-hedge/model.ts`)
- **Exact Compounding CIP Hedge Return (Foreign -> SGD):**
  $$\text{HedgeReturn}_{\text{FX}\to\text{SGD}} = \left(\frac{1 + r_{\text{SORA}}}{1 + r_{\text{Foreign}}} - 1\right) + \frac{\text{basisBps}}{10000}$$
- **Net SGD-Hedged Yield:** `localYield + HedgeReturn` (for `USD` and `AUD` sleeves; `0` hedge drag for `SGD`).
- **Pickup vs. SG 10Y SGS:** `(hedgedYield - sg10yYield) * 100` in bps.
- **MAS S$NEER Overlay:** Compute dynamic equity hedge ratio recommendation (`0–50%`) based on S$NEER band position (`-2.0%` to `+2.0%`) while locking FI & Private Credit at `90–100%`.

### Pillar 5 — 6–12M Forward Risk Scenarios (`src/pillars/p5-scenarios/model.ts`)
- **Probability-Weighted Expected Return Tree:** Enforce `p_base + p_upside + p_downside = 100%` (auto-rebalance remaining weights when one slider moves).
- Compute `E[R_i] = sum(p_s * R_{i,s})` for each asset class and emit a live scenario delta badge into Pillar 3 whenever downside stress changes an asset's expected return sign.

## 4. Baseline Market Data Parity (Dec 17, 2026)
Seed `src/data/baselineDec2026.ts` and companion `src/data/*Dec2026.ts` snapshots with verified Dec 17, 2026 market closes (post-Dec 10 FOMC +25 bps hike to 4.00–4.25% and Dec 8 RBA hold at 4.85%):
- **Anchors:** US 10Y `4.99%`, SG 10Y SGS `2.14%`, AU 10Y ACGB `4.81%`, USD/SGD `1.3028`, AUD/SGD `0.8398`, O/N SOFR `4.20%`, 3M SORA `1.48%`, RBA `4.85%`, S&P 500 `7,196.60 (17.1x)`, MSCI APxJ `814.77`, SG STI `4,687.85`, VIX `20.38`, US HY OAS `389 bps`, NY Fed Rec `0.8%`, 10Y Real TIPS `2.84%`, Gold `$3,713.30`, US Core PCE `3.3%`, SG MAS Core CPI `1.5%`, US Flash PMI `51.3`.
- **10 Core Assets:** US Equities, Asia ex-Japan Equities, China Equities, Singapore Equities, US Long-Term Gov Rates (`4.99%`), SG Long-Term Gov Rates (`2.14%`), AU Long-Term Gov Rates (`4.81%`), IG Credit (`5.91%`, OAS `104 bps`), HY Credit (`8.60%`, OAS `389 bps`), Senior Direct Lending (`9.55%` floating 1Y SOFR+500 bps, ICR `1.78x`).
- **Automated Refresh Pipeline:** `npm run refresh:all` (or `--dry-run`) synchronizes FRED, Yahoo Finance, MAS Open Data, SingStat, and `scripts/manualMarketInputs.json` across all 5 `src/data/*Dec2026.ts` files with cross-file & script parity enforced by `src/tests/marketDataParity.test.ts` (see `docs/MARKET_DATA_UPDATE_PLAN.md` for the full repeatable runbook).

## 5. Verification Gate
- Every `model.ts` change must pass `npm run test` (Vitest) with zero warnings.
- Before marking any UI task complete, open the running dev server in the built-in browser to verify: (1) zero console errors, (2) interactive FX sliders recalculate Pillar 3 and Pillar 4 live, (3) Scenario sliders sum to 100% and update Pillar 3 expected returns, and (4) CIO Brief Markdown export reflects live edits.
