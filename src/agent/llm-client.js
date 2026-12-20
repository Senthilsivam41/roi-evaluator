(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AiRoiLlmClient = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PROVIDER_PRESETS = {
    gemini: {
      id: 'gemini',
      label: 'Google Gemini (Free Tier)',
      protocol: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      defaultModel: 'gemini-2.5-flash-lite',
      requiresKey: true,
      keyUrl: 'https://aistudio.google.com/apikey',
      note: 'Free tier available in Google AI Studio.'
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter (Free Models)',
      protocol: 'openai',
      baseUrl: 'https://openrouter.ai/api/v1',
      defaultModel: 'meta-llama/llama-3.2-3b-instruct:free',
      requiresKey: true,
      keyUrl: 'https://openrouter.ai/keys',
      note: 'Use models ending in :free for zero-cost tier.'
    },
    groq: {
      id: 'groq',
      label: 'Groq (Free Tier)',
      protocol: 'openai',
      baseUrl: 'https://api.groq.com/openai/v1',
      defaultModel: 'llama-3.1-8b-instant',
      requiresKey: true,
      keyUrl: 'https://console.groq.com/keys',
      note: 'Fast free-tier inference with rate limits.'
    },
    ollama: {
      id: 'ollama',
      label: 'Ollama (Local, Free)',
      protocol: 'openai',
      baseUrl: 'http://localhost:11434/v1',
      defaultModel: 'llama3.2:3b',
      requiresKey: false,
      keyUrl: '',
      note: 'Local model; start Ollama with OLLAMA_ORIGINS=* for browser access.'
    }
  };

  function makeError(code, message) {
    var err = new Error(message);
    err.code = code;
    return err;
  }

  function mapHttpError(status, providerLabel) {
    if (status === 401 || status === 403) {
      return makeError('auth', providerLabel + ' rejected the API key or permissions (HTTP ' + status + '). Check your key.');
    }
    if (status === 429) {
      return makeError('rate_limited', providerLabel + ' rate limit or free quota reached (HTTP 429). Try again shortly or switch to offline guided mode.');
    }
    if (status === 404) {
      return makeError('model_not_found', providerLabel + ' model or endpoint was not found (HTTP 404). Check the model name.');
    }
    return makeError('http_error', providerLabel + ' returned an unexpected error (HTTP ' + status + ').');
  }

  function normalizeMessages(messages) {
    if (!Array.isArray(messages)) return [];
    var out = [];
    for (var i = 0; i < messages.length; i++) {
      var m = messages[i];
      if (!m || typeof m.text !== 'string') continue;
      var text = m.text.trim();
      if (!text) continue;
      out.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        text: text
      });
    }
    return out;
  }

  /**
   * Creates a lightweight browser/Node LLM client for BYOK free small models.
   * Never logs or embeds API keys in error messages.
   */
  function createLlmClient(config) {
    var cfg = config || {};
    var providerId = cfg.provider && PROVIDER_PRESETS[cfg.provider] ? cfg.provider : 'gemini';
    var preset = PROVIDER_PRESETS[providerId];
    var apiKey = typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '';
    var model = (typeof cfg.model === 'string' && cfg.model.trim()) ? cfg.model.trim() : preset.defaultModel;
    var baseUrl = (typeof cfg.baseUrl === 'string' && cfg.baseUrl.trim())
      ? cfg.baseUrl.trim().replace(/\/+$/, '')
      : preset.baseUrl;
    var fetchImpl = cfg.fetchImpl || (typeof globalThis !== 'undefined' ? globalThis.fetch : null);
    var timeoutMs = (typeof cfg.timeoutMs === 'number' && cfg.timeoutMs > 0) ? cfg.timeoutMs : 30000;

    if (typeof fetchImpl !== 'function') {
      throw makeError('network', 'Fetch API is not available in this environment.');
    }
    if (preset.requiresKey && !apiKey) {
      throw makeError('auth', 'An API key is required for ' + preset.label + '.');
    }

    async function runFetch(url, options) {
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timerId = null;
      if (controller) {
        timerId = setTimeout(function () {
          controller.abort();
        }, timeoutMs);
      }

      try {
        var reqOpts = Object.assign({}, options);
        if (controller) {
          reqOpts.signal = controller.signal;
        }
        return await fetchImpl(url, reqOpts);
      } catch (err) {
        if (err && err.name === 'AbortError') {
          throw makeError('network', preset.label + ' request timed out after ' + Math.round(timeoutMs / 1000) + 's.');
        }
        throw makeError('network', 'Network error reaching ' + preset.label + '. Check connection or CORS settings.');
      } finally {
        if (timerId !== null) {
          clearTimeout(timerId);
        }
      }
    }

    async function complete(params) {
      var p = params || {};
      var system = typeof p.system === 'string' ? p.system : '';
      var msgs = normalizeMessages(p.messages);
      var jsonMode = p.json !== undefined ? Boolean(p.json) : true;
      var maxTokens = (typeof p.maxTokens === 'number' && p.maxTokens > 0) ? Math.round(p.maxTokens) : 600;

      if (preset.protocol === 'gemini') {
        var geminiUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(model) + ':generateContent';

        var geminiBody = {
          contents: msgs.map(function (m) {
            return {
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.text }]
            };
          }),
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: maxTokens,
            responseMimeType: jsonMode ? 'application/json' : 'text/plain'
          }
        };
        if (system) {
          geminiBody.systemInstruction = { parts: [{ text: system }] };
        }

        var gRes = await runFetch(geminiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify(geminiBody)
        });

        if (!gRes.ok) {
          throw mapHttpError(gRes.status, preset.label);
        }

        var gData;
        try {
          gData = await gRes.json();
        } catch (_e) {
          throw makeError('http_error', preset.label + ' returned invalid JSON.');
        }

        var parts = gData &&
          Array.isArray(gData.candidates) &&
          gData.candidates[0] &&
          gData.candidates[0].content &&
          Array.isArray(gData.candidates[0].content.parts)
          ? gData.candidates[0].content.parts
          : [];

        var gText = parts.map(function (part) {
          return typeof part.text === 'string' ? part.text : '';
        }).join('').trim();

        if (!gText) {
          throw makeError('http_error', preset.label + ' returned an empty response.');
        }
        return gText;
      }

      // OpenAI-compatible protocol (OpenRouter, Groq, Ollama)
      var oaiUrl = baseUrl + '/chat/completions';
      var oaiHeaders = {
        'Content-Type': 'application/json'
      };
      if (apiKey) {
        oaiHeaders.Authorization = 'Bearer ' + apiKey;
      }

      var oaiMessages = [];
      if (system) {
        oaiMessages.push({ role: 'system', content: system });
      }
      for (var i = 0; i < msgs.length; i++) {
        oaiMessages.push({ role: msgs[i].role, content: msgs[i].text });
      }

      var oaiBody = {
        model: model,
        temperature: 0.2,
        max_tokens: maxTokens,
        messages: oaiMessages
      };

      var oRes = await runFetch(oaiUrl, {
        method: 'POST',
        headers: oaiHeaders,
        body: JSON.stringify(oaiBody)
      });

      if (!oRes.ok) {
        throw mapHttpError(oRes.status, preset.label);
      }

      var oData;
      try {
        oData = await oRes.json();
      } catch (_e2) {
        throw makeError('http_error', preset.label + ' returned invalid JSON.');
      }

      var oText = oData &&
        Array.isArray(oData.choices) &&
        oData.choices[0] &&
        oData.choices[0].message &&
        typeof oData.choices[0].message.content === 'string'
        ? oData.choices[0].message.content.trim()
        : '';

      if (!oText) {
        throw makeError('http_error', preset.label + ' returned an empty response.');
      }
      return oText;
    }

    return {
      provider: providerId,
      model: model,
      complete: complete
    };
  }

  return {
    PROVIDER_PRESETS: PROVIDER_PRESETS,
    createLlmClient: createLlmClient
  };
}));
