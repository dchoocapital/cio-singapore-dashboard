---
name: cio-quant-audit
description: Institutional financial, quantitative, and code-integrity audit framework for the Singapore Multi-Asset CIO Dashboard. Enforces zero hardcodes, sound FX/rates/credit mechanics, and historical market regime stress testing.
---

# CIO & Quant Adversarial Audit Standard

## 1. Audit Philosophy
Assume the codebase contains silent hardcodes, broken cross-pillar reactive links, sign errors, and naive linear formulas that will fail under Investment Committee (IC) scrutiny. Never accept "tests pass" as proof of financial soundness—test the *economic behavior* of every formula against real historical market shocks.

## 2. Five Mandatory Audit Pillars

### A. Code Integrity & Anti-Hardcode Audit
Flag every instance of:
- **Shadow Hardcodes:** KPI badges, chart arrays (e.g., 3M/1M/Today trajectory), tripwire statuses, or Markdown CIO Brief text using static strings/numbers instead of deriving from `cioStore` / `model.ts`.
- **Broken Cross-Pillar Propagation:** Verify complete reactive chains:
  1. Pillar 4 (`SOFR`, `RBA`, `SORA`, `basisBps`, `SNEER`) -> Header Pill + Pillar 2 (`USD/SGD Carry` tripwire) + Pillar 3 (`SGD-Hedged Yield`, `bps vs SG 10Y`, `F_Carry` factor) + CIO Brief export.
  2. Pillar 1 (`subScores`) -> Active Regime Label + Quadrant Coordinates + Pillar 3 (`M_Regime` asset-specific scores).
  3. Pillar 2 (`tripwires`) -> Crisis Score + Risk-On Matrix signals + Pillar 3 (`T_Momentum/Risk`).
  4. Pillar 5 (`p_base`, `p_upside`, `p_downside`) -> Auto-normalization to 100.0% + Pillar 3 (`E[R]` and scenario warning badges).
- **Observation vs. Conviction Leakage:** Manual 5-dot CIO overrides must NEVER overwrite quantitative model baselines, and Strategic (3–5Y) anchors must NEVER mutate when Tactical (6–12M) sliders move.
- **State Hygiene:** Guard against `NaN`, division by zero, `localStorage` schema version drift, and floating-point probability sums (e.g., 99.9% or 100.1%).

### B. FX, Rates & Credit Market Mechanics (SGD Lens)
Interrogate every financial formula for trading-desk realism:
1. **Exact CIP & Basis Sign Convention:**
   - Verify exact compounding: `((1 + r_SORA) / (1 + r_Foreign) - 1) + (basisBps / 10000)`.
   - Verify `basisBps` sign: In a USD funding squeeze, cross-currency basis turns *negative* (e.g., `-35 bps`), which must make hedging USD back to SGD *more expensive* (more negative hedge return) for an SGD investor borrowing USD / lending SGD in the FX swap.
2. **The Floating-Rate Asset Trap (CRITICAL):**
   - **Senior Direct Lending** is floating-rate (`SOFR + Credit Spread`). Check whether moving `SOFR` in Pillar 4 leaves Direct Lending's local yield hardcoded (e.g., at `9.00%`) while increasing hedge drag. If so, flag as **P0 Financial Logic Flaw**: its local yield must float with SOFR (or offer an explicit fixed vs. floating toggle), because hedged floating USD credit approximately nets to `SORA + Spread + Basis`.
3. **Tenor & Roll Risk Disclosure:**
   - Flag where 1Y implied hedge costs are subtracted from 10Y sovereign yields without noting roll/reinvestment risk (hedging a 10Y bond with rolling 3M/1Y forwards exposes the investor to future short-rate path changes).
4. **MAS S$NEER & SORA Consistency:**
   - MAS runs an exchange-rate (BBC) policy, not an interest-rate policy; SORA is market-determined via FX swap implied rates. Flag if the simulator lets users shift SOFR by ±200 bps while silently freezing SORA without noting the implied FX-appreciation assumption or offering a pass-through sensitivity toggle.
   - Verify dynamic Equity Hedge Ratio logic: when S$NEER hugs the `+2.0%` upper band (capped SGD upside, asymmetric depreciation risk), USD equity hedge ratios should *decrease* (0–20%); when S$NEER drops toward midpoint/lower band, hedge ratios should *increase*.
5. **Currency Consistency in Expected Returns (Pillar 5 -> Pillar 3):**
   - Verify whether Pillar 5's conditional 12M return vectors (`Base`, `Upside`, `Downside`) are denominated consistently in **SGD-hedged** or **unhedged local** terms. Mixing local USD equity returns with SGD-hedged bond yields without explicit FX return assumptions is a **P1 Flaw**.

### C. Macro Regime & Scoring Soundness (Pillar 1)
1. **Polarity & Sign Discipline:** Verify `Inflation & Policy` polarity (higher = cooler inflation / dovish = risk-friendly) is inverted correctly on the Quadrant Y-axis (`Y = 100 - inflationPolicy`) AND propagated with the right signs into asset-specific `M_Regime` (e.g., Reflation must be *negative* for Long Gov Rates, *positive* for Equities/Direct Lending, and mildly constructive for bank-heavy SG STI).
2. **CDF Variance Compression:** Averaging imperfectly correlated Z-scores shrinks composite standard deviation toward zero, trapping Normal CDF scores between 40 and 60. Verify variance restoration scaling (or realized composite σ normalization) is present so extreme macro regimes actually reach `<20` or `>80`.
3. **Anti-Whipsaw & Outlier Hygiene:** Check for hysteresis deadband (e.g., `50 ± 3`) or soft regime probabilities around quadrant borders, and MAD/winsorized Z-scores (`±2.5σ`) to prevent 2020 COVID volatility distortion.

### D. Crisis Meter & Risk Matrix Non-Linearity (Pillar 2)
1. **No Averaging Away a Systemic Crisis:** Check whether a calm `USD/SGD Carry` or lagging `NY Fed Recession Odds` can dilute `VIX = 70` and `US HY OAS = 1200 bps` below the Systemic Crisis threshold (`>65`). Crisis stress is non-linear/convex; extreme tail breaches in volatility + credit spreads MUST force the meter into Red (`>65`).
2. **Real Yield Polarity Trap:** High real yields tighten conditions (2022–2023), but *collapsing* real yields happen during deflationary crashes (2008, Mar 2020). Flag monotonic linear scoring of `US 10Y Real Yield` that under-reports stress during deflationary panics.
3. **Stock-Bond Correlation Break:** Flag any hardcoded assumption that Long Govies are always "Risk-Off / Hedge" during inflation shocks (2022).

### E. Historical Regime Acid Tests (Mandatory Automated Suite)
Write and execute `src/tests/historicalAudit.test.ts` pushing **5 canonical historical market states** through the real Pillar 1–5 `model.ts` engines (zero mocking of math):
1. **2008 GFC Peak (Nov 2008 — Deflationary Crash):** VIX `68`, HY OAS `1650 bps`, NY Fed Rec `45%`, 10Y Real Yield `1.2%` (post-panic drop), Growth `12`, Inflation/Policy `85` (deflation), Earnings `10`, Liquidity `15`, SOFR `0.5%`, SORA `0.4%`, Basis `-60 bps`.
   - *Must Pass:* Regime = `Slowdown`; Crisis Score `> 75` (Systemic Crisis); Equities & HY Credit = `UW` or `Strong UW`; Long Gov Rates = `OW` or `Strong OW`.
2. **2022 Inflation & Duration Shock (Sep 2022 — Stagflation):** VIX `31`, HY OAS `530 bps`, NY Fed Rec `28%`, 10Y Real Yield `1.6%` (surging), Growth `38`, Inflation/Policy `12` (extreme inflation), Earnings `42`, Liquidity `22`, SOFR `3.05%`, SORA `2.10%`, Basis `-15 bps`.
   - *Must Pass:* Regime = `Stagflation`; BOTH Equities AND Long-Term Gov Rates penalized (Long Govies MUST NOT score OW/Strong OW); Crisis Score in `Policy Watch` or higher (`> 45`).
3. **Mar 2020 COVID Liquidity Shock (Fast Crash / Lagging Macro):** VIX `82`, HY OAS `1080 bps`, NY Fed Rec `22%` (lagging), 10Y Real Yield `0.4%`, Basis `-85 bps`, Growth `35`, Liquidity `10`.
   - *Must Pass:* Crisis Score `> 70` (Systemic Crisis) immediately—must NOT be dragged down to "Low Stress" or "Policy Watch" by lagging macro/recession indicators.
4. **2017 Goldilocks Expansion:** VIX `11`, HY OAS `335 bps`, NY Fed Rec `8%`, 10Y Real Yield `0.45%`, Growth `72`, Inflation/Policy `68`, Earnings `76`, Liquidity `70`, SOFR `1.15%`, SORA `0.95%`.
   - *Must Pass:* Regime = `Goldilocks`; Crisis Score `< 30` (Low Stress); Equities `OW`/`Strong OW`; no false crisis alarms.
5. **2023–2024 Higher-for-Longer & MAS Tight Band:** SOFR `5.33%`, SORA `3.65%`, RBA `4.35%`, SG 10Y `3.20%`, US 10Y `4.50%`, AU 10Y `4.40%`, S$NEER `+1.85%` (near upper band).
   - *Must Pass:* USD->SGD hedge return near `-160 bps`; US 10Y & AU 10Y hedged pickup vs SG 10Y clearly negative; dynamic equity hedge ratio reduced toward lower bound (`0–20%`).

## 3. Output Severity Grading
- **P0 (CIO Dealbreaker):** Economically false output, sign inversion, floating-rate bug, or failed Historical Acid Test.
- **P1 (Quant/Model Weakness):** Linear crisis dilution, double-counting factors, variance compression, currency mismatch, or missing roll-risk caveat.
- **P2 (Hardcode / Wiring Loophole):** Static values posing as live calculations, broken cross-pillar sync, or stale Brief export.
- **P3 (Polish / Edge Case):** Rounding drift, slider UX traps, missing tooltip formulas, or test coverage gaps.
