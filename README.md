# AI Software Delivery ROI & TPM Decision Toolkit

A zero-dependency decision playbook and interactive toolkit for Technical Program Managers (TPMs) to balance **short-term SOW estimation** with **long-term delivery, quality, and AI cost control (FinOps)**.

Grounded in empirical 2026 software delivery economics:
- **Amdahl's Law of SDLC:** Coding is ~35% of delivery effort (`0.65 + 0.35 / 3 = 0.7667` → **+30.4% max throughput** at 3x coding speed).
- **Disciplined vs. Uncontrolled ROI:** Pairing AI coding with automated verification yields **+300% ROI** on a 10-dev benchmark team; brute-forcing coding without pipeline upgrades causes **+91% PR review delays** and negative ROI.
- **60 / 40 Budget Split:** 60% code generation (seats + tokens), 40% platform safety/QA/gateway, keeping monthly AI spend **<= \$350/dev/mo**.

---

## What Is Included

| Deliverable | Purpose | Audience / Horizon |
| :--- | :--- | :--- |
| [index.html](index.html) | Root launchpad with core TPM rules & quick links | All TPMs & Leadership |
| [docs/SOLUTION_APPROACH.md](docs/SOLUTION_APPROACH.md) | Complete executive playbook: SOW guardrails, 6-month roadmap, 6 platform pillars, FinOps routing | Program & Delivery Leadership |
| [tools/sow-roi-estimator.html](tools/sow-roi-estimator.html) | **Tool 1:** Interactive SOW Estimator, J-Curve & Margin Guardrail Workbench + Markdown/PDF export | Horizon 1 (Short-Term SOWs) |
| [tools/process-finops-advisor.html](tools/process-finops-advisor.html) | **Tool 2:** 6-Pillar Platform Readiness Diagnostic, RAG Scorecard, Roadmap & Token FinOps Calculator | Horizon 2 (Long-Term Process & Cost) |
| [src/core/roi-engine.js](src/core/roi-engine.js) | Pure calculation engine (browser UMD + Node CommonJS) | Shared Core |
| [tests/roi-engine.test.mjs](tests/roi-engine.test.mjs) | Automated unit tests (`node:test`) verifying Amdahl math, SOW pricing, FinOps, and diagnostics | Verification |

---

## Quickstart (Zero Install, Zero Build)

1. **Open in Browser:** Double-click `index.html` (or open directly via `file:///.../index.html`) or open either tool:
   - `tools/sow-roi-estimator.html`
   - `tools/process-finops-advisor.html`
   *(Optional local server: `python3 -m http.server 8080` and visit `http://localhost:8080`.)*
2. **Short-Term SOW Pricing:** Load a preset in Tool 1, enter baseline Person-Months, team size, codebase type, CI maturity, and rollout stage (`Cold Start` / `Ramping` / `Steady State`), then export the SOW Assumptions & Margin Brief as Markdown or Print-to-PDF.
3. **Long-Term Process & FinOps:** Rate the 6 platform pillars and current monthly KPIs in Tool 2, adjust tiered model routing (`Small/Fast` vs. `Mid-Tier` vs. `Frontier`), and export the prioritized 6-Month Self-Funding Roadmap & Spend Cap Policy.

---

## Running Unit Tests

Requires Node.js (tested on Node v26):

```bash
node --test tests/roi-engine.test.mjs
```

---

## License

Licensed under the [Apache License 2.0](LICENSE).
