# AI Software Delivery ROI & TPM Decision Toolkit

A zero-dependency decision playbook and interactive toolkit for Technical Program Managers (TPMs) to balance **short-term SOW estimation** with **long-term delivery, quality, and AI cost control (FinOps)**.

Grounded in empirical 2026 software delivery economics:
- **Amdahl's Law of SDLC:** Coding is ~35% of delivery effort (`0.65 + 0.35 / 3 = 0.7667` → **+30.4% max throughput** at 3x coding speed).
- **Disciplined vs. Uncontrolled ROI:** Pairing AI coding with automated verification yields **+300% ROI** on a 10-dev benchmark team; brute-forcing coding without pipeline upgrades causes **+91% PR review delays** and negative ROI.
- **60 / 40 Budget Split:** 60% code generation (seats + tokens), 40% platform safety/QA/gateway, keeping monthly AI spend **<= \$350/dev/mo**.

---

## In Plain English: How the Calculation Works

1. **Why 3x faster coding does not mean 3x faster projects:** Typing code is only ~35% of building software; the remaining ~65% goes to planning, code reviews, testing, and releasing. Speeding up coding 3x cuts total project cycle time by ~23%, which gives roughly **+30% more shipped projects**.
2. **Why testing and reviews must scale with coding:** Faster AI code generation creates review traffic jams and bug rework if automated tests lag behind. That is why every calculator budgets **60% for AI coding tools** and **40% for automated testing & safety checks**, and subtracts real-world friction in Weak/Standard testing environments.
3. **Why early discounts lose money:** Teams take **3–6 months** to build AI habits (the "learning dip"), so short-term client quotes default to **0% upfront discount** to protect profit margin.
4. **Simple vs. Detailed Views & Glossary:** Every calculator defaults to **Simple View** with live step-by-step plain-English walkthroughs, a **Detailed View** toggle for fine-tuning, and a searchable **Glossary** button in the top bar.

---

## What Is Included

| Deliverable | Purpose | Audience / Horizon |
| :--- | :--- | :--- |
| [index.html](index.html) | Root launchpad with core TPM rules & quick links | All TPMs & Leadership |
| [tools/playbook.html](tools/playbook.html) | **Interactive TPM Playbook:** Sticky TOC, focus filters, live search, 24-week phase stepper, copyable SOW clauses ([source MD](docs/SOLUTION_APPROACH.md)) | Program & Delivery Leadership |
| [tools/roi-advisor-agent.html](tools/roi-advisor-agent.html) | **Guided Advisor:** Plain-language Q&A intake agent (offline or free BYOK small LLM) | New / Non-Expert Users |
| [tools/sow-roi-estimator.html](tools/sow-roi-estimator.html) | **Tool 1:** Interactive SOW Estimator, J-Curve & Margin Guardrail Workbench + Markdown/PDF export | Horizon 1 (Short-Term SOWs) |
| [tools/process-finops-advisor.html](tools/process-finops-advisor.html) | **Tool 2:** 6-Pillar Platform Readiness Diagnostic, RAG Scorecard, Roadmap & Token FinOps Calculator | Horizon 2 (Long-Term Process & Cost) |
| [tools/value-funnel-estimator.html](tools/value-funnel-estimator.html) | **Tool 3:** 4-Stage Phase-Weighted Value Funnel, Friction Tax, Senior Review Load & CFO ROI Model | Executive / CFO & IT Services |
| [src/core/roi-engine.js](src/core/roi-engine.js) | Pure calculation engine (browser UMD + Node CommonJS) | Shared Core |
| [tests/roi-engine.test.mjs](tests/roi-engine.test.mjs) | Automated unit tests (`node:test`) verifying Amdahl math, SOW pricing, FinOps, and diagnostics | Verification |

---

## Quickstart (Zero Install, Zero Build)

1. **Open in Browser:** Double-click `index.html` (or open directly via `file:///.../index.html`) or open either tool:
   - `tools/sow-roi-estimator.html`
   - `tools/process-finops-advisor.html`
   - `tools/value-funnel-estimator.html`
   *(Optional local server: `python3 -m http.server 8080` and visit `http://localhost:8080`.)*
2. **Short-Term SOW Pricing:** Load a preset in Tool 1, enter baseline Person-Months, team size, codebase type, CI maturity, and rollout stage (`Cold Start` / `Ramping` / `Steady State`), then export the SOW Assumptions & Margin Brief as Markdown or Print-to-PDF.
3. **Long-Term Process & FinOps:** Rate the 6 platform pillars and current monthly KPIs in Tool 2, adjust tiered model routing (`Small/Fast` vs. `Mid-Tier` vs. `Frontier`), and export the prioritized 6-Month Self-Funding Roadmap & Spend Cap Policy.
4. **CFO Value Funnel & Services Economics:** Open Tool 3, choose `Product Engineering Org` or `IT Services / System Integrator`, tune phase allocations (`34%` coding baseline), `WAU %`, `50%` recapture rate, `Low/Moderate/High` delivery maturity, and role-mix headcount, then review Break-Even WAU % and the 3-Scenario Sensitivity Band.

---

## Guided Advisor (free BYOK LLM or offline)

Open **`tools/roi-advisor-agent.html`** (or click **Ask Advisor** in the top bar) if you are new to the ROI formulas:

- **Offline Guided Mode (Default, Zero Key):** Walks you through one plain-language question at a time, explains unfamiliar terms (e.g., *person-month*, *loaded cost*, *J-curve*), flags ambiguous answers, confirms all inputs, and runs the verified calculator.
- **Automated SOW / PRD & Supporting PDF Upload:** Upload up to 8 files (`.pdf`, `.docx`, `.md`, `.txt`, `.csv`, `.tsv`, `.json`, `.html`, `.rtf`; PDF ≤ 4 MB, DOCX ≤ 3 MB, MD/TXT/HTML/RTF/CSV/TSV/JSON ≤ 1 MB; 12 MB batch total across up to 8 files, 60k-char per-doc parse cap) — or click **Load Sample PRD + Rate Card** — to automatically extract inputs, size PRDs when person-months are omitted, run deterministic ROI math, inspect per-field provenance (`from doc` / `PRD-sized` / `assumed`), copy a Client SOW Markdown summary, or deep-link straight into Tool 1 / Tool 3. Supports searchable text PDFs (image-only scanned PDFs are flagged to re-upload as searchable PDF, DOCX, Markdown, or CSV; text-only extraction, no multimodal binary uploads).
- **Free BYOK Small LLM Mode:**
  - **Google Gemini (Default):** Get a free API key at [Google AI Studio](https://aistudio.google.com/apikey) (default model: `gemini-2.5-flash-lite`).
  - **OpenRouter / Groq / Local Ollama:** Switch provider in the settings panel for free-tier `:free` OpenRouter models, Groq (`llama-3.1-8b-instant`), or local Ollama (`llama3.2:3b`, start Ollama with `OLLAMA_ORIGINS=*`).
- **LLM Never Does the Math:** The LLM only extracts structured inputs from natural language, flags unclear responses so it can ask follow-up questions, and summarizes results in plain English. All numbers are validated and computed deterministically by `src/core/roi-engine.js`.
- **Privacy:** Your API key stays in your browser (`sessionStorage` by default, or `localStorage` only if you check *Remember on this device*) and is sent only to your chosen provider. Uploaded SOW, PRD, and supporting PDF files are **never stored on a server** — their contents are read locally solely to extract requirements, and derived session state lives only in temporary browser `sessionStorage` (never `localStorage`, no raw file bytes or full text) until you click **Clear Session** / **Start Over**, close the browser session, or clear browser data. Free tiers may use prompts to improve models — avoid entering confidential client names.

---

## Running as an Installable Browser / Desktop App (PWA)

Install on macOS or Windows (Chrome, Edge, or Safari) over `http://127.0.0.1` (`file://` cannot register a service worker):

```bash
# Terminal 1: serve the PWA (manifest.json + sw.js headers)
python3 scripts/serve-app.py --port 8080

# Terminal 2 (optional): live-sync updates from this local repo folder (or add --from-remote)
python3 scripts/git-app-update.py --repo . --port 8765
```

Then open **`http://127.0.0.1:8080/`** in Chrome or Edge and click **Install App** in the top bar (or use the address-bar install icon / **Apps → Install this site as an app**). While the updater runs on port `8765`, each open, tab focus, or hourly check syncs the latest snapshot hash into the app cache.

---

## Running Unit Tests

Requires Node.js (tested on Node v26):

```bash
node --test tests/roi-engine.test.mjs tests/pwa.test.mjs
```

---

## License

Licensed under the [Apache License 2.0](LICENSE).
