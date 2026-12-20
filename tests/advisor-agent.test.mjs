import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../src/core/roi-engine.js');
const llmClientMod = require('../src/agent/llm-client.js');
const docExtractor = require('../src/agent/doc-extractor.js');
const advisorMod = require('../src/agent/advisor-agent.js');

function buildSingleFileZip(fileName, contentBuf) {
  const nameBuf = Buffer.from(fileName, 'utf8');
  const compressed = zlib.deflateRawSync(contentBuf);

  const localHeader = Buffer.alloc(30 + nameBuf.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(0, 6);
  localHeader.writeUInt16LE(8, 8); // deflate
  localHeader.writeUInt16LE(0, 10);
  localHeader.writeUInt16LE(0, 12);
  localHeader.writeUInt32LE(0, 14); // crc skipped by extractor
  localHeader.writeUInt32LE(compressed.length, 18);
  localHeader.writeUInt32LE(contentBuf.length, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);
  nameBuf.copy(localHeader, 30);

  const cdOffset = localHeader.length + compressed.length;
  const cdHeader = Buffer.alloc(46 + nameBuf.length);
  cdHeader.writeUInt32LE(0x02014b50, 0);
  cdHeader.writeUInt16LE(20, 4);
  cdHeader.writeUInt16LE(20, 6);
  cdHeader.writeUInt16LE(0, 8);
  cdHeader.writeUInt16LE(8, 10);
  cdHeader.writeUInt16LE(0, 12);
  cdHeader.writeUInt16LE(0, 14);
  cdHeader.writeUInt32LE(0, 16);
  cdHeader.writeUInt32LE(compressed.length, 20);
  cdHeader.writeUInt32LE(contentBuf.length, 24);
  cdHeader.writeUInt16LE(nameBuf.length, 28);
  cdHeader.writeUInt16LE(0, 30);
  cdHeader.writeUInt16LE(0, 32);
  cdHeader.writeUInt16LE(0, 34);
  cdHeader.writeUInt16LE(0, 36);
  cdHeader.writeUInt32LE(0, 38);
  cdHeader.writeUInt32LE(0, 42);
  nameBuf.copy(cdHeader, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdHeader.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([localHeader, compressed, cdHeader, eocd]);
}

function buildFlatePdf(contentStreamText) {
  const compressed = zlib.deflateSync(Buffer.from(contentStreamText, 'latin1'));
  const head = Buffer.from(
    '%PDF-1.4\n' +
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n' +
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n' +
    '3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n' +
    `4 0 obj << /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`,
    'latin1'
  );
  const tail = Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1');
  return Buffer.concat([head, compressed, tail]);
}

test('normalizeNumber handles currency, suffixes, Indian formats, and rejects ranges', () => {
  assert.equal(advisorMod.normalizeNumber('12.5k'), 12500);
  assert.equal(advisorMod.normalizeNumber('₹3 lakh'), 300000);
  assert.equal(advisorMod.normalizeNumber('1.2 crore'), 12000000);
  assert.equal(advisorMod.normalizeNumber('25%'), 25);
  assert.equal(advisorMod.normalizeNumber('1,50,000'), 150000);
  assert.ok(Number.isNaN(advisorMod.normalizeNumber('10-20')));
});

test('parseAnswerForSlot handles enum index/word, booleans, and rejects decimal for integer', () => {
  const codebaseSlot = advisorMod.TOOL_SCHEMAS.sow.slots.find((s) => s.key === 'codebaseType');
  assert.deepEqual(advisorMod.parseAnswerForSlot(codebaseSlot, '3'), { ok: true, value: 'legacy' });
  assert.deepEqual(advisorMod.parseAnswerForSlot(codebaseSlot, 'legacy'), { ok: true, value: 'legacy' });

  const boolSlot = { key: 'contextHygieneEnabled', label: 'Context Hygiene', type: 'boolean' };
  assert.deepEqual(advisorMod.parseAnswerForSlot(boolSlot, 'yes'), { ok: true, value: true });
  assert.deepEqual(advisorMod.parseAnswerForSlot(boolSlot, 'no'), { ok: true, value: false });

  const teamSlot = advisorMod.TOOL_SCHEMAS.sow.slots.find((s) => s.key === 'teamSize');
  const decRes = advisorMod.parseAnswerForSlot(teamSlot, '2.5');
  assert.equal(decRes.ok, false);
  assert.match(decRes.reason, /whole number/i);
});

test('offline SOW end-to-end confirms first and matches engine output exactly', async () => {
  const agent = advisorMod.createAgent({ engine, llm: null });
  const t0 = agent.start();
  assert.equal(t0.phase, 'choose_tool');

  let turn = await agent.handleUserMessage('sow');
  assert.equal(turn.phase, 'collect');

  const answers = ['USD', '24', '6', '12500', 'modern', 'medium', 'ramping'];
  for (const ans of answers) {
    turn = await agent.handleUserMessage(ans);
  }

  assert.equal(turn.phase, 'confirm');
  assert.equal(turn.result, undefined);

  turn = await agent.handleUserMessage('Run calculation');
  assert.equal(turn.phase, 'done');
  assert.ok(turn.result);

  const direct = engine.calculateSowEstimate({
    currency: 'USD',
    baselineEffortPM: 24,
    teamSize: 6,
    monthlyLoadedRate: 12500,
    codebaseType: 'modern',
    pipelineMaturity: 'medium',
    rolloutStage: 'ramping',
    beyondCodingEnabled: true,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40,
    targetMarginPct: 25,
    riskContingencyPct: 10,
    codingSpeedup: 3.0,
    sowName: 'Untitled SOW Engagement'
  });

  assert.equal(turn.result.data.decision.verdict, direct.decision.verdict);
  assert.equal(turn.result.data.pricing.recommendedClientPrice, direct.pricing.recommendedClientPrice);
});

test('INR currency scales assumed aiCostPerDevMo by fxPerUsd (round(210 * 84) = 17640)', () => {
  const effective = advisorMod.getEffectiveInputs('sow', { currency: 'INR' }, engine);
  assert.equal(effective.values.aiCostPerDevMo, 17640);
  assert.equal(effective.sources.aiCostPerDevMo, 'default');
});

test('teamSize 0 stays in collect, reports range error, and produces no result', async () => {
  const agent = advisorMod.createAgent({ engine, llm: null });
  agent.start();
  await agent.handleUserMessage('sow');
  await agent.handleUserMessage('USD');
  await agent.handleUserMessage('24');
  const turn = await agent.handleUserMessage('0');

  assert.equal(turn.phase, 'collect');
  assert.equal(turn.result, undefined);
  assert.match(turn.reply, /1 and 500/i);
});

test('Funnel requires billableHourlyRate only for it_services and always requires avoided-hire fields', () => {
  const baseFunnel = {
    currency: 'USD',
    seniorCount: 5,
    midCount: 10,
    juniorCount: 5,
    seniorAnnualCost: 190000,
    midAnnualCost: 150000,
    juniorAnnualCost: 110000,
    wauPct: 60,
    deliveryMaturity: 'moderate'
  };

  const productMissing = advisorMod.getMissingRequired('funnel', Object.assign({ commercialMode: 'product' }, baseFunnel));
  assert.equal(productMissing.includes('billableHourlyRate'), false);
  assert.deepEqual(productMissing, ['avoidedJuniorHires', 'avoidedContractorAnnual', 'toolConsolidationAnnual']);

  const servicesMissing = advisorMod.getMissingRequired('funnel', Object.assign({ commercialMode: 'it_services' }, baseFunnel));
  assert.equal(servicesMissing.includes('billableHourlyRate'), true);
  assert.equal(servicesMissing.includes('avoidedJuniorHires'), true);
});

test('Mock LLM handles multi-field JSON + unclear, ignores unknown/out-of-range, and falls back on garbage or rate_limited', async () => {
  // 1. Multi-field JSON with unclear + unknown + out-of-range
  const mockLlm = {
    async complete() {
      return JSON.stringify({
        tool: 'sow',
        values: {
          currency: 'USD',
          baselineEffortPM: 30,
          teamSize: 0,
          secretFakeField: 999
        },
        unclear: [{ key: 'monthlyLoadedRate', reason: 'You gave a range 10k-15k' }],
        question: 'Can you share one monthly loaded cost per developer in USD?',
        answer: ''
      });
    }
  };

  const agent = advisorMod.createAgent({ engine, llm: mockLlm });
  agent.start();
  await agent.handleUserMessage('sow');
  const t1 = await agent.handleUserMessage('USD, 30 person-months, maybe 0 devs, cost 10k-15k');

  assert.equal(t1.phase, 'collect');
  assert.equal(t1.result, undefined);
  assert.equal(t1.inputs.values.baselineEffortPM, 30);
  assert.equal(t1.inputs.values.teamSize, undefined);
  assert.equal(t1.inputs.values.secretFakeField, undefined);
  assert.match(t1.reply, /Team Size|Monthly Loaded Cost/i);

  // 2. Garbage text -> deterministic fallback without throwing
  const garbageAgent = advisorMod.createAgent({
    engine,
    llm: { async complete() { return 'not json at all {{{'; } }
  });
  garbageAgent.start();
  await garbageAgent.handleUserMessage('sow');
  const gTurn = await garbageAgent.handleUserMessage('USD');
  assert.equal(gTurn.phase, 'collect');
  assert.equal(gTurn.inputs.values.currency, 'USD');
  assert.ok(gTurn.notice);

  // 3. Rate limit error -> turn still answered + notice
  const rateLimitAgent = advisorMod.createAgent({
    engine,
    llm: {
      async complete() {
        const err = new Error('Too many requests');
        err.code = 'rate_limited';
        throw err;
      }
    }
  });
  rateLimitAgent.start();
  await rateLimitAgent.handleUserMessage('sow');
  const rTurn = await rateLimitAgent.handleUserMessage('EUR');
  assert.equal(rTurn.inputs.values.currency, 'EUR');
  assert.match(rTurn.notice, /quota|offline/i);
});

test('llm-client formats Gemini and OpenAI-compatible requests and maps HTTP errors', async () => {
  let capturedUrl = '';
  let capturedInit = null;

  const geminiClient = llmClientMod.createLlmClient({
    provider: 'gemini',
    apiKey: 'secret-gemini-key',
    model: 'gemini-2.5-flash-lite',
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return {
        ok: true,
        status: 200,
        async json() {
          return { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] };
        }
      };
    }
  });

  const gOut = await geminiClient.complete({
    system: 'Return JSON',
    messages: [{ role: 'user', text: 'Hi' }],
    json: true
  });
  assert.equal(gOut, '{"ok":true}');
  assert.match(capturedUrl, /gemini-2\.5-flash-lite:generateContent/);
  assert.equal(capturedInit.headers['x-goog-api-key'], 'secret-gemini-key');
  const gBody = JSON.parse(capturedInit.body);
  assert.equal(gBody.generationConfig.responseMimeType, 'application/json');

  // OpenAI-compatible with key
  const groqClient = llmClientMod.createLlmClient({
    provider: 'groq',
    apiKey: 'secret-groq-key',
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return {
        ok: true,
        status: 200,
        async json() {
          return { choices: [{ message: { content: 'hello' } }] };
        }
      };
    }
  });
  const oOut = await groqClient.complete({ system: 'Sys', messages: [{ role: 'user', text: 'Yo' }], json: false });
  assert.equal(oOut, 'hello');
  assert.match(capturedUrl, /\/chat\/completions$/);
  assert.equal(capturedInit.headers.Authorization, 'Bearer secret-groq-key');

  // Ollama without key omits Authorization header
  const ollamaClient = llmClientMod.createLlmClient({
    provider: 'ollama',
    apiKey: '',
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return {
        ok: true,
        status: 200,
        async json() {
          return { choices: [{ message: { content: 'local ok' } }] };
        }
      };
    }
  });
  await ollamaClient.complete({ system: 'Sys', messages: [{ role: 'user', text: 'Yo' }] });
  assert.equal(capturedInit.headers.Authorization, undefined);

  // 429 -> rate_limited, 401 -> auth (never leaks key)
  const err429Client = llmClientMod.createLlmClient({
    provider: 'gemini',
    apiKey: 'super-secret-xyz',
    fetchImpl: async () => ({ ok: false, status: 429 })
  });
  await assert.rejects(
    () => err429Client.complete({ messages: [{ role: 'user', text: 'test' }] }),
    (err) => err.code === 'rate_limited' && !err.message.includes('super-secret-xyz')
  );

  const err401Client = llmClientMod.createLlmClient({
    provider: 'gemini',
    apiKey: 'super-secret-xyz',
    fetchImpl: async () => ({ ok: false, status: 401 })
  });
  await assert.rejects(
    () => err401Client.complete({ messages: [{ role: 'user', text: 'test' }] }),
    (err) => err.code === 'auth' && !err.message.includes('super-secret-xyz')
  );
});

test('doc-extractor extracts multi-doc SOW + CSV rate card and preserves provenance', async () => {
  const sowMd = [
    '# Billing Core SOW',
    'Client: Northwind Traders',
    'Baseline Effort: 30 person-months',
    'Team Size: 5 developers',
    'Codebase: Legacy monolith with tightly coupled DB',
    'Pipeline: Weak manual QA and infrequent releases'
  ].join('\n');
  const csv = [
    'Field,Value',
    'Currency,USD',
    'Monthly Loaded Cost per Developer,14000'
  ].join('\n');

  const d1 = await docExtractor.parseDocumentBytes('billing-sow.md', Buffer.from(sowMd, 'utf8'));
  const d2 = await docExtractor.parseDocumentBytes('rate-card.csv', Buffer.from(csv, 'utf8'));
  const extracted = docExtractor.extractSignalsFromDocuments([d1, d2], '');

  assert.equal(extracted.toolId, 'sow');
  assert.equal(extracted.signals.baselineEffortPM, 30);
  assert.equal(extracted.signals.teamSize, 5);
  assert.equal(extracted.signals.monthlyLoadedRate, 14000);
  assert.equal(extracted.signals.currency, 'USD');
  assert.equal(extracted.signals.codebaseType, 'legacy');
  assert.equal(extracted.signals.pipelineMaturity, 'low');
  assert.equal(extracted.sources.baselineEffortPM, 'doc');
  assert.equal(extracted.sources.monthlyLoadedRate, 'doc');
});

test('doc-extractor derives PRD scope sizing when effort PMs are omitted', async () => {
  const encoder = new TextEncoder();
  const parsed = [];
  for (const sample of docExtractor.SAMPLE_DOC_PACK) {
    parsed.push(await docExtractor.parseDocumentBytes(sample.fileName, encoder.encode(sample.content)));
  }
  const extracted = docExtractor.extractSignalsFromDocuments(parsed, 'sow');

  assert.equal(extracted.toolId, 'sow');
  assert.ok(extracted.prdSizing);
  assert.ok(extracted.signals.baselineEffortPM > 0);
  assert.ok(extracted.signals.teamSize >= 1);
  assert.equal(extracted.sources.baselineEffortPM, 'derived');
  assert.equal(extracted.sources.teamSize, 'derived');
  assert.equal(extracted.signals.monthlyLoadedRate, 12500);
  assert.equal(extracted.sources.monthlyLoadedRate, 'doc');
});

test('doc-extractor parses in-memory DOCX PKZIP word/document.xml', async () => {
  const xml = '<?xml version="1.0" encoding="UTF-8"?><w:document><w:body><w:p><w:r><w:t>Project: Atlas Portal</w:t></w:r></w:p><w:p><w:r><w:t>Baseline Effort: 18 person-months</w:t></w:r></w:p><w:p><w:r><w:t>Team Size: 4 developers</w:t></w:r></w:p></w:body></w:document>';
  const docxBuf = buildSingleFileZip('word/document.xml', Buffer.from(xml, 'utf8'));
  const parsed = await docExtractor.parseDocumentBytes('atlas-sow.docx', docxBuf);

  assert.equal(parsed.isScannedOrEmpty, false);
  assert.match(parsed.text, /Atlas Portal/);
  assert.match(parsed.text, /18 person-months/);

  const extracted = docExtractor.extractSignalsFromDocuments([parsed], 'sow');
  assert.equal(extracted.signals.baselineEffortPM, 18);
  assert.equal(extracted.signals.teamSize, 4);
});

test('doc-extractor parses FlateDecode PDF streams and ingestDocuments computes exact SOW ROI', async () => {
  const pdfStream = 'BT /F1 12 Tf 72 720 Td (Project: Payments Upgrade) Tj T* [(Team Size: 6 developers) -150 (30 person-months)] TJ T* (Monthly Loaded Cost: $12,500) Tj ET';
  const pdfBuf = buildFlatePdf(pdfStream);
  const parsed = await docExtractor.parseDocumentBytes('payments-sow.pdf', pdfBuf);

  assert.equal(parsed.isPdf, true);
  assert.equal(parsed.isScannedOrEmpty, false);
  assert.match(parsed.text, /Payments Upgrade/);
  assert.match(parsed.text, /30 person-months/);

  const extracted = docExtractor.extractSignalsFromDocuments([parsed], 'sow');
  assert.equal(extracted.signals.teamSize, 6);
  assert.equal(extracted.signals.baselineEffortPM, 30);
  assert.equal(extracted.signals.monthlyLoadedRate, 12500);

  const agent = advisorMod.createAgent({ engine, llm: null });
  agent.start();
  const turn = await agent.ingestDocuments(extracted);
  assert.equal(turn.phase, 'done');
  assert.equal(turn.toolId, 'sow');
  assert.ok(turn.result);

  const direct = engine.calculateSowEstimate({
    currency: 'USD',
    baselineEffortPM: 30,
    teamSize: 6,
    monthlyLoadedRate: 12500,
    codebaseType: 'modern',
    pipelineMaturity: 'medium',
    rolloutStage: 'ramping',
    beyondCodingEnabled: true,
    aiCostPerDevMo: 210,
    enablementSplitPct: 40,
    targetMarginPct: 25,
    riskContingencyPct: 10,
    codingSpeedup: 3.0,
    sowName: turn.inputs.values.sowName
  });
  assert.equal(turn.result.data.pricing.recommendedClientPrice, direct.pricing.recommendedClientPrice);
});

test('scanned PDF warns without calling LLM extraction and text-only LLM extraction validates ranges', async () => {
  const emptyPdf = buildFlatePdf('q 100 0 0 100 0 0 cm /Im1 Do Q');
  const parsedEmpty = await docExtractor.parseDocumentBytes('scanned-sow.pdf', emptyPdf);
  assert.equal(parsedEmpty.isPdf, true);
  assert.equal(parsedEmpty.isScannedOrEmpty, true);
  assert.equal(parsedEmpty.inlineBase64, undefined);
  assert.ok(parsedEmpty.warnings.some((w) => /searchable text PDF/i.test(w)));

  // Ensure scanned/empty PDF skips json extraction LLM call completely
  const scannedCalls = [];
  const scannedClient = llmClientMod.createLlmClient({
    provider: 'gemini',
    apiKey: 'test-key',
    fetchImpl: async (_url, init) => {
      scannedCalls.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 200,
        async json() {
          return { candidates: [{ content: { parts: [{ text: 'Plain summary.' }] } }] };
        }
      };
    }
  });
  const emptyExtracted = docExtractor.extractSignalsFromDocuments([parsedEmpty], 'sow');
  const scanAgent = advisorMod.createAgent({ engine, llm: scannedClient });
  scanAgent.start();
  const scanTurn = await scanAgent.ingestDocuments(emptyExtracted);
  assert.equal(scanTurn.phase, 'done');
  assert.equal(scannedCalls.some((b) => b.generationConfig.responseMimeType === 'application/json'), false);
  assert.ok(scannedCalls.every((b) => b.contents[0].parts.every((p) => p.inlineData === undefined)));
  assert.match(scanTurn.notice || '', /searchable text PDF/i);

  // Searchable text SOW uses text-only Gemini request and rejects out-of-range values
  const searchableText = 'Project: Cloud Migration SOW\nClient: Contoso\nNotes: Details in text format.';
  const parsedText = await docExtractor.parseDocumentBytes('cloud-sow.md', Buffer.from(searchableText, 'utf8'));
  const capturedBodies = [];
  const geminiClient = llmClientMod.createLlmClient({
    provider: 'gemini',
    apiKey: 'test-key',
    fetchImpl: async (_url, init) => {
      capturedBodies.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    sowName: 'Cloud Migration SOW',
                    clientName: 'Contoso',
                    values: {
                      currency: 'EUR',
                      baselineEffortPM: 20,
                      teamSize: 0, // invalid -> must be rejected
                      monthlyLoadedRate: 11000
                    },
                    notes: 'Extracted from text.'
                  })
                }]
              }
            }]
          };
        }
      };
    }
  });

  const extracted = docExtractor.extractSignalsFromDocuments([parsedText], 'sow');
  const agent = advisorMod.createAgent({ engine, llm: geminiClient });
  agent.start();
  const turn = await agent.ingestDocuments(extracted);

  const extractBody = capturedBodies[0];
  const parts = extractBody.contents[0].parts;
  assert.equal(parts.length, 1);
  assert.equal(typeof parts[0].text, 'string');
  assert.equal(parts[0].inlineData, undefined);
  assert.equal(extractBody.generationConfig.maxOutputTokens, 900);

  assert.equal(turn.phase, 'done');
  assert.equal(turn.inputs.values.currency, 'EUR');
  assert.equal(turn.inputs.values.baselineEffortPM, 20);
  assert.equal(turn.inputs.values.monthlyLoadedRate, 11000);
  assert.notEqual(turn.inputs.values.teamSize, 0); // out-of-range value rejected
  assert.equal(turn.inputs.sources.baselineEffortPM, 'doc');
  assert.equal(turn.inputs.sources.teamSize, 'default');
  assert.equal(turn.docMeta.clientName, 'Contoso');
});

test('getState and restoreSession preserve provenance, docMeta, result, and follow-up edits', async () => {
  const sowMd = [
    '# ERP Migration SOW',
    'Client: Initech',
    'Baseline Effort: 24 person-months',
    'Team Size: 6 developers',
    'Monthly Loaded Cost: $12,000',
    'Codebase: Modern microservices',
    'Pipeline: Automated CI/CD with unit tests'
  ].join('\n');
  const d1 = await docExtractor.parseDocumentBytes('erp-sow.md', Buffer.from(sowMd, 'utf8'));
  const extracted = docExtractor.extractSignalsFromDocuments([d1], 'sow');

  const agent1 = advisorMod.createAgent({ engine, llm: null });
  agent1.start();
  const t1 = await agent1.ingestDocuments(extracted);
  const snap = agent1.getState();

  assert.equal(snap.slotSources.baselineEffortPM, 'doc');
  assert.equal(snap.docMeta.clientName, 'Initech');
  assert.ok(snap.result);

  const agent2 = advisorMod.createAgent({ engine, llm: null });
  const restored = agent2.restoreSession(Object.assign({}, snap, { reply: t1.reply, chips: t1.chips }));
  assert.ok(restored);
  assert.equal(restored.phase, 'done');
  assert.equal(restored.inputs.sources.baselineEffortPM, 'doc');
  assert.equal(restored.inputs.values.baselineEffortPM, 24);
  assert.equal(restored.docMeta.clientName, 'Initech');
  assert.equal(restored.result.data.pricing.recommendedClientPrice, t1.result.data.pricing.recommendedClientPrice);

  // Follow-up what-if edit works after restore
  const changeTurn = await agent2.handleUserMessage('__change__');
  assert.equal(changeTurn.phase, 'done');
  assert.ok(changeTurn.chips.some((c) => c.value === '__edit__:baselineEffortPM'));
});

test('doc-extractor enforces per-type file size limits, batch cap, file count, and 60k text cap', async () => {
  const MB = 1024 * 1024;
  assert.equal(docExtractor.getMaxBytesForFile('sow.pdf'), 4 * MB);
  assert.equal(docExtractor.getMaxBytesForFile('sow.docx'), 3 * MB);
  for (const ext of ['md', 'markdown', 'txt', 'csv', 'tsv', 'json', 'html', 'htm', 'rtf']) {
    assert.equal(docExtractor.getMaxBytesForFile(`doc.${ext}`), 1 * MB, `Expected 1 MB cap for .${ext}`);
  }
  assert.equal(docExtractor.getMaxBytesForFile('bad.exe'), 0);

  // Per-file limits
  const badPdf = docExtractor.validateFileBatch([{ name: 'big.pdf', size: 4.5 * MB }]);
  assert.equal(badPdf.ok, false);
  assert.match(badPdf.error, /4 MB max limit for \.pdf/i);
  assert.equal(docExtractor.validateFileBatch([{ name: 'ok.pdf', size: 3.5 * MB }]).ok, true);

  const badDocx = docExtractor.validateFileBatch([{ name: 'big.docx', size: 3.5 * MB }]);
  assert.equal(badDocx.ok, false);
  assert.match(badDocx.error, /3 MB max limit for \.docx/i);
  assert.equal(docExtractor.validateFileBatch([{ name: 'ok.docx', size: 2.5 * MB }]).ok, true);

  const badCsv = docExtractor.validateFileBatch([{ name: 'big.csv', size: 1.5 * MB }]);
  assert.equal(badCsv.ok, false);
  assert.match(badCsv.error, /1 MB max limit for \.csv/i);
  const badMd = docExtractor.validateFileBatch([{ name: 'big.md', size: 1.5 * MB }]);
  assert.equal(badMd.ok, false);
  assert.match(badMd.error, /1 MB max limit for \.md/i);
  assert.equal(docExtractor.validateFileBatch([{ name: 'ok.csv', size: 500 * 1024 }]).ok, true);

  // Batch total > 12 MB (four 3.5 MB PDFs = 14 MB)
  const badBatch = docExtractor.validateFileBatch([
    { name: 'a.pdf', size: 3.5 * MB },
    { name: 'b.pdf', size: 3.5 * MB },
    { name: 'c.pdf', size: 3.5 * MB },
    { name: 'd.pdf', size: 3.5 * MB }
  ]);
  assert.equal(badBatch.ok, false);
  assert.match(badBatch.error, /12 MB batch limit/i);

  // File count > 8
  const tooMany = Array.from({ length: 9 }, (_, i) => ({ name: `f${i}.txt`, size: 100 }));
  const badCount = docExtractor.validateFileBatch(tooMany);
  assert.equal(badCount.ok, false);
  assert.match(badCount.error, /up to 8 files/i);

  // 60k-char extracted text cap + warning
  const hugeTxt = 'A'.repeat(70000);
  const parsed = await docExtractor.parseDocumentBytes('huge.txt', Buffer.from(hugeTxt, 'utf8'));
  assert.equal(parsed.text.length, 60000);
  assert.ok(parsed.warnings.some((w) => /60,000 characters/i.test(w)));
});
