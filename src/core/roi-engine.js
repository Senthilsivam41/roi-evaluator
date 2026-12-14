(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AiRoiEngine = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var AI_SPEND_CAP_USD_PER_DEV_MO = 350;

  var SOW_DEFAULTS = {
    baselineEffortPM: 24,
    teamSize: 6,
    monthlyLoadedRate: 12500,
    targetMarginPct: 25,
    riskContingencyPct: 10,
    codingSpeedup: 3.0,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40
  };

  var CURRENCY_CONFIG = {
    USD: { symbol: '$', locale: 'en-US', fxPerUsd: 1 },
    INR: { symbol: '₹', locale: 'en-IN', fxPerUsd: 84 },
    EUR: { symbol: '€', locale: 'en-US', fxPerUsd: 0.92 },
    GBP: { symbol: '£', locale: 'en-GB', fxPerUsd: 0.79 }
  };

  var DEFAULT_PHASES = {
    spec: 0.15,
    coding: 0.35,
    review: 0.20,
    qa: 0.20,
    release: 0.10
  };

  var DEFAULT_SPEEDUPS = {
    spec: 1.0,
    coding: 3.0,
    review: 1.0,
    qa: 1.0,
    release: 1.0
  };

  var ROUTING_PROFILES = {
    all_frontier: { tier1Pct: 0, tier2Pct: 0, tier3Pct: 100, label: 'All Frontier (Uncapped)' },
    balanced_tiered: { tier1Pct: 60, tier2Pct: 30, tier3Pct: 10, label: 'Balanced Tiered (Recommended)' },
    cost_optimized: { tier1Pct: 75, tier2Pct: 20, tier3Pct: 5, label: 'Cost-Optimized' }
  };

  function parseStrictNumber(val) {
    if (val === undefined || val === null || typeof val === 'boolean') return NaN;
    if (typeof val === 'string' && val.trim() === '') return NaN;
    var n = Number(val);
    return Number.isFinite(n) ? n : NaN;
  }

  function validateSowInputs(rawParams) {
    var p = rawParams || {};
    var errors = [];

    var effort = parseStrictNumber(p.baselineEffortPM);
    if (!Number.isFinite(effort) || effort <= 0 || effort > 10000) {
      errors.push({ field: 'baselineEffortPM', message: 'Baseline Effort (Person-Months) must be between 0.1 and 10,000.' });
    }

    var team = parseStrictNumber(p.teamSize);
    if (!Number.isFinite(team) || !Number.isInteger(team) || team < 1 || team > 500) {
      errors.push({ field: 'teamSize', message: 'Team Size must be a whole number between 1 and 500.' });
    }

    var rate = parseStrictNumber(p.monthlyLoadedRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      errors.push({ field: 'monthlyLoadedRate', message: 'Monthly Loaded Cost per developer must be greater than 0.' });
    }

    var margin = parseStrictNumber(p.targetMarginPct);
    if (!Number.isFinite(margin) || margin < 0 || margin > 70) {
      errors.push({ field: 'targetMarginPct', message: 'Target Gross Margin (%) must be between 0 and 70.' });
    }

    var contingency = parseStrictNumber(p.riskContingencyPct);
    if (!Number.isFinite(contingency) || contingency < 0 || contingency > 40) {
      errors.push({ field: 'riskContingencyPct', message: 'Rework Contingency (%) must be between 0 and 40.' });
    }

    var speedup = parseStrictNumber(p.codingSpeedup);
    if (!Number.isFinite(speedup) || speedup < 1.0 || speedup > 6.0) {
      errors.push({ field: 'codingSpeedup', message: 'Raw AI Coding Speedup must be between 1.0x and 6.0x.' });
    }

    var aiCost = parseStrictNumber(p.aiCostPerDevMo);
    if (!Number.isFinite(aiCost) || aiCost < 0) {
      errors.push({ field: 'aiCostPerDevMo', message: 'AI Code Gen Spend / Dev / Mo must be 0 or greater.' });
    }

    var split = parseStrictNumber(p.enablementSplitPct);
    if (!Number.isFinite(split) || split < 0 || split > 70) {
      errors.push({ field: 'enablementSplitPct', message: 'Platform/QA Budget Split (%) must be between 0 and 70.' });
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  function toPositiveNumber(val, fallback) {
    var n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }

  function toNonNegativeNumber(val, fallback) {
    var n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function clamp(val, min, max) {
    var n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function roundTo(val, decimals) {
    var factor = Math.pow(10, decimals || 0);
    return Math.round(val * factor) / factor;
  }

  /**
   * Formats currency cleanly across USD, INR, EUR, and GBP.
   */
  function formatCurrency(amount, currency) {
    var code = CURRENCY_CONFIG[currency] ? currency : 'USD';
    var cfg = CURRENCY_CONFIG[code];
    var num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    var sign = num < 0 ? '-' : '';
    var absVal = Math.abs(num);
    var formatted = absVal.toLocaleString(cfg.locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
    return sign + cfg.symbol + formatted;
  }

  /**
   * Computes Amdahl's Law SDLC cycle time and throughput gains.
   * Defaults: coding=0.35 at 3x speedup, other phases=0.65 at 1x -> 0.7667 cycle time (+30.43%).
   */
  function calculateAmdahlDelivery(input) {
    var params = input || {};
    var rawPhases = Object.assign({}, DEFAULT_PHASES, params.phases || {});
    var rawSpeedups = Object.assign({}, DEFAULT_SPEEDUPS, params.speedups || {});
    var reviewBottleneckMultiplier = clamp(
      params.reviewBottleneckMultiplier !== undefined ? params.reviewBottleneckMultiplier : 1.0,
      0.5,
      3.0
    );
    var qaReworkDrag = clamp(
      params.qaReworkDrag !== undefined ? params.qaReworkDrag : 0.0,
      0.0,
      1.0
    );

    var keys = ['spec', 'coding', 'review', 'qa', 'release'];
    var weightSum = 0;
    for (var i = 0; i < keys.length; i++) {
      rawPhases[keys[i]] = toNonNegativeNumber(rawPhases[keys[i]], DEFAULT_PHASES[keys[i]]);
      weightSum += rawPhases[keys[i]];
    }
    if (weightSum <= 0) {
      rawPhases = Object.assign({}, DEFAULT_PHASES);
      weightSum = 1.0;
    }

    var normalizedPhases = {};
    var breakdown = {};
    var newCycleTime = 0;

    for (var j = 0; j < keys.length; j++) {
      var k = keys[j];
      var w = rawPhases[k] / weightSum;
      normalizedPhases[k] = w;
      var s = clamp(rawSpeedups[k], 0.25, 10.0);
      var postShare = w / s;
      if (k === 'review') {
        postShare = postShare * reviewBottleneckMultiplier;
      }
      if (k === 'qa') {
        postShare = postShare * (1 + qaReworkDrag);
      }
      breakdown[k] = {
        baselineShare: roundTo(w, 4),
        speedup: roundTo(s, 2),
        newShare: roundTo(postShare, 4)
      };
      newCycleTime += postShare;
    }

    newCycleTime = Math.max(0.05, newCycleTime);
    var throughputMultiplier = 1 / newCycleTime;
    var throughputGainPct = (throughputMultiplier - 1) * 100;
    var cycleTimeReductionPct = (1 - newCycleTime) * 100;

    return {
      normalizedPhases: normalizedPhases,
      breakdown: breakdown,
      newCycleTime: roundTo(newCycleTime, 4),
      throughputMultiplier: roundTo(throughputMultiplier, 4),
      throughputGainPct: roundTo(throughputGainPct, 2),
      cycleTimeReductionPct: roundTo(cycleTimeReductionPct, 2)
    };
  }

  /**
   * Reproduces and generalizes the brief's 10-developer annual ROI benchmark.
   */
  function calculateBenchmarkComparison(input) {
    var params = input || {};
    var teamSize = Math.max(1, Math.round(toPositiveNumber(params.teamSize, 10)));
    var annualLoadedCostPerDev = toPositiveNumber(params.annualLoadedCostPerDev, 150000);
    var baselineProjectsPerYear = toPositiveNumber(params.baselineProjectsPerYear, teamSize);

    var payroll = teamSize * annualLoadedCostPerDev;
    var valuePerProject = payroll / baselineProjectsPerYear;
    var scale = teamSize / 10;

    var disciplinedProjects = roundTo(baselineProjectsPerYear * 1.30, 1);
    var disciplinedValue = roundTo((disciplinedProjects - baselineProjectsPerYear) * valuePerProject, 0);
    var disciplinedAiSpend = roundTo(70000 * scale, 0);
    var disciplinedQaSpend = roundTo(30000 * scale, 0);
    var disciplinedInvestment = disciplinedAiSpend + disciplinedQaSpend;
    var disciplinedRework = roundTo(50000 * scale, 0);
    var disciplinedNetValue = (disciplinedValue - disciplinedRework) - disciplinedInvestment;
    var disciplinedRoiPct = disciplinedInvestment > 0
      ? roundTo((disciplinedNetValue / disciplinedInvestment) * 100, 1)
      : 0;
    // Direct spend + enablement cost per shipped project (brief: ~$123,000 / -18%)
    var disciplinedUnitCost = roundTo((payroll + disciplinedInvestment) / disciplinedProjects, 0);
    var disciplinedUnitCostAllIn = roundTo((payroll + disciplinedInvestment + disciplinedRework) / disciplinedProjects, 0);

    var uncontrolledProjects = roundTo(baselineProjectsPerYear * 1.15, 1);
    var uncontrolledValue = roundTo((uncontrolledProjects - baselineProjectsPerYear) * valuePerProject, 0);
    var uncontrolledAiSpend = roundTo(150000 * scale, 0);
    var uncontrolledQaSpend = 0;
    var uncontrolledInvestment = uncontrolledAiSpend + uncontrolledQaSpend;
    var uncontrolledRework = roundTo(200000 * scale, 0);
    var uncontrolledNetValue = (uncontrolledValue - uncontrolledRework) - uncontrolledInvestment;
    var uncontrolledRoiPct = uncontrolledInvestment > 0
      ? roundTo((uncontrolledNetValue / uncontrolledInvestment) * 100, 1)
      : 0;
    var uncontrolledUnitCost = roundTo((payroll + uncontrolledInvestment + uncontrolledRework) / uncontrolledProjects, 0);
    var baselineUnitCost = roundTo(valuePerProject, 0);

    return {
      teamSize: teamSize,
      payroll: payroll,
      baselineProjectsPerYear: baselineProjectsPerYear,
      baselineUnitCost: baselineUnitCost,
      disciplined: {
        projects: disciplinedProjects,
        realizedValue: disciplinedValue,
        directAiSpend: disciplinedAiSpend,
        qaInvestment: disciplinedQaSpend,
        totalInvestment: disciplinedInvestment,
        reworkCost: disciplinedRework,
        netFinancialValue: disciplinedNetValue,
        netRoiPct: disciplinedRoiPct,
        unitCostDirect: disciplinedUnitCost,
        unitCostAllIn: disciplinedUnitCostAllIn,
        unitCostChangePct: roundTo(((disciplinedUnitCost - baselineUnitCost) / baselineUnitCost) * 100, 1)
      },
      uncontrolled: {
        projects: uncontrolledProjects,
        realizedValue: uncontrolledValue,
        directAiSpend: uncontrolledAiSpend,
        qaInvestment: uncontrolledQaSpend,
        totalInvestment: uncontrolledInvestment,
        reworkCost: uncontrolledRework,
        netFinancialValue: uncontrolledNetValue,
        netRoiPct: uncontrolledRoiPct,
        unitCostAllIn: uncontrolledUnitCost,
        unitCostChangePct: roundTo(((uncontrolledUnitCost - baselineUnitCost) / baselineUnitCost) * 100, 1)
      }
    };
  }

  /**
   * Computes Horizon 1 Short-Term SOW Estimate with J-Curve, codebase & pipeline adjustments.
   */
  function calculateSowEstimate(input) {
    var params = input || {};
    var mergedForValidation = {};
    var defaultKeys = Object.keys(SOW_DEFAULTS);
    for (var dk = 0; dk < defaultKeys.length; dk++) {
      var dKey = defaultKeys[dk];
      mergedForValidation[dKey] = params[dKey] === undefined ? SOW_DEFAULTS[dKey] : params[dKey];
    }
    var validation = validateSowInputs(mergedForValidation);
    if (!validation.valid) {
      var valErr = new Error('Invalid SOW input parameters: ' + validation.errors.map(function (e) { return e.message; }).join('; '));
      valErr.validationErrors = validation.errors;
      throw valErr;
    }

    var sowName = (params.sowName && String(params.sowName).trim()) || 'Untitled SOW Engagement';
    var currency = CURRENCY_CONFIG[params.currency] ? params.currency : 'USD';
    var baselineEffortPM = parseStrictNumber(mergedForValidation.baselineEffortPM);
    var teamSize = parseStrictNumber(mergedForValidation.teamSize);
    var monthlyLoadedRate = parseStrictNumber(mergedForValidation.monthlyLoadedRate);
    var targetMarginPct = parseStrictNumber(mergedForValidation.targetMarginPct);

    var codebaseType = params.codebaseType || 'modern';
    var pipelineMaturity = params.pipelineMaturity || 'medium';
    var rolloutStage = params.rolloutStage || 'ramping';

    var rawCodingSpeedup = parseStrictNumber(mergedForValidation.codingSpeedup);
    var beyondCodingEnabled = Boolean(params.beyondCodingEnabled);
    var aiCostPerDevMo = parseStrictNumber(mergedForValidation.aiCostPerDevMo);
    var enablementSplitPct = parseStrictNumber(mergedForValidation.enablementSplitPct);
    var riskContingencyPct = parseStrictNumber(mergedForValidation.riskContingencyPct);

    var codebaseFactorMap = { greenfield: 1.0, modern: 0.90, legacy: 0.72 };
    var pipelineFactorMap = { high: 1.0, medium: 0.85, low: 0.65 };
    var jCurveFactorMap = { cold_start: 0.65, ramping: 0.88, steady_state: 1.0 };

    var codebaseFactor = codebaseFactorMap[codebaseType] || 0.90;
    var pipelineFactor = pipelineFactorMap[pipelineMaturity] || 0.85;
    var jCurveFactor = jCurveFactorMap[rolloutStage] || 0.88;

    // Effective coding speedup is damped by codebase legacy drag and CI pipeline friction
    var effectiveCodingSpeedup = 1 + (rawCodingSpeedup - 1) * codebaseFactor * pipelineFactor;
    if (rolloutStage === 'cold_start') {
      effectiveCodingSpeedup = 1 + (effectiveCodingSpeedup - 1) * 0.55;
    } else if (rolloutStage === 'ramping') {
      effectiveCodingSpeedup = 1 + (effectiveCodingSpeedup - 1) * 0.80;
    }

    var speedups = {
      spec: beyondCodingEnabled ? 1.35 : 1.0,
      coding: effectiveCodingSpeedup,
      review: beyondCodingEnabled ? (pipelineMaturity === 'low' ? 1.05 : 1.25) : 1.0,
      qa: beyondCodingEnabled ? (pipelineMaturity === 'low' ? 1.10 : 1.35) : 1.0,
      release: beyondCodingEnabled ? 1.15 : 1.0
    };

    var disciplinedAmdahl = calculateAmdahlDelivery({
      phases: DEFAULT_PHASES,
      speedups: speedups,
      reviewBottleneckMultiplier: rolloutStage === 'cold_start' ? 1.15 : 1.0,
      qaReworkDrag: rolloutStage === 'cold_start' ? 0.08 : 0.02
    });

    // Baseline SOW metrics
    var baselineDurationMonths = roundTo(baselineEffortPM / teamSize, 2);
    var baselineLaborCost = roundTo(baselineEffortPM * monthlyLoadedRate, 0);
    var marginDivisor = Math.max(0.15, 1 - targetMarginPct / 100);
    var baselinePrice = roundTo(baselineLaborCost / marginDivisor, 0);

    // Disciplined AI SOW metrics
    var disciplinedCycleRatio = Math.max(0.55, disciplinedAmdahl.newCycleTime / jCurveFactor > 1.05 && rolloutStage === 'cold_start'
      ? 1.04
      : disciplinedAmdahl.newCycleTime);
    if (rolloutStage === 'cold_start' && baselineDurationMonths <= 3.5) {
      // Months 1-3 J-Curve dip: learning + PR ramp keeps cycle near baseline or slightly slower
      disciplinedCycleRatio = Math.max(0.98, disciplinedAmdahl.newCycleTime * 1.15);
    }

    var disciplinedEffortPM = roundTo(baselineEffortPM * disciplinedCycleRatio, 2);
    var disciplinedDurationMonths = roundTo(disciplinedEffortPM / teamSize, 2);
    var disciplinedLaborCost = roundTo(disciplinedEffortPM * monthlyLoadedRate, 0);

    // 60/40 budget split: aiCostPerDevMo covers code gen (60%) + platform/QA/gateway (40%)
    var codeGenSharePct = 100 - enablementSplitPct;
    var totalProgramPerDevMo = enablementSplitPct > 0 && aiCostPerDevMo > 0
      ? aiCostPerDevMo / (codeGenSharePct / 100)
      : aiCostPerDevMo;
    var codeGenPerDevMo = roundTo(aiCostPerDevMo, 2);
    var roundedTotalProgramPerDevMo = roundTo(totalProgramPerDevMo, 2);
    var platformQaPerDevMo = roundTo(Math.max(0, totalProgramPerDevMo - aiCostPerDevMo), 2);
    var capPerDevMo = roundTo(AI_SPEND_CAP_USD_PER_DEV_MO * CURRENCY_CONFIG[currency].fxPerUsd, 0);
    var exceedsCap = roundedTotalProgramPerDevMo > capPerDevMo;
    var overagePct = capPerDevMo > 0 && exceedsCap
      ? roundTo(((roundedTotalProgramPerDevMo - capPerDevMo) / capPerDevMo) * 100, 1)
      : 0;
    var allocationLabel = roundTo(codeGenSharePct, 0) + '/' + roundTo(enablementSplitPct, 0);
    var isStandard6040Split = enablementSplitPct === 40;
    var finops = {
      capPerDevMo: capPerDevMo,
      codeGenPerDevMo: codeGenPerDevMo,
      platformQaPerDevMo: platformQaPerDevMo,
      totalProgramPerDevMo: roundedTotalProgramPerDevMo,
      exceedsCap: exceedsCap,
      overagePct: overagePct,
      allocationLabel: allocationLabel,
      isStandard6040Split: isStandard6040Split
    };

    var disciplinedAiToolCost = roundTo(aiCostPerDevMo * teamSize * disciplinedDurationMonths, 0);
    var disciplinedEnablementCost = roundTo(Math.max(0, totalProgramPerDevMo - aiCostPerDevMo) * teamSize * disciplinedDurationMonths, 0);
    var disciplinedReworkReserve = roundTo(disciplinedLaborCost * (riskContingencyPct / 100) * (pipelineMaturity === 'low' ? 1.1 : 0.65), 0);
    var disciplinedTotalCost = disciplinedLaborCost + disciplinedAiToolCost + disciplinedEnablementCost + disciplinedReworkReserve;

    var disciplinedNetSavings = baselineLaborCost - disciplinedTotalCost;
    var disciplinedSavingsPct = baselineLaborCost > 0
      ? roundTo((disciplinedNetSavings / baselineLaborCost) * 100, 1)
      : 0;
    var disciplinedInvestment = disciplinedAiToolCost + disciplinedEnablementCost;
    var disciplinedRoiPct = disciplinedInvestment > 0
      ? roundTo(((baselineLaborCost - disciplinedLaborCost - disciplinedReworkReserve - disciplinedInvestment) / disciplinedInvestment) * 100, 1)
      : 0;

    // Uncontrolled Brute-Force AI scenario (91% PR wait spike, uncapped tokens, high escaped defect rework)
    var uncontrolledAmdahl = calculateAmdahlDelivery({
      phases: DEFAULT_PHASES,
      speedups: { spec: 1.0, coding: rawCodingSpeedup * codebaseFactor, review: 1.0, qa: 1.0, release: 1.0 },
      reviewBottleneckMultiplier: 1.91,
      qaReworkDrag: 0.35
    });
    var uncontrolledEffortPM = roundTo(baselineEffortPM * Math.max(0.88, uncontrolledAmdahl.newCycleTime), 2);
    var uncontrolledDurationMonths = roundTo(uncontrolledEffortPM / teamSize, 2);
    var uncontrolledLaborCost = roundTo(uncontrolledEffortPM * monthlyLoadedRate, 0);
    var uncontrolledAiCost = roundTo(Math.max(aiCostPerDevMo * 2.5, 900) * teamSize * uncontrolledDurationMonths, 0);
    var uncontrolledReworkCost = roundTo(baselineLaborCost * 0.16, 0);
    var uncontrolledTotalCost = uncontrolledLaborCost + uncontrolledAiCost + uncontrolledReworkCost;
    var uncontrolledNetSavings = baselineLaborCost - uncontrolledTotalCost;
    var uncontrolledRoiPct = uncontrolledAiCost > 0
      ? roundTo(((baselineLaborCost - uncontrolledLaborCost - uncontrolledReworkCost - uncontrolledAiCost) / uncontrolledAiCost) * 100, 1)
      : 0;

    // Margin protection: never pass > 40-50% of conservative realized savings to client; 0% during cold start
    var maxPassThroughRatio = pipelineMaturity === 'high' ? 0.50 : 0.40;
    var safeClientDiscountPct = 0;
    if (disciplinedSavingsPct > 4 && rolloutStage !== 'cold_start') {
      safeClientDiscountPct = roundTo(Math.min(12, disciplinedSavingsPct * maxPassThroughRatio), 1);
    }
    var minMarginPreservingQuote = roundTo(disciplinedTotalCost / marginDivisor, 0);
    var discountedBaselineQuote = roundTo(baselinePrice * (1 - safeClientDiscountPct / 100), 0);
    var marginAtBaselinePricePct = baselinePrice > 0
      ? roundTo(((baselinePrice - disciplinedTotalCost) / baselinePrice) * 100, 1)
      : 0;
    var requiresCommercialExceptionAtBaseline = baselinePrice < minMarginPreservingQuote;
    var recommendedClientPrice = Math.max(discountedBaselineQuote, minMarginPreservingQuote);
    var projectedGrossMarginPct = recommendedClientPrice > 0
      ? roundTo(((recommendedClientPrice - disciplinedTotalCost) / recommendedClientPrice) * 100, 1)
      : 0;

    // TPM Decision Verdict
    var verdict = 'GO';
    var headline = 'Commit AI efficiency with platform guardrails';
    var reasons = [];

    if (requiresCommercialExceptionAtBaseline) {
      verdict = 'CAUTION_NO_DISCOUNT';
      headline = 'Delivery cost exceeds baseline — quote >= ' + formatCurrency(minMarginPreservingQuote, currency) + ' to hold ' + targetMarginPct + '% margin';
      reasons.push('Holding baseline price (' + formatCurrency(baselinePrice, currency) + ') yields only ' + marginAtBaselinePricePct + '% margin (below ' + targetMarginPct + '% target) and requires an explicit commercial exception.');
    } else if (rolloutStage === 'cold_start' || (baselineDurationMonths <= 3 && pipelineMaturity === 'low')) {
      verdict = 'CAUTION_NO_DISCOUNT';
      headline = 'Price at 1.0x baseline — J-Curve absorbs early gains';
      reasons.push('Months 1–3 learning curve and PR ramp typically produce flat or negative net velocity.');
    } else if (pipelineMaturity === 'low' || disciplinedSavingsPct <= 4) {
      verdict = 'GO_WITH_GUARDRAILS';
      headline = 'Internal margin upside only — fund CI/QA before client discounts';
      reasons.push('Low CI/pipeline maturity traps coding speed inside PR review and QA rework queues.');
    } else {
      reasons.push('Pipeline maturity and rollout stage support ' + roundTo(disciplinedAmdahl.throughputGainPct, 1) + '% theoretical SDLC throughput lift.');
    }

    if (finops.exceedsCap) {
      if (verdict === 'GO') {
        verdict = 'GO_WITH_GUARDRAILS';
        headline = 'AI spend exceeds FinOps cap — apply tiered routing or approve exception';
      }
      reasons.push('Total AI spend (' + formatCurrency(finops.totalProgramPerDevMo, currency) + '/dev/mo = ' + formatCurrency(finops.codeGenPerDevMo, currency) + ' code gen + ' + formatCurrency(finops.platformQaPerDevMo, currency) + ' platform/QA) exceeds ' + formatCurrency(finops.capPerDevMo, currency) + '/dev/mo cap by ' + finops.overagePct + '%.');
    }

    if (!finops.isStandard6040Split) {
      reasons.push('Budget allocation (' + finops.allocationLabel + ') differs from the standard 60/40 code-gen vs. platform/QA split.');
    }

    if (codebaseType === 'legacy') {
      reasons.push('Legacy codebase constraint caps effective AI coding lift; prioritize automated regression tests and repo context files.');
    }
    if (!beyondCodingEnabled) {
      reasons.push('Enable beyond-coding AI (PRDs, test generation, PR pre-review) to compress the 65% non-coding SDLC phases.');
    }
    if (safeClientDiscountPct > 0 && !requiresCommercialExceptionAtBaseline) {
      reasons.push('Pass at most ' + safeClientDiscountPct + '% discount to client (<= ' + (maxPassThroughRatio * 100) + '% of conservative net savings) to protect ' + projectedGrossMarginPct + '% gross margin.');
    } else if (!requiresCommercialExceptionAtBaseline) {
      reasons.push('Offer 0% upfront SOW fee discount; reinvest any realized internal capacity into defect prevention.');
    }

    var sowAssumptions = [
      'AI-assisted delivery requires client approval of automated PR pre-review, CI gates, and repo context files (' + (codebaseType === 'legacy' ? 'legacy regression baseline required before sprint 1' : 'standard golden path') + ').',
      'All PRs are capped at <= 350–400 changed lines with mandatory changed-line test coverage and human CODEOWNERS approval.',
      'Productivity gains apply to eligible implementation/test tasks only; discovery, architecture sign-off, UAT, and security reviews remain time-boxed.',
      'AI token usage is governed by tiered model routing with 75% soft / 100% hard monthly spend caps; uncapped autonomous agent loops are excluded.',
      'Fixed-fee estimates include a ' + riskContingencyPct + '% quality/rework reserve and assume ' + rolloutStage.replace('_', ' ') + ' team readiness.'
    ];

    return {
      sowName: sowName,
      currency: currency,
      inputs: {
        baselineEffortPM: baselineEffortPM,
        teamSize: teamSize,
        monthlyLoadedRate: monthlyLoadedRate,
        targetMarginPct: targetMarginPct,
        codebaseType: codebaseType,
        pipelineMaturity: pipelineMaturity,
        rolloutStage: rolloutStage,
        rawCodingSpeedup: rawCodingSpeedup,
        effectiveCodingSpeedup: roundTo(effectiveCodingSpeedup, 2),
        beyondCodingEnabled: beyondCodingEnabled,
        aiCostPerDevMo: aiCostPerDevMo,
        enablementSplitPct: enablementSplitPct,
        riskContingencyPct: riskContingencyPct
      },
      amdahl: disciplinedAmdahl,
      baseline: {
        effortPM: baselineEffortPM,
        durationMonths: baselineDurationMonths,
        laborCost: baselineLaborCost,
        clientPrice: baselinePrice,
        grossMarginPct: targetMarginPct
      },
      disciplined: {
        effortPM: disciplinedEffortPM,
        durationMonths: disciplinedDurationMonths,
        laborCost: disciplinedLaborCost,
        aiToolCost: disciplinedAiToolCost,
        enablementCost: disciplinedEnablementCost,
        reworkReserve: disciplinedReworkReserve,
        totalCost: disciplinedTotalCost,
        netSavings: disciplinedNetSavings,
        savingsPct: disciplinedSavingsPct,
        roiPct: disciplinedRoiPct
      },
      uncontrolled: {
        effortPM: uncontrolledEffortPM,
        durationMonths: uncontrolledDurationMonths,
        laborCost: uncontrolledLaborCost,
        aiCost: uncontrolledAiCost,
        reworkCost: uncontrolledReworkCost,
        totalCost: uncontrolledTotalCost,
        netSavings: uncontrolledNetSavings,
        roiPct: uncontrolledRoiPct
      },
      pricing: {
        safeClientDiscountPct: safeClientDiscountPct,
        baselineClientPrice: baselinePrice,
        minMarginPreservingQuote: minMarginPreservingQuote,
        recommendedClientPrice: recommendedClientPrice,
        projectedGrossMarginPct: projectedGrossMarginPct,
        marginAtBaselinePricePct: marginAtBaselinePricePct,
        requiresCommercialExceptionAtBaseline: requiresCommercialExceptionAtBaseline
      },
      finops: finops,
      decision: {
        verdict: verdict,
        headline: headline,
        reasons: reasons,
        sowAssumptions: sowAssumptions
      }
    };
  }

  /**
   * Computes Horizon 2 Cost-Effective AI FinOps, Model Routing & 60/40 Budget Split.
   */
  function calculateTokenFinOps(input) {
    var params = input || {};
    var teamSize = Math.max(1, Math.round(toPositiveNumber(params.teamSize, 10)));
    var workdaysPerMonth = clamp(params.workdaysPerMonth !== undefined ? params.workdaysPerMonth : 21, 10, 26);
    var loadedSalaryAnnual = toPositiveNumber(params.loadedSalaryAnnual, 150000);
    var routingProfile = params.routingProfile || 'balanced_tiered';
    var baseSeatCostPerDevMo = toNonNegativeNumber(params.baseSeatCostPerDevMo, 20);
    var contextHygieneEnabled = params.contextHygieneEnabled !== undefined ? Boolean(params.contextHygieneEnabled) : true;

    var tier1Daily = toNonNegativeNumber(params.tier1Daily, 4);
    var tier2Daily = toNonNegativeNumber(params.tier2Daily, 14);
    var tier3Daily = toNonNegativeNumber(params.tier3Daily, 60);

    var profile = ROUTING_PROFILES[routingProfile];
    var rawT1 = profile ? profile.tier1Pct : toNonNegativeNumber(params.tier1Pct, 60);
    var rawT2 = profile ? profile.tier2Pct : toNonNegativeNumber(params.tier2Pct, 30);
    var rawT3 = profile ? profile.tier3Pct : toNonNegativeNumber(params.tier3Pct, 10);
    var pctSum = rawT1 + rawT2 + rawT3;
    if (pctSum <= 0) {
      rawT1 = 60; rawT2 = 30; rawT3 = 10; pctSum = 100;
    }

    var tier1Pct = roundTo((rawT1 / pctSum) * 100, 1);
    var tier2Pct = roundTo((rawT2 / pctSum) * 100, 1);
    var tier3Pct = roundTo(100 - tier1Pct - tier2Pct, 1);

    var blendedDailyTokenCost =
      (tier1Pct / 100) * tier1Daily +
      (tier2Pct / 100) * tier2Daily +
      (tier3Pct / 100) * tier3Daily;

    // Shared AGENTS.md + approved MCP registry cuts wasted retries/context bloat by ~25%
    var hygieneMultiplier = contextHygieneEnabled ? 0.75 : 1.0;
    var monthlyTokenSpendPerDev = roundTo(blendedDailyTokenCost * workdaysPerMonth * hygieneMultiplier, 2);
    var monthlyCostPerDev = roundTo(baseSeatCostPerDevMo + monthlyTokenSpendPerDev, 2);
    var monthlyTeamCost = roundTo(monthlyCostPerDev * teamSize, 0);
    var annualTeamCost = roundTo(monthlyTeamCost * 12, 0);

    var uncappedFrontierPerDevMo = roundTo(baseSeatCostPerDevMo + (tier3Daily * workdaysPerMonth), 2);
    var uncappedAnnualTeamCost = roundTo(uncappedFrontierPerDevMo * teamSize * 12, 0);
    var monthlySavingsPerDev = roundTo(Math.max(0, uncappedFrontierPerDevMo - monthlyCostPerDev), 2);
    var annualTeamSavings = roundTo(Math.max(0, uncappedAnnualTeamCost - annualTeamCost), 0);
    var savingsPct = uncappedFrontierPerDevMo > 0
      ? roundTo((monthlySavingsPerDev / uncappedFrontierPerDevMo) * 100, 1)
      : 0;

    // 75% soft alert, 100% hard cap (with 15% burst buffer on planned code gen if <= $350, else exact)
    var hardCapPerDev = Math.max(50, Math.round(monthlyCostPerDev));
    var softAlertCapPerDev = Math.round(hardCapPerDev * 0.75);

    // 60/40 AI Budget Split (60% code generation, 40% platform/QA/gateway)
    var totalProgramAnnual = roundTo(annualTeamCost / 0.60, 0);
    var platformSafetyAnnual = roundTo(totalProgramAnnual * 0.40, 0);
    var avoidedHiringValueAnnual = roundTo(teamSize * 0.30 * loadedSalaryAnnual, 0);
    var programPctOfAvoidedHiring = avoidedHiringValueAnnual > 0
      ? roundTo((totalProgramAnnual / avoidedHiringValueAnnual) * 100, 1)
      : 0;

    return {
      teamSize: teamSize,
      routingProfile: routingProfile,
      tierMix: { tier1Pct: tier1Pct, tier2Pct: tier2Pct, tier3Pct: tier3Pct },
      contextHygieneEnabled: contextHygieneEnabled,
      monthlyTokenSpendPerDev: monthlyTokenSpendPerDev,
      monthlyCostPerDev: monthlyCostPerDev,
      monthlyTeamCost: monthlyTeamCost,
      annualTeamCost: annualTeamCost,
      uncappedFrontierPerDevMo: uncappedFrontierPerDevMo,
      uncappedAnnualTeamCost: uncappedAnnualTeamCost,
      monthlySavingsPerDev: monthlySavingsPerDev,
      annualTeamSavings: annualTeamSavings,
      savingsPct: savingsPct,
      softAlertCapPerDev: softAlertCapPerDev,
      hardCapPerDev: hardCapPerDev,
      withinTarget350: monthlyCostPerDev <= 350,
      budget6040: {
        codeGenerationAnnual: annualTeamCost,
        platformSafetyAnnual: platformSafetyAnnual,
        totalProgramAnnual: totalProgramAnnual,
        avoidedHiringValueAnnual: avoidedHiringValueAnnual,
        programPctOfAvoidedHiring: programPctOfAvoidedHiring,
        within35PctRule: programPctOfAvoidedHiring <= 35
      }
    };
  }

  /**
   * Evaluates 6-pillar platform readiness, monthly RAG scorecard, and prioritized 6-month roadmap.
   */
  function evaluateProcessDiagnostic(input) {
    var params = input || {};
    var teamSize = Math.max(1, Math.round(toPositiveNumber(params.teamSize, 10)));
    var rawPillars = params.pillars || {};

    var pillarDefs = [
      {
        key: 'verificationGates',
        name: 'Automated Verification & CI Gates',
        tier: 1,
        timeline: 'Month 1 (Weeks 1–4)',
        costProfile: 'Almost Free (existing CI)',
        roiLever: 'Unlocks +30% projects by filtering routine AI mistakes before human PR review.'
      },
      {
        key: 'prControls',
        name: 'PR Size Caps & Ephemeral Previews',
        tier: 1,
        timeline: 'Month 1 (Weeks 1–4)',
        costProfile: 'Free (branch/PR rules)',
        roiLever: 'Prevents senior engineer review burnout and keeps changes small and revertible.'
      },
      {
        key: 'goldenPaths',
        name: 'Golden Paths & Context (AGENTS.md / MCP)',
        tier: 1,
        timeline: 'Month 1–2 (Weeks 2–6)',
        costProfile: 'Low (template work)',
        roiLever: 'Cuts rework by embedding ADRs and architecture conventions on first pass.'
      },
      {
        key: 'aiGateway',
        name: 'Centralized AI Gateway & Spend Caps',
        tier: 2,
        timeline: 'Months 2–3 (Weeks 5–10)',
        costProfile: 'Low (pays for itself Month 1)',
        roiLever: 'Cuts AI token bills 30–50% via tiered routing and 75%/100% spend circuit breakers.'
      },
      {
        key: 'blastRadius',
        name: 'Scoped Agent Identities & Auto-Rollback',
        tier: 2,
        timeline: 'Months 2–3 (Weeks 6–12)',
        costProfile: 'Low–Medium',
        roiLever: 'Protects ROI from wipeout via least privilege, feature flags, and instant rollback.'
      },
      {
        key: 'telemetry',
        name: 'AI Provenance & Delivery Telemetry',
        tier: 3,
        timeline: 'Months 4–6 (Weeks 13–24)',
        costProfile: 'Low (funded by proven gains)',
        roiLever: 'Proves ROI to leadership by linking token spend to Lead Time, CFR, and churn.'
      }
    ];

    var totalPoints = 0;
    var maxPoints = pillarDefs.length * 3;
    var pillarScores = {};
    var gaps = [];

    for (var i = 0; i < pillarDefs.length; i++) {
      var def = pillarDefs[i];
      var score = clamp(rawPillars[def.key] !== undefined ? rawPillars[def.key] : 1, 0, 3);
      pillarScores[def.key] = score;
      totalPoints += score;
      if (score < 3) {
        gaps.push({
          key: def.key,
          name: def.name,
          currentLevel: score,
          tier: def.tier,
          timeline: def.timeline,
          costProfile: def.costProfile,
          roiLever: def.roiLever
        });
      }
    }

    var readinessScore = Math.round((totalPoints / maxPoints) * 100);
    var readinessTier = readinessScore >= 75 ? 'Scale Ready' : (readinessScore >= 45 ? 'Pilot Ready (Gaps Present)' : 'Foundation Needed');

    var deliveryStrategy;
    if (teamSize < 15) {
      deliveryStrategy = {
        mode: 'Buy / Configure Off-the-Shelf',
        guidance: 'Team < 15 devs: configure existing GitHub/GitLab branch rules, PR caps, AGENTS.md, and an off-the-shelf AI gateway. Do not build custom platform infra.'
      };
    } else if (teamSize <= 50) {
      deliveryStrategy = {
        mode: 'Hybrid (Configure Core + Light Internal Glue)',
        guidance: 'Team 15–50 devs: adopt managed gateway/review tools and assign 0.5–1 platform engineer to standardize Golden Paths and telemetry.'
      };
    } else {
      deliveryStrategy = {
        mode: 'Dedicated Platform Engineering',
        guidance: 'Team > 50 devs: dedicate platform engineers to internal AI Gateway, approved MCP registry, ephemeral previews, and Policy-as-Code—guardrails scale across every dev.'
      };
    }

    var kpis = params.kpis || {};
    var shippedLiftPct = Number.isFinite(Number(kpis.shippedLiftPct)) ? Number(kpis.shippedLiftPct) : 10;
    var prWaitHours = toNonNegativeNumber(kpis.prWaitHours, 32);
    var changeFailureRatePct = toNonNegativeNumber(kpis.changeFailureRatePct, 4.5);
    var defectReworkPct = toNonNegativeNumber(kpis.defectReworkPct, 14);
    var monthlyAiSpendPerDev = toNonNegativeNumber(kpis.monthlyAiSpendPerDev, 420);

    var scorecard = [
      {
        metric: 'Shipped Projects Lift',
        actual: '+' + roundTo(shippedLiftPct, 1) + '%',
        target: '+30% vs. baseline',
        status: shippedLiftPct >= 25 ? 'GREEN' : (shippedLiftPct >= 15 ? 'AMBER' : 'RED'),
        action: shippedLiftPct >= 25 ? 'Capacity gains translating to shipped delivery.' : 'Expand AI to PRDs/test generation and lock sprint scope.'
      },
      {
        metric: 'PR Review Wait Time',
        actual: roundTo(prWaitHours, 1) + ' hrs',
        target: '< 24 hrs (flat or lower)',
        status: prWaitHours <= 24 ? 'GREEN' : (prWaitHours <= 36 ? 'AMBER' : 'RED'),
        action: prWaitHours <= 24 ? 'Review throughput healthy.' : 'Enforce <350 LOC PR cap + advisory AI pre-review before human assignment.'
      },
      {
        metric: 'Change Failure Rate',
        actual: roundTo(changeFailureRatePct, 1) + '%',
        target: '< 3%',
        status: changeFailureRatePct <= 3 ? 'GREEN' : (changeFailureRatePct <= 6 ? 'AMBER' : 'RED'),
        action: changeFailureRatePct <= 3 ? 'Release stability within target.' : 'Enable feature flags, canary auto-rollback, and changed-line test coverage.'
      },
      {
        metric: 'Defect Rework Time',
        actual: roundTo(defectReworkPct, 1) + '%',
        target: '< 10% of eng time',
        status: defectReworkPct <= 10 ? 'GREEN' : (defectReworkPct <= 15 ? 'AMBER' : 'RED'),
        action: defectReworkPct <= 10 ? 'Rework contained.' : 'Harden deterministic SAST/test gates and standardize AGENTS.md context.'
      },
      {
        metric: 'Monthly AI Cost / Dev',
        actual: '$' + roundTo(monthlyAiSpendPerDev, 0),
        target: '<= $350/dev/mo',
        status: monthlyAiSpendPerDev <= 350 ? 'GREEN' : (monthlyAiSpendPerDev <= 500 ? 'AMBER' : 'RED'),
        action: monthlyAiSpendPerDev <= 350 ? 'Token spend within FinOps cap.' : 'Enforce tiered model routing + 75% soft / 100% hard spend caps.'
      }
    ];

    // Primary bottleneck identification
    var primaryBottleneck = 'Balanced — focus on scaling proven pilot practices';
    if (prWaitHours > 24 && (pillarScores.verificationGates < 2 || pillarScores.prControls < 2)) {
      primaryBottleneck = 'PR Review Traffic Jam: High PR wait time (' + roundTo(prWaitHours, 1) + 'h) with weak CI/PR size guardrails.';
    } else if (monthlyAiSpendPerDev > 350 && pillarScores.aiGateway < 2) {
      primaryBottleneck = 'Runaway Token Spend: $' + roundTo(monthlyAiSpendPerDev, 0) + '/dev/mo without tiered AI Gateway routing or caps.';
    } else if (changeFailureRatePct > 3 || defectReworkPct > 10) {
      primaryBottleneck = 'Escaped Defect & Rework Tax: ' + roundTo(defectReworkPct, 1) + '% rework / ' + roundTo(changeFailureRatePct, 1) + '% CFR eroding ROI.';
    } else if (shippedLiftPct < 20) {
      primaryBottleneck = 'Non-Coding SDLC Drag: Coding speed alone is hitting Amdahl ceiling—apply AI to specs, QA, and backlog intake.';
    }

    var roadmapTiers = [
      {
        tier: 1,
        title: 'Tier 1: Foundation (Month 1 — Almost Free)',
        items: gaps.filter(function (g) { return g.tier === 1; })
      },
      {
        tier: 2,
        title: 'Tier 2: Scale & FinOps (Months 2–3 — Self-Funding)',
        items: gaps.filter(function (g) { return g.tier === 2; })
      },
      {
        tier: 3,
        title: 'Tier 3: Maturity (Months 4–6 — Funded by Proven Gains)',
        items: gaps.filter(function (g) { return g.tier === 3; })
      }
    ].filter(function (t) { return t.items.length > 0; });

    return {
      teamSize: teamSize,
      readinessScore: readinessScore,
      readinessTier: readinessTier,
      pillarScores: pillarScores,
      deliveryStrategy: deliveryStrategy,
      scorecard: scorecard,
      primaryBottleneck: primaryBottleneck,
      roadmapTiers: roadmapTiers
    };
  }

  /**
   * Generates a paste-ready Markdown SOW Estimation & ROI Brief.
   */
  function generateSowMarkdown(sow) {
    if (!sow) return '';
    var c = sow.currency;
    var lines = [
      '# TPM SOW Estimate & AI ROI Brief: ' + sow.sowName,
      '',
      '**Verdict:** `' + sow.decision.verdict + '` — ' + sow.decision.headline,
      '',
      '## Key Parameters',
      '- **Baseline Scope:** ' + sow.inputs.baselineEffortPM + ' Person-Months (' + sow.inputs.teamSize + ' devs @ ' + formatCurrency(sow.inputs.monthlyLoadedRate, c) + '/mo)',
      '- **Environment:** Codebase `' + sow.inputs.codebaseType + '` | CI/Pipeline `' + sow.inputs.pipelineMaturity + '` | Rollout `' + sow.inputs.rolloutStage + '`',
      '- **Effective Coding Speedup:** ' + sow.inputs.effectiveCodingSpeedup + 'x (Raw ' + sow.inputs.rawCodingSpeedup + 'x) | Beyond-Coding AI: ' + (sow.inputs.beyondCodingEnabled ? 'Enabled' : 'Disabled'),
      '- **Amdahl SDLC Throughput Lift:** +' + sow.amdahl.throughputGainPct + '% (Cycle time ' + sow.amdahl.newCycleTime + 'x)',
      '',
      '## Scenario Comparison',
      '| Metric | Baseline (No AI) | Disciplined AI (+Guardrails) | Uncontrolled AI (No Pipeline) |',
      '| :--- | :--- | :--- | :--- |',
      '| Effort (PM) | ' + sow.baseline.effortPM + ' | ' + sow.disciplined.effortPM + ' | ' + sow.uncontrolled.effortPM + ' |',
      '| Duration (Months) | ' + sow.baseline.durationMonths + ' | ' + sow.disciplined.durationMonths + ' | ' + sow.uncontrolled.durationMonths + ' |',
      '| Total Delivery Cost | ' + formatCurrency(sow.baseline.laborCost, c) + ' | ' + formatCurrency(sow.disciplined.totalCost, c) + ' | ' + formatCurrency(sow.uncontrolled.totalCost, c) + ' |',
      '| Net Cost Savings | $0 | ' + formatCurrency(sow.disciplined.netSavings, c) + ' (' + sow.disciplined.savingsPct + '%) | ' + formatCurrency(sow.uncontrolled.netSavings, c) + ' |',
      '| Project Cost-Saving ROI | N/A | ' + sow.disciplined.roiPct + '% | ' + sow.uncontrolled.roiPct + '% |',
      '',
      '> *Project Cost-Saving ROI = (Labor Saved − Rework Reserve − AI Enablement) / AI Enablement (fixed-scope SOW cost model, distinct from Annual Portfolio Capacity-Value ROI).*',
      '',
      '## AI FinOps & Spend Cap Check',
      '- **Code Gen / Dev / Mo:** ' + formatCurrency(sow.finops.codeGenPerDevMo, c),
      '- **Platform & QA / Dev / Mo:** ' + formatCurrency(sow.finops.platformQaPerDevMo, c),
      '- **Total AI Program / Dev / Mo:** ' + formatCurrency(sow.finops.totalProgramPerDevMo, c) + ' (Allocation `' + sow.finops.allocationLabel + '`)',
      '- **FinOps Cap Status (vs. $350 USD equiv. ' + formatCurrency(sow.finops.capPerDevMo, c) + '/dev/mo):** ' + (sow.finops.exceedsCap ? 'OVER CAP (+' + sow.finops.overagePct + '%)' : 'PASS'),
      '',
      '## Commercial & Margin Guidance',
      '- **Baseline Client Price (' + sow.inputs.targetMarginPct + '% target margin):** ' + formatCurrency(sow.pricing.baselineClientPrice, c),
      '- **Minimum Margin-Preserving Quote:** ' + formatCurrency(sow.pricing.minMarginPreservingQuote, c),
      '- **Max Safe Client Discount:** ' + sow.pricing.safeClientDiscountPct + '%',
      '- **Recommended Client Quote:** ' + formatCurrency(sow.pricing.recommendedClientPrice, c) + ' (Projected Gross Margin: ' + sow.pricing.projectedGrossMarginPct + '%)'
    ];

    if (sow.pricing.requiresCommercialExceptionAtBaseline) {
      lines.push('- **Commercial Exception Warning:** Holding baseline price (' + formatCurrency(sow.pricing.baselineClientPrice, c) + ') yields only ' + sow.pricing.marginAtBaselinePricePct + '% margin; executive approval is required unless quoting >= ' + formatCurrency(sow.pricing.minMarginPreservingQuote, c) + '.');
    }

    lines.push('');
    lines.push('## Decision Rationale');

    for (var i = 0; i < sow.decision.reasons.length; i++) {
      lines.push('- ' + sow.decision.reasons[i]);
    }

    lines.push('');
    lines.push('## SOW Assumptions & Exclusions');
    for (var j = 0; j < sow.decision.sowAssumptions.length; j++) {
      lines.push((j + 1) + '. ' + sow.decision.sowAssumptions[j]);
    }

    return lines.join('\n');
  }

  /**
   * Generates a paste-ready Markdown Long-Term Roadmap & FinOps Policy Brief.
   */
  function generateRoadmapMarkdown(diag, finops) {
    if (!diag || !finops) return '';
    var lines = [
      '# TPM Long-Term Process & AI FinOps Plan (' + diag.teamSize + ' Developers)',
      '',
      '## 1. Platform Readiness & Strategy',
      '- **Readiness Score:** ' + diag.readinessScore + '/100 (' + diag.readinessTier + ')',
      '- **Delivery Strategy:** ' + diag.deliveryStrategy.mode + ' — ' + diag.deliveryStrategy.guidance,
      '- **Primary Bottleneck:** ' + diag.primaryBottleneck,
      '',
      '## 2. Monthly TPM Health Scorecard',
      '| Metric | Actual | Target | Status | Action |',
      '| :--- | :--- | :--- | :--- | :--- |'
    ];

    for (var i = 0; i < diag.scorecard.length; i++) {
      var row = diag.scorecard[i];
      lines.push('| ' + row.metric + ' | ' + row.actual + ' | ' + row.target + ' | ' + row.status + ' | ' + row.action + ' |');
    }

    lines.push('');
    lines.push('## 3. Prioritized 6-Month Self-Funding Roadmap');
    if (diag.roadmapTiers.length === 0) {
      lines.push('- All 6 platform pillars at Level 3 (Mature). Focus on continuous telemetry optimization.');
    } else {
      for (var t = 0; t < diag.roadmapTiers.length; t++) {
        var tier = diag.roadmapTiers[t];
        lines.push('### ' + tier.title);
        for (var k = 0; k < tier.items.length; k++) {
          var item = tier.items[k];
          lines.push('- **' + item.name + '** (Current: L' + item.currentLevel + '/3, ' + item.timeline + ', ' + item.costProfile + '): ' + item.roiLever);
        }
      }
    }

    lines.push('');
    lines.push('## 4. Cost-Effective AI FinOps Policy');
    lines.push('- **Routing Mix:** ' + finops.tierMix.tier1Pct + '% Small/Fast | ' + finops.tierMix.tier2Pct + '% Mid-Tier | ' + finops.tierMix.tier3Pct + '% Frontier');
    lines.push('- **Context Hygiene (`AGENTS.md` + MCP):** ' + (finops.contextHygieneEnabled ? 'Enabled (-25% token retry overhead)' : 'Disabled'));
    lines.push('- **Monthly Spend / Dev:** $' + finops.monthlyCostPerDev + ' (Target <= $350: ' + (finops.withinTarget350 ? 'PASS' : 'OVER BUDGET') + ')');
    lines.push('- **Spend Guardrails:** Soft alert at **$' + finops.softAlertCapPerDev + '/dev/mo (75%)**, Hard cap at **$' + finops.hardCapPerDev + '/dev/mo (100%)**');
    lines.push('- **Annual Savings vs. All-Frontier:** ' + formatCurrency(finops.annualTeamSavings, 'USD') + ' (' + finops.savingsPct + '% saved)');
    lines.push('- **60/40 Program Budget:** ' + formatCurrency(finops.budget6040.totalProgramAnnual, 'USD') + '/yr (' + formatCurrency(finops.budget6040.codeGenerationAnnual, 'USD') + ' code gen + ' + formatCurrency(finops.budget6040.platformSafetyAnnual, 'USD') + ' platform/QA) = **' + finops.budget6040.programPctOfAvoidedHiring + '%** of +30% avoided hiring value (' + formatCurrency(finops.budget6040.avoidedHiringValueAnnual, 'USD') + ')');

    return lines.join('\n');
  }

  return {
    AI_SPEND_CAP_USD_PER_DEV_MO: AI_SPEND_CAP_USD_PER_DEV_MO,
    CURRENCY_CONFIG: CURRENCY_CONFIG,
    DEFAULT_PHASES: DEFAULT_PHASES,
    ROUTING_PROFILES: ROUTING_PROFILES,
    formatCurrency: formatCurrency,
    validateSowInputs: validateSowInputs,
    calculateAmdahlDelivery: calculateAmdahlDelivery,
    calculateBenchmarkComparison: calculateBenchmarkComparison,
    calculateSowEstimate: calculateSowEstimate,
    calculateTokenFinOps: calculateTokenFinOps,
    evaluateProcessDiagnostic: evaluateProcessDiagnostic,
    generateSowMarkdown: generateSowMarkdown,
    generateRoadmapMarkdown: generateRoadmapMarkdown
  };
}));
