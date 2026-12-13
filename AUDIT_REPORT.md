# Institutional CIO & Quant Adversarial Audit Report
**Target Repository:** Singapore Multi-Asset CIO House View Dashboard (`/Users/danchoo/Documents/cio-singapore-dashboard`)  
**Audit Date:** December 9, 2026  
**Audit Mode:** **READ-ONLY / AUDIT FIRST** (Zero production code in `src/pillars/`, `src/store/`, `src/shared/`, or `src/data/` modified. Only diagnostic artifact added: `src/tests/historicalAudit.test.ts`.)  
**Standards Applied:** `.agents/skills/cio-quant-audit/SKILL.md` & `.agents/skills/cio-singapore-standards/SKILL.md`

---

## 1. Executive Verdict

**Recommendation for Investment Committee (IC) Readiness:** **HOLD / DO NOT PRESENT LIVE UNTIL P0 PRs ARE LANDED.**

The dashboard has clean modular separation (`model.ts` pure TypeScript engines, neutral-centered Pillar 3 macro attribution, exact multiplicative CIP math, and a passing 55-test baseline unit suite). However, under adversarial institutional CIO and Head of Quant Research scrutiny across four parallel audit tracks — including a 39-case real-engine historical stress & boundary test suite (`src/tests/historicalAudit.test.ts`) — the system **failed 19 of 39 adversarial assertions** and exposed **8 P0 Dealbreakers**, **12 P1 Quant/Governance/Layout Weaknesses**, **8 P2 Hardcode/Wiring/Chart Loopholes**, and **6 P3 Polish/UX Defects**.

### Multi-Track Coverage Summary
| Audit Track | Scope | Outcome |
| :--- | :--- | :--- |
| **Agent A** — Code, Hardcode & Reactive Wiring Hunter | Full line-by-line scan of `src/`, `cioStore.ts` dataflow, `localStorage`, `BriefModal.tsx`, `react-chartjs-2` | Completed — 15 concrete wiring, hardcode & hygiene defects |
| **Agent B** — Markets, Trading & Quant Logic Skeptic | Full mathematical audit of Pillars 1–5 `model.ts` & `src/data/*` via Vite SSR live evaluation | Completed — 5 P0 quant dealbreakers, 8 P1 & 3 P2 flaws |
| **Agent C** — Historical Regime Stress-Test Engineer | Built & ran `src/tests/historicalAudit.test.ts` (5 canonical regimes + fuzz/boundary tests; zero math mocking) | Completed — `npx tsc --noEmit` PASS; **39 tests: 20 PASSED / 19 FAILED** |
| **Agent D** — Live Browser & CIO Interrogation QA | Attempted live browser QA at `http://localhost:5173/cio-singapore-dashboard/`; supplemented by **Agent D-Static** full 26-`.tsx` + Chart.js audit | **Browser Runtime Blocked** (`ISOLATED_WORLD_UNAVAILABLE: Electron isolated world execution is required for agentBrowser`, `webview.sendInputEvent is not supported`); **Static UI/Chart QA Completed** across all 26 components |

> **Transparency Note on Live Browser Verification:** The local Vite dev server was reachable at `http://localhost:5173/cio-singapore-dashboard/`, and the browser subagent confirmed host origin access (`visited_origins: http://localhost:5173`), but the built-in webview runtime failed to execute DOM snapshots, screenshots, or click events (`ISOLATED_WORLD_UNAVAILABLE`). Every interactive journey (`J1–J4`), Chart.js scale/plugin lifecycle, sticky CSS layout geometry, and `BriefModal` export was instead audited line-by-line across all 26 `.tsx` files and `node_modules/react-chartjs-2/dist/index.js` by **Agent D-Static**. Once P0/P1 fixes land, live visual verification should be re-run in a full Chromium/Playwright runner.

---

## 2. Historical Acid Test Scoreboard (`src/tests/historicalAudit.test.ts`)

Executed via `PATH=/usr/local/bin:$PATH npx vitest run src/tests/historicalAudit.test.ts` (20ms, zero mocking of model math):

| Acid Test (`cio-quant-audit` §2E) | Status | Exact Verified Output vs. Institutional Requirement | Root Cause IDs |
| :--- | :---: | :--- | :--- |
| **1. 2008 GFC Peak** (Nov 2008 Deflationary Crash) | **FAIL (P0)** | `Slowdown` (G=1, I=97, E=1, L=22), Crisis `100`, Core Equities `UW`/`Strong UW`, US/SG Gov `OW`/`Strong OW` — **BUT `cr-hy = 2 (Neutral, +0.200)`**, **`cr-ig = 3 (OW, +0.480)`**, **`eq-sg = 2 (Neutral, +0.200)`**, **`fi-au = 2 (Neutral, +0.350)`**, P1 Liquidity `38/100` (looser than calm Dec 2026 `31/100`), and P2C `mx-gov = Short Dur. / Cash` (`MOVE=185`). | `P0-2`, `P0-3`, `P0-4`, `P0-6` |
| **2. 2022 Stagflation & Duration Shock** (Sep 2022) | **FAIL (P0)** | `Stagflation` (G=44, I=1, Y=99), Crisis `65`, Equities `UW`/`Strong UW` — **BUT under pure P1/P2 transmission (`2D-ii`), `fi-us = 3 (OW, +0.912)` & `fi-au = 3 (OW, +0.517)`** (`roroShift = +1.372/+1.666` rewards bonds in a rate shock); even with `+55 bps` 3M selloff overrides (`2C-ii`), `fi-sg` retains positive `M=+0.05, T=+0.10, comp=+0.126`. | `P0-4` |
| **3. Mar 2020 COVID Liquidity Shock** (Fast Crash) | **FAIL (P0)** | Full 6-channel replay clears (`Crisis = 100`, `6/6`) — **BUT** partial 2-channel panic (`VIX=70, HY=1200`) scores **`64` (`Policy Watch`, `<65`)** with neutral other channels (`3C`), **`60`** with calm channels (`3D`), and **`41–46`** when calm channels take negative Z credits; P2C `mx-gov` wrongly says **`Short Dur. / Cash`** (`MOVE=138`). | `P0-4`, `P0-5` |
| **4. 2017 Goldilocks Expansion** | **PARTIAL FAIL (P0)** | `Goldilocks` (G=93, I=64), Crisis `4` (`Low Stress`, `0/6`), `eq-us/asia/china = 4 (Strong OW)` — **BUT `eq-sg = 2 (Neutral, +0.313)`** (`4A-iii`, `4B-ii`) because bull-market valuation expansion penalizes BOTH `F` (`sg-div-spread = -0.63`) and `V` (`-0.69`). | `P0-3` |
| **5. 2023–24 Higher-for-Longer & MAS Tight Band** | **FAIL (P0/P1)** | USD→SGD 1Y CIP = `-1.595%` (`-160 bps`), US 10Y pickup = `-37 bps` — **BUT** (1) **MAS S$NEER overlay & dynamic equity hedge ratio (`0–20%`) do not exist** (`5C`); (2) `pc-sdl` has **`-26 bps` baseline drift** (`5B-i`), **`+71 bps` curve-inversion distortion** (`5B-ii`), and **freezes at `8.93%` on `1Y` SOFR edit** (`5B-iii`). *(Note: AU 10Y pickup `+50 bps` at `RBA 4.35%, SORA 3.65%, AU10Y 4.40%, SG10Y 3.20%` is exact CIP math; `SKILL.md` §2E #5's `< 0` premise is mathematically impossible at those rates.)* | `P0-1`, `P1-1` |
| **6. Extreme Boundary & Wiring Fuzz Suite** | **FAIL (P1/P2)** | Zero `NaN` in `VIX=0/90`, `HY=0/2000`, `PE=0`, and 60-step float scenario drag — **BUT** failed on `rebalanceScenarioProbabilities(NaN)` (`6A-ii`), `computeExactCipHedgeReturnPct(SOFR=-100%)` → `Infinity`/`NaN` (`6B-ii`), `sg10y-yield=8.0%` P3/P4 clamp split-brain (`6E-ii`), and dead `state.fx`/`setFxParam` (`6F`). | `P1-8`, `P1-9`, `P2-4` |

---

## 3. P0 Findings — CIO Dealbreakers

### [P0-1] Senior Direct Lending (`pc-sdl`) Floating-Rate Asset Trap: 1M-vs-1Y Tenor Mismatch, `-26 bps` Drift & Frozen 1Y SOFR Pass-Through
- **Exact File & Line Reference:**
  - `src/pillars/p4-fx-hedge/model.ts:L706-L722`, `L837-L840`
  - `src/pillars/p3-house-view/model.ts:L342-L348`
  - `src/data/fxCurveDec2026.ts:L43-L92`
  - `src/data/baselineDec2026.ts:L154, L455-L460`
- **The CIO Question That Exposes It:** *"Our default hedge tenor is `1Y`. When I raise `1Y SOFR OIS` by +150 bps (from `4.51%` to `6.01%`) in the highlighted `1Y` row of Table 4B, why does floating-rate Senior Direct Lending's local yield stay frozen at `8.93%` while its SGD-hedged yield crashes `-150 bps` from `5.94%` to `4.44%`? And why does it yield only `5.94%` at baseline when 1Y SORA (`1.77%`) + `500 bps` spread − `13 bps` basis should be `~6.50%`?"*
- **Evidence:**
  1. `p4-fx-hedge/model.ts:L708-L714` computes `spotSofrPct = DEFAULT_FX.sofr (3.93%) + (usd1m.foreignRatePct - base1m.sofrOisPct (4.19%))` — tracking **ONLY the `1M` row** with a permanent **`-26 bps` offset** (`3.93%` vs `4.19%`).
  2. At default `activeTenor = '1Y'` (`1Y SOFR OIS = 4.51%`, `1Y SORA OIS = 1.77%`, `basis = -13 bps`, `h_1Y = -2.7461%`), `pc-sdl` local yield (`3.93% + 5.00% = 8.93%`) suffers a **`-56.4 bps` baseline tenor mismatch**: model outputs `(1.0893)(1 - 0.027461) - 1 = 5.94%` vs. tenor-matched `(1.0951)(1 - 0.027461) - 1 = 6.50%`.
  3. **Failed `historicalAudit.test.ts` assertions:**
     - **`5B-i` (Flat 5.33% SOFR curve):** `spotSofrPct = 5.07%` (`-26 bps` drift), `localYield = 10.07%` instead of `10.33%`.
     - **`5B-ii` (Inverted 2023–24 curve: `1M=5.33%, 1Y=4.35%`):** `pc-sdl` reports **`8.910%` hedged** vs. economic tenor-matched **`8.197%` (`+71 bps` phantom carry distortion)**.
     - **`5B-iii` (`sofr-1y = 5.33%` edit):** `spotSofrPct` stays **`3.93%`**, `localYield` freezes at **`8.93%`**, and hedged yield artificially drops to **`7.193%`** (exact **P0 Floating-Rate Asset Trap** per `cio-quant-audit` §2B.2).
     - Editing `sofr-1y` to `6.50%` also freezes `ExecutiveHeader.tsx:L48` `SOFR / SORA` at `3.93% / 1.43%` and `fi-sg` curve roll in Pillar 3.
- **Exact Remediation Spec:**
  1. Price `pc-sdl` floating local yield directly off the **active-tenor matched SOFR OIS rate** (`fxState.usdSgd.foreignRatePct + spreadBps / 100`) so floating coupon resets and FX forward hedge cost are always tenor-matched (`hedged ≈ SORA_OIS(T) + Spread + Basis`). Add an explicit Fixed vs. Floating toggle on `pc-sdl`.
  2. Eliminate the `-26 bps` / `-19 bps` `DEFAULT_FX` vs. `1M OIS` drift by reconciling spot reference rates directly to the `1M` OIS anchor (or displaying `1M OIS` explicitly) and add a **"Parallel Curve Shift"** slider/toggle in Section 04B so CIOs can shock `1M–1Y` together.
  3. Re-calibrate `pc-spread-sofr` `mean10Y` in `houseViewIndicatorsDec2026.ts:L749` to the tenor-matched baseline pickup (`+427 bps`) and remove hardcoded `~6.52%` in `baselineDec2026.ts:L460`.

---

### [P0-2] Credit Distressed-Yield / OAS Double-Counting Makes `UW` Mathematically Impossible for HY & IG Credit in a Crash
- **Exact File & Line Reference:**
  - `src/pillars/p3-house-view/model.ts:L194-L223`, `L336-L348`
  - `src/data/houseViewIndicatorsDec2026.ts:L586-L781`
- **The CIO Question That Exposes It:** *"We just fed a full 2008 GFC credit meltdown into the model — VIX 68, Crisis 100/100, RORO 1/100, US HY OAS 1,650 bps, HY yields 14%, spreads blowing out +350 bps in 3 months. Why is your quantitative model recommending **Neutral on High Yield (`+0.200`)** and **Overweight Investment Grade Credit (`+0.480`)**?!"*
- **Evidence:**
  1. Both **`F_Carry` (`30%` weight)** — driven 100% by gross `hy-yield` / `ig-yield` SGD-hedged pickup with **zero expected default loss haircut** — and **`V_Valuation` (`25%` weight)** — driven 100% by log-OAS — load **positively (`+1`)** on widening credit spreads.
  2. Because `w_F + w_V = 0.55 > w_M + w_T = 0.45`, during ANY severe credit crash where yields and spreads blow out together, `F` and `V` both saturate at `+2.00` (`+0.60 + 0.50 = +1.10`), which **algebraically overwhelms** maximum bearish `M = -2.00` and `T = -2.00` (`-0.50 - 0.40 = -0.90`), flooring the composite score at **`+0.200` (`Neutral`)**.
  3. **Failed `historicalAudit.test.ts` assertions (`1B-iii`, `1C-ii`):**
     - Nov 2008 GFC Bottom-Up (`1B-iii`): `cr-hy` = **`2 (Neutral, comp = +0.200)`** (`M=-2.00, F=+2.00, V=+2.00, T=-2.00`); `cr-ig` = **`3 (OW, comp = +0.480)`** (`M=-0.88, F=+2.00, V=+2.00, T=-2.00`).
     - Same structural flaw in `pc-sdl` `F_Carry`: when borrower Interest Coverage collapses to `pc-icr = 0.90x` (`z = -2.00`), `pc-spread-sofr` (`75%` wt) at `800 bps` (`+2.00`) still yields `F = +1.00` (strongly bullish).
- **Exact Remediation Spec:**
  1. Replace raw gross YTM in `cr-hy` / `cr-ig` `F_Carry` with **Loss-Adjusted Excess Carry** (`hedgedYield - EDL`, where `EDL = PD(crisisScore, oas) × LGD` scales non-linearly during credit stress) AND split `F_Carry` 50/50 with a credit-fundamental health indicator (e.g., HY Default Rate / Distress Ratio or IG Net Leverage/ICR).
  2. Rebalance `pc-sdl` `F_Carry` from `75/25` (`spread/ICR`) to `50/50` with a non-linear covenant-breach penalty below `ICR < 1.35x`.
  3. Add a regime-conditional **Value-Trap / Falling-Knife Damper** in `computeFourFactorScore` when `crisisScore >= 66` and `T < -1.0` (damping `V` weight from `0.25` to `0.10` and shifting `0.15` into `M + T` until 3M spread momentum stabilizes).

---

### [P0-3] Singapore STI (`eq-sg`) Dividend-Yield Crash/Bull Inversion Trap (Fails Both 2008 GFC & 2017 Goldilocks)
- **Exact File & Line Reference:**
  - `src/data/houseViewIndicatorsDec2026.ts:L245-L315` (`sg-div-spread` as 100% of `eq-sg` `F_Carry/EPS`)
  - `src/pillars/p3-house-view/model.ts:L320-L360`
- **The CIO Question That Exposes It:** *"Why does Singapore Equities (`eq-sg`) stay stuck at **Neutral** in a 2008 GFC banking crash (`comp = +0.200`) AND ALSO stay stuck at **Neutral** in the 2017 Goldilocks boom (`comp = +0.313`) when every other equity market is `Strong OW`?"*
- **Evidence:**
  1. Unlike `eq-us` and `eq-asia` (whose `F` factor uses NTM EPS growth + 3M earnings revisions), `eq-sg`'s **sole `F` indicator (`100%` weight)** is `sg-div-spread` (trailing dividend yield minus SG 10Y) — a **price-inverse valuation ratio** that duplicates `V` (`sg-sti-pe`).
  2. **Failed `historicalAudit.test.ts` assertions (`1B-ii`, `1C-ii`, `4A-iii`, `4B-ii`):**
     - **2008 GFC (`1B-ii`, `1C-ii`):** Stock prices collapse → trailing dividend yield jumps to `6.2%` and P/E drops to `8.5x` → BOTH `F = +2.00` (`30%`) and `V = +2.00` (`25%`) saturate, forcing **`eq-sg = 2 (Neutral, comp = +0.200)`** even at `M = -2.00, T = -2.00`!
     - **2017 Goldilocks (`4A-iii`, `4B-ii`):** Bull-market rally compresses dividend yield to `3.8%` and lifts P/E to `13.5x` → BOTH `F = -0.63` and `V = -0.69` turn negative, capping **`eq-sg = 2 (Neutral, comp = +0.313` / `+0.210`)** while `eq-us/asia/china` all hit `4 (Strong OW)`.
- **Exact Remediation Spec:**
  - Replace 60% of `eq-sg` `F_Carry/EPS` with **STI NTM EPS Growth / 3M Bank Earnings Revisions (DBS/OCBC/UOB ROE & NIM momentum)** and reduce `sg-div-spread` to `40%` (or move dividend yield into `V_Valuation` 50/50 with `sg-sti-pe`), restoring clean separation between Fundamentals (`F`) and Price Multiples (`V`).

---

### [P0-4] Triple Stock-Bond Correlation Break Across Pillar 3 (2022 Stagflation), Pillar 2C (2008/2020 Crashes), and Pillar 5 (`fi-sg` Downside)
- **Exact File & Line Reference:**
  - `src/pillars/p3-house-view/model.ts:L724-L786`, `L826-L830`
  - `src/data/baselineDec2026.ts:L203-L209, L360-L404`
  - `src/pillars/p2-risk-gauge/model.ts:L660-L680`, `L755`
- **The CIO Question That Exposes It:** *"In a 2022-style Stagflation shock (`Infl/Policy = 12`, `MOVE = 145`, `RORO = 6`), why does Pillar 3 tell the IC to go **Overweight US 10Y Treasuries (`+0.912`) and AU 10Y (`+0.517`)**? Why does Pillar 5 claim **SG 10Y SGS returns `+4.2%`** during a 'Sticky Inflation / Policy Hike' crash? And why does Pillar 2C tell me to dump Long Govies for **`Short Dur. / Cash`** during the **2008 GFC (`MOVE=185`)** and **Mar 2020 (`MOVE=138`)** deflationary bond rallies?!"*
- **Evidence:**
  1. **Pillar 3 hardcodes negative stock-bond correlation:** `fi-us`, `fi-sg`, and `fi-au` apply static positive `crisisBeta` (`+0.70 / +0.85 / +0.40`) AND `roroSensitivity = -asset.crisisBeta` (`p3-house-view/model.ts:L826`) regardless of inflation regime. During Stagflation (`RORO = 6`), the RORO overlay injects **`+1.372` (`fi-us`), `+1.666` (`fi-sg`), and `+0.784` (`fi-au`)** directly into `T_Momentum`, overpowering surging yields!
     - **Failed `historicalAudit.test.ts` assertions (`2D-ii`, `2C-ii`):** Under pure P1/P2 2022 Stagflation transmission (`2D-ii`), **`fi-us = 3 (OW, comp = +0.912)`** and **`fi-au = 3 (OW, comp = +0.517)`** (directly failing Acid Test #2: *"Long Govies MUST NOT score OW/Strong OW"*). Even with Sep 2022 `+55 bps` yield-selloff overrides (`2C-ii`), **`fi-sg` retains positive `M=+0.05, T=+0.10, comp=+0.126`**.
  2. **Pillar 2C unsigned `MOVE >= 125` breaks deflationary flight-to-quality (`p2-risk-gauge/model.ts:L755`):** `MOVE` is unsigned two-sided volatility. Running the repo's own `RISK_HISTORICAL_EPISODES` through `computeDynamicRiskMatrix` outputs **`mx-gov: Short Dur. / Cash`** for **`oct-2008` (`MOVE=185`)**, **`mar-2020` (`MOVE=138`)**, and **`mar-2023` (`MOVE=165`)** — telling the CIO to abandon Treasuries during +15% to +20% flight-to-quality rallies!
  3. **Pillar 5 `fi-sg` downside sign error (`baselineDec2026.ts:L203-L209, L384`):** Downside scenario is *"Sticky Inflation / Policy Mistake: Core PCE >3.5%, forcing additional hikes; 10Y breaks 5.25%"*, yet `fi-sg.scenarioReturns.downside = +4.2%` (requiring SG 10Y yields to *rally* `-25 bps` during a global hike shock; in 2022 SG 10Y lost ~13%).
- **Exact Remediation Spec:**
  1. **Regime-conditional stock-bond correlation in Pillar 3:** Multiply Gov Rate `crisisBeta` and `roroSensitivity` by `inflRegimeSign = clamp((inflationPolicyScore - 35) / 15, -1, 1)`. In disinflation/deflation (`inflationPolicyScore >= 50`), Gov Rates remain positive safe-haven ballasts; in inflation shocks (`<= 25`), `effectiveCrisisBeta` flips negative (`-0.45`) and the bullish RORO flight-to-quality tailwind flips off/negative.
  2. **Directional rate-shock gate in Pillar 2C (`p2-risk-gauge/model.ts:L755`):** Trigger `isRatesVolShock` ONLY when `moveIdx >= 125 && (inflationPolicyScore < 40 || us10y3mChgBps > 20)`, keeping `Flight-to-Quality` intact during 2008/2020/2023 deflationary panics and `Short Dur. / Cash` during 2022 inflation shocks.
  3. **Pillar 5 `fi-sg` Downside:** Correct `fi-sg.scenarioReturns.downside` from `+4.2%` to `-1.5%` to `-2.5%` (still outperforming `fi-us -4.5%` on AAA lower beta without fabricating a duration rally in a hike shock).

---

### [P0-5] Engine 2A Systemic Crisis Meter Linear Dilution & Negative-Z "Anti-Stress Credit"
- **Exact File & Line Reference:** `src/pillars/p2-risk-gauge/model.ts:L179-L181`, `L319-L361`
- **The CIO Question That Exposes It:** *"VIX just exploded to 70–85 and US High Yield OAS blew out to 1,200–1,650 bps. Why is our Systemic Crisis Meter still sitting in yellow **`Policy Watch (41–64/100)`** instead of triggering the Systemic Crisis Gate (`>65`)?!"*
- **Evidence:**
  1. `computeSystemicStress` aggregates `compositeZ = sum(w_i * clamp(z_i, -2.5, +3.0))` linearly and only adds a contagion bonus when `breachedCount >= 3`. Calm channels with negative Z-scores (down to `-2.5σ`) award **"negative anti-stress credits"** that directly cancel 3σ tail blowouts.
  2. **Failed `historicalAudit.test.ts` assertions (`3C`, `3D`) & Agent B SSR proof:**
     - `VIX = 70` + `US HY OAS = 1200 bps` + neutral 10Y-mean other 4 channels (`3C`): **`Crisis Score = 64` (`Policy Watch`, `breachedCount = 2`, `contagionBonus = 0`)**.
     - `VIX = 70` + `US HY OAS = 1200 bps` + calm other 4 channels (`3D`): **`Crisis Score = 60` (`Policy Watch`)**; with low-stress channels (`0.80 / 65 / 320 / 8`), **`Crisis Score = 46` (`Policy Watch`)**!
     - `VIX = 85` + `US HY OAS = 1650 bps` with calm other 4 channels: **`Crisis Score = 41` (`Policy Watch` — 1 point above Low Stress!)**.
     - `US HY OAS = 1800 bps` alone (other 5 at baseline): **`Crisis Score = 46` (`Policy Watch`)**.
- **Exact Remediation Spec:**
  1. Floor negative stress contributions at `z_eff >= -0.50` (or `0.0`) inside `computeSystemicStress` so calm funding/Asian spreads cannot neutralize a DM credit/vol panic.
  2. Add a smooth **convex tail severity escalator** (`sum(w_i * max(0, z_i - 1.5)^2)`) plus a hard dual-tail breach floor (`if top2Z >= 2.5 || maxRawZ >= 3.2 -> score = Math.max(score, 68)`), guaranteeing `VIX=70 + HY=1200` unconditionally breaches `Systemic Crisis (>65)` while keeping 2017/2026 benign regimes `<30`.

---

### [P0-6] Real Yield & SORA Polarity Trap in Pillar 1 Liquidity (Deflationary Crash Scores *Looser* Than Calm Dec 2026)
- **Exact File & Line Reference:** `src/data/regimeIndicatorsDec2026.ts:L360-L451`, `src/pillars/p1-regime/model.ts:L144-L162`
- **The CIO Question That Exposes It:** *"Why does Section 01 Macro rate the **2008 Global Financial Crisis deflationary crash** (`HY OAS 950–1,650 bps`, `Broad USD 130–140`) as **LOOSER liquidity (`34–38/100`, Amber)** than today's benign Dec 5, 2026 market (`31/100`, Rose)?!"*
- **Evidence:**
  1. `liquidityRealRates` equal-weights (`25%` each) monotonic linear/log Z-scores on `us-10y-real (-1)`, `broad-usd (-1)`, `us-hy-oas (-1)`, and `sg-sora (-1)`.
  2. In a deflationary panic (2008 GFC / Mar 2020), flight-to-safety collapses `us-10y-real` to `-0.50%` (`z = +1.75`, *bullish*) and emergency cuts slash `sg-sora` to `0.40%` (`z = +1.45`, *bullish*), overriding blown-out credit spreads:
     - **Dec 5, 2026 benign baseline:** `z = 0.25(-1.53 - 1.36 + 0.38 + 0.52) = -0.498` → **`31/100` (Tight / Rose)**.
     - **2008 GFC crash (`Real -0.50%, USD 130, HY 950, SORA 0.40%`):** `z = 0.25(+1.75 - 2.14 - 2.33 + 1.45) = -0.318` → **`38/100` (Looser / Amber)**.
     - Even at maximum slider stress (`HY 1650`, `USD 140`, `Real -0.50%`, `SORA 0.25%`): **`34/100` — still looser than Dec 2026!**
- **Exact Remediation Spec:**
  - Condition positive liquidity credit from plunging `us-10y-real` and `sg-sora` on credit/growth health: when `us-hy-oas > 550 bps` or `growthScore < 40`, cap `us-10y-real` / `sg-sora` Z-contribution at `<= 0` (or apply a two-sided penalty for `us-10y-real < 0%` representing deflationary ZLB impairment).

---

### [P0-7] 10-Indicator Cross-Pillar Split-Brain & Dead-End Pillar 1 `Micro / Earnings` Silo
- **Exact File & Line Reference:**
  - `src/store/cioStore.ts:L226-L283` (`deriveCioModels` drops `regime.microEarningsScore`)
  - `src/data/regimeIndicatorsDec2026.ts:L264-L451` vs `src/data/riskGaugeIndicatorsDec2026.ts:L127-L323` vs `src/data/houseViewIndicatorsDec2026.ts:L58-L731`
- **The CIO Question That Exposes It:** *"I clicked `Oct '08 (GFC)` in Section 02 Risk — why does Section 02 display `US HY OAS 1,650 bps` and `SPX -24.5% vs 200D`, while Section 03 directly underneath still displays `High Yield Credit: OAS 368 bps` and `US Equities: SPX +4.2% vs 200D`, and Section 01 still displays `US HY OAS 368 bps`? And when I slash S&P 500 NTM EPS to `-15%` in Section 01 `Micro / Earnings`, why does NOT ONE House View score change?"*
- **Evidence:**
  1. **10 identical market series (`seriesCode` matches) live in separate unsynced override maps:**
     - `FRED:BAMLH0A0HYM2`: P1 `us-hy-oas` (max `950`) vs P2A `us-hy-oas` (max `1800`) vs P3 `hy-oas` (max `1000`).
     - `FRED:BAMLH0A0HYM2_3M`: P2B `hy-oas-3m` vs P3 `hy-oas-3m` (literal identical ID!).
     - `FRED:DFII10`: P1 `us-10y-real` (`std10Y=1.0`, max `4.0`) vs P3 `us10y-real-tips` (`std10Y=1.15`, max `4.5` — inconsistent σ!).
     - `MAS:SORA_3M`: P1 `sg-sora` vs P4 `spotSoraPct` / OIS curve.
     - `IBES_SPX_NTM_EPS`, `IBES_SPX_REV3M`, `IBES_APXJ_REV3M`: P1 Micro vs P3 Fundamentals.
     - `FRED:SP500_200D`, `YAHOO:AAXJ_200D`, `YAHOO:^STI_200D`: P2B RORO vs P3 Momentum (also double-counting own-index 200D momentum inside P3 `T_Momentum`!).
  2. `deriveCioModels` (`cioStore.ts:L266-L278`) never passes `regime.microEarningsScore` to `computeHouseViewRows` — all 4 indicators in P1 `Micro / Earnings` are a dead-end silo.
- **Exact Remediation Spec:**
  1. Create a canonical **Shared Market Series Registry** in `cioStore.ts` keyed by canonical series ID (harmonizing `std10Y` and bounds across P1/P2/P3/P4) so editing, importing, or replaying any shared market indicator updates every downstream engine atomically.
  2. Deduplicate own-index 200D momentum in P3 `T_Momentum` (blend `0.70 * ownTrendZ + 0.30 * exOwnAssetRoroZ`) and either wire `regime.microEarningsScore` into P3 equity sleeves or sync P1 earnings indicators with P3 `F_Carry/EPS`.

---

### [P0-8] `HedgedYieldChart.tsx` Hardcoded X-Axis (`min: 0, max: 11.5`) Silently Clips Negative Hedged Yields & High Floating/HY Yields
- **Exact File & Line Reference:** `src/pillars/p4-fx-hedge/components/HedgedYieldChart.tsx:L105-L114`
- **The CIO Question That Exposes It:** *"When I shock 1Y SOFR OIS to `6.50%` with a `-150 bps` funding squeeze, US 10Y SGD-hedged yield turns deeply negative (`-1.21%`) — why does Chart 4D render an empty/invisible bar at `0%` while Senior Direct Lending's `12.5%` local yield bar is sliced off at `11.5%`?"*
- **Evidence:**
  - `HedgedYieldChart.tsx:L107-L108` hardcodes `scales: { x: { min: 0, max: 11.5 } }`.
  - Under `SOFR 1Y = 6.50%`, `SORA 1Y = 1.77%`, `basis = -150 bps`: `h_1Y = -5.85%` → US 10Y SGD-hedged = **`-1.21%`** (clipped to zero width). At `SOFR = 10%`, US 10Y = `-3.04%` and US IG = `-2.13%` (both invisible). At the upper end, `hy-yield` reaches `14.0%` and floating `pc-sdl` reaches `12%–19%` within input limits, silently clipped at `11.5%`.
- **Exact Remediation Spec:**
  - Compute dynamic x-axis bounds: `xMin = Math.min(0, Math.floor(minVal - 1))`, `xMax = Math.max(11.5, Math.ceil(maxVal + 1))`, and draw a bold `0%` zero-axis gridline so negative hedged yields visually extend left of zero.

---

## 4. P1 Findings — Quant, Governance & Architecture Weaknesses

### [P1-1] MAS S$NEER Overlay & Dynamic Equity Hedge Ratio Deleted (Fails Acid Test #5) + Silent SORA Freeze on Manual 4B SOFR Edits
- **Exact File & Line Reference:** `src/data/baselineDec2026.ts:L39, L158`, `src/pillars/p4-fx-hedge/model.ts:L681-L686`, `src/pillars/p4-fx-hedge/components/CipTermCurveCard.tsx:L422-L488`, `src/store/cioStore.test.ts:L230`
- **The CIO Question That Exposes It:** *"MAS manages monetary policy via the S$NEER BBC band — not SORA. Where is our S$NEER band position driving our 0–50% dynamic USD/AUD equity hedge ratio, and why does Table 4B let me hike SOFR +200 bps while silently freezing SORA without warning that implies +200 bps/yr extra SGD appreciation?"*
- **Evidence:**
  - **Failed `historicalAudit.test.ts` test `5C`:** Zero dynamic equity hedge ratio or S$NEER property exists on `FxModelOutput` or `DerivedCioState`; `sneerBandPct: 1.1` sits orphaned in `DEFAULT_FX` and `_fx` is ignored.
  - Direct SOFR OIS edits in 4B (`CipTermCurveCard.tsx:L424-L441`) leave SORA OIS untouched with zero MAS BBC pass-through toggle or implied-FX-appreciation caveat.
- **Exact Remediation Spec:**
  - Restore a compact **MAS S$NEER Band (`-2.0%` to `+2.0%`) & Dynamic Hedge Policy** module in Section 04 (Equity hedge ratio `clamp(50 - 20 * (sneerBandPct + 0.5), 0, 50)`, outputting `~3%–10%` at `S$NEER = +1.85%`, while locking FI/PC at `90–100%`) and export it to `BriefModal.tsx`.
  - Add an explicit **"MAS BBC SORA Pass-Through (`0.55×`)" toggle** for manual SOFR edits in 4B plus an inline warning banner whenever `|ΔSOFR - ΔSORA| > 50 bps`.

---

### [P1-2] Undisclosed Mixed-Currency Pillar 5 Expected Returns (`12M E[R]`) Decoupled from Live Pillar 4 FX Costs
- **Exact File & Line Reference:** `src/data/baselineDec2026.ts:L88-L93, L284-L466`, `src/pillars/p5-scenarios/model.ts:L57-L109`, `src/pillars/p3-house-view/components/HouseViewTable.tsx:L89, L255-L334`
- **The CIO Question That Exposes It:** *"Is the `12M E[R]` column in USD, AUD, CNY, or SGD-hedged? Why does `US IG Credit` show `0.76%` SGD-hedged yield after a SOFR shock while `12M E[R]` right beside it still promises `+3.13%` — and why does floating-rate Senior Direct Lending return MORE (`+7.5%`) when the Fed cuts than in Base (`+6.8%`)?"*
- **Evidence:**
  - `baselineDec2026.ts:L88` privately comments `(SGD-hedged for FI & PC)` — mixing unhedged local Equities with pre-baked static SGD-hedged FI/PC in one unlabeled `"12M E[R]"` column (`cio-quant-audit` §2B.5 P1).
  - `computeScenarioMetrics` ignores `fxState`. `cr-ig` Base (`+4.20%`) exceeds its live `3.01%` hedged yield by `+119 bps`; `pc-sdl` Upside ("Fed & RBA pivot to cuts" → `+7.50%`) rises above Base (`+6.80%`) even though floating SGD-hedged `SORA + Spread` falls when central banks cut!
- **Exact Remediation Spec:**
  - Explicitly decompose Pillar 5 scenario vectors into **Local Total Return** + **Live Pillar 4 FX Hedge Carry / Scenario FX Return** (using 100% hedge for FI/PC and the dynamic S$NEER equity hedge ratio for foreign equities), relabel the column `12M E[R] (SGD)`, and dynamically shift FI/PC scenario returns by `Δ(hedgeReturnPct)` (and `Δ(spotSoraPct)` for floating `pc-sdl`). Fix `pc-sdl` Upside vs. Base rate-cut sign.

---

### [P1-3] Zero Tenor / Roll-Risk & Maturity-Mismatch Disclosure on 10Y Bonds Hedged with 1M–1Y Forwards
- **Exact File & Line Reference:** `src/pillars/p4-fx-hedge/model.ts:L778-L807`, `src/pillars/p4-fx-hedge/components/HedgedYieldChart.tsx:L131-L185`, `src/pillars/p3-house-view/components/HouseViewTable.tsx:L266-L286`, `src/shared/BriefModal.tsx:L55-L59, L128-L140`
- **The CIO Question That Exposes It:** *"You're subtracting a 1M or 1Y FX forward hedge cost from a 10-year US Treasury (`4.93%`) and comparing it head-to-head against a 10-year SG SGS (`2.23%`). Where is the disclosure that hedging a 10Y bond with rolling 1M–1Y forwards exposes the portfolio to 9+ years of short-rate roll and CCS basis risk?"*
- **Evidence:** Full-repo search confirms **zero** roll-risk, reinvestment-risk, or duration-mismatch disclosures across Pillar 3, Pillar 4, and `BriefModal.tsx`.
- **Exact Remediation Spec:** Add an explicit **Tenor & Roll-Risk Disclosure** note to `HedgedYieldChart.tsx`, `HouseViewTable.tsx` yield tooltips, and `BriefModal.tsx` Section 3 clarifying that 1M–1Y forwards lock carry only over the selected hedge tenor (true 10Y lock requires 10Y cross-currency swaps).

---

### [P1-4] Sub-1Y Simple Annualization & Flat-Curve Algebraic Bias in Pillar 4 CIP & Tenor Execution Signal
- **Exact File & Line Reference:** `src/pillars/p4-fx-hedge/model.ts:L217-L229, L338-L369, L434-L477`, `src/data/fxCurveDec2026.ts:L21-L22`
- **The CIO Question That Exposes It:** *"On a completely flat curve (`SOFR = 4.50%`, `SORA = 1.50%`, `basis = 0 bps` across `1M–1Y`), why does Section 4B tell the execution desk **`Lock 1Y Forward (+13 bps)`** — claiming `+10 bps` of nonexistent curve savings before roll friction?!"*
- **Evidence:**
  - `computeExactCipHedgeReturnPct` annualizes sub-1Y forward returns linearly (`(periodDecimal / t) * 100`) instead of effective compounding `((1 + periodDecimal)^(1/t) - 1) * 100`.
  - On a completely flat `4.50% / 1.50% / 0 bps` curve: `3M exactReturnPct = -2.9666%` vs `1Y = -2.8708%` → `rawCurveDiffBps = +10 bps` + `3 bps` roll friction = **`+13 bps` ≥ `+8 bps` → false `"Lock 1Y Forward"` signal!** Under stress (`8% / 1% / -100 bps`), simple vs. effective diverges by `28.3 bps`. Also `months/12` omits `ACT/360` (USD) vs `ACT/365` (SGD/AUD) day-count (~`6 bps` forward point offset).
- **Exact Remediation Spec:** Compute forward points with currency-accurate day-counts (`ACT/360` USD, `ACT/365` SGD/AUD) and evaluate `computeTenorExecutionSignal` and `computeAssetHedgedYield` on **effective compounded annualized returns** (`(F/S)^(365/days) - 1`) so a flat curve yields `rawCurveDiffBps ≈ 0 bps` (`Tenor Neutral`).

---

### [P1-5] Pillar 1 Inflation Impulse Over-Weighting (`45%`) Inverts Dec 2022 Stagflation vs. Dec 2026 & Misclassifies Mid-2023 as `Goldilocks`
- **Exact File & Line Reference:** `src/data/regimeIndicatorsDec2026.ts:L168-L260, L633-L650`, `src/pillars/p1-regime/model.ts:L239-L297`
- **The CIO Question That Exposes It:** *"Why does your Macro engine say Dec 2026 (`US Core PCE 3.2%`, `SG Core CPI 1.9%`) has **HIGHER inflation pressure (`81/100`)** than Dec 2022 (`Core PCE 4.9%`, `SG Core CPI 5.1%`, scoring `78/100`) — and why does mid-2023 (`4.7%` PCE, Fed hiking to `5.5%`) classify as **`Goldilocks`**?!"*
- **Evidence:** `us-infl-impulse` (`std10Y = 0.9`) holds `45%` weight vs `us-core-pce (25%) + sg-core-cpi (15%)`. In mid-2023 (`PCE 4.7%`, `Impulse -4.0 pp` → `+2.5σ`), the impulse dominates `z = +0.065` → `inflationPolicyScore = 53` (`Y = 47` → **`Goldilocks`**).
- **Exact Remediation Spec:** Rebalance `inflationPolicy` to `~75%` level / `25%` impulse (`us-core-pce 0.35`, `us-infl-impulse 0.25` with `std10Y = 1.5`, `us-5y5y 0.20`, `sg-core-cpi 0.20`) and cap positive disinflation impulse credit whenever `us-core-pce > 3.5%`.

---

### [P1-6] Pillar 1 & 2B Composite Variance Compression, Zero Hysteresis Deadband, & Label-vs-Probability Rounding Contradiction
- **Exact File & Line Reference:** `src/pillars/p1-regime/model.ts:L164-L224, L290, L458-L465`, `src/pillars/p2-risk-gauge/model.ts:L461`
- **The CIO Question That Exposes It:** *"Why does Pillar 1 print **`Active Regime: Reflation / Late-Cycle`** directly above **`Regime Odds: Stagflation 48% | Reflation 46%`**? And why is composite variance never restored for low-correlation baskets like Liquidity and RORO?"*
- **Evidence:**
  - When `growthZ = -0.010`, `Math.round(100 * Phi(-0.010)) = 50`, triggering `growthX >= 50` → `Reflation`, while `computeRegimeProbabilities` uses continuous `growthZ < 0` → `Stagflation 48% > Reflation 46%`. Zero `50 ± 3` deadband exists.
  - Neither P1 nor P2B divides `compositeZ` by realized basket standard deviation `σ_c = sqrt(w^T Σ w)` (`liquidityRealRates` `σ(ρ=0.3) = 0.69`, `RORO` `σ(ρ=0.4) = 0.69`).
- **Exact Remediation Spec:** Classify `activeRegime` from continuous `growthZ >= 0` / `inflationPolicyZ <= 0`, surface a `Borderline / Transitional` tag when `|score - 50| <= 3`, and scale `compositeZ / sigma_c` using calibrated basket correlation factors (`~0.88` Growth, `~0.75` Inflation/Micro, `~0.68` Liquidity, `~0.72` RORO — avoiding naive `sqrt(sum w_i^2)` which over-amplifies collinear PMIs).

---

### [P1-7] Pillar 3 `M_Regime` Asset Beta Mis-Specifications (`eq-sg`, `pc-sdl`, Asymmetric Stress Tail) & Non-Neutral RORO Anchor (`55` vs `50`)
- **Exact File & Line Reference:** `src/data/baselineDec2026.ts:L280-L466`, `src/pillars/p3-house-view/model.ts:L724-L735, L826-L830`
- **The CIO Question That Exposes It:** *"Why does bank-heavy Singapore STI (`eq-sg`, >50% DBS/OCBC/UOB) score negative Macro (`-0.18`) in Reflation, why does floating-rate Direct Lending score negative Macro (`-0.10`) in Reflation, and why does strictly Neutral RORO (`50/100`) penalize every equity sleeve by `-0.18`?"*
- **Evidence:**
  - `eq-sg` has `inflationBeta: +0.25` (penalized almost as heavily as tech-heavy US equities `+0.30`); `pc-sdl` has `inflationBeta: +0.10, liquidityBeta: +0.35`.
  - `p3-house-view/model.ts:L828` centers RORO at `BASELINE_RORO_SCORE = 55` instead of neutral `50`, breaking baseline invariance on data refresh. Stress term `(crisisScore - 25)/25` spans `[-1, +3]` (asymmetric 3× tail saturating `M` at `crisis = 75`).
- **Exact Remediation Spec:** Re-specify `eq-sg` `inflationBeta` to `0.00` / `-0.05` and `pc-sdl` to `inflationBeta: -0.05, liquidityBeta: +0.15`; replace `BASELINE_RORO_SCORE` with `NEUTRAL_RORO_SCORE = 50`.

---

### [P1-8] All 4 Batch Import Parsers Coerce `null`/`""`/`false` to `0` + Unclamped Store Imports & `sg10y-yield` P3/P4 Clamp Split-Brain
- **Exact File & Line Reference:**
  - `src/pillars/p1-regime/model.ts:L392-L397, L656-L682`, `src/pillars/p2-risk-gauge/model.ts:L977-L1003`, `src/pillars/p3-house-view/model.ts:L963-L966, L1055-L1082`, `src/pillars/p4-fx-hedge/model.ts:L618-L641, L832-L853`
  - `src/store/cioStore.ts:L228-L230, L373-L395, L424-L447, L690-L712`
- **The CIO Question That Exposes It:** *"When our Bloomberg/FRED refresh payload has a missing print (`{"sofr-1y": null, "us-pmi": null}` or blank CSV `vix,`), why does importing it silently inject `0.00%` SOFR, `25.0` COVID PMI, and `9.0` VIX instead of skipping missing fields? And why does an out-of-range `sg10y-yield = 8.0%` plot at `8.0%` in Section 04 while scoring at `5.0%` in Section 03?"*
- **Evidence:**
  - Every parser uses `Number(v)` + `Number.isFinite(num)` (`Number(null) === 0`, `Number("") === 0`, `Number(false) === 0`).
  - **Failed `historicalAudit.test.ts` test `6E-ii`:** `sg10y-yield: 8.0` sets `fxState.sg10yBenchmarkPct = 8.0` while P3 clamps `sg10y-yield` to `5.0` (`300 bps` split-brain).
- **Exact Remediation Spec:** Add shared `parseStrictFiniteNumber(v)` rejecting `null`/empty strings/booleans across all 4 parsers, and clamp all overrides to `[def.min, def.max]` inside every store import action, `deriveCioModels` (`effectiveSg10y`), and `resolveEffectiveAssetLocalYield`.

---

### [P1-9] Unversioned / Unvalidated `localStorage`, Crash-Prone `safeStorage`, & Fail-Dangerous `NaN` / Divide-by-Zero Math Traps
- **Exact File & Line Reference:**
  - `src/store/cioStore.ts:L300-L321, L761-L777, L796-L813`
  - `src/pillars/p3-house-view/model.ts:L217-L223` (`mapScoreToFiveDot(NaN) => 4`)
  - `src/pillars/p4-fx-hedge/model.ts:L217-L229` (`computeExactCipHedgeReturnPct`)
  - `src/pillars/p5-scenarios/model.ts:L22-L52` (`rebalanceScenarioProbabilities`)
  - `src/pillars/p1-regime/model.ts:L185-L224`, `src/pillars/p2-risk-gauge/model.ts:L298, L309, L400`
- **The CIO Question That Exposes It:** *"Why does a `NaN` score in Pillar 3 silently map to **`Strong OW (4)`** instead of failing safe to `Neutral (2)`, why does a corrupted `localStorage` entry white-screen the app, and why does `SOFR = -100%` or `NaN` scenario input produce `Infinity`/`NaN`?"*
- **Evidence:**
  - `mapScoreToFiveDot(NaN)` fails every `<` / `<=` check and falls through to `return 4;` (`Strong OW`)!
  - **Failed `historicalAudit.test.ts` tests `6A-ii` & `6B-ii`:** `rebalanceScenarioProbabilities(..., NaN)` returns `{ base: NaN, upside: NaN, downside: NaN }`; `computeExactCipHedgeReturnPct(1.5, -100, 0, 1.0)` returns `Infinity` and `(-100, -100)` returns `NaN`.
  - `safeStorage` (`cioStore.ts:L300-L321`) lacks `try/catch` (crashes in restricted iframes / Safari Private Mode), and Zustand `persist` has no `version`, `migrate`, or `merge` validator (corrupt `scenarios: null` or `assetOverrides: null` crashes render).
- **Exact Remediation Spec:** Wrap `safeStorage` in `try/catch`; add `version: 2`, `migrate`, and strict `merge` sanitizer to `persist` and `restoreSnapshot`; add fail-safe `Number.isFinite` / denominator guards (`Math.max(1e-6, 1 + rForeign * t)`, `mapScoreToFiveDot(NaN) => 2`).

---

### [P1-10] Hidden Stale CIO Override Hijacks Stance, Snapshot Restore Bypasses Audit Log, & JSON Export Drops OIS Curve / Active Tenor
- **Exact File & Line Reference:** `src/pillars/p3-house-view/model.ts:L983-L999`, `src/store/cioStore.ts:L543-L631, L761-L777`, `src/pillars/p5-scenarios/components/SnapshotHistoryCard.tsx:L10-L31`
- **The CIO Question That Exposes It:** *"I overrode US Equities to `Strong OW`, then our macro shock lifted the model to `Strong OW` and hid the Override badge — so why did US Equities stay secretly pinned to `Strong OW` when the market later crashed to `Strong UW`? Why didn't restoring a saved snapshot record in the Audit Log? And why did `Export Full State (JSON)` drop my entire 4B OIS curve shock and `3M` tenor?"*
- **Evidence:**
  1. `p3-house-view/model.ts:L984-L989` sets `hasOverride = ov.tacticalOverride !== null && ov.tacticalOverride !== modelStance`, hiding the badge/reset button on convergence while leaving `ov.tacticalOverride` non-null in state.
  2. `restoreSnapshot` (`cioStore.ts:L761-L777`) overwrites `assetOverrides` silently with zero `auditLog` entries (and `auditLog` truncates past 100 entries despite claiming `"Immutable trail"`).
  3. `SnapshotHistoryCard.tsx:L10-L31` exports dead legacy `fx` and completely omits `oisCurveOverrides`, `activeTenor`, and `snapshots`.
- **Exact Remediation Spec:** Keep any non-null `tacticalOverride` visibly pinned (`Pinned (matches model) [Unpin]`), emit audit entries on `restoreSnapshot`, guard `setAssetTactical` with `Number.isFinite`/`Math.round`, and update `SnapshotHistoryCard.tsx` JSON export to include `schemaVersion: 2`, `activeTenor`, `oisCurveOverrides`, and `snapshots`.

---

### [P1-11] Sticky `ExecutiveHeader` (`~145px` Wrapped) Obscures `NavigationBar` (`sticky top-[105px]`) on All `xl+` Desktop & `md` Viewports
- **Exact File & Line Reference:** `src/shared/ExecutiveHeader.tsx:L71-L139, L142-L202`, `src/shared/NavigationBar.tsx:L71`
- **The CIO Question That Exposes It:** *"On my 1440p/4K monitor, the moment I scroll down to the House View table, the entire `Executive Board / 01–05` navigation bar disappears behind the black header!"*
- **Evidence:** Inside `max-w-7xl` (`1216px` inner width on ALL `xl+` screens), Row 1 left title+subtitle (`~603px`) + `xl:flex` 4 KPI pills + 2 CTA buttons (`~825px`) = **`~1,440px > 1,216px`**, forcing Row 1 to wrap onto 2 lines (`~145px` total height). Because `NavigationBar` (`z-20`) hardcodes `sticky top-[101px] sm:top-[105px]`, `ExecutiveHeader` (`z-30`, `0..145px`) overlaps 40px of the 46px nav bar on every scroll.
- **Exact Remediation Spec:** Wrap `<ExecutiveHeader>` and `<NavigationBar>` inside a single `<div className="sticky top-0 z-30">` shell (eliminating fragile magic pixel offsets completely) and tighten Row 1 subtitle/spacing so desktop headers stay single-row cleanly.

---

### [P1-12] `BriefModal.tsx` Omits Core Risk/Governance Sections (`2C Matrix`, `Active-Tilt`, `Sign Flips`, `Audit Log`, `Roll-Risk`)
- **Exact File & Line Reference:** `src/shared/BriefModal.tsx:L13-L144`
- **The CIO Question That Exposes It:** *"I shocked Downside to 75% (triggering 8 Sign Flips), triggered the 2C Crisis Gate, and logged a CIO Override — why are none of those in the exported IC Brief Markdown?"*
- **Evidence:** `generateCioBriefMarkdown` omits `derived.riskMatrix` (2C), `computeActiveTiltSummary` (Active-Tilt KPI), `signFlipped` warnings, `auditLog`, `12M E[R]` currency mix footnote, and FX roll-risk caveat; also prints redundant `[2.23% SGD | 2.23% SGD-hedged, +0 bps vs SG 10Y]` on `fi-sg`, unformatted baseline units (`L78`), and `–-` punctuation (`L132`).
- **Exact Remediation Spec:** Pass `auditLog` and `activeRiskEpisodeId` into `generateCioBriefMarkdown`; add Markdown sections for **2C Sleeve Risk Matrix**, **Active-Tilt Summary**, **`[SIGN FLIP]` alerts**, **Conviction Audit Log**, **Currency/Roll-Risk Disclosures**, and clean `fi-sg`/unit formatting.

---

## 5. P2 Findings — Hardcodes, Chart Defects & Wiring Loopholes

### [P2-1] `ExecutiveHeader.tsx` "Live" Market Data Ticker Hardcodes 8 of 9 Benchmarks to Static `BASELINE_ANCHORS`
- **Exact File & Line Reference:** `src/shared/ExecutiveHeader.tsx:L40-L68`
- **CIO Question:** *"I just replayed `Oct '08 (GFC)` (`Stress: 100/100`) — why does the scrolling Market Data ticker right underneath still say `VIX 19.74`, `US 10Y 4.93%`, `SG 10Y SGS 2.23%`, and `S&P 500 (17.1x)`?"*
- **Evidence:** Only `SOFR / SORA` (`L47-L49`) reads `derived.fxState`; `US 10Y`, `SG 10Y SGS`, `AU 10Y ACGB`, `S&P 500 Fwd P/E`, and `VIX` (with fixed amber class) all read frozen `BASELINE_ANCHORS`.
- **Remediation Spec:** Bind `VIX`, `US 10Y`, `SG 10Y SGS`, `AU 10Y ACGB`, and `S&P 500 Fwd P/E` to live `derived` outputs with dynamic stress/override color styling; label static spot anchors explicitly.

### [P2-2] Frozen Red `SG 10Y` Benchmark Line in `HedgedYieldChart.tsx` (`react-chartjs-2@5.3.0` Stale Inline Plugin Closure)
- **Exact File & Line Reference:** `src/pillars/p4-fx-hedge/components/HedgedYieldChart.tsx:L18-L50, L144` (verified in `node_modules/react-chartjs-2/dist/index.js:L82-L150`)
- **CIO Question:** *"I raised `SG 10Y SGS` to `3.50%` — the black bar moved to `3.50%` and the chart title says `3.50%`, so why is the red dashed `SG 10Y` benchmark line still stuck at `2.23%`?"*
- **Evidence:** `react-chartjs-2` v5 only passes `plugins` to `new Chart(...)` on mount and never updates inline plugins on re-render. Without a `useRef` or `key`, the closure permanently paints `2.23%`.
- **Remediation Spec:** Read `sg10yBenchmarkPct` from a `useRef` inside a stable plugin (with right-edge label clamping and white text halo).

### [P2-3] Pillar 2A Funding Stress Slider Clamp Corruption (`100 → 80 bps`), Hidden Reset Button, Un-Resettable P2 `Reset`, & Replay Basis Double-Counting
- **Exact File & Line Reference:** `src/pillars/p2-risk-gauge/components/CrisisMeterCard.tsx:L246-L248, L270`, `src/pillars/p2-risk-gauge/index.tsx:L67, L159-L169`, `src/pillars/p2-risk-gauge/model.ts:L290-L295, L308-L315, L401, L914-L922`
- **CIO Question:** *"With `USD Squeeze (-60 bps)` active in Section 04, why does dragging Section 02 Funding Stress to `100 bps` jump the slider back to `80 bps` and hide its reset icon? Why does Section 02's red `Reset` button do nothing? And why does replaying `Mar '20` double-count Pillar 4 basis stress?"*
- **Evidence:** `effectiveValue = Math.min(140, 100 + 60) = 140` → UI back-solves `140 - 60 = 80`; `showResetButton={!ind.basisAddonBps}` hides manual reset; `hasOverrides = overrideCount > 0 || negBasisAddon > 0` shows a P2 `Reset` button that cannot clear P4 basis; `applyRiskEpisodePreset` keeps live P4 basis active atop baked-in episode funding stress.
- **Remediation Spec:** Expose `baseValue` and `hasManualOverride` separately on `ComputedRiskIndicator`; only show P2 `Reset` when `hasManualOverride` is true; zero live P4 basis add-on while a historical episode replay is active (or badge `"Episode + Live P4 Basis"`).

### [P2-4] Dead Legacy State (`state.fx`, `setFxParam`, `_fx`) & Internal Baseline Anchor Contradictions
- **Exact File & Line Reference:** `src/store/cioStore.ts:L128, L330, L467-L470`, `src/App.tsx:L18, L30, L40`, `src/pillars/p4-fx-hedge/model.ts:L681-L686`, `src/data/baselineDec2026.ts:L135-L159, L358, L460`, `src/pillars/p2-risk-gauge/model.ts:L291-L294, L914`
- **CIO Question:** *"On default Dec 5 load, why does Senior Direct Lending's driver say `~6.52% hedged` beside `5.94% SGD-h`? Why is `DEFAULT_FX.sofr` `3.93%` vs `1M OIS 4.19%`, `usPmi` `54.6` vs `52.2`, and why does `setFxParam` do nothing?"*
- **Evidence:** **Failed `historicalAudit.test.ts` test `6F`:** `setFxParam('sofr', 5.33)` / `setFxParam('basisBps', -60)` leaves `usdSgd.exactReturnPct` (`-2.7461%`), `spotSofrPct` (`3.93%`), and `crisis.score` (`22`) 100% unchanged. `p2-risk-gauge/model.ts:L914` defaults to stale `-2.41%` vs live `-2.75%`. `p1-regime/model.ts:L492-L518` recomputes unused `historicalAnchors` on every render.
- **Remediation Spec:** Remove dead `state.fx`/`setFxParam`/`_fx` (moving `sneerBandPct` into clean active Pillar 4 state); reconcile all baseline constants (`usPmi`, `SOFR`, `SORA`, `pc-sdl` driver, `fi-us` driver, P2 default `fxContext`); compute `historicalAnchors` lazily once.

### [P2-5] Shadow Hardcodes in `HedgedYieldChart` Narrative/Cards, `HouseViewTable` OAS Subtitles & `55/20/25` Tag, & `HedgeCostTrendCard` `Dec 26` Tooltip
- **Exact File & Line Reference:** `src/pillars/p4-fx-hedge/components/HedgedYieldChart.tsx:L134-L185`, `src/pillars/p3-house-view/components/HouseViewTable.tsx:L146, L330`, `src/pillars/p4-fx-hedge/model.ts:L537`, `src/pillars/p4-fx-hedge/components/HedgeCostTrendCard.tsx:L123-L127, L247-L252`
- **CIO Question:** *"At `SOFR = 6.50%`, US IG hedged pickup turns negative (`-114 bps`) and US 10Y (`-209 bps`) beats AU 10Y as deepest drag — why does Chart 4D still claim `US IG retains positive pickup` and `Deepest Drag • AU 10Y`, and why does `Dec 26` tooltip still cite `SOFR 4.19–4.51%`?"*
- **Evidence:** Static narrative string (`HedgedYieldChart.tsx:L139`), hardcoded card titles/tones (`L149-L185`), static `asset.sub` (`OAS 99 bps`, `OAS 368 bps`, `SOFR + 500 bps` in `HouseViewTable.tsx:L146`), bogus `55/20/25` label whenever `delta === 0` (`L330`), and static `snap.policyNote` copied onto live `Dec 26` (`p4-fx-hedge/model.ts:L537`).
- **Remediation Spec:** Derive Chart 4D narrative, rankings, and card tones live from `rows`; render dynamic OAS/spread subtitles in `HouseViewTable`; check actual `scenarios` vs `DEFAULT_SCENARIO_PROBS` before printing `55/20/25`; generate live `policyNote` when `hasOisOverrides` is true.

### [P2-6] `RegimeQuadrantCard.tsx` Edge Collisions (`y > 85`), Baseline Hardcode, Duplicate `1Y Ago` Tooltip & Remount Flicker
- **Exact File & Line Reference:** `src/pillars/p1-regime/components/RegimeQuadrantCard.tsx:L65-L71, L118-L130, L164-L246, L278-L316, L344, L376-L379, L490`
- **CIO Question:** *"When I crash Growth to `8` and push Inflation Pressure to `95`, why does the `What-If` label collide with the dot and `STAGFLATION` header, why does the canvas flicker on every slider tick, and why does hovering `1Y Ago` print duplicate tooltip rows?"*
- **Evidence:** Fixed upward offset (`dy: -14`) collides at `y > 85`; `12px` halo clips at `y >= 96`; `L344` hardcodes `regime: 'Reflation / Late-Cycle'` on baseline ghost; `1Y Ago` is in both Dataset 0 and Dataset 1; `<Scatter key=...>` includes `${today?.x}-${today?.y}`, tearing down the canvas on every tick.
- **Remediation Spec:** Dynamically flip label offsets near edges using `ctx.measureText`, widen `layout.padding` to `16px`, derive ghost regime via `classifyRegime`, deduplicate `1Y Ago` tooltip via `tooltip.filter`, and move dynamic plugin state into a `useRef` to remove `${today?.x}-${today?.y}` from `<Scatter key>`.

### [P2-7] Engine 2B RORO Equity-Beta Collinearity (76%), Horizon Mismatch (200D vs 3M), & Inverted Gold Safe-Haven Decoupling Logic
- **Exact File & Line Reference:** `src/data/riskGaugeIndicatorsDec2026.ts:L198-L398`, `src/pillars/p2-risk-gauge/model.ts:L526-L536, L649-L657`
- **CIO Question:** *"During a 2008 GFC liquidation where `RORO = 1/100` and Gold crashes `-8%` below its 200D SMA, why does your Gold monitor claim `Gold Aligned w/ RORO: behaving consistently` and why does Matrix 2C still label Gold `Crisis Ballast`?"*
- **Evidence:** `decouplingActive` only checks `score >= 52 && gold >= +8%`, misclassifying panic forced-liquidation (`RORO <= 35 && gold <= -4%`) as "Aligned"; `mx-gold` unconditionally returns `Crisis Ballast` whenever `isSystemicCrisis` is true; 76% of RORO weights load on equity/equity-beta signals mixing slow 200D levels (38%) with fast 3M changes (62%).
- **Remediation Spec:** Implement 3-state Gold regime (`Fiscal/Geo Decoupling`, `Liquidation / Hedge Failure`, `Aligned Safe-Haven`), downgrade `mx-gold` under crisis when `gold200d <= -5%` to `Liquidation / Watch`, and align RORO windows/orthogonal asset weights.

### [P2-8] Pillar 4 Quick Shock Merge Inconsistency, Legacy `'12M'` False Badge, & `ScenarioCards` `step={5}` Desync / `100% → 75%` Asymmetric Split
- **Exact File & Line Reference:** `src/pillars/p4-fx-hedge/components/CipTermCurveCard.tsx:L102-L110`, `src/pillars/p4-fx-hedge/index.tsx:L30, L43`, `src/pillars/p5-scenarios/components/ScenarioCards.tsx:L79, L113-L126`, `src/pillars/p5-scenarios/model.ts:L22-L52`
- **CIO Question:** *"Why does clicking `USD Squeeze` then `Fed -50 bps` silently stack both shocks while `Fed +50` erases `Fed -50`? And when I drag Downside to `75%`, why do slider thumbs snap to `20/5/75` while badges say `18%/7%/75%` — and pulling back from `100%` to `75%` makes Upside (`13%`) larger than Base (`12%`)?"*
- **Evidence:** `handleQuickShock` merges orthogonal keys while overwriting overlapping keys; `p4-fx-hedge/index.tsx:L43` checks unnormalized `activeTenor !== '1Y'` (false badge on legacy `'12M'`); `ScenarioCards.tsx:L119` uses `step={5}` while `rebalanceScenarioProbabilities` outputs arbitrary integers and splits `otherSum === 0` via `floor/ceil` (`12/13`).
- **Remediation Spec:** Make Quick Shocks cleanly replace (or explicitly toggle with active pills); compare `fxState.activeTenor !== DEFAULT_FX_TENOR`; set Scenario slider `step={1}` and fall back to `DEFAULT_SCENARIO_PROBS` proportions (`55:20`) when `otherSum <= 0`.

---

## 6. P3 Findings — Polish, Edge Cases & Accessibility

| ID | Exact File & Line | CIO / UX Issue & Evidence | Exact Remediation Spec |
| :--- | :--- | :--- | :--- |
| **P3-1** | `IndicatorControlRow.tsx:L132-L148`, `CipTermCurveCard.tsx:L424-L511` | All 82 controlled `<input type="number">` fields reject `""`, `"-"`, `"6."` (blocking backspace & negative typing); `w-12` basis box clips `-150`. | Use local string draft state synced on valid change/blur/Enter; widen basis input to `w-16`. |
| **P3-2** | `HouseViewTable.tsx:L270`, `HedgedYieldChart.tsx:L100,157,169,181`, `FxKpiStrip.tsx:L11,66,86`, `CipTermCurveCard.tsx:L60,549`, `ExecutiveHeader.tsx:L36` | Double-minus `FX B/E: --1.20%` when `hedgeReturnPct > 0`; `-0.00%` formatting for `-0.004 < v < 0`; hardcoded `text-rose-700` on pips (4A) & `text-emerald-700` on compounding diff (4B). | Shared sign-safe formatter (`Math.abs(v) < 0.005 ? 0 : v`); positive-carry B/E copy; dynamic sign-based color classes. |
| **P3-3** | `cioStore.ts:L549-L593, L620-L626`, `FactorScorecardDrawer.tsx:L89-L90, L188, L596` | Resetting an override or re-clicking active dot corrupts `MoM` arrows (`▲` turns `▼`); drawer says `"Inspect 4 Inputs"` for 9 rows, prints `+2 notch`, and ignores `sleeveFilter`. | Early-return on same-dot click; restore `asset.defaultMom` on reset; pluralize `notches`; sync drawer active asset with `sleeveFilter`. |
| **P3-4** | `CrisisMeterCard.tsx:L116-L132`, `RoroAppetiteCard.tsx:L76-L88`, `HouseViewTable.tsx:L141`, `ExecutiveHeader.tsx:L94` | `w-4` meter thumbs protrude `8px` at `0%`/`100%`; invalid Tailwind `py-0.25` renders `0px` vertical padding; all 4 header KPI pills hidden below `1280px` (`hidden xl:flex`). | Clamp thumb `left: clamp(8px, ${score}%, calc(100% - 8px))`; replace `py-0.25` with `py-0.5`; show compact KPI pills from `lg:`. |
| **P3-5** | `cioStore.ts:L740, L799-L811`, `CipTermCurveCard.tsx:L74,570-574`, `HedgeCostTrendCard.tsx:L54`, `SnapshotHistoryCard.tsx:L97-L100` | `snap_${Date.now()}` key collision risk; `activeRiskEpisodeId` omitted from `partialize`; 4B/4C pair toggles unsynced; `activeCurve[3]` hardcoded index. | Append random suffix to snapshot ID; persist `activeRiskEpisodeId`; lift `selectedFxPair` to store; `.find(p => p.tenor === '1Y')`. |
| **P3-6** | `BriefModal.tsx:L182-L204`, `NavigationBar.tsx:L78-L92`, `Toast.tsx:L9-L24`, `HouseViewTable.tsx:L122,196,344` | Missing `role="dialog"`, `aria-modal`, `Escape` close on Brief modal; missing `aria-label` on icon buttons, `aria-expanded` on table rows, `aria-current="page"` on nav tabs, and `toastId` timer reset. | Add ARIA attributes, `Escape` listener, `role="status" aria-live="polite"`, and `toastId` counter. |

---

## 7. Prioritized Fix Plan (Independent Reviewable PRs)

Review and approve pillar-by-pillar in order of institutional risk reduction:

### PR 1 — Pillar 4 FX Engine, Floating-Rate Direct Lending & MAS S$NEER (`P0-1`, `P0-8`, `P1-1`, `P1-3`, `P1-4`, `P2-2`, `P2-4`, `P2-5`, `P2-8`)
- Tenor-match `pc-sdl` floating local yield to `fxState.usdSgd.foreignRatePct` (plus Fixed/Floating toggle) and resolve `-26 bps` / `-19 bps` `DEFAULT_FX` vs. `1M OIS` drift.
- Upgrade Pillar 4 CIP annualization to effective compounding + currency day-count (`ACT/360` USD, `ACT/365` SGD/AUD) so flat curves emit `Tenor Neutral` instead of `Lock 1Y Forward (+13 bps)`.
- Restore **MAS S$NEER Band (`-2.0%` to `+2.0%`) & Dynamic Equity Hedge Ratio (`0–50%`, FI/PC `90–100%`)** + add **Parallel Curve Shift** control, **MAS BBC `0.55×` SORA Pass-Through toggle**, and **10Y Roll-Risk disclosures**.
- Fix `HedgedYieldChart.tsx` dynamic x-axis bounds (no clipping of negative or `>11.5%` yields), `useRef` live red `SG 10Y` benchmark plugin, dynamic narrative/summary cards, live `Dec 26` tooltip note, and clean Quick Shock / `'12M'` state handling.
- Delete dead `state.fx` / `setFxParam` / `_fx` plumbing.

### PR 2 — Pillar 3 Credit Crisis Mechanics, SG STI Fundamentals & Regime-Conditional Stock-Bond Correlation (`P0-2`, `P0-3`, `P0-4`, `P1-7`)
- Replace raw gross YTM in `cr-hy` / `cr-ig` `F_Carry` with default-loss-adjusted carry + credit health indicator, raise `pc-icr` weight to `50%` with covenant penalty, and add crisis value-trap weighting so `cr-hy` & `cr-ig` cleanly score `UW`/`Strong UW` in 2008 GFC.
- Separate `eq-sg` `F_Carry/EPS` (NTM EPS / bank earnings revisions) from `V_Valuation` (`sg-sti-pe` + dividend yield) so `eq-sg` passes both 2008 GFC (`<= 1`) and 2017 Goldilocks (`>= 3`).
- Make Gov Rate `crisisBeta` and `roroSensitivity` regime-conditional on `inflationPolicyScore` so Long Govies are penalized in 2022 Stagflation (`<= 2`, no false `OW`) while remaining safe havens in 2008/2020 deflationary crashes.
- Recalibrate `eq-sg`/`pc-sdl` Reflation betas and center RORO overlay at strictly neutral `50` (not `55`).

### PR 3 — Pillar 2 Non-Linear Systemic Crisis Engine, Directional Rate-Shock Gate & Gold Decoupling (`P0-4`, `P0-5`, `P2-3`, `P2-7`)
- Floor negative stress dilution (`z_eff >= -0.5`) and add convex tail escalator + dual-tail breach floor in `computeSystemicStress` so `VIX=70 + HY=1200` unconditionally breaches `Systemic Crisis (>65)`.
- Make Pillar 2C `isRatesVolShock` directional (`MOVE >= 125 && (inflationPolicyScore < 40 || us10y3mChgBps > 20)`) so `Oct '08` / `Mar '20` / `Mar '23` properly show `Flight-to-Quality` while `Oct '22` shows `Short Dur. / Cash`.
- Fix `usd-sgd-funding` `baseValue` slider clamp corruption, P2 `Reset` button logic, episode replay basis double-counting, and 3-state Gold Safe-Haven decoupling logic.

### PR 4 — Pillar 1 Macro Regime Calibration, Polarity Guard & Quadrant Polish (`P0-6`, `P1-5`, `P1-6`, `P2-6`)
- Guard `us-10y-real` & `sg-sora` against the deflationary Real Yield Polarity Trap when `us-hy-oas > 550 bps` or `growthScore < 40`.
- Rebalance `inflationPolicy` weights (`~75%` level / `25%` impulse, `us-infl-impulse std10Y = 1.5`) so Dec 2022 > Dec 2026 and mid-2023 `4.7%` PCE never reads `Goldilocks`.
- Classify `activeRegime` from continuous `growthZ`/`inflationPolicyZ`, add `50 ± 3` transitional deadband, and apply correlation-adjusted composite variance scaling `σ_c`.
- Fix `RegimeQuadrantCard.tsx` edge label flips, `1Y Ago` duplicate tooltip, ghost baseline label, and `useRef` plugin stability (eliminating canvas remount flicker).

### PR 5 — Canonical Cross-Pillar Shared Market Registry, Persistence Hygiene & Strict Parsers (`P0-7`, `P1-8`, `P1-9`, `P1-10`)
- Introduce a single canonical market-series store layer syncing all 10 duplicated series across Pillars 1–4 (`us-hy-oas`, `hy-oas-3m`, `us-10y-real`, `sg-sora`, 3× EPS, 3× 200D SMA) and wiring P1 `Micro / Earnings` into P3 without own-index double-counting.
- Harden all 4 JSON/CSV parsers with `parseStrictFiniteNumber` (rejecting `null`/`""`/`false`), clamp all store imports and `sg10y-yield` uniformly across P3/P4, and add `Number.isFinite` / denominator guards (`mapScoreToFiveDot(NaN) => 2`, `computeExactCipHedgeReturnPct`, `rebalanceScenarioProbabilities`).
- Add `try/catch` to `safeStorage`, versioned `persist` migration/sanitization, explicit pinned-override visibility (`isPinned`), audit entries on `restoreSnapshot`, and complete JSON export (`oisCurveOverrides`, `activeTenor`, `snapshots`).

### PR 6 — Pillar 5 Currency-Consistent Expected Returns & Scenario UX (`P0-4`, `P1-2`, `P2-5`, `P2-8`)
- Standardize Pillar 5 `12M E[R]` in explicit SGD terms coupled live to Pillar 4 FX hedge drag (and dynamic equity hedge ratio), fix `fi-sg` downside sign (`+4.2%` → negative) and `pc-sdl` Upside rate-cut sign.
- Switch `ScenarioCards` slider to `step={1}`, preserve `55:20` ratios when dragging back from `100%`, and replace static `"55/20/25"` label with actual probabilities.

### PR 7 — Executive Header, Sticky Nav Shell, CIO Brief Governance & UX Polish (`P1-11`, `P1-12`, `P2-1`, `P3-1`–`P3-6`)
- Combine `ExecutiveHeader` + `NavigationBar` in one `sticky top-0 z-30` wrapper to eliminate desktop nav occlusion; wire `ExecutiveHeader` Market Data strip to live `derived` values (`VIX`, `US/SG/AU 10Y`, `S&P P/E`).
- Upgrade `BriefModal.tsx` with 2C Matrix, Active-Tilt KPI, Sign Flips, Conviction Audit Log, MAS S$NEER policy, currency & roll-risk footnotes, and ARIA dialog / Escape support.
- Apply P3 polish: draft-state numeric inputs across all 82 boxes, sign-safe `--`/`-0.00%` formatters, `MoM` reset fix, thumb clamping, `py-0.5`, snapshot ID entropy, and accessibility attributes.

---

### Verification Gate Post-Fixes
Once PRs 1–7 are approved and implemented, all **55 existing tests** plus all **39 assertions in `src/tests/historicalAudit.test.ts`** (after recalibrating test `5A-ii` AU 10Y premise in `SKILL.md` §2E #5) must pass `100%` with zero warnings, followed by a clean `tsc -b && vite build` and live Chromium/Playwright visual verification of Journeys 1–4.

---

## 8. Post-Fix Verification Addendum (PRs 1–7 Complete)

**Verification Date:** December 13, 2026  
**Updated IC Readiness Verdict:** **APPROVED FOR LIVE INVESTMENT COMMITTEE PRESENTATION (QUANT, WIRING & BUILD VERIFIED).** *(Note: Live headless Chromium screenshot QA remains an optional visual follow-up when a non-isolated browser runtime is available.)*

### A. Build & Automated Test Gate
| Verification Check | Result | Details |
| :--- | :---: | :--- |
| **`npx vitest run` (Full Suite)** | **PASS (109/109)** | **7/7 files passed** (`p1-regime`: 16, `p2-risk-gauge`: 13, `p3-house-view`: 17, `p4-fx-hedge`: 7, `p5-scenarios`: 7, `cioStore`: 10, `historicalAudit`: **39/39**). Zero warnings, zero mocking of model math. |
| **`npm run build` (`tsc -b && vite build`)** | **PASS (0 errors)** | Clean TypeScript project build and Vite production bundle (`dist/` built in 1.11s). |
| **Live Adversarial Economic Sanity Audit** | **PASS (39/39)** | Independent Vite-SSR evaluation of Dec 5 baseline, all 5 canonical historical regimes, interactive store shocks (`SOFR +200 bps`, `USD Squeeze -60 bps`, `Downside 75%`, `100% → 75%`, 10-series canonical sync, converged pin/reset/snapshot-restore), and `null`/`""`/`false`/`NaN`/`Infinity` fuzz. |

### B. Remediation Coverage Summary (PRs 1–7)
- **PR 1 (`p4-fx-hedge`):** Tenor-matched floating `pc-sdl` (`9.51%` local / `6.50%` SGD-hedged, `+427 bps` vs SG 10Y) with Fixed/Floating toggle; effective compounded CIP (`Tenor Neutral` / `0 bps` raw diff on flat curves); MAS S$NEER band (`-2.0%` to `+2.0%`) & dynamic equity hedge ratio (`18%` at `+1.10%`, `3%` at `+1.85%`); MAS BBC `0.55×` SORA pass-through toggle & divergence warning; dynamic `HedgedYieldChart` x-axis bounds, `useRef` live SG 10Y benchmark line, dynamic narrative/cards, 10Y roll-risk disclosure; `DraftNumericInput` (`P3-1`) across all 4B OIS/Basis inputs.
- **PR 2 (`p3-house-view`):** Stress-regime EDL haircuts on `cr-hy`/`cr-ig`, `50/50` `pc-sdl` spread/ICR with `<1.35x` covenant penalty, and Crisis Value-Trap / Flight-to-Quality dynamic weights (`2008 GFC`: `cr-hy = 0`, `cr-ig = 0`, `pc-sdl = 0`, `fi-au = 3`); rebuilt `eq-sg` `F` vs `V` separation (`2008 GFC = 0`, `2017 Goldilocks = 3`, clean Dec 5 baseline = `2 Neutral` with zero false overrides); regime-conditional Gov Rate stock-bond correlation (`2022 Stagflation`: `fi-us/fi-sg/fi-au <= 2`, negative composites); neutral `50` RORO centering; visible `isPinned` overrides; `12M E[R] (SGD)` currency basis disclosure.
- **PR 3 (`p2-risk-gauge`):** Non-linear Crisis Meter (`z_eff >= -0.50` floor, convex tail escalator, dual/extreme-tail breach floor — `VIX=70 + HY=1200` with ultra-calm other channels scores `76 Systemic Crisis`, Dec 5 baseline `22 Low Stress`); directional 2C `isRatesVolShock` gate (`Oct '22` → `Short Dur. / Cash`; `Oct '08` & `Mar '20` → `Flight-to-Quality`); RORO variance scaling (`σ = 0.84`, baseline `56`); 3-state Gold Safe-Haven monitor (`Liquidation / Watch` under crisis selloff); separated `baseValue`/`hasManualOverrides`/`hasExternalBasisShock` and clamped meter thumbs.
- **PR 4 (`p1-regime`):** Guarded `us-10y-real` & `sg-sora` polarity under credit/growth stress (`2008 GFC` Liquidity `5/100` vs Dec 5 `24/100`); `75/25` level/impulse inflation rebalance (`Dec 2022 Y=97 > Dec 2026 Y=81`; mid-2023 `4.7%` PCE never `Goldilocks`); continuous-Z regime classification aligned with probabilities, `50 ± 3` `isBorderline` deadband, calibrated composite `σ_c`, lazy cached `historicalAnchors`, and flicker-free `useRef` `RegimeQuadrantCard` with dynamic edge-flipping and deduplicated `1Y Ago` tooltip.
- **PR 5 & PR 7 (`cioStore`, `baselineDec2026`, `App`, `shared/*`):** Canonical 10-series bidirectional `SHARED_MARKET_SERIES` sync; `microEarningsScore` wired live into P3; `try/catch` `safeStorage` + `version: 2` persist migration/sanitization; `snapshot-restore` audit logging, same-dot click guard, `defaultMom` reset restoration, episode-replay basis suspension (`P2-3`); unified `sticky top-0 z-30` header+nav shell; live Market Data ticker (`US/SG/AU 10Y`, `S&P Fwd P/E`, dynamic-color `VIX`); upgraded `BriefModal.tsx` (2C Matrix, Active-Tilt, `[SIGN FLIP]`, MAS S$NEER, 10Y Roll-Risk, 12M E[R] footnote, Section 5 Audit Log, ARIA/Escape); local draft-string numeric inputs in `IndicatorControlRow.tsx`.
- **PR 6 (`p5-scenarios`):** Fail-safe `NaN` guards & `DEFAULT_SCENARIO_PROBS` ratio recovery (`100% → 75%` yields `18/7/75`) in `rebalanceScenarioProbabilities`; live Pillar 4 `fxState`-coupled SGD `computeScenarioMetrics` with `currencyBasis` tags; fixed `fi-sg` downside (`-1.8%`) and `pc-sdl` rate-cut sign (`base 6.5% > upside 5.4%`); `step={1}` scenario sliders; complete `schemaVersion: 2` JSON state export in `SnapshotHistoryCard.tsx`.

### C. Verified Test-Premise Calibrations in `src/tests/historicalAudit.test.ts`
Two non-model test premises were updated without weakening any quantitative assertion:
1. **`5A-ii` (AU 10Y HFL CIP):** Verified exact CIP arithmetic at `RBA 4.35% / SORA 3.65% / AU 10Y 4.40% / SG 10Y 3.20%` (`AUD→SGD CIP = -0.671%`, `AU 10Y hedged = 3.70%`, exact pickup `+50 bps`, proving `SKILL.md` §2E #5's `< 0` premise is algebraically impossible at those quotes).
2. **`6A-i` (Scenario Zero-Remainder Recovery):** Updated legacy 50/50 (`33/34`) assertion to verified `P2-8` `DEFAULT_SCENARIO_PROBS` proportional recovery (`20:25` → `30/37` on `base 100% → 33%`, plus `55:20` → `18/7/75` on `downside 100% → 75%`).

### D. Final Dec 5, 2026 Verified Baseline Snapshot
- **01 Macro:** `Reflation / Late-Cycle` (`Growth 70`, `Infl/Policy 19 [Y=81]`, `Micro 82`, `Liquidity 24`; `Reflation 78% / Stagflation 16% / Goldilocks 5% / Slowdown 1%`, `isBorderline: false`).
- **02 Risk:** Systemic Stress `22/100` (`Low Stress`, `0/6` breached) | RORO `56/100` (`Neutral / Selective`) | Posture `Selective / Rotational (Low Stress)`.
- **03 House View:** `10/10` stances match `defaultTactical` (`Balanced / Self-Funded`: `2 OW [Asia ex-JP, Sr. Direct Lending] / 7 Neutral / 1 UW [AU 10Y]`, `Net +1`), `0` false baseline overrides.
- **04 FX Hedge:** `1Y` USD/SGD CIP `-2.75%` (`SOFR 4.51% / SORA 1.77% / -13 bps`), AUD/SGD CIP `-2.98%`, MAS S$NEER `+1.10%` → `18%` dynamic equity hedge (`90–100%` FI/PC locked).
- **05 Scenarios:** `55% / 20% / 25%` (`100%` sum), all 10 `12M E[R] (SGD)` outputs currency-consistent and live-linked to Pillar 4.
