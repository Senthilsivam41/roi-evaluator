(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AiRoiGlossary = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TERMS = [
    {
      term: '35% Coding Rule (Amdahl\'s Law)',
      summary: 'Why 3x faster coding yields ~30% more projects, not 3x.',
      detail: 'Developers spend only about 35% of project time typing code. The other 65% goes to planning specs, reviewing code, testing, and releasing. Speeding up coding 3x shrinks coding from 35% to ~12%, so total project time drops to ~77% — freeing capacity for roughly +30% more shipped projects.'
    },
    {
      term: 'Person-Month',
      summary: '1 person working full-time for 1 month.',
      detail: 'A standard way to size project effort. Example: 6 developers working for 4 months = 24 person-months. The same 24 person-months with 8 developers takes 3 months.'
    },
    {
      term: 'Loaded / Burdened Cost',
      summary: 'Full employer cost of a developer (not just base pay).',
      detail: 'Includes base salary plus benefits, payroll taxes, equipment, and overhead. Using loaded cost makes savings and client pricing realistic.'
    },
    {
      term: 'Learning Dip (J-Curve)',
      summary: 'Months 1–3 where learning AI tools keeps speed flat or slightly slower.',
      detail: 'New teams spend extra time learning prompts, setting up test rules, and reviewing unfamiliar AI code. Net velocity usually breaks even in Months 4–6 and matures after Month 6.'
    },
    {
      term: 'SOW (Statement of Work)',
      summary: 'Client project contract and fixed-fee quote.',
      detail: 'Defines scope, timeline, price, and delivery assumptions for client work. Giving upfront discounts during a Month 1–3 learning dip can wipe out profit margin.'
    },
    {
      term: 'Automated Testing & CI',
      summary: 'Software checks that catch bugs automatically before human review.',
      detail: 'Continuous Integration (CI) runs automated tests, style checks, and security scans every time code changes. Without it, faster AI coding creates bugs and slows down senior reviewers.'
    },
    {
      term: 'Code Review Bottleneck (PR Queue)',
      summary: 'When AI writes code faster than senior engineers can review it.',
      detail: 'If developers open huge Pull Requests (PRs) faster than senior staff can check them, work piles up waiting for approval (+91% review delays in uncontrolled teams).'
    },
    {
      term: 'Weekly Active Users (WAU %)',
      summary: 'Share of the team actually using AI tools each week.',
      detail: 'You pay license fees for every seat, but only active weekly users generate time savings. Typical empirical adoption is 50–65%.'
    },
    {
      term: 'Usable Time (Recapture Rate)',
      summary: 'Share of saved minutes turned into real project output (default 50%).',
      detail: 'Saving 30 minutes does not always create 30 minutes of new product work — some goes to meetings, context switching, or breaks. Finance models count 50% conservatively.'
    },
    {
      term: 'Hidden Friction Cost (Friction Tax)',
      summary: 'Extra senior review hours and bug rework caused by faster coding.',
      detail: 'When testing is weak or junior-to-senior ratios are high, AI output creates extra code review load and defect cleanup that eats into gross savings.'
    },
    {
      term: 'Hard Cash vs. Freed-Up Time',
      summary: 'Actual budget avoided vs. redeployable team capacity.',
      detail: 'Hard cash means money you do not spend (avoided hires, fewer contractors, cancelled tools). Freed-up time (soft capacity) lets existing staff ship more features without extra headcount.'
    },
    {
      term: 'All-In AI Cost (TCO)',
      summary: 'Licenses + usage fees + testing tools + training + governance.',
      detail: 'Total Cost of Ownership counts every real cost of running AI safely: base IDE seats, token overages, CI/PR review tools, team training, and security governance.'
    },
    {
      term: 'Smart Model Routing (FinOps)',
      summary: 'Using cheap fast models for routine tasks and expensive models only for hard problems.',
      detail: 'Like driving an economy car ($4/day) for daily errands and saving the sports car ($60/day) for tough mountain roads. Cuts monthly AI bills by 50–75%.'
    },
    {
      term: '3-Year Value (NPV) & Payback',
      summary: 'Total 3-year net benefit in today\'s money and months to break even.',
      detail: 'Net Present Value (NPV) adds up Year 1–3 cash flows (discounted for time value) after subtracting AI costs and friction. Payback shows how many months until benefits cover upfront costs.'
    }
  ];

  var modalInjected = false;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderList(listEl, query) {
    var q = (query || '').trim().toLowerCase();
    var filtered = TERMS.filter(function (item) {
      if (!q) return true;
      return item.term.toLowerCase().indexOf(q) !== -1 ||
        item.summary.toLowerCase().indexOf(q) !== -1 ||
        item.detail.toLowerCase().indexOf(q) !== -1;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = '<p class="muted">No matching terms found.</p>';
      return;
    }

    listEl.innerHTML = filtered.map(function (item) {
      return '<div class="glossary-item">' +
        '<h4>' + escapeHtml(item.term) + '</h4>' +
        '<div class="glossary-summary">' + escapeHtml(item.summary) + '</div>' +
        '<p>' + escapeHtml(item.detail) + '</p>' +
        '</div>';
    }).join('');
  }

  function ensureModal() {
    if (typeof document === 'undefined' || modalInjected) return;
    if (document.getElementById('glossaryModal')) {
      modalInjected = true;
      return;
    }

    var backdrop = document.createElement('div');
    backdrop.id = 'glossaryModal';
    backdrop.className = 'glossary-backdrop hidden no-print';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'glossaryModalTitle');

    backdrop.innerHTML =
      '<div class="glossary-modal">' +
        '<div class="glossary-modal-header">' +
          '<div>' +
            '<h2 id="glossaryModalTitle">Plain-English Glossary</h2>' +
            '<p class="muted">Simple explanations of every term used in the ROI calculators</p>' +
          '</div>' +
          '<button type="button" id="glossaryCloseBtn" aria-label="Close glossary">Close ✕</button>' +
        '</div>' +
        '<div class="form-group" style="margin-bottom:12px;">' +
          '<input type="text" id="glossarySearchInput" placeholder="Search terms (e.g. person-month, J-curve, hard cash)..." autocomplete="off">' +
        '</div>' +
        '<div id="glossaryGrid" class="glossary-grid"></div>' +
      '</div>';

    document.body.appendChild(backdrop);
    modalInjected = true;

    var gridEl = document.getElementById('glossaryGrid');
    var searchEl = document.getElementById('glossarySearchInput');
    var closeBtn = document.getElementById('glossaryCloseBtn');

    renderList(gridEl, '');

    searchEl.addEventListener('input', function () {
      renderList(gridEl, searchEl.value);
    });

    function closeModal() {
      backdrop.classList.add('hidden');
    }

    closeBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', function (ev) {
      if (ev.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !backdrop.classList.contains('hidden')) {
        closeModal();
      }
    });
  }

  function openGlossary(initialQuery) {
    ensureModal();
    var backdrop = document.getElementById('glossaryModal');
    if (!backdrop) return;
    var searchEl = document.getElementById('glossarySearchInput');
    var gridEl = document.getElementById('glossaryGrid');
    if (searchEl) {
      searchEl.value = initialQuery || '';
      renderList(gridEl, searchEl.value);
    }
    backdrop.classList.remove('hidden');
    if (searchEl) searchEl.focus();
  }

  function bindTriggers() {
    if (typeof document === 'undefined') return;
    ensureModal();
    document.querySelectorAll('[data-open-glossary]').forEach(function (btn) {
      if (btn.dataset.glossaryBound) return;
      btn.dataset.glossaryBound = '1';
      btn.addEventListener('click', function () {
        openGlossary(btn.getAttribute('data-glossary-term') || '');
      });
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindTriggers);
    } else {
      bindTriggers();
    }
  }

  return {
    TERMS: TERMS,
    openGlossary: openGlossary
  };
}));
