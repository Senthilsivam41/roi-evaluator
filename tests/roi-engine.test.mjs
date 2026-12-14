import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../src/core/roi-engine.js');

test('calculateAmdahlDelivery reproduces exact 3x coding -> +30.43% throughput math', () => {
  const res = engine.calculateAmdahlDelivery({
    phases: { spec: 0.15, coding: 0.35, review: 0.20, qa: 0.20, release: 0.10 },
    speedups: { coding: 3.0 }
  });

  assert.equal(res.newCycleTime, 0.7667);
  assert.ok(res.throughputGainPct > 30.3 && res.throughputGainPct < 30.6);
  assert.ok(res.cycleTimeReductionPct > 23.2 && res.cycleTimeReductionPct < 23.5);
});

test('calculateAmdahlDelivery shows higher lift when beyond-coding phases speed up', () => {
  const codingOnly = engine.calculateAmdahlDelivery({
    speedups: { coding: 3.0 }
  });
  const beyondCoding = engine.calculateAmdahlDelivery({
    speedups: { spec: 1.35, coding: 3.0, review: 1.25, qa: 1.35, release: 1.15 }
  });

  assert.ok(beyondCoding.throughputGainPct > codingOnly.throughputGainPct);
  assert.ok(beyondCoding.newCycleTime < codingOnly.newCycleTime);
});

test('calculateAmdahlDelivery exposes PR bottleneck drag reducing throughput', () => {
  const stalled = engine.calculateAmdahlDelivery({
    speedups: { coding: 3.0 },
    reviewBottleneckMultiplier: 1.91,
    qaReworkDrag: 0.25
  });

  assert.ok(stalled.newCycleTime > 0.95);
  assert.ok(stalled.throughputGainPct < 5);
});

test('calculateBenchmarkComparison matches 10-dev brief benchmark (+300% vs negative)', () => {
  const res = engine.calculateBenchmarkComparison({
    teamSize: 10,
    annualLoadedCostPerDev: 150000,
    baselineProjectsPerYear: 10
  });

  assert.equal(res.disciplined.projects, 13);
  assert.equal(res.disciplined.realizedValue, 450000);
  assert.equal(res.disciplined.totalInvestment, 100000);
  assert.equal(res.disciplined.netFinancialValue, 300000);
  assert.equal(res.disciplined.netRoiPct, 300);
  assert.ok(res.disciplined.unitCostDirect >= 122000 && res.disciplined.unitCostDirect <= 124000);

  assert.ok(res.uncontrolled.netFinancialValue < 0);
  assert.ok(res.uncontrolled.netRoiPct < 0);
  assert.ok(res.uncontrolled.unitCostAllIn > res.baselineUnitCost);
});

test('calculateSowEstimate triggers CAUTION_NO_DISCOUNT and 0% client discount on cold-start short SOW', () => {
  const res = engine.calculateSowEstimate({
    sowName: 'Short Legacy Migration',
    currency: 'USD',
    baselineEffortPM: 12,
    teamSize: 4,
    monthlyLoadedRate: 12500,
    targetMarginPct: 25,
    codebaseType: 'legacy',
    pipelineMaturity: 'low',
    rolloutStage: 'cold_start',
    codingSpeedup: 3.0,
    beyondCodingEnabled: false,
    aiCostPerDevMo: 350
  });

  assert.equal(res.decision.verdict, 'CAUTION_NO_DISCOUNT');
  assert.equal(res.pricing.safeClientDiscountPct, 0);
  assert.equal(res.pricing.recommendedClientPrice, res.baseline.clientPrice);
});

test('calculateSowEstimate returns GO with positive savings and safer margin on steady-state modern SOW', () => {
  const modernSteady = engine.calculateSowEstimate({
    sowName: 'Modern Platform Expansion',
    currency: 'USD',
    baselineEffortPM: 48,
    teamSize: 8,
    monthlyLoadedRate: 12500,
    targetMarginPct: 25,
    codebaseType: 'modern',
    pipelineMaturity: 'high',
    rolloutStage: 'steady_state',
    codingSpeedup: 3.0,
    beyondCodingEnabled: true,
    aiCostPerDevMo: 300,
    enablementSplitPct: 40
  });

  const legacySteady = engine.calculateSowEstimate({
    baselineEffortPM: 48,
    teamSize: 8,
    monthlyLoadedRate: 12500,
    codebaseType: 'legacy',
    pipelineMaturity: 'high',
    rolloutStage: 'steady_state',
    codingSpeedup: 3.0,
    beyondCodingEnabled: true
  });

  assert.equal(modernSteady.decision.verdict, 'GO');
  assert.ok(modernSteady.disciplined.netSavings > 0);
  assert.ok(modernSteady.disciplined.totalCost < modernSteady.uncontrolled.totalCost);
  assert.ok(modernSteady.pricing.safeClientDiscountPct > 0 && modernSteady.pricing.safeClientDiscountPct <= 12);
  assert.ok(modernSteady.inputs.effectiveCodingSpeedup > legacySteady.inputs.effectiveCodingSpeedup);
});

test('calculateTokenFinOps balanced tiered routing stays <= $350/dev/mo and saves >50%', () => {
  const withHygiene = engine.calculateTokenFinOps({
    teamSize: 10,
    workdaysPerMonth: 21,
    loadedSalaryAnnual: 150000,
    routingProfile: 'balanced_tiered',
    contextHygieneEnabled: true
  });

  const withoutHygiene = engine.calculateTokenFinOps({
    teamSize: 10,
    workdaysPerMonth: 21,
    loadedSalaryAnnual: 150000,
    routingProfile: 'balanced_tiered',
    contextHygieneEnabled: false
  });

  assert.equal(withHygiene.withinTarget350, true);
  assert.ok(withHygiene.savingsPct > 50);
  assert.equal(withHygiene.softAlertCapPerDev, Math.round(withHygiene.hardCapPerDev * 0.75));
  assert.ok(withHygiene.monthlyTokenSpendPerDev < withoutHygiene.monthlyTokenSpendPerDev);
  assert.equal(withHygiene.budget6040.within35PctRule, true);
});

test('evaluateProcessDiagnostic detects PR bottleneck, classifies team size, and omits L3 pillars', () => {
  const diag = engine.evaluateProcessDiagnostic({
    teamSize: 12,
    pillars: {
      verificationGates: 1,
      prControls: 0,
      goldenPaths: 3,
      aiGateway: 2,
      blastRadius: 1,
      telemetry: 1
    },
    kpis: {
      shippedLiftPct: 12,
      prWaitHours: 42,
      changeFailureRatePct: 2.5,
      defectReworkPct: 8,
      monthlyAiSpendPerDev: 300
    }
  });

  assert.match(diag.primaryBottleneck, /PR Review Traffic Jam/);
  assert.match(diag.deliveryStrategy.mode, /Buy \/ Configure/);

  const prRow = diag.scorecard.find((s) => s.metric === 'PR Review Wait Time');
  const cfrRow = diag.scorecard.find((s) => s.metric === 'Change Failure Rate');
  assert.equal(prRow.status, 'RED');
  assert.equal(cfrRow.status, 'GREEN');

  const allGapKeys = diag.roadmapTiers.flatMap((t) => t.items.map((i) => i.key));
  assert.equal(allGapKeys.includes('goldenPaths'), false);
  assert.equal(allGapKeys.includes('prControls'), true);

  const largeOrg = engine.evaluateProcessDiagnostic({ teamSize: 65 });
  assert.match(largeOrg.deliveryStrategy.mode, /Dedicated Platform/);
});

test('Markdown generators and formatCurrency produce structured outputs', () => {
  assert.equal(engine.formatCurrency(123456, 'USD'), '$123,456');
  assert.equal(engine.formatCurrency(-500, 'EUR'), '-€500');

  const sow = engine.calculateSowEstimate({ sowName: 'Checkout Rewrite' });
  const sowMd = engine.generateSowMarkdown(sow);
  assert.match(sowMd, /Checkout Rewrite/);
  assert.match(sowMd, /SOW Assumptions & Exclusions/);

  const diag = engine.evaluateProcessDiagnostic({ teamSize: 10 });
  const finops = engine.calculateTokenFinOps({ teamSize: 10 });
  const roadMd = engine.generateRoadmapMarkdown(diag, finops);
  assert.match(roadMd, /Monthly TPM Health Scorecard/);
  assert.match(roadMd, /Cost-Effective AI FinOps Policy/);
});
