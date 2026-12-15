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

test('calculateSowEstimate triggers CAUTION_NO_DISCOUNT, 0% discount, and preserves target margin on cold-start short SOW', () => {
  const res = engine.calculateSowEstimate({
    sowName: 'Short Legacy Migration',
    currency: 'USD',
    baselineEffortPM: 14,
    teamSize: 4,
    monthlyLoadedRate: 12500,
    targetMarginPct: 25,
    codebaseType: 'legacy',
    pipelineMaturity: 'low',
    rolloutStage: 'cold_start',
    codingSpeedup: 3.0,
    beyondCodingEnabled: false,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40,
    riskContingencyPct: 15
  });

  const expectedMinQuote = Math.round(res.disciplined.totalCost / 0.75);
  assert.equal(res.decision.verdict, 'CAUTION_NO_DISCOUNT');
  assert.equal(res.pricing.safeClientDiscountPct, 0);
  assert.equal(res.pricing.minMarginPreservingQuote, expectedMinQuote);
  assert.equal(res.pricing.recommendedClientPrice, expectedMinQuote);
  assert.equal(res.pricing.requiresCommercialExceptionAtBaseline, true);
  assert.ok(res.pricing.marginAtBaselinePricePct < 25);
  assert.ok(res.pricing.projectedGrossMarginPct >= 24.9);
  assert.equal(res.finops.exceedsCap, false);
});

test('calculateSowEstimate returns GO with compliant $350 cap on steady-state modern SOW', () => {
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
    aiCostPerDevMo: 210,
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
    beyondCodingEnabled: true,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40
  });

  assert.equal(modernSteady.decision.verdict, 'GO');
  assert.equal(modernSteady.finops.totalProgramPerDevMo, 350);
  assert.equal(modernSteady.finops.exceedsCap, false);
  assert.ok(modernSteady.disciplined.netSavings > 0);
  assert.ok(modernSteady.disciplined.totalCost < modernSteady.uncontrolled.totalCost);
  assert.ok(modernSteady.pricing.safeClientDiscountPct > 0 && modernSteady.pricing.safeClientDiscountPct <= 12);
  assert.ok(modernSteady.inputs.effectiveCodingSpeedup > legacySteady.inputs.effectiveCodingSpeedup);
});

test('validateSowInputs rejects invalid commercial inputs and calculateSowEstimate throws instead of defaulting', () => {
  const invalid = engine.validateSowInputs({
    baselineEffortPM: 0,
    teamSize: 0,
    monthlyLoadedRate: -500,
    targetMarginPct: 85,
    riskContingencyPct: 10,
    codingSpeedup: 3.0,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40
  });

  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.some((e) => e.field === 'baselineEffortPM'));
  assert.ok(invalid.errors.some((e) => e.field === 'teamSize'));
  assert.ok(invalid.errors.some((e) => e.field === 'monthlyLoadedRate'));
  assert.ok(invalid.errors.some((e) => e.field === 'targetMarginPct'));

  assert.equal(engine.validateSowInputs({
    baselineEffortPM: '',
    teamSize: 4,
    monthlyLoadedRate: 10000,
    targetMarginPct: 25,
    riskContingencyPct: 10,
    codingSpeedup: 3.0,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40
  }).valid, false);

  assert.throws(() => engine.calculateSowEstimate({ baselineEffortPM: 0 }), /Invalid SOW input parameters/);
  assert.throws(() => engine.calculateSowEstimate({ baselineEffortPM: '' }), /Invalid SOW input parameters/);
});

test('calculateSowEstimate enforces $350/dev/mo FinOps cap and downgrades GO to GO_WITH_GUARDRAILS', () => {
  const overCap = engine.calculateSowEstimate({
    sowName: '10-Dev Annual Portfolio Benchmark',
    currency: 'USD',
    baselineEffortPM: 120,
    teamSize: 10,
    monthlyLoadedRate: 12500,
    targetMarginPct: 25,
    riskContingencyPct: 10,
    codebaseType: 'modern',
    pipelineMaturity: 'high',
    rolloutStage: 'steady_state',
    codingSpeedup: 3.0,
    beyondCodingEnabled: false,
    aiCostPerDevMo: 583,
    enablementSplitPct: 30
  });

  assert.equal(overCap.finops.exceedsCap, true);
  assert.ok(overCap.finops.totalProgramPerDevMo > 800);
  assert.equal(overCap.decision.verdict, 'GO_WITH_GUARDRAILS');
  assert.equal(overCap.pricing.safeClientDiscountPct, 0);
  assert.equal(overCap.pricing.recommendedClientPrice, overCap.pricing.baselineClientPrice);
  assert.equal(overCap.decision.reasons.some((r) => /Pass at most/i.test(r)), false);
  assert.ok(overCap.decision.reasons.some((r) => /exceeds .* cap/i.test(r)));

  const md = engine.generateSowMarkdown(overCap);
  assert.match(md, /AI FinOps & Spend Cap Check/);
  assert.match(md, /OVER CAP/);
});

test('low CI maturity yields 0% client discount in both ramping/steady and short/long durations', () => {
  const shortLowCi = engine.calculateSowEstimate({
    baselineEffortPM: 12,
    teamSize: 4,
    monthlyLoadedRate: 12500,
    targetMarginPct: 25,
    codebaseType: 'modern',
    pipelineMaturity: 'low',
    rolloutStage: 'ramping',
    codingSpeedup: 3.0,
    beyondCodingEnabled: true,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40
  });
  assert.equal(shortLowCi.decision.verdict, 'CAUTION_NO_DISCOUNT');
  assert.equal(shortLowCi.pricing.safeClientDiscountPct, 0);
  assert.equal(
    shortLowCi.pricing.recommendedClientPrice,
    Math.max(shortLowCi.pricing.baselineClientPrice, shortLowCi.pricing.minMarginPreservingQuote)
  );
  assert.equal(shortLowCi.decision.reasons.some((r) => /Pass at most/i.test(r)), false);

  const longLowCi = engine.calculateSowEstimate({
    baselineEffortPM: 48,
    teamSize: 8,
    monthlyLoadedRate: 12500,
    targetMarginPct: 25,
    codebaseType: 'modern',
    pipelineMaturity: 'low',
    rolloutStage: 'steady_state',
    codingSpeedup: 3.0,
    beyondCodingEnabled: true,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40
  });
  assert.equal(longLowCi.decision.verdict, 'GO_WITH_GUARDRAILS');
  assert.equal(longLowCi.pricing.safeClientDiscountPct, 0);
  assert.equal(
    longLowCi.pricing.recommendedClientPrice,
    Math.max(longLowCi.pricing.baselineClientPrice, longLowCi.pricing.minMarginPreservingQuote)
  );
  assert.equal(longLowCi.decision.reasons.some((r) => /Pass at most/i.test(r)), false);
});

test('exhaustive 108-scenario check guarantees verdict and discount invariants', () => {
  const codebases = ['greenfield', 'modern', 'legacy'];
  const pipelines = ['low', 'medium', 'high'];
  const stages = ['cold_start', 'ramping', 'steady_state'];
  const beyondFlags = [false, true];
  const aiCosts = [210, 583];
  let checked = 0;

  for (const codebaseType of codebases) {
    for (const pipelineMaturity of pipelines) {
      for (const rolloutStage of stages) {
        for (const beyondCodingEnabled of beyondFlags) {
          for (const aiCostPerDevMo of aiCosts) {
            const res = engine.calculateSowEstimate({
              baselineEffortPM: 48,
              teamSize: 8,
              monthlyLoadedRate: 12500,
              targetMarginPct: 25,
              riskContingencyPct: 10,
              codebaseType,
              pipelineMaturity,
              rolloutStage,
              codingSpeedup: 3.0,
              beyondCodingEnabled,
              aiCostPerDevMo,
              enablementSplitPct: 40
            });
            checked += 1;

            assert.ok(
              res.pricing.recommendedClientPrice >= res.pricing.minMarginPreservingQuote,
              'recommendedClientPrice breached margin floor'
            );
            if (res.decision.verdict !== 'GO') {
              assert.equal(res.pricing.safeClientDiscountPct, 0, 'non-GO verdict offered discount');
              assert.equal(
                res.decision.reasons.some((r) => /Pass at most/i.test(r)),
                false,
                'non-GO verdict included Pass at most rationale'
              );
            }
            if (res.pricing.safeClientDiscountPct > 0) {
              assert.equal(res.decision.verdict, 'GO', 'discount offered on non-GO verdict');
              assert.ok(
                res.pricing.recommendedClientPrice < res.pricing.baselineClientPrice,
                'positive discount did not reduce quote below baseline'
              );
            }
          }
        }
      }
    }
  }
  assert.equal(checked, 108);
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
  assert.match(sowMd, /Project Cost-Saving ROI/);
  assert.match(sowMd, /AI FinOps & Spend Cap Check/);
  assert.match(sowMd, /Minimum Margin-Preserving Quote/);
  assert.match(sowMd, /SOW Assumptions & Exclusions/);

  const diag = engine.evaluateProcessDiagnostic({ teamSize: 10 });
  const finops = engine.calculateTokenFinOps({ teamSize: 10 });
  const roadMd = engine.generateRoadmapMarkdown(diag, finops);
  assert.match(roadMd, /Monthly TPM Health Scorecard/);
  assert.match(roadMd, /Cost-Effective AI FinOps Policy/);
});

test('calculatePhaseWeightedFunnel matches ~3.9 hrs/wk baseline and enforces anti-double-counting', () => {
  const res = engine.calculatePhaseWeightedFunnel();
  assert.ok(res.stage1.weeklyHoursSavedPerSeat >= 3.7 && res.stage1.weeklyHoursSavedPerSeat <= 4.2);
  assert.ok(res.stage4.steadyStateNetValue > 0);
  assert.ok(
    Math.abs((res.stage4.claimedAvoidedHireHours + res.stage4.redeployedSoftHours) - res.stage2.riskAdjustedHours) < 0.3
  );
  assert.equal(res.ramp3Year.years.length, 3);
  assert.ok(res.ramp3Year.npv3Year > 0);
});

test('calculatePhaseWeightedFunnel lowers friction tax and raises net value as maturity improves', () => {
  const low = engine.calculatePhaseWeightedFunnel({ deliveryMaturity: 'low' });
  const mod = engine.calculatePhaseWeightedFunnel({ deliveryMaturity: 'moderate' });
  const high = engine.calculatePhaseWeightedFunnel({ deliveryMaturity: 'high' });

  assert.ok(low.stage3.frictionTaxCost > mod.stage3.frictionTaxCost);
  assert.ok(mod.stage3.frictionTaxCost > high.stage3.frictionTaxCost);
  assert.ok(low.stage4.steadyStateNetValue < mod.stage4.steadyStateNetValue);
  assert.ok(mod.stage4.steadyStateNetValue < high.stage4.steadyStateNetValue);
});

test('junior-heavy mix under low maturity triggers seniorOverloadAlert and higher review drag', () => {
  const juniorHeavy = engine.calculatePhaseWeightedFunnel({
    seniorCount: 3,
    midCount: 7,
    juniorCount: 15,
    deliveryMaturity: 'low'
  });
  const seniorHeavy = engine.calculatePhaseWeightedFunnel({
    seniorCount: 15,
    midCount: 7,
    juniorCount: 3,
    deliveryMaturity: 'low'
  });

  assert.equal(juniorHeavy.stage3.seniorOverloadAlert, true);
  assert.ok(juniorHeavy.stage3.seniorReviewCapacitySharePct > 35);
  assert.ok(juniorHeavy.stage3.seniorReviewOverloadHours > seniorHeavy.stage3.seniorReviewOverloadHours);
});

test('IT Services commercial mode exposes T&M revenue erosion vs Fixed-Price and Outcome Pod', () => {
  const svc = engine.calculatePhaseWeightedFunnel({
    commercialMode: 'it_services',
    seniorCount: 6,
    midCount: 11,
    juniorCount: 8,
    wauPct: 65,
    recapturePct: 55,
    deliveryMaturity: 'high',
    billableHourlyRate: 145
  });

  assert.ok(svc.itServices.tm.revenueErosion > 0);
  assert.ok(svc.itServices.tm.revenue < svc.itServices.fixedPrice.revenue);
  assert.ok(svc.itServices.fixedPrice.revenue < svc.itServices.outcomePod.revenue);
  assert.ok(svc.itServices.fixedPrice.grossMarginPct > svc.itServices.tm.grossMarginPct);
  assert.ok(svc.itServices.outcomePod.grossMarginPct > svc.itServices.tm.grossMarginPct);
});

test('Break-Even WAU % solver and 3-scenario sensitivity band behave accurately', () => {
  const res = engine.calculatePhaseWeightedFunnel({
    avoidedJuniorHires: 0,
    avoidedContractorAnnual: 0,
    toolConsolidationAnnual: 0,
    deliveryMaturity: 'moderate'
  });

  assert.ok(res.breakEvenWauPct !== null && res.breakEvenWauPct > 0 && res.breakEvenWauPct <= 100);
  const atBreakEven = engine.calculatePhaseWeightedFunnel(
    {
      avoidedJuniorHires: 0,
      avoidedContractorAnnual: 0,
      toolConsolidationAnnual: 0,
      deliveryMaturity: 'moderate',
      wauPct: res.breakEvenWauPct
    },
    { skipSensitivity: true }
  );
  assert.ok(Math.abs(atBreakEven.stage4.steadyStateNetValue) < 5000);

  assert.ok(res.sensitivity.conservative.steadyStateNetValue < res.sensitivity.base.steadyStateNetValue);
  assert.ok(res.sensitivity.base.steadyStateNetValue < res.sensitivity.highMaturity.steadyStateNetValue);
});

test('validateFunnelInputs rejects bad phase sum, zero headcount, empty strings, and negative costs', () => {
  const bad = engine.validateFunnelInputs({
    seniorCount: 0,
    midCount: 0,
    juniorCount: 0,
    seniorAnnualCost: 180000,
    midAnnualCost: 140000,
    juniorAnnualCost: 100000,
    annualHoursPerFte: 2000,
    wauPct: '',
    recapturePct: 50,
    riskHaircutPct: 10,
    seatCostPerUserMo: -10,
    tokenOveragePerActiveMo: 100,
    ciToolingPerUserMo: 20,
    trainingEnablementAnnual: 10000,
    governanceAnnual: 10000,
    avoidedJuniorHires: 0,
    avoidedContractorAnnual: 0,
    toolConsolidationAnnual: 0,
    discountRatePct: 10,
    codingSharePct: 50,
    testingSharePct: 20,
    reviewSharePct: 20,
    specsSharePct: 20,
    opsSharePct: 10
  });

  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => /Total team size/.test(e.message)));
  assert.ok(bad.errors.some((e) => e.field === 'wauPct'));
  assert.ok(bad.errors.some((e) => e.field === 'seatCostPerUserMo'));
  assert.ok(bad.errors.some((e) => /must sum to 100%/.test(e.message)));

  assert.throws(() => engine.calculatePhaseWeightedFunnel({ seniorCount: 0, midCount: 0, juniorCount: 0 }), /Invalid Funnel input/);
  assert.throws(() => engine.calculatePhaseWeightedFunnel({ wauPct: '' }), /Invalid Funnel input/);
});

test('generateFunnelMarkdown includes 4 stages, Break-Even WAU %, and Sensitivity table', () => {
  const res = engine.calculatePhaseWeightedFunnel();
  const md = engine.generateFunnelMarkdown(res);
  assert.match(md, /4-Stage Value Funnel/);
  assert.match(md, /Break-Even WAU %/);
  assert.match(md, /Dual-Bucket Value Split/);
  assert.match(md, /3-Scenario Sensitivity Band/);
});
