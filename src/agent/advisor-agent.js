(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AiRoiAdvisor = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CURRENCY_OPTIONS = [
    { value: 'USD', label: 'USD ($)' },
    { value: 'INR', label: 'INR (₹)' },
    { value: 'EUR', label: 'EUR (€)' },
    { value: 'GBP', label: 'GBP (£)' }
  ];

  var TOOL_SCHEMAS = {
    sow: {
      id: 'sow',
      title: 'Tool 1: Short-Term SOW Estimator',
      plainTitle: 'Price a client project (SOW)',
      engineFn: 'calculateSowEstimate',
      slots: [
        {
          key: 'currency',
          label: 'Currency',
          type: 'enum',
          required: true,
          options: CURRENCY_OPTIONS,
          question: 'Which currency will you quote this project in?',
          help: 'Pick the currency used for developer costs and the client quote.'
        },
        {
          key: 'baselineEffortPM',
          label: 'Baseline Effort (Person-Months)',
          type: 'number',
          required: true,
          min: 0.1,
          max: 10000,
          question: 'Without AI, how many person-months would this take? (e.g. 6 people x 4 months = 24)',
          help: '1 person-month = 1 person working full-time for 1 month.',
          examples: 'Examples: 12, 24, 48'
        },
        {
          key: 'teamSize',
          label: 'Team Size (Developers)',
          type: 'integer',
          required: true,
          min: 1,
          max: 500,
          question: 'How many developers will work on this project?',
          help: 'Enter a whole number of developers assigned to this SOW.',
          examples: 'Examples: 4, 6, 10'
        },
        {
          key: 'monthlyLoadedRate',
          label: 'Monthly Loaded Cost / Dev',
          type: 'number',
          required: true,
          exclusiveMin: 0,
          question: function (slots) {
            var cur = slots.currency || 'USD';
            return 'What is the full monthly cost of one developer (salary + benefits + overhead) in ' + cur + '?';
          },
          help: 'Use fully loaded monthly cost per developer (salary, benefits, payroll tax, overhead), not just base pay.',
          examples: 'Examples: 12500 (USD), 300000 (INR)'
        },
        {
          key: 'codebaseType',
          label: 'Codebase Profile',
          type: 'enum',
          required: true,
          options: [
            { value: 'greenfield', label: 'Brand-new project' },
            { value: 'modern', label: 'Existing, reasonably modern code' },
            { value: 'legacy', label: 'Old or legacy monolith' }
          ],
          question: 'What kind of codebase will the team work in?',
          help: 'Older monoliths slow AI down because context is harder and automated tests are often missing.'
        },
        {
          key: 'pipelineMaturity',
          label: 'CI / Test Automation',
          type: 'enum',
          required: true,
          options: [
            { value: 'high', label: 'Automated tests + CI + review bots' },
            { value: 'medium', label: 'Basic CI, some tests' },
            { value: 'low', label: 'Mostly manual testing' }
          ],
          question: 'How automated is your testing and CI pipeline?',
          help: 'Without automated checks, faster coding creates PR review traffic jams and escaped bugs.'
        },
        {
          key: 'rolloutStage',
          label: 'Team AI Rollout Stage',
          type: 'enum',
          required: true,
          options: [
            { value: 'cold_start', label: 'Team just starting AI tools (0-3 mo)' },
            { value: 'ramping', label: '3-6 months in' },
            { value: 'steady_state', label: '6+ months, comfortable' }
          ],
          question: 'How experienced is this team with AI coding tools?',
          help: 'Teams in months 0-3 hit a J-curve learning dip, so early client discounts protect margin.'
        },
        {
          key: 'sowName',
          label: 'SOW / Project Name',
          type: 'text',
          required: false,
          default: 'Untitled SOW Engagement',
          question: 'What would you like to name this SOW?',
          help: 'Optional label for your exported brief.'
        },
        {
          key: 'targetMarginPct',
          label: 'Target Gross Margin (%)',
          type: 'number',
          required: false,
          min: 0,
          max: 70,
          default: 25,
          question: 'What target gross margin (%) do you want to protect?',
          help: 'Standard services gross margin target (0-70%).'
        },
        {
          key: 'riskContingencyPct',
          label: 'Rework Contingency (%)',
          type: 'number',
          required: false,
          min: 0,
          max: 40,
          default: 10,
          question: 'What rework contingency (%) should be reserved?',
          help: 'Buffer for AI-related rework or defects (0-40%).'
        },
        {
          key: 'codingSpeedup',
          label: 'Raw AI Coding Speedup (x)',
          type: 'number',
          required: false,
          min: 1.0,
          max: 6.0,
          default: 3.0,
          question: 'What raw coding-only speedup (1.0x to 6.0x) do you expect?',
          help: 'Coding is ~35% of SDLC; 3.0x raw coding speedup translates to ~30% total delivery lift.'
        },
        {
          key: 'beyondCodingEnabled',
          label: 'Beyond-Coding AI (PRDs, QA, Review)',
          type: 'boolean',
          required: false,
          default: true,
          question: 'Will the team also use AI for specs, test generation, and PR pre-review?',
          help: 'Compresses the 65% non-coding SDLC phases.'
        },
        {
          key: 'aiCostPerDevMo',
          label: 'AI Code-Gen Spend / Dev / Mo',
          type: 'number',
          required: false,
          min: 0,
          default: function (slots, engine) {
            var cur = (slots && slots.currency) || 'USD';
            var fx = engine && engine.CURRENCY_CONFIG && engine.CURRENCY_CONFIG[cur]
              ? engine.CURRENCY_CONFIG[cur].fxPerUsd
              : 1;
            return Math.round(210 * fx);
          },
          question: function (slots) {
            var cur = slots.currency || 'USD';
            return 'What is the monthly AI coding tool spend per developer in ' + cur + '?';
          },
          help: 'Covers seats + code-gen tokens (60% share of total AI program budget).'
        },
        {
          key: 'enablementSplitPct',
          label: 'Platform/QA Budget Split (%)',
          type: 'number',
          required: false,
          min: 0,
          max: 70,
          default: 40,
          question: 'What % of total AI program budget goes to platform safety, QA, and gateway?',
          help: 'Recommended split is 40% platform/QA alongside 60% code generation.'
        }
      ]
    },

    finops: {
      id: 'finops',
      title: 'Tool 2: AI Spend & Model Routing (FinOps)',
      plainTitle: "Control my team's AI tool spend",
      engineFn: 'calculateTokenFinOps',
      slots: [
        {
          key: 'teamSize',
          label: 'Team Size (Developers)',
          type: 'integer',
          required: true,
          min: 1,
          max: 5000,
          question: 'How many developers are on the team?',
          help: 'Whole number of developers using AI tools.',
          examples: 'Examples: 10, 25, 50'
        },
        {
          key: 'routingProfile',
          label: 'Model Routing Strategy',
          type: 'enum',
          required: true,
          options: [
            { value: 'all_frontier', label: 'Everyone uses the most powerful model' },
            { value: 'balanced_tiered', label: 'Mix: cheap models for routine, frontier for hard (recommended)' },
            { value: 'cost_optimized', label: 'Mostly cheap models' }
          ],
          question: 'How does your team choose which AI model to run?',
          help: 'Routing routine work to small/fast models avoids $60/day frontier bills.'
        },
        {
          key: 'loadedSalaryAnnual',
          label: 'Annual Loaded Cost / Dev (USD)',
          type: 'number',
          required: true,
          exclusiveMin: 0,
          question: 'What is the average annual loaded cost per developer in USD? (e.g. 150000)',
          help: 'Annual salary + benefits + overhead in USD. Used to compare AI spend to avoided hiring value.',
          examples: 'Examples: 120000, 150000, 180000'
        },
        {
          key: 'contextHygieneEnabled',
          label: 'Shared Context Files (AGENTS.md / MCP)',
          type: 'boolean',
          required: true,
          question: 'Does the team keep shared AI context files like AGENTS.md?',
          help: 'Shared repo instructions cut wasted AI retries and context bloat by ~25%.'
        },
        {
          key: 'workdaysPerMonth',
          label: 'Workdays / Month',
          type: 'integer',
          required: false,
          min: 10,
          max: 26,
          default: 21,
          question: 'How many workdays per month should be modeled? (10-26)',
          help: 'Standard month is 21 workdays.'
        },
        {
          key: 'baseSeatCostPerDevMo',
          label: 'Base Seat Cost / Dev / Mo (USD)',
          type: 'number',
          required: false,
          min: 0,
          default: 20,
          question: 'What is the fixed monthly seat license per developer in USD?',
          help: 'Fixed IDE/assistant seat cost before variable token usage.'
        },
        {
          key: 'tier1Daily',
          label: 'Small Model Daily Token Cost (USD)',
          type: 'number',
          required: false,
          min: 0,
          default: 4,
          question: 'Estimated daily token spend on Small/Fast models in USD?',
          help: 'Default $4/day.'
        },
        {
          key: 'tier2Daily',
          label: 'Mid-Tier Model Daily Token Cost (USD)',
          type: 'number',
          required: false,
          min: 0,
          default: 14,
          question: 'Estimated daily token spend on Mid-Tier models in USD?',
          help: 'Default $14/day.'
        },
        {
          key: 'tier3Daily',
          label: 'Frontier Model Daily Token Cost (USD)',
          type: 'number',
          required: false,
          min: 0,
          default: 60,
          question: 'Estimated daily token spend on Frontier models in USD?',
          help: 'Default $60/day.'
        }
      ]
    },

    funnel: {
      id: 'funnel',
      title: 'Tool 3: Phase-Weighted Value Funnel (CFO)',
      plainTitle: 'Build a business case for CFO/leadership',
      engineFn: 'calculatePhaseWeightedFunnel',
      slots: [
        {
          key: 'commercialMode',
          label: 'Organization Type',
          type: 'enum',
          required: true,
          options: [
            { value: 'product', label: 'We build our own product' },
            { value: 'it_services', label: 'We sell engineering services to clients' }
          ],
          question: 'Does your engineering org build its own product, or sell services to clients?',
          help: 'Product orgs measure 3-year NPV and payback; IT services also track T&M vs fixed-price/pod margins.'
        },
        {
          key: 'currency',
          label: 'Currency',
          type: 'enum',
          required: true,
          options: CURRENCY_OPTIONS,
          question: 'Which currency are your payroll and budget figures in?',
          help: 'All annual salaries, tooling costs, and savings will use this currency.'
        },
        {
          key: 'seniorCount',
          label: 'Senior Engineers (Count)',
          type: 'integer',
          required: true,
          min: 0,
          max: 5000,
          question: 'How many Senior engineers are in this group? (0 or more)',
          help: 'Used to check whether senior engineers get overloaded reviewing AI-generated PRs.'
        },
        {
          key: 'midCount',
          label: 'Mid-Level Engineers (Count)',
          type: 'integer',
          required: true,
          min: 0,
          max: 5000,
          question: 'How many Mid-Level engineers are in this group? (0 or more)',
          help: 'Whole number of mid-level engineers.'
        },
        {
          key: 'juniorCount',
          label: 'Junior Engineers (Count)',
          type: 'integer',
          required: true,
          min: 0,
          max: 5000,
          question: 'How many Junior engineers are in this group? (0 or more)',
          help: 'More junior/mid engineers per senior increases PR review load.'
        },
        {
          key: 'seniorAnnualCost',
          label: 'Senior Annual Loaded Cost',
          type: 'number',
          required: true,
          exclusiveMin: 0,
          typicalUsd: 190000,
          question: function (slots) {
            return 'What is the annual burdened cost per Senior engineer in ' + (slots.currency || 'USD') + '?';
          },
          help: 'Total annual cost including salary, benefits, and overhead.'
        },
        {
          key: 'midAnnualCost',
          label: 'Mid-Level Annual Loaded Cost',
          type: 'number',
          required: true,
          exclusiveMin: 0,
          typicalUsd: 150000,
          question: function (slots) {
            return 'What is the annual burdened cost per Mid-Level engineer in ' + (slots.currency || 'USD') + '?';
          },
          help: 'Total annual cost per mid-level engineer.'
        },
        {
          key: 'juniorAnnualCost',
          label: 'Junior Annual Loaded Cost',
          type: 'number',
          required: true,
          exclusiveMin: 0,
          typicalUsd: 110000,
          question: function (slots) {
            return 'What is the annual burdened cost per Junior engineer in ' + (slots.currency || 'USD') + '?';
          },
          help: 'Total annual cost per junior engineer.'
        },
        {
          key: 'wauPct',
          label: 'Weekly Active AI Users (%)',
          type: 'number',
          required: true,
          min: 0,
          max: 100,
          question: 'What % of engineers use AI tools at least weekly? (0-100)',
          help: 'Only active weekly users generate time savings; licenses still cost money for everyone.',
          examples: 'Examples: 50, 60, 80'
        },
        {
          key: 'deliveryMaturity',
          label: 'CI & Review Maturity',
          type: 'enum',
          required: true,
          options: [
            { value: 'low', label: 'Low (Manual QA / Weak CI)' },
            { value: 'moderate', label: 'Moderate (Standard CI / Human PRs)' },
            { value: 'high', label: 'High (Auto Gates + AI PR Pre-Review)' }
          ],
          question: 'How mature are your automated CI tests and PR review gates?',
          help: 'Low maturity creates high rework drag (28%) and heavy senior PR review tax.'
        },
        {
          key: 'billableHourlyRate',
          label: 'Client Billable Rate / Hr',
          type: 'number',
          required: true,
          requiredWhen: { key: 'commercialMode', value: 'it_services' },
          exclusiveMin: 0,
          question: function (slots) {
            return 'What average hourly rate do you bill clients in ' + (slots.currency || 'USD') + '?';
          },
          help: 'Required for IT Services mode to compare T&M revenue erosion vs fixed-price and outcome pods.'
        },
        {
          key: 'avoidedJuniorHires',
          label: 'Avoided Junior Hires (FTEs)',
          type: 'number',
          required: true,
          min: 0,
          noneValue: 0,
          question: 'How many planned junior hires (FTEs) will AI realistically let you avoid? (Enter 0 if none)',
          help: 'Only count actual headcount budget you will not hire — this is treated as hard cash savings.'
        },
        {
          key: 'avoidedContractorAnnual',
          label: 'Avoided Contractor Spend / Yr',
          type: 'number',
          required: true,
          min: 0,
          noneValue: 0,
          question: function (slots) {
            return 'How much annual contractor spend in ' + (slots.currency || 'USD') + ' will AI replace? (Enter 0 if none)';
          },
          help: 'Hard cash reduction in external contractor budget per year.'
        },
        {
          key: 'toolConsolidationAnnual',
          label: 'Tool Consolidation Savings / Yr',
          type: 'number',
          required: true,
          min: 0,
          noneValue: 0,
          question: function (slots) {
            return 'How much annual spend in ' + (slots.currency || 'USD') + ' will you save by retiring overlapping tools? (Enter 0 if none)';
          },
          help: 'Hard cash saved by cancelling legacy dev tools.'
        },
        {
          key: 'recapturePct',
          label: 'Productivity Recapture Rate (%)',
          type: 'number',
          required: false,
          min: 0,
          max: 100,
          default: 50,
          question: 'What % of saved coding/testing time turns into real work (vs meetings/context switching)?',
          help: 'Conservative benchmark is 50%.'
        },
        {
          key: 'riskHaircutPct',
          label: 'Risk Haircut (%)',
          type: 'number',
          required: false,
          min: 0,
          max: 60,
          default: 10,
          question: 'What conservative risk haircut (%) should apply to recaptured hours?',
          help: 'Default 10%.'
        }
      ]
    }
  };

  function roundTo(val, decimals) {
    var factor = Math.pow(10, decimals || 0);
    return Math.round(val * factor) / factor;
  }

  function clone(obj) {
    return Object.assign({}, obj || {});
  }

  /**
   * Parses natural-language numbers with currency symbols, commas, %, and k/m/lakh/crore suffixes.
   * Returns NaN on empty strings, non-numbers, or ranges like "10-20".
   */
  function normalizeNumber(raw) {
    if (raw === undefined || raw === null || typeof raw === 'boolean') return NaN;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    if (typeof raw !== 'string') return NaN;

    var s = raw.trim();
    if (!s) return NaN;

    // Reject explicit ranges or multi-option numeric answers (e.g. "10-20", "10 to 20", "5 or 6", "$10k-$20k")
    var rangePattern = /\d[\d,.\s]*(?:k|mn|million|m|lakhs|lakh|lacs|lac|l|crores|crore|cr)?\s*(?:-|–|—|\bto\b|\bor\b|\/)\s*[\$₹€£]?\s*\d/i;
    if (rangePattern.test(s)) return NaN;

    // Strip common currency symbols/codes and commas
    var cleaned = s
      .replace(/[\$₹€£]/g, ' ')
      .replace(/\b(?:usd|inr|eur|gbp|rs\.?)\b/gi, ' ')
      .replace(/(\d),(?=\d)/g, '$1')
      .trim();

    var unitMultipliers = {
      k: 1e3,
      m: 1e6,
      mn: 1e6,
      million: 1e6,
      l: 1e5,
      lac: 1e5,
      lacs: 1e5,
      lakh: 1e5,
      lakhs: 1e5,
      cr: 1e7,
      crore: 1e7,
      crores: 1e7
    };

    var strictMatch = cleaned.match(
      /^(?:about|approx\.?|around|~)?\s*(-?\d+(?:\.\d+)?)\s*(k|mn|million|m|lakhs|lakh|lacs|lac|l|crores|crore|cr)?\s*(?:%|percent|per\s*cent|x|devs?|developers?|engineers?|people|ftes?|months?|hrs?|hours?|pm|person-months?)?\s*$/i
    );

    if (strictMatch) {
      var base = Number(strictMatch[1]);
      if (!Number.isFinite(base)) return NaN;
      var suffix = strictMatch[2] ? strictMatch[2].toLowerCase() : '';
      return suffix ? base * unitMultipliers[suffix] : base;
    }

    // Fallback: single unambiguous number token anywhere in a short sentence (reject if >1 numbers appear)
    var tokenMatches = cleaned.match(/-?\d+(?:\.\d+)?(?:\s*(?:k|mn|million|m|lakhs|lakh|lacs|lac|l|crores|crore|cr)\b)?/gi);
    if (!tokenMatches || tokenMatches.length !== 1) return NaN;

    var singleMatch = tokenMatches[0].match(/^(-?\d+(?:\.\d+)?)\s*(k|mn|million|m|lakhs|lakh|lacs|lac|l|crores|crore|cr)?$/i);
    if (!singleMatch) return NaN;
    var num = Number(singleMatch[1]);
    if (!Number.isFinite(num)) return NaN;
    var unit = singleMatch[2] ? singleMatch[2].toLowerCase() : '';
    return unit ? num * unitMultipliers[unit] : num;
  }

  function getSlotDefault(slot, slots, engine) {
    if (!slot || slot.default === undefined) return undefined;
    if (typeof slot.default === 'function') {
      return slot.default(slots || {}, engine);
    }
    return slot.default;
  }

  function isSlotRequired(slot, slots) {
    if (!slot || !slot.required) return false;
    if (slot.requiredWhen) {
      var depVal = slots ? slots[slot.requiredWhen.key] : undefined;
      return depVal === slot.requiredWhen.value;
    }
    return true;
  }

  function getSchema(toolId) {
    return TOOL_SCHEMAS[toolId] || null;
  }

  function findSlot(toolId, key) {
    var schema = getSchema(toolId);
    if (!schema) return null;
    for (var i = 0; i < schema.slots.length; i++) {
      if (schema.slots[i].key === key) return schema.slots[i];
    }
    return null;
  }

  function parseAnswerForSlot(slot, text) {
    if (!slot) return { ok: false, reason: 'Unknown field.' };
    var raw = typeof text === 'string' ? text.trim() : String(text === undefined || text === null ? '' : text).trim();
    if (!raw) return { ok: false, reason: 'Please enter a response.' };

    if (slot.type === 'boolean') {
      var low = raw.toLowerCase();
      if (/^(yes|y|true|yeah|yep|sure|ok|enabled?|1)$/.test(low)) {
        return { ok: true, value: true };
      }
      if (/^(no|n|false|nope|nah|disabled?|0)$/.test(low)) {
        return { ok: true, value: false };
      }
      return { ok: false, reason: 'Please answer Yes or No.' };
    }

    if (slot.type === 'enum') {
      var opts = slot.options || [];
      var lower = raw.toLowerCase();

      // Currency symbol/word aliases
      if (slot.key === 'currency') {
        if (lower === '$' || /\bdollars?\b/.test(lower)) return { ok: true, value: 'USD' };
        if (lower === '₹' || /\b(?:rupees?|rs\.?)\b/.test(lower)) return { ok: true, value: 'INR' };
        if (lower === '€' || /\beuros?\b/.test(lower)) return { ok: true, value: 'EUR' };
        if (lower === '£' || /\bpounds?\b/.test(lower)) return { ok: true, value: 'GBP' };
      }

      // 1-based index selection
      if (/^\d+$/.test(lower)) {
        var idx = parseInt(lower, 10) - 1;
        if (idx >= 0 && idx < opts.length) {
          return { ok: true, value: opts[idx].value };
        }
        return { ok: false, reason: 'Please pick a number between 1 and ' + opts.length + '.' };
      }

      // Exact value match
      for (var i = 0; i < opts.length; i++) {
        if (opts[i].value.toLowerCase() === lower) {
          return { ok: true, value: opts[i].value };
        }
      }

      // Case-insensitive word/label match (must be unique)
      var matches = [];
      for (var j = 0; j < opts.length; j++) {
        var valText = opts[j].value.toLowerCase().replace(/_/g, ' ');
        var lblText = opts[j].label.toLowerCase();
        if (lblText === lower || valText === lower ||
          lblText.indexOf(lower) !== -1 || valText.indexOf(lower) !== -1 ||
          (lower.length >= 3 && lower.indexOf(valText) !== -1)) {
          matches.push(opts[j].value);
        }
      }
      if (matches.length === 1) {
        return { ok: true, value: matches[0] };
      }
      return { ok: false, reason: 'Please choose one of: ' + opts.map(function (o, k) { return (k + 1) + ') ' + o.label; }).join(', ') };
    }

    if (slot.type === 'integer' || slot.type === 'number') {
      var parsed = normalizeNumber(raw);
      if (!Number.isFinite(parsed)) {
        return { ok: false, reason: 'I could not read a single number (avoid ranges like 10-20).' };
      }
      if (slot.type === 'integer' && !Number.isInteger(parsed)) {
        return { ok: false, reason: slot.label + ' must be a whole number.' };
      }
      return { ok: true, value: parsed };
    }

    return { ok: true, value: raw };
  }

  function validateSlotValue(toolId, slot, value, slots, engine) {
    if (!slot) return { ok: false, reason: 'Unknown field.' };

    if (slot.type === 'boolean') {
      if (typeof value !== 'boolean') {
        return { ok: false, reason: slot.label + ' must be Yes or No.' };
      }
      return { ok: true, value: value };
    }

    if (slot.type === 'enum') {
      var allowed = (slot.options || []).map(function (o) { return o.value; });
      if (allowed.indexOf(value) === -1) {
        return { ok: false, reason: slot.label + ' must be one of: ' + allowed.join(', ') + '.' };
      }
      return { ok: true, value: value };
    }

    if (slot.type === 'text') {
      if (typeof value !== 'string' || !value.trim()) {
        return { ok: false, reason: slot.label + ' cannot be empty.' };
      }
      return { ok: true, value: value.trim() };
    }

    // Numeric / integer
    var num = typeof value === 'number' ? value : normalizeNumber(value);
    if (!Number.isFinite(num)) {
      return { ok: false, reason: slot.label + ' must be a valid number.' };
    }
    if (slot.type === 'integer' && !Number.isInteger(num)) {
      return { ok: false, reason: slot.label + ' must be a whole number.' };
    }

    // Reuse engine validators when available so rules & messages stay 100% aligned
    if (engine && toolId === 'sow' && typeof engine.validateSowInputs === 'function') {
      var sowProbe = {
        baselineEffortPM: 24,
        teamSize: 6,
        monthlyLoadedRate: 12500,
        targetMarginPct: 25,
        riskContingencyPct: 10,
        codingSpeedup: 3.0,
        aiCostPerDevMo: 210,
        enablementSplitPct: 40
      };
      sowProbe[slot.key] = num;
      var sowRes = engine.validateSowInputs(sowProbe);
      for (var si = 0; si < sowRes.errors.length; si++) {
        if (sowRes.errors[si].field === slot.key) {
          return { ok: false, reason: sowRes.errors[si].message };
        }
      }
    }

    if (engine && toolId === 'funnel' && typeof engine.validateFunnelInputs === 'function') {
      var funnelProbe = {
        seniorCount: slots && Number.isFinite(slots.seniorCount) ? slots.seniorCount : 5,
        midCount: slots && Number.isFinite(slots.midCount) ? slots.midCount : 5,
        juniorCount: slots && Number.isFinite(slots.juniorCount) ? slots.juniorCount : 5,
        seniorAnnualCost: 190000,
        midAnnualCost: 150000,
        juniorAnnualCost: 110000,
        annualHoursPerFte: 2000,
        wauPct: 60,
        recapturePct: 50,
        riskHaircutPct: 10,
        seatCostPerUserMo: 39,
        tokenOveragePerActiveMo: 140,
        ciToolingPerUserMo: 35,
        trainingEnablementAnnual: 30000,
        governanceAnnual: 20000,
        avoidedJuniorHires: 0,
        avoidedContractorAnnual: 0,
        toolConsolidationAnnual: 0,
        discountRatePct: 10,
        billableHourlyRate: 150
      };
      funnelProbe[slot.key] = num;
      var isHeadcountField = slot.key === 'seniorCount' || slot.key === 'midCount' || slot.key === 'juniorCount';
      if (isHeadcountField) {
        // Avoid false total=0 error before all 3 headcount slots are filled
        var hasS = slot.key === 'seniorCount' || (slots && slots.seniorCount !== undefined);
        var hasM = slot.key === 'midCount' || (slots && slots.midCount !== undefined);
        var hasJ = slot.key === 'juniorCount' || (slots && slots.juniorCount !== undefined);
        if (!hasS || !hasM || !hasJ) {
          funnelProbe[slot.key === 'seniorCount' ? 'midCount' : 'seniorCount'] = Math.max(1, funnelProbe[slot.key === 'seniorCount' ? 'midCount' : 'seniorCount']);
        }
      }
      var fRes = engine.validateFunnelInputs(funnelProbe);
      for (var fi = 0; fi < fRes.errors.length; fi++) {
        if (fRes.errors[fi].field === slot.key || (isHeadcountField && fRes.errors[fi].field === 'seniorCount' && num >= 0 && fRes.errors[fi].message.indexOf('Total team size') !== -1)) {
          return { ok: false, reason: fRes.errors[fi].message };
        }
      }
    }

    if (slot.exclusiveMin !== undefined && num <= slot.exclusiveMin) {
      return { ok: false, reason: slot.label + ' must be greater than ' + slot.exclusiveMin + '.' };
    }
    if (slot.min !== undefined && num < slot.min) {
      return { ok: false, reason: slot.label + ' must be at least ' + slot.min + (slot.max !== undefined ? ' (up to ' + slot.max + ').' : '.') };
    }
    if (slot.max !== undefined && num > slot.max) {
      return { ok: false, reason: slot.label + ' must be at most ' + slot.max + (slot.min !== undefined ? ' (between ' + slot.min + ' and ' + slot.max + ').' : '.') };
    }

    return { ok: true, value: num };
  }

  function getMissingRequired(toolId, slots) {
    var schema = getSchema(toolId);
    if (!schema) return [];
    var missing = [];
    for (var i = 0; i < schema.slots.length; i++) {
      var slot = schema.slots[i];
      if (!isSlotRequired(slot, slots)) continue;
      if (!slots || slots[slot.key] === undefined) {
        missing.push(slot.key);
      }
    }
    return missing;
  }

  function getEffectiveInputs(toolId, slots, engine, slotSources, slotEvidence) {
    var schema = getSchema(toolId);
    var values = {};
    var sources = {};
    var rows = [];
    if (!schema) return { values: values, sources: sources, rows: rows };

    var userSlots = slots || {};
    var srcMap = slotSources || {};
    var evMap = slotEvidence || {};
    for (var i = 0; i < schema.slots.length; i++) {
      var slot = schema.slots[i];
      var req = isSlotRequired(slot, userSlots);
      var hasUser = userSlots[slot.key] !== undefined;
      if (hasUser) {
        var src = srcMap[slot.key] || 'user';
        values[slot.key] = userSlots[slot.key];
        sources[slot.key] = src;
        var row = { key: slot.key, label: slot.label, value: userSlots[slot.key], source: src, required: req };
        if (evMap[slot.key]) row.evidence = evMap[slot.key];
        rows.push(row);
      } else {
        var defVal = getSlotDefault(slot, userSlots, engine);
        if (defVal !== undefined) {
          values[slot.key] = defVal;
          sources[slot.key] = 'default';
          rows.push({ key: slot.key, label: slot.label, value: defVal, source: 'default', required: req });
        } else if (req) {
          sources[slot.key] = 'missing';
          rows.push({ key: slot.key, label: slot.label, value: undefined, source: 'missing', required: true });
        }
      }
    }
    return { values: values, sources: sources, rows: rows };
  }

  function buildEngineInput(toolId, slots, engine) {
    var effective = getEffectiveInputs(toolId, slots, engine);
    var out = clone(effective.values);
    if (toolId === 'funnel') {
      // Omit non-user optional defaults unless explicitly set so calculatePhaseWeightedFunnel uses FUNNEL_DEFAULTS cleanly
      var schema = getSchema('funnel');
      for (var i = 0; i < schema.slots.length; i++) {
        var s = schema.slots[i];
        if (!s.required && (!slots || slots[s.key] === undefined)) {
          delete out[s.key];
        }
      }
      if (slots && slots.commercialMode !== 'it_services') {
        delete out.billableHourlyRate;
      }
    }
    return out;
  }

  function runCalculation(engine, toolId, slots) {
    var schema = getSchema(toolId);
    if (!schema || !engine || typeof engine[schema.engineFn] !== 'function') {
      return { ok: false, errors: [{ field: null, message: 'Calculation engine is unavailable.' }] };
    }
    var payload = buildEngineInput(toolId, slots, engine);
    try {
      var data = engine[schema.engineFn](payload);
      return { ok: true, data: data, input: payload };
    } catch (err) {
      var errors = Array.isArray(err && err.validationErrors) && err.validationErrors.length
        ? err.validationErrors
        : [{ field: null, message: (err && err.message) || 'Calculation failed.' }];
      return { ok: false, errors: errors };
    }
  }

  function summarizeResult(engine, toolId, res) {
    var fmt = engine && typeof engine.formatCurrency === 'function'
      ? engine.formatCurrency
      : function (v) { return '$' + v; };

    if (toolId === 'sow') {
      var c = res.currency || 'USD';
      var headline = '[' + res.decision.verdict + '] ' + res.decision.headline;
      var lines = [
        'Recommended client quote: ' + fmt(res.pricing.recommendedClientPrice, c) + ' (max safe discount: ' + res.pricing.safeClientDiscountPct + '%)',
        'Projected gross margin: ' + res.pricing.projectedGrossMarginPct + '% (target: ' + res.inputs.targetMarginPct + '%)',
        'Disciplined savings vs. no-AI baseline: ' + fmt(res.disciplined.netSavings, c) + ' (' + res.disciplined.savingsPct + '% net cost reduction)',
        'Duration: ' + res.baseline.durationMonths + ' months baseline -> ' + res.disciplined.durationMonths + ' months with AI',
        'AI program spend: ' + fmt(res.finops.totalProgramPerDevMo, c) + '/dev/mo (' + (res.finops.exceedsCap ? 'OVER CAP by ' + res.finops.overagePct + '%' : 'PASS <= ' + fmt(res.finops.capPerDevMo, c)) + ')'
      ];
      var markdown = typeof engine.generateSowMarkdown === 'function' ? engine.generateSowMarkdown(res) : '';
      return { headline: headline, lines: lines, markdown: markdown };
    }

    if (toolId === 'funnel') {
      var fc = res.currency || 'USD';
      var fHeadline = 'Steady-state net value: ' + fmt(res.stage4.steadyStateNetValue, fc) + '/yr (' + res.stage4.steadyStateRoiPct + '% ROI)';
      var fLines = [
        'Hard cash savings: ' + fmt(res.stage4.hardCashValue, fc) + '/yr | Soft capacity unlocked: ' + fmt(res.stage4.softCapacityValue, fc) + '/yr',
        'Downstream friction tax: -' + fmt(res.stage3.frictionTaxCost, fc) + '/yr | All-in AI TCO: -' + fmt(res.stage4.totalTcoAnnual, fc) + '/yr'
      ];
      if (res.commercialMode === 'it_services') {
        fLines.push('IT Services margins: T&M ' + res.itServices.tm.grossMarginPct + '% | Fixed-Price ' + res.itServices.fixedPrice.grossMarginPct + '% | Outcome Pod ' + res.itServices.outcomePod.grossMarginPct + '%');
      } else {
        fLines.push('3-Year NPV: ' + fmt(res.ramp3Year.npv3Year, fc) + ' | PV ROI: ' + res.ramp3Year.roi3YearPct + '% | Payback: ' + (res.ramp3Year.paybackMonths === null ? '> 36 months' : res.ramp3Year.paybackMonths + ' months'));
      }
      fLines.push('Break-even weekly adoption (WAU): ' + (res.breakEvenWauPct === null ? 'Not achievable at 100% WAU' : res.breakEvenWauPct + '% WAU'));
      fLines.push(res.stage3.seniorOverloadAlert
        ? 'ALERT: Senior PR review load hits ' + res.stage3.seniorReviewCapacitySharePct + '% of senior review capacity.'
        : 'Senior PR review load: healthy (' + res.stage3.seniorReviewCapacitySharePct + '% of review capacity).');
      var fMd = typeof engine.generateFunnelMarkdown === 'function' ? engine.generateFunnelMarkdown(res) : '';
      return { headline: fHeadline, lines: fLines, markdown: fMd };
    }

    // finops
    var finHeadline = 'Monthly AI spend: $' + res.monthlyCostPerDev + '/dev/mo (' + (res.withinTarget350 ? 'PASS <= $350 target' : 'OVER $350 CAP') + ')';
    var finLines = [
      'Team monthly spend (' + res.teamSize + ' devs): ' + fmt(res.monthlyTeamCost, 'USD') + '/mo (' + fmt(res.annualTeamCost, 'USD') + '/yr)',
      'Savings vs. all-frontier routing: ' + fmt(res.annualTeamSavings, 'USD') + '/yr (' + res.savingsPct + '% saved)',
      'Recommended spend caps: $' + res.softAlertCapPerDev + '/dev/mo soft alert (75%) | $' + res.hardCapPerDev + '/dev/mo hard cap (100%)',
      '60/40 program budget: ' + fmt(res.budget6040.totalProgramAnnual, 'USD') + '/yr (' + res.budget6040.programPctOfAvoidedHiring + '% of +30% avoided-hiring value)'
    ];
    var finMd = [
      '# AI Token FinOps & Routing Summary (' + res.teamSize + ' Developers)',
      '',
      '- **Routing Mix:** ' + res.tierMix.tier1Pct + '% Small/Fast | ' + res.tierMix.tier2Pct + '% Mid-Tier | ' + res.tierMix.tier3Pct + '% Frontier',
      '- **Context Hygiene (`AGENTS.md` + MCP):** ' + (res.contextHygieneEnabled ? 'Enabled (-25% token retries)' : 'Disabled'),
      '- **Monthly Cost / Dev:** $' + res.monthlyCostPerDev + ' (' + (res.withinTarget350 ? 'PASS <= $350' : 'OVER $350') + ')',
      '- **Spend Caps:** $' + res.softAlertCapPerDev + '/dev/mo soft alert (75%) · $' + res.hardCapPerDev + '/dev/mo hard cap (100%)',
      '- **Annual Savings vs. All-Frontier:** ' + fmt(res.annualTeamSavings, 'USD') + ' (' + res.savingsPct + '% saved)',
      '- **60/40 Total Program Budget:** ' + fmt(res.budget6040.totalProgramAnnual, 'USD') + '/yr (' + res.budget6040.programPctOfAvoidedHiring + '% of avoided hiring value)'
    ].join('\n');
    return { headline: finHeadline, lines: finLines, markdown: finMd };
  }

  function detectToolFromText(text) {
    if (!text || typeof text !== 'string') return null;
    var t = text.toLowerCase();
    if (/\b(sow|quote|bid|client|price|pricing|fixed[- ]?fee|discount|margin|proposal)\b/.test(t)) return 'sow';
    if (/\b(token|tokens|spend|finops|routing|model|models|seat|cost per dev|cap)\b/.test(t)) return 'finops';
    if (/\b(cfo|npv|payback|business case|leadership|funnel|executive|roi|it services|t&m)\b/.test(t)) return 'funnel';
    return null;
  }

  function formatOptionRange(slot) {
    if (slot.type === 'enum') {
      return (slot.options || []).map(function (o) { return o.value + '=' + o.label; }).join('; ');
    }
    if (slot.type === 'boolean') return 'true|false';
    if (slot.type === 'integer') {
      return 'int' + (slot.min !== undefined ? ' ' + slot.min : '') + (slot.max !== undefined ? '..' + slot.max : '');
    }
    if (slot.type === 'number') {
      if (slot.exclusiveMin !== undefined) return 'number > ' + slot.exclusiveMin;
      return 'number' + (slot.min !== undefined ? ' ' + slot.min : '') + (slot.max !== undefined ? '..' + slot.max : '');
    }
    return 'text';
  }

  function buildExtractionPrompt(state) {
    var st = state || {};
    var toolId = st.toolId;
    var schema = getSchema(toolId);
    var toolLine = schema
      ? schema.id + ' - ' + schema.plainTitle
      : 'not chosen: sow=price a client project, finops=control team AI tool spend, funnel=business case for CFO/leadership';

    var fieldLines = [];
    var missingKeys = [];
    if (schema) {
      missingKeys = getMissingRequired(toolId, st.slots);
      for (var i = 0; i < schema.slots.length; i++) {
        var sl = schema.slots[i];
        fieldLines.push(sl.key + ' | ' + sl.type + ' | ' + formatOptionRange(sl) + ' | ' + sl.label);
      }
    }

    var system = [
      'You are the intake assistant for an AI software-delivery ROI calculator. You NEVER calculate or estimate results. Return ONLY JSON:',
      '{"tool":"sow"|"finops"|"funnel"|null,"values":{},"unclear":[{"key":"","reason":""}],"question":"","answer":""}',
      'Rules:',
      '- Put a field in "values" ONLY if the user clearly stated it. Use exact keys and allowed values below. Numbers as plain numbers (12.5k->12500, 10 lakh->1000000, 30%->30).',
      '- Vague answers, ranges, or anything with two meanings go in "unclear" with a short reason. Never guess.',
      '- If the user asked a question (e.g. "what is a person-month?"), answer in "answer" in <=2 plain sentences, no jargon.',
      '- "question": ONE short friendly question for the first MISSING field, plain words.',
      'TOOL: ' + toolLine,
      'FIELDS (key | type | allowed/range | meaning):',
      fieldLines.length ? fieldLines.join('\n') : '(choose tool first)',
      'KNOWN: ' + JSON.stringify(st.slots || {}),
      'MISSING (in order): ' + JSON.stringify(missingKeys),
      'LAST QUESTION: ' + (st.lastQuestion || '')
    ].join('\n');

    var recent = Array.isArray(st.history) ? st.history.slice(-6) : [];
    var messages = recent.map(function (m) {
      return { role: m.role, text: m.text };
    });

    return { system: system, messages: messages };
  }

  function parseLlmJson(text) {
    if (!text || typeof text !== 'string') return null;
    var stripped = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    var first = stripped.indexOf('{');
    var last = stripped.lastIndexOf('}');
    if (first === -1 || last === -1 || last < first) return null;
    try {
      var parsed = JSON.parse(stripped.slice(first, last + 1));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      return parsed;
    } catch (_err) {
      return null;
    }
  }

  function formatDisplayValue(slot, val) {
    if (val === undefined) return '—';
    if (slot.type === 'boolean') return val ? 'Yes' : 'No';
    if (slot.type === 'enum') {
      var opt = (slot.options || []).find(function (o) { return o.value === val; });
      return opt ? opt.label : String(val);
    }
    return String(val);
  }

  function resolveQuestion(slot, slots) {
    if (!slot) return '';
    return typeof slot.question === 'function' ? slot.question(slots || {}) : slot.question;
  }

  function isHelpRequest(text) {
    var t = (text || '').trim().toLowerCase();
    if (!t) return false;
    if (t === '?' || t === 'help' || t === 'explain') return true;
    return /^(what is|what does|what do|how do i|explain|meaning of)\b/.test(t) || /\?$/.test(t);
  }

  function isUnsureRequest(text) {
    var t = (text || '').trim().toLowerCase();
    return /^(not sure|don'?t know|idk|unsure|skip|pass|no idea)$/.test(t);
  }

  function buildSlotChips(toolId, slot, slots, engine) {
    var chips = [];
    if (!slot) return chips;
    if (slot.type === 'enum' && Array.isArray(slot.options)) {
      for (var i = 0; i < slot.options.length; i++) {
        chips.push({ label: slot.options[i].label, value: slot.options[i].value });
      }
    } else if (slot.type === 'boolean') {
      chips.push({ label: 'Yes', value: 'yes' });
      chips.push({ label: 'No', value: 'no' });
    }
    if (slot.typicalUsd !== undefined && (!slots || slots.currency === 'USD')) {
      chips.push({ label: 'Typical US: ' + slot.typicalUsd, value: String(slot.typicalUsd) });
    }
    if (slot.noneValue !== undefined) {
      chips.push({ label: 'None (0)', value: '0' });
    }
    var defVal = getSlotDefault(slot, slots, engine);
    if (defVal !== undefined) {
      chips.push({ label: 'Use typical value: ' + formatDisplayValue(slot, defVal), value: String(defVal) });
    }
    chips.push({ label: 'Explain this', value: '?' });
    return chips;
  }

  function createAgent(options) {
    var opts = options || {};
    var engine = opts.engine;
    var llm = opts.llm || null;

    var state = {
      phase: 'choose_tool',
      toolId: null,
      chooseStep: null,
      slots: {},
      slotSources: {},
      slotEvidence: {},
      docMeta: null,
      pendingSlot: null,
      askCount: {},
      history: [],
      lastQuestion: '',
      result: null
    };

    function resetState() {
      state = {
        phase: 'choose_tool',
        toolId: null,
        chooseStep: null,
        slots: {},
        slotSources: {},
        slotEvidence: {},
        docMeta: null,
        pendingSlot: null,
        askCount: {},
        history: [],
        lastQuestion: '',
        result: null
      };
    }

    function pushHistory(role, text) {
      if (!text) return;
      state.history.push({ role: role, text: text });
      if (state.history.length > 20) {
        state.history = state.history.slice(-20);
      }
    }

    function buildTurn(reply, chips, notice) {
      var missing = state.toolId ? getMissingRequired(state.toolId, state.slots) : [];
      var effective = state.toolId
        ? getEffectiveInputs(state.toolId, state.slots, engine, state.slotSources, state.slotEvidence)
        : { values: {}, sources: {}, rows: [] };
      var turn = {
        reply: reply,
        chips: chips || [],
        phase: state.phase,
        toolId: state.toolId,
        inputs: effective,
        missing: missing
      };
      if (state.docMeta) {
        turn.docMeta = state.docMeta;
      }
      if (state.result) {
        turn.result = state.result;
      }
      if (notice) {
        turn.notice = notice;
      }
      state.lastQuestion = reply;
      pushHistory('assistant', reply);
      return turn;
    }

    function buildChooseToolTurn(extraPrefix) {
      state.phase = 'choose_tool';
      state.chooseStep = null;
      var msg = (extraPrefix ? extraPrefix + '\n\n' : '') +
        'No formulas needed — I will ask a few plain questions and run the verified calculator for you.\n' +
        'What are you trying to figure out today?';
      return buildTurn(msg, [
        { label: 'Price a client project (SOW)', value: 'sow' },
        { label: "Control my team's AI tool spend", value: 'finops' },
        { label: 'Build a business case for CFO/leadership', value: 'funnel' },
        { label: 'Not sure — help me choose', value: 'unsure' }
      ]);
    }

    function start() {
      resetState();
      return buildChooseToolTurn();
    }

    function setLlm(newLlm) {
      llm = newLlm || null;
    }

    function getState() {
      return {
        phase: state.phase,
        toolId: state.toolId,
        slots: clone(state.slots),
        slotSources: clone(state.slotSources),
        slotEvidence: clone(state.slotEvidence),
        docMeta: state.docMeta ? clone(state.docMeta) : null,
        pendingSlot: state.pendingSlot,
        askCount: clone(state.askCount),
        lastQuestion: state.lastQuestion,
        result: state.result
      };
    }

    function buildConfirmTurn(prefix) {
      state.phase = 'confirm';
      state.pendingSlot = null;
      var effective = getEffectiveInputs(state.toolId, state.slots, engine);
      var lines = [];
      if (prefix) lines.push(prefix);
      lines.push('Here is everything I have for ' + getSchema(state.toolId).title + ':');
      for (var i = 0; i < effective.rows.length; i++) {
        var r = effective.rows[i];
        var slot = findSlot(state.toolId, r.key);
        var tag = r.source === 'user' ? '(you)' : '(assumed typical)';
        lines.push('- ' + r.label + ': ' + formatDisplayValue(slot, r.value) + ' ' + tag);
      }
      lines.push('Run the calculation, or change something?');
      return buildTurn(lines.join('\n'), [
        { label: 'Run calculation', value: '__run__' },
        { label: 'Change an input', value: '__change__' }
      ]);
    }

    function askSlot(slotKey, prefixLines, overrideQuestion) {
      var slot = findSlot(state.toolId, slotKey);
      state.phase = 'collect';
      state.pendingSlot = slotKey;
      state.askCount[slotKey] = (state.askCount[slotKey] || 0) + 1;

      var parts = [];
      if (prefixLines && prefixLines.length) {
        parts.push(prefixLines.join(' '));
      }
      var qText = overrideQuestion || resolveQuestion(slot, state.slots);
      parts.push(qText);
      if (slot.help) {
        parts.push('(' + slot.help + ')');
      }
      if (state.askCount[slotKey] >= 3 && slot.examples) {
        parts.push(slot.examples);
      }

      var chips = buildSlotChips(state.toolId, slot, state.slots, engine);
      return buildTurn(parts.join('\n'), chips);
    }

    function mapLlmErrorNotice(err) {
      if (!err || !err.code) return 'LLM unavailable this turn — continuing in offline guided mode.';
      if (err.code === 'rate_limited') return 'Free LLM quota hit — continuing in offline guided mode.';
      if (err.code === 'auth') return 'LLM API key was rejected — continuing in offline guided mode.';
      if (err.code === 'model_not_found') return 'Selected LLM model was not found — continuing in offline guided mode.';
      return 'Network/LLM issue — continuing in offline guided mode.';
    }

    async function tryLlmExtract(userText) {
      if (!llm || typeof llm.complete !== 'function') {
        return { used: false, parsed: null, notice: null };
      }
      try {
        var prompt = buildExtractionPrompt(state);
        var raw = await llm.complete({
          system: prompt.system,
          messages: prompt.messages,
          json: true
        });
        var parsed = parseLlmJson(raw);
        if (!parsed) {
          return { used: true, parsed: null, notice: 'LLM response was unclear — using offline parser for this turn.' };
        }
        return { used: true, parsed: parsed, notice: null };
      } catch (err) {
        return { used: true, parsed: null, notice: mapLlmErrorNotice(err) };
      }
    }

    async function executeCalculationAndSummarize(prefixNote) {
      var missing = getMissingRequired(state.toolId, state.slots);
      if (missing.length > 0) {
        return askSlot(missing[0], ['Before calculating, I still need one required detail:']);
      }

      var calc = runCalculation(engine, state.toolId, state.slots);
      if (!calc.ok) {
        var firstErr = calc.errors[0];
        if (firstErr && firstErr.field && findSlot(state.toolId, firstErr.field)) {
          delete state.slots[firstErr.field];
          return askSlot(firstErr.field, ['Please adjust this value: ' + firstErr.message]);
        }
        return buildConfirmTurn('Could not run calculation: ' + calc.errors.map(function (e) { return e.message; }).join('; '));
      }

      var summary = summarizeResult(engine, state.toolId, calc.data);
      state.result = {
        toolId: state.toolId,
        data: calc.data,
        summary: summary
      };
      state.phase = 'done';
      state.pendingSlot = null;

      var explanation = null;
      var notice = null;
      if (llm && typeof llm.complete === 'function') {
        try {
          var facts = [summary.headline].concat(summary.lines);
          if (state.toolId === 'sow' && calc.data.decision && Array.isArray(calc.data.decision.reasons)) {
            facts = facts.concat(calc.data.decision.reasons);
          }
          explanation = await llm.complete({
            system: 'Explain these computed results to a non-expert in <=120 words. Use only the numbers given; do not invent or change numbers.',
            messages: [{ role: 'user', text: facts.join('\n') }],
            json: false
          });
        } catch (err) {
          notice = mapLlmErrorNotice(err);
        }
      }

      var replyParts = [];
      if (prefixNote) replyParts.push(prefixNote);
      replyParts.push(summary.headline);
      for (var i = 0; i < summary.lines.length; i++) {
        replyParts.push('- ' + summary.lines[i]);
      }
      if (explanation && explanation.trim()) {
        replyParts.push('');
        replyParts.push(explanation.trim());
      }

      return buildTurn(replyParts.join('\n'), [
        { label: 'What-if: change an input', value: '__change__' },
        { label: 'Copy brief', value: '__copy__' },
        { label: 'Start over', value: '__reset__' }
      ], notice);
    }

    function applyExtractedValues(extractedValues, unclearList) {
      var updatedMsgs = [];
      var unclear = Array.isArray(unclearList) ? unclearList.filter(function (u) {
        return u && typeof u.key === 'string' && findSlot(state.toolId, u.key);
      }) : [];

      if (extractedValues && typeof extractedValues === 'object' && !Array.isArray(extractedValues)) {
        var keys = Object.keys(extractedValues);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          var slot = findSlot(state.toolId, k);
          if (!slot) continue; // Ignore unknown keys

          var rawVal = extractedValues[k];
          if (rawVal === undefined || rawVal === null || rawVal === '') continue;

          // Normalize strings/booleans if LLM passed stringified values
          var coerced = rawVal;
          if ((slot.type === 'number' || slot.type === 'integer') && typeof rawVal === 'string') {
            coerced = normalizeNumber(rawVal);
          } else if (slot.type === 'boolean' && typeof rawVal === 'string') {
            var bp = parseAnswerForSlot(slot, rawVal);
            if (bp.ok) coerced = bp.value;
          }

          var check = validateSlotValue(state.toolId, slot, coerced, state.slots, engine);
          if (!check.ok) {
            unclear.push({ key: k, reason: check.reason });
          } else {
            var hadOld = state.slots[k] !== undefined && state.slots[k] !== check.value;
            var oldDisp = hadOld ? formatDisplayValue(slot, state.slots[k]) : null;
            state.slots[k] = check.value;
            state.slotSources[k] = 'user';
            delete state.slotEvidence[k];
            if (hadOld) {
              updatedMsgs.push('Updated ' + slot.label + ' from ' + oldDisp + ' to ' + formatDisplayValue(slot, check.value) + '.');
            }
          }
        }
      }

      return { updatedMsgs: updatedMsgs, unclear: unclear };
    }

    function parseInlineChangeCommand(text) {
      if (!state.toolId || !text) return null;
      var m = text.trim().match(/^(?:change|set|update)\s+(.+?)\s+(?:to|=)\s+(.+)$/i);
      if (!m) return null;
      var target = m[1].toLowerCase().trim();
      var valText = m[2].trim();
      var schema = getSchema(state.toolId);
      for (var i = 0; i < schema.slots.length; i++) {
        var s = schema.slots[i];
        if (s.key.toLowerCase() === target || s.label.toLowerCase().indexOf(target) !== -1) {
          return { slot: s, valText: valText };
        }
      }
      return null;
    }

    function buildSlotPickerTurn(promptText) {
      var schema = getSchema(state.toolId);
      var chips = [];
      for (var i = 0; i < schema.slots.length; i++) {
        var sl = schema.slots[i];
        if (sl.requiredWhen && state.slots[sl.requiredWhen.key] !== sl.requiredWhen.value) continue;
        chips.push({ label: sl.label, value: '__edit__:' + sl.key });
      }
      return buildTurn(promptText, chips);
    }

    async function handleUserMessage(rawText) {
      var text = typeof rawText === 'string' ? rawText.trim() : '';
      if (!text) {
        return buildTurn('Please type an answer or click one of the options.');
      }

      if (text === '__reset__') {
        return start();
      }

      pushHistory('user', text);

      // Phase: choose_tool
      if (state.phase === 'choose_tool') {
        var lowerChoice = text.toLowerCase();
        if (lowerChoice === 'unsure' || lowerChoice.indexOf('not sure') !== -1) {
          state.chooseStep = 'ask_client';
          return buildTurn('Are you pricing work you sell to an external client?', [
            { label: 'Yes', value: 'yes' },
            { label: 'No', value: 'no' }
          ]);
        }

        if (state.chooseStep === 'ask_client') {
          var clientBool = parseAnswerForSlot({ type: 'boolean', label: 'Client work' }, text);
          if (clientBool.ok) {
            if (clientBool.value) {
              state.toolId = 'sow';
              return askSlot(getMissingRequired('sow', state.slots)[0], ['Got it — we will use the Short-Term SOW Estimator.']);
            }
            state.chooseStep = 'ask_cfo';
            return buildTurn('Do you need to justify AI investment to finance or leadership (CFO business case)?', [
              { label: 'Yes', value: 'yes' },
              { label: 'No', value: 'no' }
            ]);
          }
        }

        if (state.chooseStep === 'ask_cfo') {
          var cfoBool = parseAnswerForSlot({ type: 'boolean', label: 'CFO case' }, text);
          if (cfoBool.ok) {
            state.toolId = cfoBool.value ? 'funnel' : 'finops';
            var first = getMissingRequired(state.toolId, state.slots)[0];
            return askSlot(first, ['Got it — we will use ' + getSchema(state.toolId).title + '.']);
          }
        }

        var directTool = TOOL_SCHEMAS[lowerChoice] ? lowerChoice : detectToolFromText(text);
        var llmNotice = null;
        var extracted = null;

        if (llm) {
          var llmRes = await tryLlmExtract(text);
          llmNotice = llmRes.notice;
          if (llmRes.parsed) {
            extracted = llmRes.parsed;
            if (!directTool && extracted.tool && TOOL_SCHEMAS[extracted.tool]) {
              directTool = extracted.tool;
            }
          }
        }

        if (directTool) {
          state.toolId = directTool;
          var preMsgs = ['Great — using ' + getSchema(directTool).title + '.'];
          if (extracted) {
            if (extracted.answer) preMsgs.push(extracted.answer);
            var applied = applyExtractedValues(extracted.values, extracted.unclear);
            preMsgs = preMsgs.concat(applied.updatedMsgs);
            if (applied.unclear.length > 0) {
              var u0 = applied.unclear[0];
              var uSlot = findSlot(directTool, u0.key);
              return askSlot(u0.key, preMsgs.concat(['I was not sure about ' + uSlot.label + ': ' + u0.reason + '.']));
            }
          }
          var rem = getMissingRequired(directTool, state.slots);
          if (rem.length === 0) {
            return buildConfirmTurn(preMsgs.join(' '));
          }
          var turn = askSlot(rem[0], preMsgs);
          if (llmNotice) turn.notice = llmNotice;
          return turn;
        }

        var clarify = extracted && extracted.answer
          ? extracted.answer + '\n\nWhich of these matches your goal?'
          : 'I did not quite catch which calculation you need. Pick one below:';
        var t = buildTurn(clarify, [
          { label: 'Price a client project (SOW)', value: 'sow' },
          { label: "Control my team's AI tool spend", value: 'finops' },
          { label: 'Build a business case for CFO/leadership', value: 'funnel' },
          { label: 'Not sure — help me choose', value: 'unsure' }
        ], llmNotice);
        return t;
      }

      // Handle edit-slot selection in confirm or done
      if (text.indexOf('__edit__:') === 0) {
        var editKey = text.slice('__edit__:'.length);
        var editSlot = findSlot(state.toolId, editKey);
        if (editSlot) {
          state.returnToDoneAfterEdit = state.phase === 'done';
          return askSlot(editKey, ['Current value: ' + formatDisplayValue(editSlot, state.slots[editKey] !== undefined ? state.slots[editKey] : getSlotDefault(editSlot, state.slots, engine)) + '.']);
        }
      }

      // Phase: confirm
      if (state.phase === 'confirm') {
        var cLow = text.toLowerCase();
        if (text === '__run__' || /^(run(\s+calculation)?|yes|y|calculate|go|ok|confirm|proceed)$/.test(cLow)) {
          return executeCalculationAndSummarize();
        }
        if (text === '__change__' || /\b(change|edit|modify|update)\b/.test(cLow)) {
          var inline = parseInlineChangeCommand(text);
          if (inline) {
            var pInline = parseAnswerForSlot(inline.slot, inline.valText);
            if (pInline.ok) {
              var vInline = validateSlotValue(state.toolId, inline.slot, pInline.value, state.slots, engine);
              if (vInline.ok) {
                state.slots[inline.slot.key] = vInline.value;
                state.slotSources[inline.slot.key] = 'user';
                delete state.slotEvidence[inline.slot.key];
                return buildConfirmTurn('Updated ' + inline.slot.label + ' to ' + formatDisplayValue(inline.slot, vInline.value) + '.');
              }
              return askSlot(inline.slot.key, [vInline.reason]);
            }
            return askSlot(inline.slot.key, [pInline.reason]);
          }
          return buildSlotPickerTurn('Which input would you like to change?');
        }

        if (llm) {
          var cLlm = await tryLlmExtract(text);
          if (cLlm.parsed) {
            var cApplied = applyExtractedValues(cLlm.parsed.values, cLlm.parsed.unclear);
            if (cApplied.unclear.length > 0) {
              var cu = cApplied.unclear[0];
              return askSlot(cu.key, ['I was not sure about ' + findSlot(state.toolId, cu.key).label + ': ' + cu.reason + '.']);
            }
            if (cApplied.updatedMsgs.length > 0) {
              var missAfter = getMissingRequired(state.toolId, state.slots);
              if (missAfter.length > 0) {
                return askSlot(missAfter[0], cApplied.updatedMsgs);
              }
              return buildConfirmTurn(cApplied.updatedMsgs.join(' '));
            }
            if (cLlm.parsed.answer) {
              return buildConfirmTurn(cLlm.parsed.answer);
            }
          }
        }
        return buildConfirmTurn('Please click "Run calculation" or pick an input to change.');
      }

      // Phase: done
      if (state.phase === 'done') {
        if (text === '__copy__') {
          return buildTurn('Use the "Copy Brief (MD)" button in the Result panel to copy the full Markdown summary.', [
            { label: 'What-if: change an input', value: '__change__' },
            { label: 'Start over', value: '__reset__' }
          ]);
        }
        if (text === '__change__') {
          return buildSlotPickerTurn('Which input would you like to change for a what-if scenario?');
        }

        var inlineDone = parseInlineChangeCommand(text);
        if (inlineDone) {
          var pDone = parseAnswerForSlot(inlineDone.slot, inlineDone.valText);
          if (pDone.ok) {
            var vDone = validateSlotValue(state.toolId, inlineDone.slot, pDone.value, state.slots, engine);
            if (vDone.ok) {
              var oldVal = state.slots[inlineDone.slot.key];
              state.slots[inlineDone.slot.key] = vDone.value;
              state.slotSources[inlineDone.slot.key] = 'user';
              delete state.slotEvidence[inlineDone.slot.key];
              return executeCalculationAndSummarize('Updated ' + inlineDone.slot.label + ' (' + formatDisplayValue(inlineDone.slot, oldVal) + ' -> ' + formatDisplayValue(inlineDone.slot, vDone.value) + ') and recalculated:');
            }
            state.returnToDoneAfterEdit = true;
            return askSlot(inlineDone.slot.key, [vDone.reason]);
          }
        }

        if (llm) {
          var dLlm = await tryLlmExtract(text);
          if (dLlm.parsed && dLlm.parsed.values && Object.keys(dLlm.parsed.values).length > 0) {
            var dApplied = applyExtractedValues(dLlm.parsed.values, dLlm.parsed.unclear);
            if (dApplied.unclear.length > 0) {
              state.returnToDoneAfterEdit = true;
              var du = dApplied.unclear[0];
              return askSlot(du.key, ['I was not sure about ' + findSlot(state.toolId, du.key).label + ': ' + du.reason + '.']);
            }
            if (dApplied.updatedMsgs.length > 0) {
              return executeCalculationAndSummarize(dApplied.updatedMsgs.join(' '));
            }
          }

          if (state.result) {
            try {
              var qaFacts = [state.result.summary.headline].concat(state.result.summary.lines).join('\n');
              var qaText = await llm.complete({
                system: 'Answer the user question using ONLY these computed ROI results. Do not invent or change numbers. Keep under 100 words.\n' + qaFacts,
                messages: [{ role: 'user', text: text }],
                json: false
              });
              return buildTurn(qaText, [
                { label: 'What-if: change an input', value: '__change__' },
                { label: 'Start over', value: '__reset__' }
              ]);
            } catch (err) {
              return buildTurn('You can change an input for a what-if calculation, copy the brief, or start over.', [
                { label: 'What-if: change an input', value: '__change__' },
                { label: 'Start over', value: '__reset__' }
              ], mapLlmErrorNotice(err));
            }
          }
        }

        return buildTurn('Click "What-if: change an input" to test a different value, or "Start over" for a new calculation.', [
          { label: 'What-if: change an input', value: '__change__' },
          { label: 'Start over', value: '__reset__' }
        ]);
      }

      // Phase: collect
      var activeKey = state.pendingSlot || getMissingRequired(state.toolId, state.slots)[0];
      var activeSlot = findSlot(state.toolId, activeKey);

      // Handle help / "?" / "not sure" consistently in both offline and LLM modes
      if (isUnsureRequest(text) && activeSlot) {
        var defUnsure = getSlotDefault(activeSlot, state.slots, engine);
        var unsureNote = defUnsure !== undefined
          ? 'No problem — you can click "Use typical value: ' + formatDisplayValue(activeSlot, defUnsure) + '" below, or give a rough estimate.'
          : 'No problem — here is a quick hint' + (activeSlot.examples ? ' (' + activeSlot.examples + ')' : '') + '.';
        return askSlot(activeSlot.key, [unsureNote]);
      }

      var prefixMsgs = [];
      var notice = null;
      var handledByLlm = false;
      var llmCustomQuestion = null;

      if (llm) {
        var colLlm = await tryLlmExtract(text);
        notice = colLlm.notice;
        if (colLlm.parsed) {
          handledByLlm = true;
          var pObj = colLlm.parsed;
          if (pObj.answer && typeof pObj.answer === 'string' && pObj.answer.trim()) {
            prefixMsgs.push(pObj.answer.trim());
          }
          var resApplied = applyExtractedValues(pObj.values, pObj.unclear);
          prefixMsgs = prefixMsgs.concat(resApplied.updatedMsgs);

          if (resApplied.unclear.length > 0) {
            var firstUnclear = resApplied.unclear[0];
            var uncSlot = findSlot(state.toolId, firstUnclear.key);
            var qOverride = (pObj.question && typeof pObj.question === 'string' && pObj.question.trim()) ? pObj.question.trim() : null;
            var uncTurn = askSlot(
              firstUnclear.key,
              prefixMsgs.concat(['I was not sure about ' + uncSlot.label + ': ' + firstUnclear.reason + '.']),
              qOverride
            );
            if (notice) uncTurn.notice = notice;
            return uncTurn;
          }

          if (pObj.question && typeof pObj.question === 'string' && pObj.question.trim()) {
            llmCustomQuestion = pObj.question.trim();
          }
        }
      }

      if (!handledByLlm && activeSlot) {
        if (isHelpRequest(text)) {
          prefixMsgs.push(activeSlot.help || 'Please enter a value for ' + activeSlot.label + '.');
          var helpTurn = askSlot(activeSlot.key, prefixMsgs);
          if (notice) helpTurn.notice = notice;
          return helpTurn;
        }

        var parsedAns = parseAnswerForSlot(activeSlot, text);
        if (!parsedAns.ok) {
          var retryTurn = askSlot(activeSlot.key, [parsedAns.reason]);
          if (notice) retryTurn.notice = notice;
          return retryTurn;
        }

        var checked = validateSlotValue(state.toolId, activeSlot, parsedAns.value, state.slots, engine);
        if (!checked.ok) {
          var badTurn = askSlot(activeSlot.key, [checked.reason]);
          if (notice) badTurn.notice = notice;
          return badTurn;
        }

        var prevExists = state.slots[activeSlot.key] !== undefined && state.slots[activeSlot.key] !== checked.value;
        var prevVal = state.slots[activeSlot.key];
        state.slots[activeSlot.key] = checked.value;
        state.slotSources[activeSlot.key] = 'user';
        delete state.slotEvidence[activeSlot.key];
        if (prevExists) {
          prefixMsgs.push('Updated ' + activeSlot.label + ' from ' + formatDisplayValue(activeSlot, prevVal) + ' to ' + formatDisplayValue(activeSlot, checked.value) + '.');
        }
      }

      // Check if we were editing from done phase
      if (state.returnToDoneAfterEdit) {
        var stillMissing = getMissingRequired(state.toolId, state.slots);
        if (stillMissing.length === 0) {
          state.returnToDoneAfterEdit = false;
          var doneRecalc = await executeCalculationAndSummarize(prefixMsgs.join(' '));
          if (notice) doneRecalc.notice = notice;
          return doneRecalc;
        }
      }

      // Special check for Funnel total headcount >= 1 once all three counts are filled
      if (state.toolId === 'funnel' &&
        state.slots.seniorCount !== undefined &&
        state.slots.midCount !== undefined &&
        state.slots.juniorCount !== undefined &&
        (state.slots.seniorCount + state.slots.midCount + state.slots.juniorCount) < 1) {
        delete state.slots.seniorCount;
        var hcTurn = askSlot('seniorCount', ['Total team size (Senior + Mid + Junior) must be at least 1 engineer.']);
        if (notice) hcTurn.notice = notice;
        return hcTurn;
      }

      var nextMissing = getMissingRequired(state.toolId, state.slots);
      if (nextMissing.length === 0) {
        var confTurn = buildConfirmTurn(prefixMsgs.join(' '));
        if (notice) confTurn.notice = notice;
        return confTurn;
      }

      var nextKey = nextMissing[0];
      // Only use LLM question when it appears to target the next missing slot (don't ask about wrong slot)
      var nextSlotObj = findSlot(state.toolId, nextKey);
      var useLlmQ = null;
      if (llmCustomQuestion && nextKey !== activeKey) {
        // Accept LLM question if it didn't mention a different already-answered slot label
        useLlmQ = llmCustomQuestion;
      }
      var nextTurn = askSlot(nextKey, prefixMsgs, useLlmQ && nextSlotObj ? useLlmQ : null);
      if (notice) nextTurn.notice = notice;
      return nextTurn;
    }

    function setSlotWithSource(key, value, source, evidence) {
      state.slots[key] = value;
      state.slotSources[key] = source || 'user';
      if (evidence) {
        state.slotEvidence[key] = evidence;
      } else {
        delete state.slotEvidence[key];
      }
    }

    function buildDocExtractionPrompt(toolId, combinedText) {
      var schema = getSchema(toolId);
      var fieldLines = [];
      if (schema) {
        for (var i = 0; i < schema.slots.length; i++) {
          var sl = schema.slots[i];
          fieldLines.push(sl.key + ' | ' + sl.type + ' | ' + formatOptionRange(sl) + ' | ' + sl.label);
        }
      }
      var system = [
        'Extract ROI calculator inputs from the uploaded SOW, PRD, and supporting documents. NEVER compute or invent ROI results. Return ONLY JSON:',
        '{"tool":"sow"|"funnel","sowName":"","clientName":"","kickoffDate":"","values":{},"notes":""}',
        'Rules:',
        '- Include a field in "values" ONLY when supported by the documents (exact keys, plain numbers, allowed enum values).',
        '- If the document is a PRD without explicit person-months, do not fabricate margins or rates — omit uncertain fields.',
        'TARGET TOOL: ' + toolId,
        'FIELDS (key | type | allowed/range | meaning):',
        fieldLines.join('\n')
      ].join('\n');

      return {
        system: system,
        text: String(combinedText || '').slice(0, 24000)
      };
    }

    async function ingestDocuments(extractionResult) {
      var res = extractionResult || {};
      resetState();

      var toolId = (res.toolId === 'funnel' || res.toolId === 'sow') ? res.toolId : 'sow';
      state.toolId = toolId;

      var docSignals = res.signals || {};
      var docSources = res.sources || {};
      var docEvidence = res.evidence || {};
      var clientName = res.clientName || null;
      var kickoffDate = res.kickoffDate || null;
      var llmNotice = null;
      var llmNotes = '';

      // Apply deterministic extracted signals first (validated strictly)
      var sigKeys = Object.keys(docSignals);
      for (var i = 0; i < sigKeys.length; i++) {
        var sk = sigKeys[i];
        var sSlot = findSlot(toolId, sk);
        if (!sSlot) continue;
        var sCheck = validateSlotValue(toolId, sSlot, docSignals[sk], state.slots, engine);
        if (sCheck.ok) {
          setSlotWithSource(sk, sCheck.value, docSources[sk] || 'doc', docEvidence[sk]);
        }
      }

      // Optional text-only LLM structured extraction pass (skipped if no selectable text)
      var hasSelectableText = Array.isArray(res.files) && res.files.length > 0
        ? res.files.some(function (f) { return !f.isScannedOrEmpty && (f.textLength || 0) >= 10; })
        : Boolean(res.combinedText && String(res.combinedText).trim());

      if (llm && typeof llm.complete === 'function' && hasSelectableText) {
        try {
          var prompt = buildDocExtractionPrompt(toolId, res.combinedText || '');
          var raw = await llm.complete({
            system: prompt.system,
            messages: [{ role: 'user', text: prompt.text }],
            json: true,
            maxTokens: 900
          });
          var parsed = parseLlmJson(raw);
          if (parsed) {
            if (parsed.sowName && typeof parsed.sowName === 'string' && parsed.sowName.trim() && findSlot(toolId, 'sowName')) {
              setSlotWithSource('sowName', parsed.sowName.trim(), 'doc', 'Extracted by LLM from uploaded documents');
            }
            if (parsed.clientName && typeof parsed.clientName === 'string' && parsed.clientName.trim()) {
              clientName = parsed.clientName.trim();
            }
            if (parsed.kickoffDate && typeof parsed.kickoffDate === 'string' && parsed.kickoffDate.trim()) {
              kickoffDate = parsed.kickoffDate.trim();
            }
            if (parsed.notes && typeof parsed.notes === 'string') {
              llmNotes = parsed.notes.trim();
            }
            if (parsed.values && typeof parsed.values === 'object' && !Array.isArray(parsed.values)) {
              var lKeys = Object.keys(parsed.values);
              for (var lk = 0; lk < lKeys.length; lk++) {
                var key = lKeys[lk];
                var lSlot = findSlot(toolId, key);
                if (!lSlot) continue;
                var val = parsed.values[key];
                if (val === undefined || val === null || val === '') continue;
                if ((lSlot.type === 'number' || lSlot.type === 'integer') && typeof val === 'string') {
                  val = normalizeNumber(val);
                } else if (lSlot.type === 'boolean' && typeof val === 'string') {
                  var bp = parseAnswerForSlot(lSlot, val);
                  if (bp.ok) val = bp.value;
                }
                var lCheck = validateSlotValue(toolId, lSlot, val, state.slots, engine);
                if (lCheck.ok) {
                  setSlotWithSource(key, lCheck.value, 'doc', 'Extracted by LLM from uploaded documents');
                }
              }
            }
          } else {
            llmNotice = 'LLM returned invalid JSON for document extraction — used deterministic parser.';
          }
        } catch (err) {
          llmNotice = mapLlmErrorNotice(err);
        }
      }

      // Fill any remaining missing required inputs with conservative toolkit defaults
      var cur = state.slots.currency || 'USD';
      var fx = (engine && engine.CURRENCY_CONFIG && engine.CURRENCY_CONFIG[cur])
        ? engine.CURRENCY_CONFIG[cur].fxPerUsd
        : 1;

      var fallbackDefaults = toolId === 'sow'
        ? {
            currency: 'USD',
            baselineEffortPM: 24,
            teamSize: 6,
            monthlyLoadedRate: Math.round(12500 * fx),
            codebaseType: 'modern',
            pipelineMaturity: 'medium',
            rolloutStage: 'ramping'
          }
        : {
            commercialMode: 'product',
            currency: 'USD',
            seniorCount: 5,
            midCount: 8,
            juniorCount: 5,
            seniorAnnualCost: Math.round(190000 * fx),
            midAnnualCost: Math.round(150000 * fx),
            juniorAnnualCost: Math.round(110000 * fx),
            wauPct: 60,
            deliveryMaturity: 'moderate',
            billableHourlyRate: Math.round(150 * fx),
            avoidedJuniorHires: 0,
            avoidedContractorAnnual: 0,
            toolConsolidationAnnual: 0
          };

      var fKeys = Object.keys(fallbackDefaults);
      for (var fk = 0; fk < fKeys.length; fk++) {
        var fKey = fKeys[fk];
        if (state.slots[fKey] === undefined) {
          // Leave fallback as 'default' source without overwriting slotEvidence
          state.slots[fKey] = fallbackDefaults[fKey];
          state.slotSources[fKey] = 'default';
        }
      }

      // Ensure Funnel headcount >= 1
      if (toolId === 'funnel' && (state.slots.seniorCount + state.slots.midCount + state.slots.juniorCount) < 1) {
        state.slots.seniorCount = 5;
        state.slots.midCount = 8;
        state.slots.juniorCount = 5;
        state.slotSources.seniorCount = 'default';
        state.slotSources.midCount = 'default';
        state.slotSources.juniorCount = 'default';
      }

      var eff = getEffectiveInputs(toolId, state.slots, engine, state.slotSources, state.slotEvidence);
      var extractedCount = 0;
      var derivedCount = 0;
      var assumedCount = 0;
      for (var ri = 0; ri < eff.rows.length; ri++) {
        var rs = eff.rows[ri].source;
        if (rs === 'doc') extractedCount += 1;
        else if (rs === 'derived') derivedCount += 1;
        else if (rs === 'default') assumedCount += 1;
      }

      var fileNames = Array.isArray(res.files) ? res.files.map(function (f) { return f.fileName; }) : [];
      state.docMeta = {
        files: fileNames,
        docType: res.docType || toolId,
        clientName: clientName,
        kickoffDate: kickoffDate,
        extractedCount: extractedCount,
        derivedCount: derivedCount,
        assumedCount: assumedCount,
        evidenceByKey: clone(state.slotEvidence)
      };

      var prefix = 'Analyzed ' + (fileNames.length || 1) + ' document(s) (' +
        extractedCount + ' extracted, ' + derivedCount + ' derived/sized, ' + assumedCount + ' conservative defaults)' +
        (res.prdSizing ? ' — ' + res.prdSizing.evidence + '.' : '.') +
        (llmNotes ? ' ' + llmNotes : '');

      var turn = await executeCalculationAndSummarize(prefix);
      var warnings = Array.isArray(res.warnings) ? res.warnings.filter(Boolean) : [];
      var combinedNotice = [llmNotice].concat(warnings).filter(Boolean).join(' ');
      if (combinedNotice) {
        turn.notice = combinedNotice;
      }
      return turn;
    }

    function restoreSession(snap) {
      if (!snap || (snap.toolId !== 'sow' && snap.toolId !== 'funnel')) {
        return null;
      }
      resetState();
      state.phase = snap.phase || 'done';
      state.toolId = snap.toolId;
      state.slots = clone(snap.slots || {});
      state.slotSources = clone(snap.slotSources || {});
      state.slotEvidence = clone(snap.slotEvidence || {});
      state.docMeta = snap.docMeta ? clone(snap.docMeta) : null;
      state.result = snap.result ? clone(snap.result) : null;
      state.lastQuestion = snap.reply || '';

      var effective = getEffectiveInputs(state.toolId, state.slots, engine, state.slotSources, state.slotEvidence);
      var missing = getMissingRequired(state.toolId, state.slots);
      var chips = Array.isArray(snap.chips) && snap.chips.length > 0
        ? clone(snap.chips)
        : [
            { label: 'What-if: change an input', value: '__change__' },
            { label: 'Copy brief', value: '__copy__' },
            { label: 'Start over', value: '__reset__' }
          ];
      var turn = {
        reply: state.lastQuestion || 'Restored your temporary browser session estimate.',
        chips: chips,
        phase: state.phase,
        toolId: state.toolId,
        inputs: effective,
        missing: missing
      };
      if (state.docMeta) {
        turn.docMeta = state.docMeta;
      }
      if (state.result) {
        turn.result = state.result;
      }
      return turn;
    }

    return {
      start: start,
      handleUserMessage: handleUserMessage,
      ingestDocuments: ingestDocuments,
      restoreSession: restoreSession,
      setLlm: setLlm,
      reset: start,
      getState: getState
    };
  }

  return {
    TOOL_SCHEMAS: TOOL_SCHEMAS,
    normalizeNumber: normalizeNumber,
    parseAnswerForSlot: parseAnswerForSlot,
    validateSlotValue: validateSlotValue,
    getMissingRequired: getMissingRequired,
    getEffectiveInputs: getEffectiveInputs,
    buildEngineInput: buildEngineInput,
    runCalculation: runCalculation,
    summarizeResult: summarizeResult,
    detectToolFromText: detectToolFromText,
    buildExtractionPrompt: buildExtractionPrompt,
    parseLlmJson: parseLlmJson,
    createAgent: createAgent
  };
}));
