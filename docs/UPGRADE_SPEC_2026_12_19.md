# Upgrade Specification — `roi-ai-software-delivery` (2026-12-19)

Consolidated specification capturing all 8 design, modeling, UX, reporting, and print-layout requirements for the AI Software Delivery ROI Calculator (`delivery-roi.labbys-aoai.in`).

---

## Section 1 — Hub & Global UI Design Improvements

### Benchmark Reference Websites for Calculating ROI

**For AI & Software Delivery ROI**
- [DORA ROI of AI-Assisted Software Development Calculator](https://dora.dev/ai/roi/calculator/): One of the most rigorous models available. Factors in technical staff size, change failure rate, downtime cost, J-curve productivity dips, and training/license expenses.
- [DX AI Coding Tools ROI Calculator](https://getdx.com/blog/ai-roi-calculator/): Built around the DX Core 4 framework (DORA, SPACE, and DevEx), letting you model monthly hours reclaimed, adoption rates, and tooling costs for tools like GitHub Copilot.
- [Sparkey AI Coding ROI Calculator](https://sparkey.ai/roi-calculator/): Fast slider-based estimator that includes agent token spend alongside per-engineer tool budgets to show monthly hours saved and an ROI multiplier.

**For General Business & Investment ROI**
- [Calculator.net ROI Calculator](https://www.calculator.net/roi-calculator.html): No-frills, instant tool that calculates total and annualized ROI using either simple time lengths or exact start/end dates.
- [Groww ROI Calculator](https://groww.in/calculators/roi-calculator): Clean, minimal interface tailored for quick rupee (₹) calculations showing total gain, ROI percentage, and annualized return.
- [Textmagic Free ROI Calculator](https://freetools.textmagic.com/roi-calculator): Includes a visual pie chart breakdown of investment vs. profit and lets you download or share a link to your results.

### What to Keep
- Plain-English copy
- Scannable 4 top KPI cards
- `35% / 65%` stacked bar in *How This Calculation Works* communicating the core concept immediately

### Highest-Impact Design Improvements

#### 1.1 Fix the Overlapping Floating Button
- The circular dark icon button on the far right edge overlaps the right side of the `≤ $350 / dev` card.
- Add right-side padding/margin or dock it lower in the bottom-right corner so it never covers card text.

#### 1.2 Declutter the Top Navigation Bar
- Having 9 items in one row (`Hub`, `Ask Advisor`, `Tool 1: Project Pricing`, `Tool 2: Readiness & AI Budget`, `Tool 3: Executive ROI`, `Playbook`, `Glossary`, `Install App`, `Offline Ready`) feels crowded.
- Shorten labels to: `Hub`, `Ask Advisor`, `Pricing`, `Readiness`, `Executive ROI`, `Playbook`, `Glossary`.
- Move `Offline Ready` into a subtle status dot next to `Install App`.
- Apply consistently across the Hub and tool pages.

#### 1.3 Bring the Primary CTA Above the Fold
- Currently, the `Start Guided Q&A →` card sits at the very bottom of the viewport.
- Move a compact hero CTA row (e.g., `Start Guided Q&A` + `Jump to Pricing Tool`) directly above `How This Calculation Works` so returning or action-oriented users start immediately without scrolling.

#### 1.4 Add an Interactive Mini-Preview on the Hub
- Place a single live slider right on the landing page (e.g., `Team Size → Projected Yearly Savings`) so visitors experience the calculator's value within 5 seconds before clicking into Tool 1, 2, or 3.

#### 1.5 Polish Small Typography Details & Card Balance
- Replace ASCII `<= $350 / dev` with the proper Unicode symbol `≤ $350 / dev`.
- Tighten card descriptions slightly so every card has balanced vertical height and whitespace.

---

## Section 2 — DORA Comparison & High-Value CFO Inputs (`Tool 3: Executive ROI`)

### Side-by-Side Comparison

| Dimension | Current Calculator (Hub Overview) | DORA AI ROI Calculator |
| --- | --- | --- |
| **Primary Framing** | Project pricing, readiness budget, and executive ROI across 3 tools | Year-1 net financial benefit, ROI %, and payback period |
| **Cost Modeling** | Per-developer budget cap (`≤ $350 / dev`) and AI readiness spend | Licenses, extra AI/token costs, infra, training, **plus J-curve dip cost** |
| **Value Drivers** | Delivery phase breakdown (`35% / 65%`) & productivity savings | Headcount reinvestment capacity, extra feature revenue, downtime impact |
| **Risk & Stability** | Not visible on the Hub overview | Change failure rate (CFR), recovery time, and downtime cost |

### High-Value Inputs to Add to `Tool 3: Executive ROI`

To hold up under CFO or VP of Engineering scrutiny, add these specific inputs from DORA's model:

1. **The J-Curve Productivity Dip:** Early AI adoption usually causes a temporary slowdown while engineers learn workflows and review unfamiliar code. Add **expected dip (%)** and **dip duration (months)** to prevent overpromising Quarter 1 savings.
2. **Instability & Verification Tax:** Generating code faster can raise failure rates if testing and review pipelines don't keep up. Add **Current vs. Target Change Failure Rate (%)**, **Failed Deployment Recovery Time (hours)**, **Cost of Downtime per Hour**, and **annual deployment frequency** to capture this hidden cost.
3. **Revenue Impact of Extra Throughput (optional / toggleable):** Beyond saving developer hours, DORA ties faster delivery to business outcomes using **Product Portfolio Revenue**, **Idea Success Rate (%)**, and **Average Revenue Impact per Feature (%)**.
4. **Hidden All-In AI Costs:** Keep the `≤ $350 / dev` target as a guardrail and split it into **annual license cost**, **variable token/API overage per user**, **shared AI infrastructure**, and **training/upskilling costs** so total investment is defensible.

**Advantage to preserve:** DORA drops users into a long 20-field form immediately. Keeping the experience split into **Guided Q&A**, **Project Pricing**, **Readiness & Budget**, and **Executive ROI** remains much easier to navigate—especially for teams that don't yet know their exact DORA baseline metrics.

---

## Section 3 — Exact CFO-Ready Formula & Waterfall Structure (`Tool 3: Executive ROI`)

Keep the **35% / 65%** phase split front and center while layering in DORA's **J-curve dip** and **instability tax** as explicit deductions.

### 3.1 Core Net Value Formula

$$\text{Net Annual Benefit} = (\text{Gross Productivity Value} - \text{J-Curve Dip Cost} - \text{Instability Tax}) - \text{Total AI Investment}$$

Plain-text form:
```text
Net Annual Benefit = (Gross Productivity Value - J-Curve Dip Cost - Instability Tax) - Total AI Investment
```
*(When Conservative Mode is active, multiply `V_gross` by Realization Factor `R = 0.5–0.8`. If the optional Throughput Revenue toggle is enabled, include it explicitly as a separate line item.)*

Headline metrics:

$$\text{ROI (\%)} = \frac{\text{Net Annual Benefit}}{\text{Total AI Investment}} \times 100$$

$$\text{Payback Period (Months)} = \frac{\text{Total AI Investment}}{\text{Monthly Steady-State Benefit}} + \text{Dip Duration (Months)}$$

Plain-text form:
```text
ROI (%) = (Net Annual Benefit / Total AI Investment) * 100
Payback Period (Months) = (Total AI Investment / Monthly Steady-State Benefit) + Dip Duration (Months)
```

### 3.2 Component Breakdown (CFO-Auditable)

**A. Gross Productivity Value (Using the 35% / 65% Split)**
Apply distinct gains to the **35% phase** (e.g., coding/generation/build) and **65% phase** (e.g., review, QA, integration, ops) rather than a flat AI speedup across the whole SDLC.

$$V_{\text{gross}} = N \times C_{\text{dev}} \times \left[ (0.35 \times G_{35}) + (0.65 \times G_{65}) \right]$$

- `N`: Number of developers
- `C_dev`: Fully loaded annual cost per developer
- `G_35`: Productivity gain % on the 35% phase (e.g., `0.25` for 25%)
- `G_65`: Productivity gain % on the 65% phase (e.g., `0.08` for 8%)

**B. J-Curve Dip Cost (Adoption Friction)**
Captures the temporary slowdown during ramp-up so Year 1 doesn't overpromise.

$$C_{\text{dip}} = N \times \frac{C_{\text{dev}}}{12} \times D_{\text{pct}} \times D_{\text{months}}$$

- `D_pct`: Temporary productivity dip % (e.g., `0.10` for 10%)
- `D_months`: Duration of the dip in months (e.g., `2` months)

**C. Instability Tax (DORA Quality & Risk Adjustment)**
Quantifies the cost if faster code generation increases deployment failures or downtime. *(If Change Failure Rate improves, this becomes a net savings instead of a tax.)*

$$T_{\text{instability}} = \Delta \text{Failures} \times \text{MTTR}_{\text{hrs}} \times C_{\text{downtime}}$$

- `Delta_Failures`: Annual change in failed deployments `(CFR_after - CFR_before) * Deploys_year`
- `MTTR_hrs`: Average hours to recover from a failed deployment
- `C_downtime`: Hourly cost of downtime or incident remediation

**D. Total AI Investment**
Expands the `≤ $350 / dev` guardrail into an auditable line-item budget.

$$I_{\text{total}} = \left[ N \times (L_{\text{license}} + L_{\text{token}}) \right] + C_{\text{infra}} + C_{\text{training}}$$

- `L_license`: Annual license cost per dev
- `L_token`: Variable API/token overage per dev
- `C_infra`: Shared AI infrastructure / gateway / eval tooling cost
- `C_training`: Enablement, upskilling, and governance cost

### 3.3 Visual Waterfall & Conservative Mode
- **Transparent Waterfall:** Render a visual bridge chart (`Gross Value` → `− J-Curve` → `− Instability Tax` → `− All-In Cost` → `Net Benefit`), making every assumption easy to stress-test in a board review.
- **No Double-Counting:** The `35% / 65%` split handles *speed*, while DORA's metrics strictly handle *ramp-up friction* and *risk/quality*.
- **Conservative Mode Toggle:** Add a single **Realization Factor** (`R = 0.5–0.8`, multiplying `V_gross`) to show that only a fraction of saved developer hours convert into hard P&L value.

---

## Section 4 — Tool 1 (`Project Pricing`) Prefilled Sample Data UX Fixes

Prefilled numbers are **net useful** (eliminate blank-page paralysis, enable fast live demos with Quick Sample Scenarios, provide realistic calibration anchors like `8 devs`, `6 months`, `$12,500/dev/mo`), **but** carry two executive risks:
1. **Mistaking sample data for a real quote** (`Modern Platform Expansion` + bold green `Recommendation: Safe to Proceed` looks finalized on screen share/PDF export).
2. **Optimistic anchoring** (defaulting to *Modern & well-organized* + *Getting comfortable (Months 4–6)* yields `+50.03%` speedup and `1453.6%` ROI, causing VP/CFO skepticism).
3. **Unclear active state** (none of the 3 Quick Sample Scenarios pills appear visually selected).

### Required Fixes

#### 4.1 Add a Visible "Sample Mode" Indicator
- Place a subtle pill next to `Your Project Details`: **`Sample Data Active`** + a **`Clear Inputs`** button.
- Automatically hide/clear the indicator the moment the user edits any input field.

#### 4.2 Highlight the Active Scenario Pill
- Visually mark whichever Quick Sample Scenario preset is currently loaded so the connection between the top buttons and the form is unmistakable.
- Clear the active highlight when the user manually customizes any field.

#### 4.3 Default to a Conservative Baseline
- Load the *Older Legacy Project (Just Starting AI)* or a middle-ground baseline by default instead of optimistic *Modern & well-organized + Getting comfortable* (`+50.03%` / `1453.6%` ROI).
- Under-promising on first load and letting numbers *improve* when a leader toggles to *Modern* builds far more executive trust.

---

## Section 5 — Tool 1 Report Split (Internal vs. External Client SOW), Sharing Formats & SOW Template

### 5.1 Split the Report Into Two Views (Critical)

Exporting the current screen as-is exposes internal labor cost (`$400,000`), floor price (`$582,933`), and `38.7%` profit margin to customers. Split the view and export into two modes:

| Element | Internal (Delivery Leadership) | External (Customer SOW) |
| --- | --- | --- |
| **Pricing & Margin** | Labor cost, floor price, target vs. expected margin (`38.7%`) | Recommended quote (`$713,600`), baseline vs. discounted price (`10.8%` off) |
| **Risk Framing** | Rework buffer (`$26k`) + `Rushed AI` cost overrun (`$759,568`) | Quality guardrails (PR caps, CI gates, CODEOWNERS) |
| **Core Ask** | Approve margin floor, AI spend cap (`≤ $350/dev`), & delivery risk | Approve timeline (`6 mo → 4 mo`), price, & SOW contract terms |

### 5.2 Sharing Formats (Offline-Ready, Zero Backend)

Add alongside existing Markdown/PDF buttons:
1. **Shareable Read-Only Link (Zero Backend Needed):** Encode form inputs directly into URL query parameters (e.g., `?devs=8&pm=48&rate=12500&view=internal` or `&view=client`). Delivery Leadership can open the link, inspect exact assumptions, and toggle scenarios without a login or server.
2. **One-Click "Executive Brief" PDF:** Format **`Print / Save PDF`** with a dedicated `@media print` stylesheet (see Section 6) that hides nav, input form, and sample buttons—outputting a clean 1-page decision memo with a **Sign-Off Block** (`Prepared By`, `Delivery Lead Approval`, `Date`, `Scenario Locked`).
3. **Slack / Teams / Email Snippet (`Copy Executive Blurb`):** Add a **`Copy Executive Blurb`** button that copies a 5-line plain-text summary (Project, Timeline, Quote, Margin [Internal only], and Top Risk/Guardrail) ready to paste directly into an approval email or Teams thread.
4. **Client-Safe SOW Appendix:** Pair the **External PDF/Markdown** export with Recommended Contract Terms so sales/presales can drop it straight into a client SOW or pricing deck.

### 5.3 Recommended Approval Workflow
1. **Internal Pre-Approval:** Run scenario, export **Internal PDF** (or share `?view=internal` URL) with Delivery Leadership to sign off on max discount, margin, and rework reserve.
2. **Client Proposal:** Switch to **Client View** and export **External PDF/Markdown** showing acceleration, savings, and the 5 SOW governance terms.

### 5.4 Exact Client-Safe SOW Markdown Export Template

```markdown
# AI-Accelerated Delivery Proposal & SOW Summary

**Project:** {{project_name}}  
**Prepared For:** {{client_name}}  
**Date:** {{date}}  
**Engagement Model:** AI-Assisted Software Delivery (Governed)

---

## 1. Executive Summary

By integrating governed AI-assisted engineering workflows into the delivery lifecycle, we project a **{{timeline_savings_months}}-month schedule acceleration** and a **{{client_discount_pct}}% reduction** compared to traditional delivery—while maintaining strict human-in-the-loop quality and security standards.

| Metric | Traditional Delivery | AI-Accelerated Delivery | Client Impact |
|---|---|---|---|
| **Estimated Timeline** | {{baseline_months}} months | {{ai_months}} months | **{{timeline_savings_months}} months faster** |
| **Team Size** | {{dev_count}} engineers | {{dev_count}} engineers | Same core team |
| **Investment Quote** | {{baseline_price}} | **{{recommended_quote}}** | **{{client_savings_amount}} saved ({{client_discount_pct}}%)** |

---

## 2. How We Deliver Faster Without Sacrificing Quality

Rather than applying unmanaged AI code generation across the entire project, our delivery model separates high-velocity implementation from high-rigor verification:

* **Build & Implementation (~35% of effort):** AI coding assistants accelerate scaffolding, boilerplate, unit test generation, and refactoring.
* **Architecture, Review & Verification (~65% of effort):** Senior engineers retain full ownership of system design, security reviews, integration testing, and production readiness.

---

## 3. SOW Governance & Quality Guardrails

To protect code maintainability, security, and schedule predictability, this engagement operates under the following contractual guardrails:

1. **Human-in-the-Loop Code Ownership:** All AI-assisted code is reviewed and approved by designated `CODEOWNERS` prior to merge. No unreviewed code enters protected branches.
2. **Pull Request Size & Quality Gates:** Automated CI/CD pipelines enforce linting, static security analysis (SAST), and minimum test coverage thresholds, with PR size caps to prevent review bottlenecks.
3. **IP & Data Privacy Protection:** All AI tooling operates under enterprise zero-data-retention (ZDR) agreements. Client source code and proprietary data are never used to train external models.
4. **Milestone-Based Acceptance:** Progress is validated against working software milestones and agreed acceptance criteria—not lines of code generated.
5. **Scope & Change Control:** Timeline and pricing assume the agreed baseline scope and codebase readiness. Material scope additions follow standard change-order approval.

---

## 4. Next Steps & Sign-Off

* **Target Kickoff:** {{kickoff_date}}
* **Proposal Validity:** 30 days from {{date}}

| Role | Name | Signature / Approval | Date |
|---|---|---|---|
| **Client Sponsor** | | | |
| **Delivery Lead** | | | |
```

---

## Section 6 — Exact `@media print` CSS, Minimal HTML Hooks & `printMemo` JS

### 6.1 `@media print` CSS Structure

```css
/* Hide print-only elements on screen */
.print-only {
  display: none;
}

@media print {
  /* 1. Page geometry (compact margins for a clean 1-pager) */
  @page {
    size: letter portrait; /* Use 'A4 portrait' if preferred */
    margin: 0.5in 0.6in;
  }

  /* 2. Reset body & preserve key brand/status colors */
  html,
  body {
    background: #ffffff !important;
    color: #111827 !important;
    font-size: 10pt;
    line-height: 1.35;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* 3. Hide interactive UI chrome */
  nav,
  header.app-nav,
  footer,
  .no-print,
  .floating-action-btn,
  .sample-scenarios,
  .input-form-panel,
  .export-actions,
  button {
    display: none !important;
  }

  /* 4. Reveal print-only executive header & sign-off */
  .print-only {
    display: block !important;
  }

  /* 5. Flatten containers & remove shadows/scrollbars */
  .app-container,
  .results-panel,
  .card {
    width: 100% !important;
    max-width: none !important;
    margin: 0 0 10pt 0 !important;
    padding: 8pt 10pt !important;
    box-shadow: none !important;
    border: 1px solid #d1d5db !important;
    border-radius: 4pt !important;
    overflow: visible !important;
    break-inside: avoid;
  }

  /* 6. Compact KPI row (4-across fits cleanly on 1 page) */
  .kpi-grid {
    display: grid !important;
    grid-template-columns: repeat(4, 1fr) !important;
    gap: 8pt !important;
    margin-bottom: 10pt !important;
    break-inside: avoid;
  }

  /* 7. Clean comparison table */
  table {
    width: 100% !important;
    border-collapse: collapse !important;
    font-size: 9pt;
    margin-bottom: 10pt !important;
    break-inside: avoid;
  }

  th,
  td {
    border: 1px solid #d1d5db !important;
    padding: 4pt 6pt !important;
    text-align: left;
  }

  th {
    background-color: #f3f4f6 !important;
    font-weight: 600;
  }

  /* 8. Client-safe mode: hide internal margins/costs when printing for customers */
  body[data-print-mode="client"] .internal-only {
    display: none !important;
  }

  /* 9. Executive Memo Header */
  .memo-header {
    display: flex !important;
    justify-content: space-between;
    align-items: flex-end;
    border-bottom: 2px solid #111827;
    padding-bottom: 6pt;
    margin-bottom: 12pt;
  }

  .memo-header h1 {
    font-size: 14pt;
    margin: 0;
  }

  .memo-meta {
    font-size: 8.5pt;
    text-align: right;
    color: #4b5563;
  }

  /* 10. Sign-off block pinned cleanly at the bottom */
  .memo-signoff {
    display: grid !important;
    grid-template-columns: repeat(3, 1fr);
    gap: 16pt;
    margin-top: 16pt;
    padding-top: 10pt;
    border-top: 1px solid #9ca3af;
    break-inside: avoid;
  }

  .signoff-line {
    border-bottom: 1px solid #374151;
    height: 20pt;
    margin-bottom: 4pt;
  }

  .signoff-label {
    font-size: 8pt;
    color: #4b5563;
  }
}
```

### 6.2 Minimal HTML Hooks

Tag existing sections with `.no-print` (form, nav, buttons) and `.internal-only` (labor cost, floor price, margin rows), then place these two `.print-only` blocks at the top and bottom of the results container:

```html
<!-- Top of Results Container -->
<div class="print-only memo-header">
  <div>
    <h1>AI Delivery ROI &amp; Approval Memo</h1>
    <div>Project: <strong id="print-project-name">Modern Platform Expansion</strong></div>
  </div>
  <div class="memo-meta">
    <div>Date: <span id="print-date"></span></div>
    <div>Mode: <span id="print-audience">Internal Delivery Review</span></div>
  </div>
</div>

<!-- Bottom of Results Container -->
<div class="print-only memo-signoff">
  <div>
    <div class="signoff-line"></div>
    <div class="signoff-label">Prepared By (TPM / Architect)</div>
  </div>
  <div>
    <div class="signoff-line"></div>
    <div class="signoff-label">Delivery Lead / Sponsor Approval</div>
  </div>
  <div>
    <div class="signoff-line"></div>
    <div class="signoff-label">Date Approved</div>
  </div>
</div>
```

### 6.3 `printMemo` JavaScript Function

```js
function printMemo(mode = 'internal') {
  document.body.dataset.printMode = mode; // 'internal' or 'client'
  document.getElementById('print-date').textContent = new Date().toLocaleDateString();
  document.getElementById('print-audience').textContent =
    mode === 'client' ? 'Client SOW Summary' : 'Internal Delivery Review';
  window.print();
}
```
