# TPM Solution Approach: AI Software Delivery ROI, SOW Estimation & Process Improvement

> **Purpose:** Equip Technical Program Managers (TPMs) with a practical decision framework and zero-dependency calculators to price short-term Statements of Work (SOWs) safely, unlock +25%–30% shipped project capacity over 6 months, and enforce cost-effective AI FinOps (<\$350/dev/month).

---

## 1. Executive Summary & Amdahl's Law of Software Delivery

Tripling developer coding speed ($3x$) **does not** triple project delivery. Under Amdahl's Law, coding accounts for only **35%** of total Software Development Lifecycle (SDLC) effort, while **65%** sits outside typing code:

| SDLC Phase | Share of Effort | AI Coding Impact |
| :--- | :--- | :--- |
| Product Spec & Architecture | 15% | Unchanged unless AI applied to PRDs/discovery |
| **Developer Implementation (Coding)** | **35%** | **3x faster with AI coding assistants** |
| PR Review & Collaboration | 20% | Often **+91% slower** if PR volume spikes without automation |
| QA & Automated Verification | 20% | Rework risk rises if tests lag behind code generation |
| Release & Deployment | 10% | Bottlenecked unless feature flags & rollback exist |

$$\text{New Cycle Time} = 0.65 + \frac{0.35}{3} \approx 0.7667 \implies \text{Max Throughput Gain} = \frac{1}{0.7667} \approx \mathbf{+30.4\%}$$

### The Two-Path ROI Split (10-Developer Benchmark Team, \$1.5M Payroll)

| Metric (Annual) | Scenario A: Disciplined Delivery (+Platform Guardrails) | Scenario B: Uncontrolled 3x Coding (No Pipeline Upgrades) |
| :--- | :--- | :--- |
| Shipped Output | **+30% (13 projects vs. 10)** | +15% (11.5 projects, stalled in PR/QA queues) |
| Realized Delivery Value | **\$450,000** | \$225,000 |
| AI Tool & Token Spend | \$70,000 (tiered routing & caps) | \$150,000 (uncapped frontier agents + gov) |
| Automated QA / Verification | \$30,000 | \$0 |
| Escaped Defect Rework Cost | \$50,000 (contained) | \$200,000–\$320,000 |
| **Net Financial Value** | **+\$300,000** | **-\$125,000 to -\$20,000** |
| **Net ROI** | **+300% (ROI Increased)** | **-83% to -13% (Negative ROI)** |
| Cost per Shipped Project | **~\$123,000 (-18% unit cost)** | \$161,000–\$170,000 (+7%–13% unit cost) |

**Core TPM Rule:** Direct AI tool cost rarely kills ROI; **downstream PR review latency, escaped defects, and uncapped frontier token loops** do.

---

## 2. Horizon 1: Short-Term SOW Estimation Framework

Use **[Tool 1: SOW Estimator & ROI Workbench](../tools/sow-roi-estimator.html)** before signing fixed-fee or milestone SOWs where AI efficiency is expected.

### 2.1 Four Pricing & Margin Guardrails
1. **Apply the J-Curve Maturity Haircut:**
   - **Cold Start (Months 1–3):** Expect **flat or negative net velocity** (learning curve, trial-and-error token loops, PR spikes). **Offer 0% client discount** on SOWs under 3–4 months, and quote at least the minimum margin-preserving floor whenever J-Curve ramp + enablement costs exceed baseline labor.
   - **Ramping (Months 4–6):** Break-even to ~15%–20% net cycle compression as CI gates and `AGENTS.md` stabilize.
   - **Steady State (Month 6+):** Reliable +20%–30% delivery capacity when beyond-coding AI (specs + test gen + AI pre-review) is active.
2. **Discount for Codebase & Pipeline Maturity:**
   - **Legacy Codebase + Low CI Maturity:** Effective AI coding lift drops from `3.0x` to `~1.9x` or lower; keep full rework reserve.
   - **Modern/Greenfield + High CI Maturity:** Safe to model `2.5x–3.0x` coding lift with lower rework risk.
3. **Price the Full 60 / 40 Enablement Cost:**
   - Never budget AI licenses alone. Include **60%** for code generation (seats + tokens) and **40%** for platform verification, CI test automation, and gateway governance, plus a **10% rework contingency**.
4. **Protect Gross Margin (40–50% Pass-Through Cap):**
   - Pass **at most 40%–50%** of conservative, risk-adjusted net savings to the client as a price reduction (capped at ≤12% total SOW discount). Retain the remainder to absorb AI spend variance and maintain target gross margin.

### 2.2 Copy-Ready SOW Assumptions & Exclusions
Include these clauses in AI-accelerated SOW proposals:
1. *AI-assisted delivery requires client-approved automated CI gates, advisory AI PR pre-review, and repository context files (`AGENTS.md` / coding rules) prior to Sprint 1.*
2. *Pull requests are capped at ≤350–400 changed lines with mandatory changed-line test coverage and human `CODEOWNERS` sign-off.*
3. *Efficiency assumptions apply to eligible implementation and test-scaffolding tasks; discovery, architecture sign-off, UAT, and security compliance gates remain time-boxed.*
4. *Model usage operates under tiered routing with monthly spend caps; uncapped autonomous agent runs are excluded from fixed-fee commitments.*
5. *Estimate assumes the stated team rollout stage and includes a risk/rework reserve calibrated to current CI maturity.*

---

## 3. Horizon 2: Long-Term Process & Productivity Improvements

Use **[Tool 2: Process Readiness & Token FinOps Advisor](../tools/process-finops-advisor.html)** to run the 6-month transformation without stalling delivery.

### 3.1 6-Month (24-Week) Phased Rollout Roadmap

| Phase | Timeline | Objective | Key Deliverables | Go / No-Go Exit Gate |
| :--- | :--- | :--- | :--- | :--- |
| **1. Baseline & Guardrails** | Weeks 1–4 | Lock baseline & stop bad code early | Cycle time/bug/PR wait dashboard; approved AI security policy; 75%/100% spend caps; CI audit | Baseline locked; pilot repos run deterministic CI checks |
| **2. Controlled Pilot** | Weeks 5–10 | Validate on 1–2 squads (15–20% of org) | AI coding + advisory AI PR pre-review; `AGENTS.md` rules; tiered model routing | Bug rate flat or improved; task cycle time cut 15%–20% |
| **3. Bottleneck Cleanup** | Weeks 11–14 | Clear downstream PR/QA jams | Automated regression expansion; <350–400 LOC PR caps; AI Engineering Playbook | PR wait time flat or dropping; pilot cost < value gained |
| **4. Team-Wide Scale** | Weeks 15–20 | Roll out in waves + compress non-coding | Wave onboarding; AI Champions mentoring; AI for PRDs, test creation, docs, bug triage | >80% active adoption; CI/CD stability holds steady |
| **5. Capacity Reallocation** | Weeks 21–24 | Bank +30% shipped roadmap items | Intake 25%–30% more initiatives without hiring; retire low-value tools; quarterly ROI audit | Confirmed +25%–30% delivery lift; stable prod incidents |

### 3.2 Four Execution Workstreams & Team Productivity Levers
- **Workstream 1 — Verification & Testing First (Eng / QA Lead):** Mandatory lint, type-check, SAST, secret scanning, changed-line coverage (flagging weakened test assertions), advisory AI PR pre-review, and strict <350–400 LOC PR caps.
- **Workstream 2 — AI Tooling & Budget Control (Platform / Ops Lead):** Zero-data-retention enterprise agreements, centralized AI gateway, tiered routing, hard caps, and shared repo context files.
- **Workstream 3 — Compressing the 65% Non-Coding SDLC (Product / Delivery Lead):** Use AI to sharpen PRDs/acceptance criteria before coding, auto-generate unit/integration/E2E test scaffolds from specs, summarize legacy modules for onboarding, draft release notes, and triage bugs. Formally load freed capacity into prioritized backlog projects so gains do not evaporate into scope creep.
- **Workstream 4 — People & Change Management (Engineering Manager):** Nominate 1–2 pragmatic **AI Champions** per squad for weekly pattern sharing; shift developer mindset from *"typing every line"* to *"spec-first directing and strict verification"*; eliminate vanity metrics (LOC, commit count).

### 3.3 Six Platform Capabilities Mapped to ROI

| Tier & Timeline | Platform Capability | Financial ROI Lever |
| :--- | :--- | :--- |
| **Tier 1 (Month 1 — Almost Free)** | 1. Deterministic CI Gates & Changed-Line Coverage | Unlocks +30% shipped projects by filtering AI bugs before human review |
| **Tier 1 (Month 1 — Free)** | 2. PR Size Caps (<350 LOC) & Ephemeral Previews | Prevents senior engineer review burnout and shortens review wait times |
| **Tier 1–2 (Weeks 2–6)** | 3. Golden Paths & Context (`AGENTS.md`, ADRs, MCP) | Cuts rework and wasted token retries by getting architecture right first pass |
| **Tier 2 (Months 2–3 — Self-Funding)** | 4. Centralized AI Gateway (Routing + Caps + DLP) | Cuts AI token bills by 30%–50%; prevents runaway loops and secret leaks |
| **Tier 2 (Months 2–3)** | 5. Scoped Agent Identities, Feature Flags & Auto-Rollback | Protects ROI from wipeout; neutralizes escaped prod bugs in seconds |
| **Tier 3 (Months 4–6 — Funded by Gains)** | 6. AI Provenance & Delivery Telemetry | Links token spend to Lead Time, CFR, and post-merge code churn (<1.3x baseline) |

### 3.4 Buy vs. Build Strategy by Team Size

| Team Size | Recommended Strategy | Rationale |
| :--- | :--- | :--- |
| **< 15 Developers** | **Buy / Configure Off-the-Shelf** | Use existing GitHub/GitLab branch rules, `AGENTS.md`, and a managed AI gateway. Custom infra build effort will eat Year 1 ROI. |
| **15–50 Developers** | **Hybrid (Configure + Light Glue)** | Pair off-the-shelf gateway/pre-review tools with 0.5–1 platform engineer building shared Golden Paths and telemetry. |
| **> 50 Developers** | **Dedicated Platform Engineering** | Pay to build an internal guardrail once and accelerate every developer; supports internal MCP registry, ephemeral previews, and Policy-as-Code. |

---

## 4. Cost-Effective AI FinOps Strategy

Industry AI billing shifted from flat ~\$20/seat to consumption tokens, where uncapped autonomous frontier loops reach \$40–\$100/day (>\$1,000–\$2,000/month). Keep AI spend under **\$350/dev/month** (target **\$250–\$400**) with three controls:

### 4.1 Tiered Model Routing Matrix

| Tier | Typical Daily Cost / Dev | Target Usage Share | Assigned Engineering Tasks |
| :--- | :--- | :--- | :--- |
| **Tier 1: Small / Fast** | \$1 – \$8 / day (avg ~\$4) | **60% – 75%** | Autocomplete, boilerplate, unit test scaffolding, docstrings, simple bug triage |
| **Tier 2: Mid-Tier** | \$10 – \$20 / day (avg ~\$14) | **20% – 30%** | Multi-file feature edits, advisory PR pre-review, integration tests, PRDs |
| **Tier 3: Frontier** | \$40 – \$100 / day (avg ~\$60) | **5% – 10%** | Complex architecture, cross-module refactoring, root-cause debugging |

With a **60% / 30% / 10%** mix and shared `AGENTS.md` + MCP context hygiene (~25% fewer wasted retry loops), blended AI spend drops by **>70%** compared to uncapped frontier usage while preserving top-model quality where it matters.

### 4.2 Budget Rules & Circuit Breakers
- **75% Soft Alert / 100% Hard Cap:** Alert developer & TPM at 75% of monthly token cap; hard-stop or downgrade to Tier 1 at 100% to block runaway loops.
- **60 / 40 AI Budget Rule:** Allocate **60%** of total AI program budget to code generation (seats + tokens) and **40%** to platform safety & verification (CI automation, gateway, AI pre-review, feature flags).
- **Avoided-Hiring Guardrail:** Keep total AI + QA enablement spend **< 35%** of the salaries of the 30% extra headcount you avoided hiring.

---

## 5. Monthly TPM Health & ROI Scorecard

Track these five numbers monthly. If the first two improve while the bottom three stay green, ROI is compounding:

| Metric | Target at Month 6 | Red-Flag Threshold | Immediate TPM Corrective Action |
| :--- | :--- | :--- | :--- |
| **Shipped Projects Lift** | **+30%** vs. baseline | < +15% | Apply AI to PRDs/QA; lock sprint scope; allocate freed hours to backlog |
| **PR Review Wait Time** | **< 24 hrs** (flat or lower) | > 36 hrs | Enforce <350 LOC PR caps + mandatory advisory AI pre-review |
| **Change Failure Rate** | **< 3%** | > 6% | Require changed-line coverage, feature flags, and automated canary rollback |
| **Defect Rework Time** | **< 10%** of eng time | > 15% | Harden SAST/CI blocking gates; update `AGENTS.md` and golden path templates |
| **Monthly AI Cost / Dev** | **<= \$350/dev/mo** | > \$500/dev/mo | Enforce 60/30/10 tiered routing and 75%/100% token circuit breakers |

---

## 6. Top Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| **Senior engineers burn out reviewing AI code dumps** | Require deterministic CI + advisory AI pre-review to pass *before* human assignment; cap PR diffs at ≤350–400 LOC. |
| **Token bills spike unexpectedly during experimentation** | Enforce centralized AI gateway with 75% soft alerts, 100% hard caps, and Tier 1 default routing. |
| **Productivity gains vanish into scope creep** | Lock SOW/sprint scope up front and formally pull incremental roadmap projects into the backlog. |
| **Leadership cancels program during Month 2 J-Curve dip** | Set expectations at kickoff that Months 1–3 are setup/learning; hold a formal pilot gate review at Week 14. |
| **Coding agents weaken tests or leak secrets** | Enforce scoped non-human agent identities (feature branches only), secret scanning, and review checks on modified test assertions. |

---

## 7. CFO-Grade 4-Stage Phase-Weighted Value Funnel ([Tool 3](../tools/value-funnel-estimator.html))

For executive and CFO reviews, avoid multiplying total developer payroll by a flat coding-speedup percentage. Instead, model how LLM speedups survive the SDLC pipeline:

$$\text{Net Value} = \sum_{p \in \text{SDLC}} \left(N \cdot A_{\text{active}} \cdot W_p \cdot G_p \cdot R_{\text{recapture}} \cdot C_{\text{hr}}\right) + S_{\text{hard}} - C_{\text{rework}}(M) - C_{\text{TCO}}$$

1. **SDLC Phase-Weighted Effort Funnel:** Apply phase-specific AI compression ($G_p$) and weekly active adoption ($A_{\text{active}}$, 50–65% WAU) separately to Coding & Analysis (`34%`), Testing & QA (`20%`), Code Review (`16%`), Specs & Docs (`15%`), and Ops/Maintenance (`15%`).
2. **Recapture & Maturity Ramp Haircut:** Apply a configurable Productivity Recapture Factor ($R_{\text{recapture}}$, default `50%` per Forrester TEI), a `-10%` risk haircut, and a 3-year adoption ramp (`45%` → `85%` → `100%`).
3. **Downstream Friction Tax ($C_{\text{rework}}(M)$):** Subtract senior PR review overload and defect/refactoring debt calibrated by `Low` / `Moderate` / `High` CI maturity, exposing pyramid-to-diamond senior review bottlenecks.
4. **Full-Stack TCO & Dual-Bucket Output:** Price seats, active token overages, CI/PR tooling, training, and governance ($C_{\text{TCO}}$), and separate anti-double-counted **Hard Cash** ($S_{\text{hard}}$: avoided junior hires, contractor reduction, tool consolidation) from **Soft Capacity** (redeployed engineering hours). Compare **Product Org** (3-Yr NPV, Payback, Break-Even WAU %) vs. **IT Services** (T&M revenue erosion vs. Fixed-Price & Outcome Pod margins).
