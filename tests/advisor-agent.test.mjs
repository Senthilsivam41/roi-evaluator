import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../src/core/roi-engine.js');
const llmClientMod = require('../src/agent/llm-client.js');
const advisorMod = require('../src/agent/advisor-agent.js');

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
