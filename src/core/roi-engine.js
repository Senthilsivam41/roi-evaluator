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

  var DEFAULT_FUNNEL_PHASES = {
    coding: { label: 'Coding & Analysis', sharePct: 34, compressionPct: 25 },
    testing: { label: 'Testing & QA', sharePct: 20, compressionPct: 18 },
    review: { label: 'Code Review & PRs', sharePct: 16, compressionPct: 8 },
    specs: { label: 'Specs & Documentation', sharePct: 15, compressionPct: 15 },
    ops: { label: 'Ops, Triage & Maintenance', sharePct: 15, compressionPct: 5 }
  };

  var FUNNEL_MATURITY_PROFILES = {
    low: { label: 'Low (Manual QA / Weak CI)', reworkDragPct: 28, seniorReviewExtraPerGenHr: 0.22 },
    moderate: { label: 'Moderate (Standard CI / Human PRs)', reworkDragPct: 14, seniorReviewExtraPerGenHr: 0.10 },
    high: { label: 'High (Auto Gates + AI PR Pre-Review)', reworkDragPct: 5, seniorReviewExtraPerGenHr: 0.03 }
  };

  var FUNNEL_DEFAULTS = {
    seniorCount: 15,
    midCount: 20,
    juniorCount: 15,
    seniorAnnualCost: 190000,
    midAnnualCost: 150000,
    juniorAnnualCost: 110000,
    annualHoursPerFte: 2000,
    wauPct: 60,
    recapturePct: 50,
    riskHaircutPct: 10,
    deliveryMaturity: 'moderate',
    seatCostPerUserMo: 39,
    tokenOveragePerActiveMo: 140,
    ciToolingPerUserMo: 35,
    trainingEnablementAnnual: 30000,
    governanceAnnual: 20000,
    avoidedJuniorHires: 2,
    avoidedContractorAnnual: 60000,
    toolConsolidationAnnual: 15000,
    year1RampPct: 45,
    year2RampPct: 85,
    year3RampPct: 100,
    discountRatePct: 10,
    billableHourlyRate: 150,
    // DORA & CFO 35/65 optional defaults (0 dip / flat CFR keep steady-state baseline unchanged unless user sets them)
    jCurveDipPct: 0,
    jCurveDipMonths: 0,
    cfrBeforePct: 4,
    cfrAfterPct: 4,
    mttrHours: 2,
    downtimeCostPerHour: 5000,
    deploysPerYear: 250,
    sharedAiInfraAnnual: 0,
    throughputRevenueEnabled: false,
    portfolioRevenueAnnual: 50000000,
    ideaSuccessRatePct: 30,
    featureRevenueImpactPct: 5,
    conservativeModeEnabled: false,
    realizationFactor: 0.7,
    codingSharePct: 34,
    testingSharePct: 20,
    reviewSharePct: 16,
    specsSharePct: 15,
    opsSharePct: 15,
    codingCompPct: 25,
    testingCompPct: 18,
    reviewCompPct: 8,
    specsCompPct: 15,
    opsCompPct: 5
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

    // Margin protection: never pass > 40-50% of conservative realized savings to client;
    // client discounts are ONLY permitted when all GO prerequisites hold.
    var maxPassThroughRatio = pipelineMaturity === 'high' ? 0.50 : 0.40;
    var minMarginPreservingQuote = roundTo(disciplinedTotalCost / marginDivisor, 0);
    var marginAtBaselinePricePct = baselinePrice > 0
      ? roundTo(((baselinePrice - disciplinedTotalCost) / baselinePrice) * 100, 1)
      : 0;
    var requiresCommercialExceptionAtBaseline = baselinePrice < minMarginPreservingQuote;
    var priceUpliftOverBaselinePct = requiresCommercialExceptionAtBaseline && baselinePrice > 0
      ? roundTo(((minMarginPreservingQuote - baselinePrice) / baselinePrice) * 100, 1)
      : 0;

    var canOfferClientDiscount =
      !requiresCommercialExceptionAtBaseline &&
      rolloutStage !== 'cold_start' &&
      pipelineMaturity !== 'low' &&
      !(baselineDurationMonths <= 3 && pipelineMaturity === 'low') &&
      !finops.exceedsCap &&
      disciplinedSavingsPct > 4;

    var safeClientDiscountPct = canOfferClientDiscount
      ? roundTo(Math.min(12, disciplinedSavingsPct * maxPassThroughRatio), 1)
      : 0;

    var discountedBaselineQuote = roundTo(baselinePrice * (1 - safeClientDiscountPct / 100), 0);
    var recommendedClientPrice = Math.max(discountedBaselineQuote, minMarginPreservingQuote);
    var projectedGrossMarginPct = recommendedClientPrice > 0
      ? roundTo(((recommendedClientPrice - disciplinedTotalCost) / recommendedClientPrice) * 100, 1)
      : 0;

    // TPM Decision Verdict
    var verdict = 'GO';
    var headline = 'Commit AI efficiency with platform guardrails (up to ' + safeClientDiscountPct + '% client discount)';
    var reasons = [];
    var discountRationale = '';

    if (requiresCommercialExceptionAtBaseline) {
      verdict = 'CAUTION_NO_DISCOUNT';
      headline = 'Delivery cost exceeds baseline — 0% discount; quote ≥ ' + formatCurrency(minMarginPreservingQuote, currency) + ' (+' + priceUpliftOverBaselinePct + '%) to hold ' + targetMarginPct + '% margin';
      reasons.push('Holding baseline price (' + formatCurrency(baselinePrice, currency) + ') yields only ' + marginAtBaselinePricePct + '% margin (below ' + targetMarginPct + '% target) and requires an explicit commercial exception.');
      discountRationale = 'Offer 0% client discount; quote ≥ ' + formatCurrency(minMarginPreservingQuote, currency) + ' (+' + priceUpliftOverBaselinePct + '% over baseline) to preserve ' + targetMarginPct + '% target margin.';
    } else if (rolloutStage === 'cold_start' || (baselineDurationMonths <= 3 && pipelineMaturity === 'low')) {
      verdict = 'CAUTION_NO_DISCOUNT';
      headline = 'Price at 1.0x baseline (0% discount) — J-Curve absorbs early gains';
      reasons.push('Months 1–3 learning curve and PR ramp typically produce flat or negative net velocity.');
      discountRationale = 'Offer 0% upfront SOW fee discount; hold 1.0x baseline quote (' + formatCurrency(baselinePrice, currency) + ') and reinvest internal capacity into defect prevention.';
    } else if (pipelineMaturity === 'low' || disciplinedSavingsPct <= 4) {
      verdict = 'GO_WITH_GUARDRAILS';
      headline = 'Internal margin upside only (0% client discount) — fund CI/QA before discounting';
      reasons.push('Low CI/pipeline maturity traps coding speed inside PR review and QA rework queues.');
      discountRationale = 'Offer 0% upfront client discount; retain internal savings at 1.0x baseline quote (' + formatCurrency(baselinePrice, currency) + ') to fund CI/QA automation.';
    } else {
      reasons.push('Pipeline maturity and rollout stage support ' + roundTo(disciplinedAmdahl.throughputGainPct, 1) + '% theoretical SDLC throughput lift.');
    }

    if (finops.exceedsCap) {
      if (verdict === 'GO') {
        verdict = 'GO_WITH_GUARDRAILS';
        headline = 'AI spend exceeds FinOps cap (0% client discount) — enforce tiered routing or approve exception';
        discountRationale = 'Offer 0% upfront client discount while AI spend exceeds ' + formatCurrency(finops.capPerDevMo, currency) + '/dev/mo; enforce tiered routing before sharing savings.';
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
    if (canOfferClientDiscount) {
      reasons.push('Pass at most ' + safeClientDiscountPct + '% discount to client (≤ ' + (maxPassThroughRatio * 100) + '% of conservative net savings) while protecting ' + projectedGrossMarginPct + '% gross margin.');
    } else if (discountRationale) {
      reasons.push(discountRationale);
    } else {
      reasons.push('Offer 0% upfront SOW fee discount; reinvest any realized internal capacity into defect prevention.');
    }

    var sowAssumptions = [
      'AI-assisted delivery requires client approval of automated PR pre-review, CI gates, and repo context files (' + (codebaseType === 'legacy' ? 'legacy regression baseline required before sprint 1' : 'standard golden path') + ').',
      'All PRs are capped at ≤ 350–400 changed lines with mandatory changed-line test coverage and human CODEOWNERS approval.',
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
        priceUpliftOverBaselinePct: priceUpliftOverBaselinePct,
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
        target: '≤ $350/dev/mo',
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
      '- **Max Safe Client Discount:** ' + (sow.pricing.priceUpliftOverBaselinePct > 0
        ? '0% (+' + sow.pricing.priceUpliftOverBaselinePct + '% margin-preserving uplift over baseline)'
        : sow.pricing.safeClientDiscountPct + '%'),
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
    lines.push('- **Monthly Spend / Dev:** $' + finops.monthlyCostPerDev + ' (Target ≤ $350: ' + (finops.withinTarget350 ? 'PASS' : 'OVER BUDGET') + ')');
    lines.push('- **Spend Guardrails:** Soft alert at **$' + finops.softAlertCapPerDev + '/dev/mo (75%)**, Hard cap at **$' + finops.hardCapPerDev + '/dev/mo (100%)**');
    lines.push('- **Annual Savings vs. All-Frontier:** ' + formatCurrency(finops.annualTeamSavings, 'USD') + ' (' + finops.savingsPct + '% saved)');
    lines.push('- **60/40 Program Budget:** ' + formatCurrency(finops.budget6040.totalProgramAnnual, 'USD') + '/yr (' + formatCurrency(finops.budget6040.codeGenerationAnnual, 'USD') + ' code gen + ' + formatCurrency(finops.budget6040.platformSafetyAnnual, 'USD') + ' platform/QA) = **' + finops.budget6040.programPctOfAvoidedHiring + '%** of +30% avoided hiring value (' + formatCurrency(finops.budget6040.avoidedHiringValueAnnual, 'USD') + ')');

    return lines.join('\n');
  }

  /**
   * Validates inputs for the 4-Stage Phase-Weighted Value Funnel.
   */
  function validateFunnelInputs(rawParams) {
    var p = rawParams || {};
    var errors = [];

    var sc = parseStrictNumber(p.seniorCount);
    var mc = parseStrictNumber(p.midCount);
    var jc = parseStrictNumber(p.juniorCount);
    if (!Number.isFinite(sc) || !Number.isInteger(sc) || sc < 0) {
      errors.push({ field: 'seniorCount', message: 'Senior Engineers count must be a whole number >= 0.' });
    }
    if (!Number.isFinite(mc) || !Number.isInteger(mc) || mc < 0) {
      errors.push({ field: 'midCount', message: 'Mid-Level Engineers count must be a whole number >= 0.' });
    }
    if (!Number.isFinite(jc) || !Number.isInteger(jc) || jc < 0) {
      errors.push({ field: 'juniorCount', message: 'Junior Engineers count must be a whole number >= 0.' });
    }
    if (Number.isFinite(sc) && Number.isFinite(mc) && Number.isFinite(jc)) {
      var totalHeadcount = sc + mc + jc;
      if (totalHeadcount < 1 || totalHeadcount > 5000) {
        errors.push({ field: 'seniorCount', message: 'Total team size (Senior + Mid + Junior) must be between 1 and 5,000.' });
      }
    }

    var sCost = parseStrictNumber(p.seniorAnnualCost);
    var mCost = parseStrictNumber(p.midAnnualCost);
    var jCost = parseStrictNumber(p.juniorAnnualCost);
    if (!Number.isFinite(sCost) || sCost <= 0) {
      errors.push({ field: 'seniorAnnualCost', message: 'Senior burdened annual cost must be > 0.' });
    }
    if (!Number.isFinite(mCost) || mCost <= 0) {
      errors.push({ field: 'midAnnualCost', message: 'Mid-Level burdened annual cost must be > 0.' });
    }
    if (!Number.isFinite(jCost) || jCost <= 0) {
      errors.push({ field: 'juniorAnnualCost', message: 'Junior burdened annual cost must be > 0.' });
    }

    var hrs = parseStrictNumber(p.annualHoursPerFte);
    if (!Number.isFinite(hrs) || hrs < 1000 || hrs > 2600) {
      errors.push({ field: 'annualHoursPerFte', message: 'Annual hours per FTE must be between 1,000 and 2,600.' });
    }

    var wau = parseStrictNumber(p.wauPct);
    if (!Number.isFinite(wau) || wau < 0 || wau > 100) {
      errors.push({ field: 'wauPct', message: 'Weekly Active Users (WAU %) must be between 0 and 100.' });
    }

    var recapture = parseStrictNumber(p.recapturePct);
    if (!Number.isFinite(recapture) || recapture < 0 || recapture > 100) {
      errors.push({ field: 'recapturePct', message: 'Productivity Recapture Rate (%) must be between 0 and 100.' });
    }

    var haircut = parseStrictNumber(p.riskHaircutPct);
    if (!Number.isFinite(haircut) || haircut < 0 || haircut > 60) {
      errors.push({ field: 'riskHaircutPct', message: 'Risk Haircut (%) must be between 0 and 60.' });
    }

    var nonNegFields = [
      ['seatCostPerUserMo', 'Base Seat Cost / User / Mo'],
      ['tokenOveragePerActiveMo', 'Token Overage / Active User / Mo'],
      ['ciToolingPerUserMo', 'CI & PR Review Tooling / User / Mo'],
      ['trainingEnablementAnnual', 'Training & Enablement Annual Spend'],
      ['governanceAnnual', 'AI Governance & Security Annual Spend'],
      ['avoidedJuniorHires', 'Avoided Junior Hires (FTEs)'],
      ['avoidedContractorAnnual', 'Avoided Contractor Spend / Yr'],
      ['toolConsolidationAnnual', 'Tool Consolidation Savings / Yr']
    ];
    for (var i = 0; i < nonNegFields.length; i++) {
      var nf = nonNegFields[i][0];
      var nVal = parseStrictNumber(p[nf]);
      if (!Number.isFinite(nVal) || nVal < 0) {
        errors.push({ field: nf, message: nonNegFields[i][1] + ' must be 0 or greater.' });
      }
    }

    var disc = parseStrictNumber(p.discountRatePct);
    if (!Number.isFinite(disc) || disc < 0 || disc > 40) {
      errors.push({ field: 'discountRatePct', message: 'Discount Rate (%) must be between 0 and 40.' });
    }

    if (p.billableHourlyRate !== undefined) {
      var bill = parseStrictNumber(p.billableHourlyRate);
      if (!Number.isFinite(bill) || bill <= 0) {
        errors.push({ field: 'billableHourlyRate', message: 'Client Billable Rate ($/hr) must be greater than 0.' });
      }
    }

    var shareKeys = ['codingSharePct', 'testingSharePct', 'reviewSharePct', 'specsSharePct', 'opsSharePct'];
    var hasAnyShare = shareKeys.some(function (k) { return p[k] !== undefined; });
    if (hasAnyShare) {
      var shareSum = 0;
      var allSharesValid = true;
      for (var sIdx = 0; sIdx < shareKeys.length; sIdx++) {
        var sk = shareKeys[sIdx];
        var sv = parseStrictNumber(p[sk]);
        if (!Number.isFinite(sv) || sv < 0 || sv > 100) {
          errors.push({ field: sk, message: sk + ' must be between 0 and 100.' });
          allSharesValid = false;
        } else {
          shareSum += sv;
        }
      }
      if (allSharesValid && Math.abs(shareSum - 100) > 0.5) {
        errors.push({ field: 'codingSharePct', message: 'SDLC Phase Allocations must sum to 100% (currently ' + roundTo(shareSum, 1) + '%).' });
      }
    }

    var compKeys = ['codingCompPct', 'testingCompPct', 'reviewCompPct', 'specsCompPct', 'opsCompPct'];
    for (var cIdx = 0; cIdx < compKeys.length; cIdx++) {
      var ck = compKeys[cIdx];
      if (p[ck] !== undefined) {
        var cv = parseStrictNumber(p[ck]);
        if (!Number.isFinite(cv) || cv < 0 || cv > 80) {
          errors.push({ field: ck, message: ck + ' compression must be between 0% and 80%.' });
        }
      }
    }

    var rampKeys = ['year1RampPct', 'year2RampPct', 'year3RampPct'];
    for (var rIdx = 0; rIdx < rampKeys.length; rIdx++) {
      var rk = rampKeys[rIdx];
      if (p[rk] !== undefined) {
        var rv = parseStrictNumber(p[rk]);
        if (!Number.isFinite(rv) || rv < 0 || rv > 100) {
          errors.push({ field: rk, message: rk + ' must be between 0% and 100%.' });
        }
      }
    }

    // Optional DORA / CFO 35-65 validation (checked only when provided)
    var optionalRanges = [
      ['jCurveDipPct', 0, 80, 'J-Curve Dip (%)'],
      ['jCurveDipMonths', 0, 24, 'J-Curve Dip Duration (months)'],
      ['cfrBeforePct', 0, 100, 'Current Change Failure Rate (%)'],
      ['cfrAfterPct', 0, 100, 'Target Change Failure Rate (%)'],
      ['mttrHours', 0, 720, 'Failed Deployment Recovery Time (hours)'],
      ['ideaSuccessRatePct', 0, 100, 'Idea Success Rate (%)'],
      ['featureRevenueImpactPct', 0, 100, 'Average Revenue Impact per Feature (%)'],
      ['realizationFactor', 0.5, 0.8, 'Conservative Realization Factor (R)']
    ];
    for (var oIdx = 0; oIdx < optionalRanges.length; oIdx++) {
      var oKey = optionalRanges[oIdx][0];
      if (p[oKey] !== undefined) {
        var oVal = parseStrictNumber(p[oKey]);
        if (!Number.isFinite(oVal) || oVal < optionalRanges[oIdx][1] || oVal > optionalRanges[oIdx][2]) {
          errors.push({
            field: oKey,
            message: optionalRanges[oIdx][3] + ' must be between ' + optionalRanges[oIdx][1] + ' and ' + optionalRanges[oIdx][2] + '.'
          });
        }
      }
    }

    var optionalNonNeg = [
      ['downtimeCostPerHour', 'Cost of Downtime per Hour'],
      ['deploysPerYear', 'Annual Deployment Frequency'],
      ['sharedAiInfraAnnual', 'Shared AI Infrastructure Annual Cost'],
      ['portfolioRevenueAnnual', 'Product Portfolio Revenue']
    ];
    for (var onIdx = 0; onIdx < optionalNonNeg.length; onIdx++) {
      var onKey = optionalNonNeg[onIdx][0];
      if (p[onKey] !== undefined) {
        var onVal = parseStrictNumber(p[onKey]);
        if (!Number.isFinite(onVal) || onVal < 0) {
          errors.push({ field: onKey, message: optionalNonNeg[onIdx][1] + ' must be 0 or greater.' });
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  /**
   * Computes the CFO-Ready 35% / 65% + DORA J-Curve Dip + Instability Tax + All-In AI Investment model.
   */
  function calculateCfoRoi(input) {
    var p = input || {};
    var n = Math.max(1, parseStrictNumber(p.teamSize) || 1);
    var cDev = toNonNegativeNumber(p.annualCostPerDev, 150000);
    var g35 = clamp(p.gain35Pct !== undefined ? p.gain35Pct : 25, 0, 100) / 100;
    var g65 = clamp(p.gain65Pct !== undefined ? p.gain65Pct : 8, 0, 100) / 100;

    var conservativeModeEnabled = Boolean(p.conservativeModeEnabled);
    var realizationFactor = clamp(p.realizationFactor !== undefined ? p.realizationFactor : 0.7, 0.5, 0.8);

    // A. Gross Productivity Value (35% / 65% split)
    var blendedGainRatio = (0.35 * g35) + (0.65 * g65);
    var rawGrossValue = roundTo(n * cDev * blendedGainRatio, 0);
    var effectiveGrossValue = conservativeModeEnabled
      ? roundTo(rawGrossValue * realizationFactor, 0)
      : rawGrossValue;
    var conservativeHaircut = rawGrossValue - effectiveGrossValue;

    // B. J-Curve Dip Cost (Adoption Friction)
    var dipPct = clamp(p.jCurveDipPct !== undefined ? p.jCurveDipPct : 0, 0, 80) / 100;
    var dipMonths = clamp(p.jCurveDipMonths !== undefined ? p.jCurveDipMonths : 0, 0, 24);
    var jCurveDipCost = roundTo(n * (cDev / 12) * dipPct * dipMonths, 0);

    // C. Instability Tax (DORA Quality & Risk Adjustment; negative = net stability savings)
    var cfrBeforePct = clamp(p.cfrBeforePct !== undefined ? p.cfrBeforePct : 4, 0, 100);
    var cfrAfterPct = clamp(p.cfrAfterPct !== undefined ? p.cfrAfterPct : cfrBeforePct, 0, 100);
    var deploysPerYear = toNonNegativeNumber(p.deploysPerYear, 250);
    var mttrHours = toNonNegativeNumber(p.mttrHours, 2);
    var downtimeCostPerHour = toNonNegativeNumber(p.downtimeCostPerHour, 5000);
    var deltaFailures = roundTo(((cfrAfterPct - cfrBeforePct) / 100) * deploysPerYear, 2);
    var instabilityTax = roundTo(deltaFailures * mttrHours * downtimeCostPerHour, 0);

    // Optional Throughput Revenue (separate line item when toggled on)
    var throughputRevenueEnabled = Boolean(p.throughputRevenueEnabled);
    var portfolioRevenueAnnual = toNonNegativeNumber(p.portfolioRevenueAnnual, 50000000);
    var ideaSuccessRatePct = clamp(p.ideaSuccessRatePct !== undefined ? p.ideaSuccessRatePct : 30, 0, 100);
    var featureRevenueImpactPct = clamp(p.featureRevenueImpactPct !== undefined ? p.featureRevenueImpactPct : 5, 0, 100);
    var unlockedFteRatio = clamp(
      p.unlockedFteRatio !== undefined ? p.unlockedFteRatio : blendedGainRatio,
      0,
      1
    );
    var throughputRevenueValue = throughputRevenueEnabled
      ? roundTo(portfolioRevenueAnnual * unlockedFteRatio * (ideaSuccessRatePct / 100) * (featureRevenueImpactPct / 100), 0)
      : 0;

    // D. Total AI Investment
    var licenseAnnualPerDev = toNonNegativeNumber(p.licenseAnnualPerDev, 39 * 12);
    var tokenAnnualPerDev = toNonNegativeNumber(p.tokenAnnualPerDev, 140 * 12);
    var infraAnnual = toNonNegativeNumber(p.infraAnnual, 0);
    var trainingAnnual = toNonNegativeNumber(p.trainingAnnual, 0);
    var totalLicensesAnnual = roundTo(n * licenseAnnualPerDev, 0);
    var totalTokensAnnual = roundTo(n * tokenAnnualPerDev, 0);
    var totalInvestment = roundTo(totalLicensesAnnual + totalTokensAnnual + infraAnnual + trainingAnnual, 0);
    var currency = CURRENCY_CONFIG[p.currency] ? p.currency : 'USD';
    var monthlyAllInPerDev = roundTo(totalInvestment / (n * 12), 2);
    var capPerDevMo = roundTo(AI_SPEND_CAP_USD_PER_DEV_MO * CURRENCY_CONFIG[currency].fxPerUsd, 0);

    // Net Annual Benefit & Headline Metrics
    var netAnnualBenefit = (effectiveGrossValue - jCurveDipCost - instabilityTax + throughputRevenueValue) - totalInvestment;
    var roiPct = totalInvestment > 0
      ? roundTo((netAnnualBenefit / totalInvestment) * 100, 1)
      : 0;
    var annualSteadyStateBenefit = effectiveGrossValue - instabilityTax + throughputRevenueValue;
    var monthlySteadyStateBenefit = annualSteadyStateBenefit / 12;
    var paybackMonths = monthlySteadyStateBenefit > 0
      ? roundTo((totalInvestment / monthlySteadyStateBenefit) + dipMonths, 1)
      : null;

    return {
      currency: currency,
      teamSize: n,
      annualCostPerDev: cDev,
      gain35Pct: roundTo(g35 * 100, 1),
      gain65Pct: roundTo(g65 * 100, 1),
      blendedGainPct: roundTo(blendedGainRatio * 100, 2),
      rawGrossValue: rawGrossValue,
      conservativeModeEnabled: conservativeModeEnabled,
      realizationFactor: realizationFactor,
      conservativeHaircut: conservativeHaircut,
      effectiveGrossValue: effectiveGrossValue,
      jCurveDipPct: roundTo(dipPct * 100, 1),
      jCurveDipMonths: dipMonths,
      jCurveDipCost: jCurveDipCost,
      cfrBeforePct: cfrBeforePct,
      cfrAfterPct: cfrAfterPct,
      deploysPerYear: deploysPerYear,
      mttrHours: mttrHours,
      downtimeCostPerHour: downtimeCostPerHour,
      deltaFailures: deltaFailures,
      instabilityTax: instabilityTax,
      throughputRevenueEnabled: throughputRevenueEnabled,
      portfolioRevenueAnnual: portfolioRevenueAnnual,
      ideaSuccessRatePct: ideaSuccessRatePct,
      featureRevenueImpactPct: featureRevenueImpactPct,
      unlockedFteRatio: roundTo(unlockedFteRatio, 4),
      throughputRevenueValue: throughputRevenueValue,
      licenseAnnualPerDev: roundTo(licenseAnnualPerDev, 2),
      tokenAnnualPerDev: roundTo(tokenAnnualPerDev, 2),
      totalLicensesAnnual: totalLicensesAnnual,
      totalTokensAnnual: totalTokensAnnual,
      infraAnnual: roundTo(infraAnnual, 0),
      trainingAnnual: roundTo(trainingAnnual, 0),
      totalInvestment: totalInvestment,
      monthlyAllInPerDev: monthlyAllInPerDev,
      capPerDevMo: capPerDevMo,
      exceedsCap: monthlyAllInPerDev > capPerDevMo,
      monthlySteadyStateBenefit: roundTo(monthlySteadyStateBenefit, 0),
      netAnnualBenefit: netAnnualBenefit,
      roiPct: roiPct,
      paybackMonths: paybackMonths
    };
  }

  /**
   * Generates a Client-Safe SOW Markdown Summary matching the Section 5.4 template.
   * Excludes internal labor cost, floor price, margin %, rework reserve, and uncontrolled overrun.
   */
  function generateClientSowMarkdown(sow, meta) {
    if (!sow) return '';
    var m = meta || {};
    var c = sow.currency;
    var clientName = (m.clientName && String(m.clientName).trim()) || '[Client Name]';
    var dateStr = (m.date && String(m.date).trim()) || new Date().toLocaleDateString();
    var kickoffDate = (m.kickoffDate && String(m.kickoffDate).trim()) || '[Target Kickoff Date]';

    var timelineSavings = roundTo(Math.max(0, sow.baseline.durationMonths - sow.disciplined.durationMonths), 2);
    var clientSavingsAmount = Math.max(0, sow.pricing.baselineClientPrice - sow.pricing.recommendedClientPrice);
    var clientDiscountPct = sow.pricing.baselineClientPrice > 0
      ? roundTo((clientSavingsAmount / sow.pricing.baselineClientPrice) * 100, 1)
      : 0;

    return [
      '# AI-Accelerated Delivery Proposal & SOW Summary',
      '',
      '**Project:** ' + sow.sowName + '  ',
      '**Prepared For:** ' + clientName + '  ',
      '**Date:** ' + dateStr + '  ',
      '**Engagement Model:** AI-Assisted Software Delivery (Governed)',
      '',
      '---',
      '',
      '## 1. Executive Summary',
      '',
      'By integrating governed AI-assisted engineering workflows into the delivery lifecycle, we project a **' + timelineSavings + '-month schedule acceleration** and a **' + clientDiscountPct + '% reduction** compared to traditional delivery—while maintaining strict human-in-the-loop quality and security standards.',
      '',
      '| Metric | Traditional Delivery | AI-Accelerated Delivery | Client Impact |',
      '|---|---|---|---|',
      '| **Estimated Timeline** | ' + sow.baseline.durationMonths + ' months | ' + sow.disciplined.durationMonths + ' months | **' + timelineSavings + ' months faster** |',
      '| **Team Size** | ' + sow.inputs.teamSize + ' engineers | ' + sow.inputs.teamSize + ' engineers | Same core team |',
      '| **Investment Quote** | ' + formatCurrency(sow.pricing.baselineClientPrice, c) + ' | **' + formatCurrency(sow.pricing.recommendedClientPrice, c) + '** | **' + formatCurrency(clientSavingsAmount, c) + ' saved (' + clientDiscountPct + '%)** |',
      '',
      '---',
      '',
      '## 2. How We Deliver Faster Without Sacrificing Quality',
      '',
      'Rather than applying unmanaged AI code generation across the entire project, our delivery model separates high-velocity implementation from high-rigor verification:',
      '',
      '* **Build & Implementation (~35% of effort):** AI coding assistants accelerate scaffolding, boilerplate, unit test generation, and refactoring.',
      '* **Architecture, Review & Verification (~65% of effort):** Senior engineers retain full ownership of system design, security reviews, integration testing, and production readiness.',
      '',
      '---',
      '',
      '## 3. SOW Governance & Quality Guardrails',
      '',
      'To protect code maintainability, security, and schedule predictability, this engagement operates under the following contractual guardrails:',
      '',
      '1. **Human-in-the-Loop Code Ownership:** All AI-assisted code is reviewed and approved by designated `CODEOWNERS` prior to merge. No unreviewed code enters protected branches.',
      '2. **Pull Request Size & Quality Gates:** Automated CI/CD pipelines enforce linting, static security analysis (SAST), and minimum test coverage thresholds, with PR size caps to prevent review bottlenecks.',
      '3. **IP & Data Privacy Protection:** All AI tooling operates under enterprise zero-data-retention (ZDR) agreements. Client source code and proprietary data are never used to train external models.',
      '4. **Milestone-Based Acceptance:** Progress is validated against working software milestones and agreed acceptance criteria—not lines of code generated.',
      '5. **Scope & Change Control:** Timeline and pricing assume the agreed baseline scope and codebase readiness. Material scope additions follow standard change-order approval.',
      '',
      '---',
      '',
      '## 4. Next Steps & Sign-Off',
      '',
      '* **Target Kickoff:** ' + kickoffDate,
      '* **Proposal Validity:** 30 days from ' + dateStr,
      '',
      '| Role | Name | Signature / Approval | Date |',
      '|---|---|---|---|',
      '| **Client Sponsor** | | | |',
      '| **Delivery Lead** | | | |'
    ].join('\n');
  }

  /**
   * Generates a 5-line Slack/Teams/Email executive blurb for Internal or Client audiences.
   */
  function generateSowBlurb(sow, mode, meta) {
    if (!sow) return '';
    var c = sow.currency;
    var isClient = mode === 'client';
    var m = meta || {};
    var timelineSavings = roundTo(Math.max(0, sow.baseline.durationMonths - sow.disciplined.durationMonths), 2);
    var clientSavingsAmount = Math.max(0, sow.pricing.baselineClientPrice - sow.pricing.recommendedClientPrice);
    var clientDiscountPct = sow.pricing.baselineClientPrice > 0
      ? roundTo((clientSavingsAmount / sow.pricing.baselineClientPrice) * 100, 1)
      : 0;

    if (isClient) {
      var clientLabel = (m.clientName && String(m.clientName).trim()) ? ' (' + String(m.clientName).trim() + ')' : '';
      return [
        'Project: ' + sow.sowName + clientLabel,
        'Timeline: ' + sow.baseline.durationMonths + ' mo → ' + sow.disciplined.durationMonths + ' mo (' + timelineSavings + ' mo faster)',
        'Investment Quote: ' + formatCurrency(sow.pricing.recommendedClientPrice, c) + ' (vs. ' + formatCurrency(sow.pricing.baselineClientPrice, c) + ' traditional)',
        'Client Savings: ' + formatCurrency(clientSavingsAmount, c) + ' (' + clientDiscountPct + '% reduction)',
        'Guardrail: Human CODEOWNERS review, CI/SAST gates, PR size caps, ZDR privacy & milestone acceptance.'
      ].join('\n');
    }

    var topRisk = sow.decision.reasons && sow.decision.reasons.length > 0
      ? sow.decision.reasons[0]
      : 'Hold standard pricing guardrails and CI quality gates.';
    return [
      'Project: ' + sow.sowName + ' [' + sow.decision.verdict + ']',
      'Timeline: ' + sow.baseline.durationMonths + ' mo → ' + sow.disciplined.durationMonths + ' mo (' + sow.inputs.teamSize + ' devs, +' + sow.amdahl.throughputGainPct + '% throughput)',
      'Quote: ' + formatCurrency(sow.pricing.recommendedClientPrice, c) + ' (Floor: ' + formatCurrency(sow.pricing.minMarginPreservingQuote, c) + ' | AI Spend: ' + formatCurrency(sow.finops.totalProgramPerDevMo, c) + '/dev/mo)',
      'Margin: ' + sow.pricing.projectedGrossMarginPct + '% projected (Target: ' + sow.inputs.targetMarginPct + '%)',
      'Top Risk: ' + topRisk
    ].join('\n');
  }

  /**
   * Computes the 4-Stage Phase-Weighted Value Funnel with Downstream Friction Tax.
   */
  function calculatePhaseWeightedFunnel(input, options) {
    var params = input || {};
    var opts = options || {};
    var merged = {};
    var fKeys = Object.keys(FUNNEL_DEFAULTS);
    for (var fk = 0; fk < fKeys.length; fk++) {
      var fKey = fKeys[fk];
      merged[fKey] = params[fKey] === undefined ? FUNNEL_DEFAULTS[fKey] : params[fKey];
    }

    var validation = validateFunnelInputs(merged);
    if (!validation.valid) {
      var err = new Error('Invalid Funnel input parameters: ' + validation.errors.map(function (e) { return e.message; }).join('; '));
      err.validationErrors = validation.errors;
      throw err;
    }

    var engagementName = (params.engagementName && String(params.engagementName).trim()) || 'Enterprise Engineering AI ROI Funnel';
    var currency = CURRENCY_CONFIG[params.currency] ? params.currency : 'USD';
    var commercialMode = params.commercialMode === 'it_services' ? 'it_services' : 'product';
    var deliveryMaturity = FUNNEL_MATURITY_PROFILES[params.deliveryMaturity] ? params.deliveryMaturity : 'moderate';
    var maturityProfile = FUNNEL_MATURITY_PROFILES[deliveryMaturity];

    var seniorCount = parseStrictNumber(merged.seniorCount);
    var midCount = parseStrictNumber(merged.midCount);
    var juniorCount = parseStrictNumber(merged.juniorCount);
    var teamSize = seniorCount + midCount + juniorCount;

    var seniorAnnualCost = parseStrictNumber(merged.seniorAnnualCost);
    var midAnnualCost = parseStrictNumber(merged.midAnnualCost);
    var juniorAnnualCost = parseStrictNumber(merged.juniorAnnualCost);
    var annualHoursPerFte = parseStrictNumber(merged.annualHoursPerFte);

    var totalPayroll = roundTo(
      seniorCount * seniorAnnualCost + midCount * midAnnualCost + juniorCount * juniorAnnualCost,
      0
    );
    var blendedAnnualCost = roundTo(totalPayroll / teamSize, 0);
    var blendedHourlyRate = roundTo(blendedAnnualCost / annualHoursPerFte, 2);
    var seniorHourlyRate = roundTo(seniorAnnualCost / annualHoursPerFte, 2);
    var juniorHourlyRate = roundTo(juniorAnnualCost / annualHoursPerFte, 2);
    var juniorMidToSeniorRatio = seniorCount > 0
      ? roundTo((midCount + juniorCount) / seniorCount, 2)
      : roundTo(midCount + juniorCount, 2);

    var wauPct = parseStrictNumber(merged.wauPct);
    var recapturePct = parseStrictNumber(merged.recapturePct);
    var riskHaircutPct = parseStrictNumber(merged.riskHaircutPct);

    var phaseList = [
      { key: 'coding', label: DEFAULT_FUNNEL_PHASES.coding.label, sharePct: parseStrictNumber(merged.codingSharePct), compressionPct: parseStrictNumber(merged.codingCompPct), wauOverride: params.codingWauPct },
      { key: 'testing', label: DEFAULT_FUNNEL_PHASES.testing.label, sharePct: parseStrictNumber(merged.testingSharePct), compressionPct: parseStrictNumber(merged.testingCompPct), wauOverride: params.testingWauPct },
      { key: 'review', label: DEFAULT_FUNNEL_PHASES.review.label, sharePct: parseStrictNumber(merged.reviewSharePct), compressionPct: parseStrictNumber(merged.reviewCompPct), wauOverride: params.reviewWauPct },
      { key: 'specs', label: DEFAULT_FUNNEL_PHASES.specs.label, sharePct: parseStrictNumber(merged.specsSharePct), compressionPct: parseStrictNumber(merged.specsCompPct), wauOverride: params.specsWauPct },
      { key: 'ops', label: DEFAULT_FUNNEL_PHASES.ops.label, sharePct: parseStrictNumber(merged.opsSharePct), compressionPct: parseStrictNumber(merged.opsCompPct), wauOverride: params.opsWauPct }
    ];

    // Stage 1: SDLC Phase-Weighted Effort Funnel
    var phaseBreakdown = [];
    var totalGrossSavedHours = 0;
    var codingAndTestGrossHrs = 0;
    var reviewSharePct = 16;

    for (var pIdx = 0; pIdx < phaseList.length; pIdx++) {
      var ph = phaseList[pIdx];
      var effWau = ph.wauOverride !== undefined ? clamp(ph.wauOverride, 0, 100) : wauPct;
      var annualPhaseHoursTotal = teamSize * annualHoursPerFte * (ph.sharePct / 100);
      var activePhaseHours = annualPhaseHoursTotal * (effWau / 100);
      var grossSavedHours = activePhaseHours * (ph.compressionPct / 100);
      var grossValueAtBlended = roundTo(grossSavedHours * blendedHourlyRate, 0);

      if (ph.key === 'coding' || ph.key === 'testing') {
        codingAndTestGrossHrs += grossSavedHours;
      }
      if (ph.key === 'review') {
        reviewSharePct = ph.sharePct;
      }

      totalGrossSavedHours += grossSavedHours;
      phaseBreakdown.push({
        key: ph.key,
        label: ph.label,
        sharePct: roundTo(ph.sharePct, 1),
        compressionPct: roundTo(ph.compressionPct, 1),
        effectiveWauPct: roundTo(effWau, 1),
        annualPhaseHoursTotal: roundTo(annualPhaseHoursTotal, 0),
        grossSavedHours: roundTo(grossSavedHours, 1),
        grossValue: grossValueAtBlended
      });
    }

    var weeksPerYear = annualHoursPerFte / 40;
    var weeklyHoursSavedPerSeat = roundTo(totalGrossSavedHours / (teamSize * weeksPerYear), 2);
    var activeSeatCount = teamSize * (wauPct / 100);
    var weeklyHoursSavedPerActiveUser = activeSeatCount > 0
      ? roundTo(totalGrossSavedHours / (activeSeatCount * weeksPerYear), 2)
      : 0;
    var grossStage1Value = roundTo(totalGrossSavedHours * blendedHourlyRate, 0);

    // Stage 2: Recapture & Risk Haircut
    var recapturedHours = totalGrossSavedHours * (recapturePct / 100);
    var riskAdjustedHours = recapturedHours * (1 - riskHaircutPct / 100);
    var fteCapacityUnlocked = roundTo(riskAdjustedHours / annualHoursPerFte, 2);
    var stage2RecapturedValue = roundTo(riskAdjustedHours * blendedHourlyRate, 0);

    // Stage 3: Downstream Friction Tax (C_rework) & Senior Review Overload
    var pyramidLoadFactor = 0.6 + 0.4 * ((midCount + juniorCount) / teamSize);
    var seniorReviewOverloadHours = codingAndTestGrossHrs * maturityProfile.seniorReviewExtraPerGenHr * pyramidLoadFactor;
    var seniorReviewDragCost = roundTo(seniorReviewOverloadHours * seniorHourlyRate, 0);
    var defectRefactorHours = totalGrossSavedHours * (maturityProfile.reworkDragPct / 100) * 0.5;
    var defectRefactorCost = roundTo(defectRefactorHours * blendedHourlyRate, 0);
    var frictionTaxCost = seniorReviewDragCost + defectRefactorCost;

    var seniorBaselineReviewHours = seniorCount * annualHoursPerFte * (reviewSharePct / 100);
    var seniorReviewCapacitySharePct = seniorBaselineReviewHours > 0
      ? roundTo((seniorReviewOverloadHours / seniorBaselineReviewHours) * 100, 1)
      : (seniorReviewOverloadHours > 0 ? 100 : 0);
    var seniorOverloadAlert = seniorReviewCapacitySharePct > 35;

    // Stage 4: Full-Stack TCO & Dual-Bucket Value Output (Anti-Double-Counting)
    var seatCostPerUserMo = parseStrictNumber(merged.seatCostPerUserMo);
    var tokenOveragePerActiveMo = parseStrictNumber(merged.tokenOveragePerActiveMo);
    var ciToolingPerUserMo = parseStrictNumber(merged.ciToolingPerUserMo);
    var trainingEnablementAnnual = parseStrictNumber(merged.trainingEnablementAnnual);
    var governanceAnnual = parseStrictNumber(merged.governanceAnnual);

    var seatsAnnual = roundTo(teamSize * seatCostPerUserMo * 12, 0);
    var tokensAnnual = roundTo(teamSize * (wauPct / 100) * tokenOveragePerActiveMo * 12, 0);
    var ciToolingAnnual = roundTo(teamSize * ciToolingPerUserMo * 12, 0);
    var sharedAiInfraAnnual = roundTo(parseStrictNumber(merged.sharedAiInfraAnnual), 0);
    var totalTcoAnnual = seatsAnnual + tokensAnnual + ciToolingAnnual + sharedAiInfraAnnual + roundTo(trainingEnablementAnnual, 0) + roundTo(governanceAnnual, 0);
    var monthlyTcoPerDev = roundTo(totalTcoAnnual / (teamSize * 12), 2);

    // CFO-Ready 35% / 65% + DORA bridge (derived cleanly from phase & cost inputs)
    var nonCodingShare = 0;
    var nonCodingWeightedComp = 0;
    for (var ncIdx = 0; ncIdx < phaseList.length; ncIdx++) {
      if (phaseList[ncIdx].key !== 'coding') {
        nonCodingShare += phaseList[ncIdx].sharePct;
        nonCodingWeightedComp += phaseList[ncIdx].sharePct * phaseList[ncIdx].compressionPct;
      }
    }
    var derivedGain35Pct = parseStrictNumber(merged.codingCompPct);
    var derivedGain65Pct = nonCodingShare > 0 ? roundTo(nonCodingWeightedComp / nonCodingShare, 1) : 0;
    var cfoModel = calculateCfoRoi({
      currency: currency,
      teamSize: teamSize,
      annualCostPerDev: blendedAnnualCost,
      gain35Pct: derivedGain35Pct,
      gain65Pct: derivedGain65Pct,
      jCurveDipPct: parseStrictNumber(merged.jCurveDipPct),
      jCurveDipMonths: parseStrictNumber(merged.jCurveDipMonths),
      cfrBeforePct: parseStrictNumber(merged.cfrBeforePct),
      cfrAfterPct: parseStrictNumber(merged.cfrAfterPct),
      mttrHours: parseStrictNumber(merged.mttrHours),
      downtimeCostPerHour: parseStrictNumber(merged.downtimeCostPerHour),
      deploysPerYear: parseStrictNumber(merged.deploysPerYear),
      throughputRevenueEnabled: Boolean(params.throughputRevenueEnabled),
      portfolioRevenueAnnual: parseStrictNumber(merged.portfolioRevenueAnnual),
      ideaSuccessRatePct: parseStrictNumber(merged.ideaSuccessRatePct),
      featureRevenueImpactPct: parseStrictNumber(merged.featureRevenueImpactPct),
      unlockedFteRatio: teamSize > 0 ? (riskAdjustedHours / (teamSize * annualHoursPerFte)) : 0,
      conservativeModeEnabled: Boolean(params.conservativeModeEnabled),
      realizationFactor: parseStrictNumber(merged.realizationFactor),
      licenseAnnualPerDev: seatCostPerUserMo * 12,
      tokenAnnualPerDev: (wauPct / 100) * tokenOveragePerActiveMo * 12,
      infraAnnual: ciToolingAnnual + sharedAiInfraAnnual,
      trainingAnnual: roundTo(trainingEnablementAnnual, 0) + roundTo(governanceAnnual, 0)
    });

    var avoidedJuniorHires = parseStrictNumber(merged.avoidedJuniorHires);
    var avoidedContractorAnnual = parseStrictNumber(merged.avoidedContractorAnnual);
    var toolConsolidationAnnual = parseStrictNumber(merged.toolConsolidationAnnual);

    var claimedAvoidedHireHours = Math.min(riskAdjustedHours, avoidedJuniorHires * annualHoursPerFte);
    var realizedAvoidedJuniorFtes = roundTo(claimedAvoidedHireHours / annualHoursPerFte, 2);
    var avoidedHiringCash = roundTo(realizedAvoidedJuniorFtes * juniorAnnualCost, 0);
    var hardCashValue = roundTo(avoidedHiringCash + avoidedContractorAnnual + toolConsolidationAnnual, 0);

    var redeployedSoftHours = Math.max(0, riskAdjustedHours - claimedAvoidedHireHours);
    var softCapacityValue = roundTo(redeployedSoftHours * blendedHourlyRate, 0);
    var grossEconomicValue = hardCashValue + softCapacityValue;

    var steadyStateNetValue = grossEconomicValue - frictionTaxCost - totalTcoAnnual;
    var hardCashOnlyNetValue = hardCashValue - totalTcoAnnual;
    var steadyStateRoiPct = totalTcoAnnual > 0
      ? roundTo((steadyStateNetValue / totalTcoAnnual) * 100, 1)
      : 0;

    // 3-Year TEI Ramp, NPV & Payback
    var year1RampPct = parseStrictNumber(merged.year1RampPct);
    var year2RampPct = parseStrictNumber(merged.year2RampPct);
    var year3RampPct = parseStrictNumber(merged.year3RampPct);
    var discountRatePct = parseStrictNumber(merged.discountRatePct);
    var ramps = [year1RampPct, year2RampPct, year3RampPct];

    var years = [];
    var npv3Year = 0;
    var pvBenefits3Year = 0;
    var pvCosts3Year = 0;
    var cumCash = -roundTo(trainingEnablementAnnual, 0);
    var paybackMonths = cumCash >= 0 ? 0 : null;

    for (var yrIdx = 0; yrIdx < 3; yrIdx++) {
      var yrNum = yrIdx + 1;
      var rampFrac = ramps[yrIdx] / 100;
      var yrBenefit = roundTo(grossEconomicValue * rampFrac, 0);
      var yrFriction = roundTo(frictionTaxCost * rampFrac, 0);
      var yrTrain = yrNum === 1 ? roundTo(trainingEnablementAnnual, 0) : roundTo(trainingEnablementAnnual * 0.5, 0);
      var yrTco = roundTo(seatsAnnual + ciToolingAnnual + sharedAiInfraAnnual + governanceAnnual + tokensAnnual * rampFrac + yrTrain, 0);
      var yrNet = yrBenefit - yrFriction - yrTco;
      var discFactor = Math.pow(1 + discountRatePct / 100, yrNum);
      var yrPvNet = roundTo(yrNet / discFactor, 0);

      pvBenefits3Year += (yrBenefit - yrFriction) / discFactor;
      pvCosts3Year += yrTco / discFactor;
      npv3Year += yrPvNet;

      var recurringTco = yrTco - (yrNum === 1 ? roundTo(trainingEnablementAnnual, 0) : 0);
      var monthlyNet = (yrBenefit - yrFriction - recurringTco) / 12;
      if (paybackMonths === null) {
        if (monthlyNet > 0 && cumCash + monthlyNet * 12 >= 0) {
          var monthsIntoYear = Math.max(0, -cumCash / monthlyNet);
          paybackMonths = roundTo(yrIdx * 12 + monthsIntoYear, 1);
        }
        cumCash += monthlyNet * 12;
      }

      years.push({
        year: yrNum,
        rampPct: ramps[yrIdx],
        benefit: yrBenefit,
        friction: yrFriction,
        tco: yrTco,
        netValue: yrNet,
        pvNetValue: yrPvNet
      });
    }

    npv3Year = roundTo(npv3Year, 0);
    var roi3YearPct = pvCosts3Year > 0
      ? roundTo(((pvBenefits3Year - pvCosts3Year) / pvCosts3Year) * 100, 1)
      : 0;

    // Commercial Model Switch: IT Services Contract Economics
    var billableHourlyRate = parseStrictNumber(merged.billableHourlyRate);
    var baselineBillableHours = teamSize * annualHoursPerFte * 0.80;
    var baselineServiceRevenue = roundTo(baselineBillableHours * billableHourlyRate, 0);
    var netProductiveHoursSaved = Math.max(0, riskAdjustedHours - seniorReviewOverloadHours - defectRefactorHours);
    var hoursSpent = Math.max(1, baselineBillableHours - netProductiveHoursSaved);
    var savedShare = baselineBillableHours > 0 ? netProductiveHoursSaved / baselineBillableHours : 0;

    var tmRevenue = roundTo(hoursSpent * billableHourlyRate, 0);
    var tmRevenueErosion = Math.max(0, baselineServiceRevenue - tmRevenue);
    var tmDeliveryCost = totalPayroll + totalTcoAnnual;
    var tmMarginPct = tmRevenue > 0 ? roundTo(((tmRevenue - tmDeliveryCost) / tmRevenue) * 100, 1) : 0;

    var fixedDiscountShare = Math.min(0.05, savedShare * 0.35);
    var fixedPriceRevenue = roundTo(baselineServiceRevenue * (1 - fixedDiscountShare), 0);
    var fixedPriceDeliveryCost = roundTo(totalPayroll * (hoursSpent / baselineBillableHours) + totalTcoAnnual, 0);
    var fixedPriceMarginPct = fixedPriceRevenue > 0
      ? roundTo(((fixedPriceRevenue - fixedPriceDeliveryCost) / fixedPriceRevenue) * 100, 1)
      : 0;
    var fixedEffectiveHourlyRate = roundTo(fixedPriceRevenue / hoursSpent, 2);

    var outcomePodRevenue = roundTo(baselineServiceRevenue + netProductiveHoursSaved * 0.75 * billableHourlyRate, 0);
    var outcomePodDeliveryCost = totalPayroll + totalTcoAnnual;
    var outcomePodMarginPct = outcomePodRevenue > 0
      ? roundTo(((outcomePodRevenue - outcomePodDeliveryCost) / outcomePodRevenue) * 100, 1)
      : 0;
    var outcomeEffectiveHourlyRate = roundTo(outcomePodRevenue / hoursSpent, 2);

    var itServices = {
      billableHourlyRate: billableHourlyRate,
      baselineBillableHours: roundTo(baselineBillableHours, 0),
      netProductiveHoursSaved: roundTo(netProductiveHoursSaved, 1),
      baselineServiceRevenue: baselineServiceRevenue,
      tm: {
        revenue: tmRevenue,
        deliveryCost: tmDeliveryCost,
        grossMarginPct: tmMarginPct,
        effectiveHourlyRate: billableHourlyRate,
        revenueErosion: tmRevenueErosion
      },
      fixedPrice: {
        revenue: fixedPriceRevenue,
        deliveryCost: fixedPriceDeliveryCost,
        grossMarginPct: fixedPriceMarginPct,
        effectiveHourlyRate: fixedEffectiveHourlyRate,
        marginLiftVsTmPts: roundTo(fixedPriceMarginPct - tmMarginPct, 1)
      },
      outcomePod: {
        revenue: outcomePodRevenue,
        deliveryCost: outcomePodDeliveryCost,
        grossMarginPct: outcomePodMarginPct,
        effectiveHourlyRate: outcomeEffectiveHourlyRate,
        marginLiftVsTmPts: roundTo(outcomePodMarginPct - tmMarginPct, 1)
      }
    };

    var breakEvenWauPct = null;
    var sensitivity = null;

    if (!opts.skipSensitivity) {
      var baseClone = Object.assign({}, merged, {
        engagementName: engagementName,
        currency: currency,
        commercialMode: commercialMode,
        deliveryMaturity: deliveryMaturity
      });

      var atZero = calculatePhaseWeightedFunnel(Object.assign({}, baseClone, { wauPct: 0 }), { skipSensitivity: true });
      if (atZero.stage4.steadyStateNetValue >= 0) {
        breakEvenWauPct = 0;
      } else {
        var atFull = calculatePhaseWeightedFunnel(Object.assign({}, baseClone, { wauPct: 100 }), { skipSensitivity: true });
        if (atFull.stage4.steadyStateNetValue < 0) {
          breakEvenWauPct = null;
        } else {
          var lo = 0;
          var hi = 100;
          for (var iter = 0; iter < 22; iter++) {
            var mid = (lo + hi) / 2;
            var probe = calculatePhaseWeightedFunnel(Object.assign({}, baseClone, { wauPct: mid }), { skipSensitivity: true });
            if (probe.stage4.steadyStateNetValue >= 0) {
              hi = mid;
            } else {
              lo = mid;
            }
          }
          breakEvenWauPct = roundTo(hi, 1);
        }
      }

      var consRes = calculatePhaseWeightedFunnel(Object.assign({}, baseClone, {
        wauPct: clamp(wauPct - 15, 20, 100),
        recapturePct: Math.min(recapturePct, 35),
        riskHaircutPct: Math.max(riskHaircutPct, 15),
        deliveryMaturity: 'low'
      }), { skipSensitivity: true });

      var highRes = calculatePhaseWeightedFunnel(Object.assign({}, baseClone, {
        wauPct: clamp(Math.max(wauPct + 15, 75), 20, 100),
        recapturePct: Math.max(recapturePct, 65),
        riskHaircutPct: Math.min(riskHaircutPct, 5),
        deliveryMaturity: 'high'
      }), { skipSensitivity: true });

      sensitivity = {
        conservative: {
          label: 'Conservative (Low Maturity)',
          wauPct: consRes.inputs.wauPct,
          recapturePct: consRes.inputs.recapturePct,
          deliveryMaturity: 'low',
          frictionTaxCost: consRes.stage3.frictionTaxCost,
          totalTcoAnnual: consRes.stage4.totalTcoAnnual,
          hardCashValue: consRes.stage4.hardCashValue,
          steadyStateNetValue: consRes.stage4.steadyStateNetValue,
          steadyStateRoiPct: consRes.stage4.steadyStateRoiPct,
          npv3Year: consRes.ramp3Year.npv3Year,
          paybackMonths: consRes.ramp3Year.paybackMonths
        },
        base: {
          label: 'Base (' + deliveryMaturity.charAt(0).toUpperCase() + deliveryMaturity.slice(1) + ')',
          wauPct: wauPct,
          recapturePct: recapturePct,
          deliveryMaturity: deliveryMaturity,
          frictionTaxCost: frictionTaxCost,
          totalTcoAnnual: totalTcoAnnual,
          hardCashValue: hardCashValue,
          steadyStateNetValue: steadyStateNetValue,
          steadyStateRoiPct: steadyStateRoiPct,
          npv3Year: npv3Year,
          paybackMonths: paybackMonths
        },
        highMaturity: {
          label: 'High-Maturity (Auto Gates)',
          wauPct: highRes.inputs.wauPct,
          recapturePct: highRes.inputs.recapturePct,
          deliveryMaturity: 'high',
          frictionTaxCost: highRes.stage3.frictionTaxCost,
          totalTcoAnnual: highRes.stage4.totalTcoAnnual,
          hardCashValue: highRes.stage4.hardCashValue,
          steadyStateNetValue: highRes.stage4.steadyStateNetValue,
          steadyStateRoiPct: highRes.stage4.steadyStateRoiPct,
          npv3Year: highRes.ramp3Year.npv3Year,
          paybackMonths: highRes.ramp3Year.paybackMonths
        }
      };
    }

    return {
      engagementName: engagementName,
      currency: currency,
      commercialMode: commercialMode,
      deliveryMaturity: deliveryMaturity,
      inputs: Object.assign({}, merged, {
        engagementName: engagementName,
        currency: currency,
        commercialMode: commercialMode,
        deliveryMaturity: deliveryMaturity
      }),
      workforce: {
        teamSize: teamSize,
        seniorCount: seniorCount,
        midCount: midCount,
        juniorCount: juniorCount,
        totalPayroll: totalPayroll,
        blendedAnnualCost: blendedAnnualCost,
        blendedHourlyRate: blendedHourlyRate,
        seniorHourlyRate: seniorHourlyRate,
        juniorHourlyRate: juniorHourlyRate,
        juniorMidToSeniorRatio: juniorMidToSeniorRatio
      },
      stage1: {
        phases: phaseBreakdown,
        totalGrossSavedHours: roundTo(totalGrossSavedHours, 1),
        weeklyHoursSavedPerSeat: weeklyHoursSavedPerSeat,
        weeklyHoursSavedPerActiveUser: weeklyHoursSavedPerActiveUser,
        grossStage1Value: grossStage1Value
      },
      stage2: {
        recapturePct: recapturePct,
        riskHaircutPct: riskHaircutPct,
        recapturedHours: roundTo(recapturedHours, 1),
        riskAdjustedHours: roundTo(riskAdjustedHours, 1),
        fteCapacityUnlocked: fteCapacityUnlocked,
        stage2RecapturedValue: stage2RecapturedValue
      },
      stage3: {
        maturityLabel: maturityProfile.label,
        reworkDragPct: maturityProfile.reworkDragPct,
        pyramidLoadFactor: roundTo(pyramidLoadFactor, 2),
        seniorReviewOverloadHours: roundTo(seniorReviewOverloadHours, 1),
        seniorReviewDragCost: seniorReviewDragCost,
        defectRefactorHours: roundTo(defectRefactorHours, 1),
        defectRefactorCost: defectRefactorCost,
        frictionTaxCost: frictionTaxCost,
        seniorReviewCapacitySharePct: seniorReviewCapacitySharePct,
        seniorOverloadAlert: seniorOverloadAlert
      },
      stage4: {
        seatsAnnual: seatsAnnual,
        tokensAnnual: tokensAnnual,
        ciToolingAnnual: ciToolingAnnual,
        sharedAiInfraAnnual: sharedAiInfraAnnual,
        trainingEnablementAnnual: roundTo(trainingEnablementAnnual, 0),
        governanceAnnual: roundTo(governanceAnnual, 0),
        totalTcoAnnual: totalTcoAnnual,
        monthlyTcoPerDev: monthlyTcoPerDev,
        claimedAvoidedHireHours: roundTo(claimedAvoidedHireHours, 1),
        realizedAvoidedJuniorFtes: realizedAvoidedJuniorFtes,
        avoidedHiringCash: avoidedHiringCash,
        avoidedContractorAnnual: roundTo(avoidedContractorAnnual, 0),
        toolConsolidationAnnual: roundTo(toolConsolidationAnnual, 0),
        hardCashValue: hardCashValue,
        redeployedSoftHours: roundTo(redeployedSoftHours, 1),
        softCapacityValue: softCapacityValue,
        grossEconomicValue: grossEconomicValue,
        steadyStateNetValue: steadyStateNetValue,
        hardCashOnlyNetValue: hardCashOnlyNetValue,
        steadyStateRoiPct: steadyStateRoiPct
      },
      ramp3Year: {
        discountRatePct: discountRatePct,
        years: years,
        npv3Year: npv3Year,
        roi3YearPct: roi3YearPct,
        paybackMonths: paybackMonths
      },
      itServices: itServices,
      cfoModel: cfoModel,
      breakEvenWauPct: breakEvenWauPct,
      sensitivity: sensitivity
    };
  }

  /**
   * Generates a CFO & Delivery Executive Memo in Markdown from funnel results.
   */
  function generateFunnelMarkdown(res) {
    if (!res) return '';
    var c = res.currency;
    var lines = [
      '# CFO & Delivery ROI Brief: ' + res.engagementName,
      '',
      '- **Commercial Mode:** ' + (res.commercialMode === 'it_services' ? 'IT Services / System Integrator' : 'Product Engineering Organization'),
      '- **Workforce Mix:** ' + res.workforce.teamSize + ' FTEs (' + res.workforce.seniorCount + ' Sr / ' + res.workforce.midCount + ' Mid / ' + res.workforce.juniorCount + ' Jr) · Payroll ' + formatCurrency(res.workforce.totalPayroll, c) + '/yr (Blended ' + formatCurrency(res.workforce.blendedHourlyRate, c) + '/hr)',
      '- **Adoption & Maturity:** ' + res.inputs.wauPct + '% WAU · ' + res.stage2.recapturePct + '% Recapture · −' + res.stage2.riskHaircutPct + '% Risk Haircut · Maturity `' + res.deliveryMaturity + '`',
      '- **Break-Even WAU %:** ' + (res.breakEvenWauPct === null ? 'Not achievable at 100% WAU' : res.breakEvenWauPct + '% WAU'),
      '',
      '## 4-Stage Value Funnel (Steady-State Annual)',
      '| Funnel Stage | Hours / Yr | Financial Impact | Notes |',
      '| :--- | :--- | :--- | :--- |',
      '| 1. SDLC Phase-Weighted Gross Savings | ' + res.stage1.totalGrossSavedHours + ' hrs | ' + formatCurrency(res.stage1.grossStage1Value, c) + ' | ' + res.stage1.weeklyHoursSavedPerSeat + ' hrs/wk per seat (' + res.stage1.weeklyHoursSavedPerActiveUser + ' hrs/wk active) |',
      '| 2. Recaptured & Risk-Adjusted Capacity | ' + res.stage2.riskAdjustedHours + ' hrs | ' + formatCurrency(res.stage2.stage2RecapturedValue, c) + ' | ' + res.stage2.fteCapacityUnlocked + ' FTEs unlocked |',
      '| 3. Downstream Friction Tax (`C_rework`) | −' + roundTo(res.stage3.seniorReviewOverloadHours + res.stage3.defectRefactorHours, 1) + ' hrs | −' + formatCurrency(res.stage3.frictionTaxCost, c) + ' | Senior PR drag ' + formatCurrency(res.stage3.seniorReviewDragCost, c) + ' + Defect/refactor ' + formatCurrency(res.stage3.defectRefactorCost, c) + ' |',
      '| 4a. All-In AI TCO (`C_TCO`) | — | −' + formatCurrency(res.stage4.totalTcoAnnual, c) + ' | ' + formatCurrency(res.stage4.monthlyTcoPerDev, c) + '/dev/mo (Seats + Tokens + CI + Training + Gov) |',
      '| **4b. Steady-State Net Value** | — | **' + formatCurrency(res.stage4.steadyStateNetValue, c) + ' (' + res.stage4.steadyStateRoiPct + '% ROI)** | Hard Cash ' + formatCurrency(res.stage4.hardCashValue, c) + ' + Soft Capacity ' + formatCurrency(res.stage4.softCapacityValue, c) + ' |',
      '',
      '## Dual-Bucket Value Split (Anti-Double-Counted)',
      '- **Hard Cash Value (`S_hard`):** ' + formatCurrency(res.stage4.hardCashValue, c) + ' (Avoided Junior Hiring ' + formatCurrency(res.stage4.avoidedHiringCash, c) + ' [' + res.stage4.realizedAvoidedJuniorFtes + ' FTEs] + Contractors ' + formatCurrency(res.stage4.avoidedContractorAnnual, c) + ' + Tool Consolidation ' + formatCurrency(res.stage4.toolConsolidationAnnual, c) + ')',
      '- **Soft Capacity Value:** ' + formatCurrency(res.stage4.softCapacityValue, c) + ' (' + res.stage4.redeployedSoftHours + ' redeployed eng hrs)',
      '- **Senior Review Load Alert:** ' + (res.stage3.seniorOverloadAlert ? 'ALERT — ' + res.stage3.seniorReviewCapacitySharePct + '% of senior review capacity consumed by AI PRs' : 'Healthy (' + res.stage3.seniorReviewCapacitySharePct + '% of senior review capacity)'),
      ''
    ];

    if (res.commercialMode === 'it_services') {
      lines.push('## IT Services Contract Economics (@ ' + formatCurrency(res.itServices.billableHourlyRate, c) + '/hr)');
      lines.push('| Contract Model | Annual Revenue | Delivery Cost | Gross Margin % | Effective $/hr |');
      lines.push('| :--- | :--- | :--- | :--- | :--- |');
      lines.push('| Time & Materials (T&M) | ' + formatCurrency(res.itServices.tm.revenue, c) + ' | ' + formatCurrency(res.itServices.tm.deliveryCost, c) + ' | ' + res.itServices.tm.grossMarginPct + '% | ' + formatCurrency(res.itServices.tm.effectiveHourlyRate, c) + ' |');
      lines.push('| Fixed-Price SOW | ' + formatCurrency(res.itServices.fixedPrice.revenue, c) + ' | ' + formatCurrency(res.itServices.fixedPrice.deliveryCost, c) + ' | ' + res.itServices.fixedPrice.grossMarginPct + '% | ' + formatCurrency(res.itServices.fixedPrice.effectiveHourlyRate, c) + ' |');
      lines.push('| Outcome-Based AI Pod | ' + formatCurrency(res.itServices.outcomePod.revenue, c) + ' | ' + formatCurrency(res.itServices.outcomePod.deliveryCost, c) + ' | ' + res.itServices.outcomePod.grossMarginPct + '% | ' + formatCurrency(res.itServices.outcomePod.effectiveHourlyRate, c) + ' |');
      lines.push('- **T&M Revenue at Risk from Task Compression:** ' + formatCurrency(res.itServices.tm.revenueErosion, c) + '/yr');
    } else {
      lines.push('## 3-Year TEI Ramp & NPV (@ ' + res.ramp3Year.discountRatePct + '% Discount Rate)');
      lines.push('- **3-Year NPV:** ' + formatCurrency(res.ramp3Year.npv3Year, c) + ' | **PV ROI:** ' + res.ramp3Year.roi3YearPct + '% | **Payback:** ' + (res.ramp3Year.paybackMonths === null ? '> 36 months' : res.ramp3Year.paybackMonths + ' months'));
      lines.push('| Year | Ramp % | Gross Value | Friction Tax | All-In TCO | Net Cash Flow | PV Net |');
      lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | :--- |');
      for (var y = 0; y < res.ramp3Year.years.length; y++) {
        var yr = res.ramp3Year.years[y];
        lines.push('| Year ' + yr.year + ' | ' + yr.rampPct + '% | ' + formatCurrency(yr.benefit, c) + ' | −' + formatCurrency(yr.friction, c) + ' | −' + formatCurrency(yr.tco, c) + ' | ' + formatCurrency(yr.netValue, c) + ' | ' + formatCurrency(yr.pvNetValue, c) + ' |');
      }
    }

    if (res.cfoModel) {
      var cm = res.cfoModel;
      lines.push('');
      lines.push('## CFO-Ready 35/65 + DORA Bridge Model');
      lines.push('- **Gross Productivity Value (35% @ ' + cm.gain35Pct + '% / 65% @ ' + cm.gain65Pct + '%):** ' + formatCurrency(cm.rawGrossValue, c) + (cm.conservativeModeEnabled ? ' × R=' + cm.realizationFactor + ' → ' + formatCurrency(cm.effectiveGrossValue, c) : ''));
      lines.push('- **J-Curve Dip Cost (' + cm.jCurveDipPct + '% × ' + cm.jCurveDipMonths + ' mo):** −' + formatCurrency(cm.jCurveDipCost, c));
      lines.push('- **Instability Tax / Savings (CFR ' + cm.cfrBeforePct + '% → ' + cm.cfrAfterPct + '%, ' + cm.deploysPerYear + ' deploys/yr, ' + cm.mttrHours + 'h MTTR):** ' + (cm.instabilityTax >= 0 ? '−' + formatCurrency(cm.instabilityTax, c) : '+' + formatCurrency(Math.abs(cm.instabilityTax), c)));
      if (cm.throughputRevenueEnabled) {
        lines.push('- **Throughput Revenue Impact (Optional Toggle):** +' + formatCurrency(cm.throughputRevenueValue, c));
      }
      lines.push('- **All-In AI Investment:** −' + formatCurrency(cm.totalInvestment, c) + ' (' + formatCurrency(cm.monthlyAllInPerDev, c) + '/dev/mo; cap ≤ ' + formatCurrency(cm.capPerDevMo, c) + ')');
      lines.push('- **CFO Net Annual Benefit:** **' + formatCurrency(cm.netAnnualBenefit, c) + ' (' + cm.roiPct + '% ROI)** | **Payback:** ' + (cm.paybackMonths === null ? 'N/A' : cm.paybackMonths + ' months'));
    }

    if (res.sensitivity) {
      lines.push('');
      lines.push('## 3-Scenario Sensitivity Band');
      lines.push('| Scenario | WAU | Recapture | Maturity | Friction Tax | Steady Net Value | ROI % | Payback |');
      lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |');
      var bands = [res.sensitivity.conservative, res.sensitivity.base, res.sensitivity.highMaturity];
      for (var b = 0; b < bands.length; b++) {
        var s = bands[b];
        lines.push('| ' + s.label + ' | ' + s.wauPct + '% | ' + s.recapturePct + '% | ' + s.deliveryMaturity + ' | −' + formatCurrency(s.frictionTaxCost, c) + ' | ' + formatCurrency(s.steadyStateNetValue, c) + ' | ' + s.steadyStateRoiPct + '% | ' + (s.paybackMonths === null ? '>36 mo' : s.paybackMonths + ' mo') + ' |');
      }
    }

    return lines.join('\n');
  }

  return {
    AI_SPEND_CAP_USD_PER_DEV_MO: AI_SPEND_CAP_USD_PER_DEV_MO,
    CURRENCY_CONFIG: CURRENCY_CONFIG,
    DEFAULT_PHASES: DEFAULT_PHASES,
    DEFAULT_FUNNEL_PHASES: DEFAULT_FUNNEL_PHASES,
    FUNNEL_MATURITY_PROFILES: FUNNEL_MATURITY_PROFILES,
    ROUTING_PROFILES: ROUTING_PROFILES,
    formatCurrency: formatCurrency,
    validateSowInputs: validateSowInputs,
    validateFunnelInputs: validateFunnelInputs,
    calculateAmdahlDelivery: calculateAmdahlDelivery,
    calculateBenchmarkComparison: calculateBenchmarkComparison,
    calculateSowEstimate: calculateSowEstimate,
    calculateCfoRoi: calculateCfoRoi,
    calculatePhaseWeightedFunnel: calculatePhaseWeightedFunnel,
    calculateTokenFinOps: calculateTokenFinOps,
    evaluateProcessDiagnostic: evaluateProcessDiagnostic,
    generateSowMarkdown: generateSowMarkdown,
    generateClientSowMarkdown: generateClientSowMarkdown,
    generateSowBlurb: generateSowBlurb,
    generateFunnelMarkdown: generateFunnelMarkdown,
    generateRoadmapMarkdown: generateRoadmapMarkdown
  };
}));
