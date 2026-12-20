(function () {
  'use strict';

  function printMemo(mode) {
    var printMode = mode === 'client' ? 'client' : 'internal';
    document.body.dataset.printMode = printMode;

    var dateEl = document.getElementById('print-date');
    if (dateEl) {
      dateEl.textContent = new Date().toLocaleDateString();
    }

    var audienceEl = document.getElementById('print-audience');
    if (audienceEl) {
      audienceEl.textContent = printMode === 'client'
        ? 'Client SOW Summary'
        : 'Internal Delivery Review';
    }

    window.print();
  }

  window.printMemo = printMemo;
}());
