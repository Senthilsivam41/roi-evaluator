(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AiRoiDocExtractor = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SUPPORTED_EXTS = [
    'pdf', 'docx', 'md', 'markdown', 'txt', 'csv', 'tsv', 'json', 'html', 'htm', 'rtf'
  ];

  var MAX_FILES = 8;
  var FILE_SIZE_LIMITS_BY_EXT = {
    pdf: 4 * 1024 * 1024,
    docx: 3 * 1024 * 1024,
    md: 1 * 1024 * 1024,
    markdown: 1 * 1024 * 1024,
    txt: 1 * 1024 * 1024,
    html: 1 * 1024 * 1024,
    htm: 1 * 1024 * 1024,
    rtf: 1 * 1024 * 1024,
    csv: 1 * 1024 * 1024,
    tsv: 1 * 1024 * 1024,
    json: 1 * 1024 * 1024
  };
  var MAX_FILE_BYTES = 4 * 1024 * 1024;
  var MAX_TOTAL_BYTES = 12 * 1024 * 1024;
  var MAX_DOC_TEXT_CHARS = 60000;

  var SAMPLE_DOC_PACK = [
    {
      fileName: 'checkout-modernization-prd.md',
      content: [
        '# Checkout Platform Modernization PRD',
        '',
        '**Client:** Acme Commerce',
        '**Target Kickoff:** 2027-02-01',
        '**Codebase:** Existing modern microservices with legacy payment adapter',
        '**Pipeline:** Automated CI/CD with GitHub Actions, unit tests, and SAST gates',
        '**Team AI Readiness:** Ramping (3-6 months into AI coding assistant adoption)',
        '',
        '## Functional Requirements',
        '- FR-1: As a shopper, I want a single-page checkout screen with saved cards.',
        '- FR-2: As a merchant, I want an order dashboard and refund management view.',
        '- FR-3: As a finance user, I want real-time tax calculation via external ERP integration.',
        '- FR-4: As a shopper, I want SSO and OAuth login plus guest checkout.',
        '- FR-5: As an operator, I want webhook reconciliation with Stripe payment events.',
        '- FR-6: As an auditor, I want PCI compliant tokenization and audit trail portal.',
        '- FR-7: As a merchant, I want GraphQL REST API endpoints for mobile checkout.',
        '- FR-8: As a shopper, I want multi-currency cart totals modal and receipt view.',
        '- FR-9: As a support agent, I want dispute triage screen and CRM sync.',
        '- FR-10: As an admin, I want multi-tenant feature flag rollout controls.',
        '- FR-11: As a developer, I want automated Playwright regression suite for checkout flows.',
        '- FR-12: As a shopper, I want offline retry messaging on flaky mobile networks.',
        '',
        '## Delivery Scope Notes',
        'AI tools will be used for PRDs, test generation, and advisory PR pre-review.'
      ].join('\n')
    },
    {
      fileName: 'delivery-rate-card.csv',
      content: [
        'Field,Value',
        'Currency,USD',
        'Monthly Loaded Cost per Developer,12500',
        'Target Gross Margin (%),25',
        'Rework Contingency (%),10',
        'AI Code-Gen Spend / Dev / Mo,210',
        'Platform/QA Budget Split (%),40'
      ].join('\n')
    }
  ];

  function roundTo(val, decimals) {
    var factor = Math.pow(10, decimals || 0);
    return Math.round(val * factor) / factor;
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function getExt(fileName) {
    var s = String(fileName || '').trim().toLowerCase();
    var idx = s.lastIndexOf('.');
    return idx === -1 ? '' : s.slice(idx + 1);
  }

  function isSupportedFile(fileName) {
    return SUPPORTED_EXTS.indexOf(getExt(fileName)) !== -1;
  }

  function getMaxBytesForFile(fileName) {
    var ext = getExt(fileName);
    return Object.prototype.hasOwnProperty.call(FILE_SIZE_LIMITS_BY_EXT, ext)
      ? FILE_SIZE_LIMITS_BY_EXT[ext]
      : 0;
  }

  function formatBytesLabel(bytes) {
    var b = Number(bytes || 0);
    if (!Number.isFinite(b) || b < 1024) return Math.max(0, Math.round(b)) + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    var mb = b / (1024 * 1024);
    return (Math.abs(mb - Math.round(mb)) < 1e-6 ? String(Math.round(mb)) : mb.toFixed(2)) + ' MB';
  }

  function capExtractedDoc(doc) {
    if (doc && typeof doc.text === 'string' && doc.text.length > MAX_DOC_TEXT_CHARS) {
      doc.text = doc.text.slice(0, MAX_DOC_TEXT_CHARS);
      doc.warnings = (Array.isArray(doc.warnings) ? doc.warnings : []).concat([
        doc.fileName + ': Truncated extracted text to 60,000 characters to control processing time and AI cost.'
      ]);
    }
    return doc;
  }

  function validateFileBatch(filesMeta) {
    var list = Array.isArray(filesMeta) ? filesMeta : [];
    if (list.length === 0) {
      return { ok: false, error: 'Please select at least one document to analyze.' };
    }
    if (list.length > MAX_FILES) {
      return { ok: false, error: 'Upload up to ' + MAX_FILES + ' files per run (received ' + list.length + ').' };
    }
    var total = 0;
    for (var i = 0; i < list.length; i++) {
      var f = list[i] || {};
      var name = String(f.name || f.fileName || '');
      var size = Number(f.size || 0);
      if (!isSupportedFile(name)) {
        return {
          ok: false,
          error: 'Unsupported file type "' + name + '". Supported: ' + SUPPORTED_EXTS.join(', ') + '.'
        };
      }
      var ext = getExt(name);
      var maxBytes = getMaxBytesForFile(name);
      if (size > maxBytes) {
        return {
          ok: false,
          error: '"' + name + '" (' + formatBytesLabel(size) + ') exceeds the ' + formatBytesLabel(maxBytes) + ' max limit for .' + ext + ' files (set to control processing time and AI cost).'
        };
      }
      total += size;
    }
    if (total > MAX_TOTAL_BYTES) {
      return {
        ok: false,
        error: 'Total upload size (' + formatBytesLabel(total) + ') exceeds the ' + formatBytesLabel(MAX_TOTAL_BYTES) + ' batch limit across up to ' + MAX_FILES + ' files.'
      };
    }
    return { ok: true };
  }

  function toUint8(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input)) {
      return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    return new Uint8Array(0);
  }

  function decodeUtf8(bytes) {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  function decodeLatin1(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i++) {
      out += String.fromCharCode(bytes[i]);
    }
    return out;
  }

  function decodeEntities(str) {
    return String(str || '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&amp;/gi, '&')
      .replace(/&#(\d+);/g, function (_m, dec) { return String.fromCharCode(parseInt(dec, 10)); })
      .replace(/&#x([0-9a-f]+);/gi, function (_m, hex) { return String.fromCharCode(parseInt(hex, 16)); });
  }

  function cleanWhitespace(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[ \t\u00A0]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function stripRtf(raw) {
    return cleanWhitespace(
      String(raw || '')
        .replace(/\\par[d]?\b/g, '\n')
        .replace(/\\line\b/g, '\n')
        .replace(/\\tab\b/g, ' ')
        .replace(/\\'[0-9a-f]{2}/gi, function (m) {
          return String.fromCharCode(parseInt(m.slice(2), 16));
        })
        .replace(/\\[a-z]+-?\d* ?/gi, '')
        .replace(/[{}]/g, '')
    );
  }

  function stripHtml(raw) {
    var cleaned = String(raw || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/?(?:p|div|br|li|tr|h[1-6]|section|article|header|footer|hr)\b[^>]*>/gi, '\n')
      .replace(/<\/?(?:td|th)\b[^>]*>/gi, ' | ')
      .replace(/<[^>]+>/g, ' ');
    return cleanWhitespace(decodeEntities(cleaned));
  }

  function flattenJson(raw) {
    try {
      var parsed = JSON.parse(raw);
      var lines = [];
      function walk(node, prefix) {
        if (node === null || node === undefined) return;
        if (typeof node !== 'object') {
          lines.push((prefix ? prefix + ': ' : '') + String(node));
          return;
        }
        if (Array.isArray(node)) {
          for (var i = 0; i < node.length; i++) {
            walk(node[i], prefix ? prefix + '[' + i + ']' : '');
          }
          return;
        }
        var keys = Object.keys(node);
        for (var k = 0; k < keys.length; k++) {
          var key = keys[k];
          walk(node[key], prefix ? prefix + ' ' + key : key);
        }
      }
      walk(parsed, '');
      return cleanWhitespace(lines.join('\n'));
    } catch (_err) {
      return cleanWhitespace(raw);
    }
  }

  async function inflateStream(bytes, format) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('DecompressionStream unavailable');
    }
    var ds = new DecompressionStream(format);
    var writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    var reader = ds.readable.getReader();
    var chunks = [];
    var totalLen = 0;
    while (true) {
      var step = await reader.read();
      if (step.done) break;
      chunks.push(step.value);
      totalLen += step.value.length;
    }
    var out = new Uint8Array(totalLen);
    var offset = 0;
    for (var i = 0; i < chunks.length; i++) {
      out.set(chunks[i], offset);
      offset += chunks[i].length;
    }
    return out;
  }

  function readU16LE(bytes, off) {
    return bytes[off] | (bytes[off + 1] << 8);
  }

  function readU32LE(bytes, off) {
    return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
  }

  function xmlWordToText(xml) {
    return cleanWhitespace(
      decodeEntities(
        String(xml || '')
          .replace(/<w:tab\b[^>]*\/?>/gi, ' ')
          .replace(/<w:br\b[^>]*\/?>/gi, '\n')
          .replace(/<\/w:tc>/gi, ' | ')
          .replace(/<\/w:tr>/gi, '\n')
          .replace(/<\/w:p>/gi, '\n')
          .replace(/<[^>]+>/g, '')
      )
    );
  }

  async function parseDocxBytes(bytes) {
    var warnings = [];
    // Locate End of Central Directory (0x06054b50)
    var minOff = Math.max(0, bytes.length - 65558);
    var eocd = -1;
    for (var i = bytes.length - 22; i >= minOff; i--) {
      if (readU32LE(bytes, i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd === -1) {
      return { text: '', warnings: ['Could not locate ZIP directory inside DOCX file.'] };
    }

    var cdCount = readU16LE(bytes, eocd + 10);
    var cdOffset = readU32LE(bytes, eocd + 16);
    var ptr = cdOffset;
    var parts = [];

    for (var e = 0; e < cdCount && ptr + 46 <= bytes.length; e++) {
      if (readU32LE(bytes, ptr) !== 0x02014b50) break;
      var method = readU16LE(bytes, ptr + 10);
      var compSize = readU32LE(bytes, ptr + 20);
      var nameLen = readU16LE(bytes, ptr + 28);
      var extraLen = readU16LE(bytes, ptr + 30);
      var commentLen = readU16LE(bytes, ptr + 32);
      var localOff = readU32LE(bytes, ptr + 42);
      var entryName = decodeUtf8(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      var isDocXml = entryName === 'word/document.xml' ||
        /^word\/(?:header|footer)\d*\.xml$/i.test(entryName);
      if (!isDocXml) continue;

      if (localOff + 30 > bytes.length || readU32LE(bytes, localOff) !== 0x04034b50) {
        continue;
      }
      var locNameLen = readU16LE(bytes, localOff + 26);
      var locExtraLen = readU16LE(bytes, localOff + 28);
      var dataStart = localOff + 30 + locNameLen + locExtraLen;
      var compData = bytes.subarray(dataStart, dataStart + compSize);

      try {
        var xmlBytes;
        if (method === 0) {
          xmlBytes = compData;
        } else if (method === 8) {
          xmlBytes = await inflateStream(compData, 'deflate-raw');
        } else {
          warnings.push('Skipped unsupported compression in ' + entryName + '.');
          continue;
        }
        var extracted = xmlWordToText(decodeUtf8(xmlBytes));
        if (extracted) {
          if (entryName === 'word/document.xml') {
            parts.unshift(extracted);
          } else {
            parts.push(extracted);
          }
        }
      } catch (_err) {
        warnings.push('Failed to decompress ' + entryName + '.');
      }
    }

    return {
      text: cleanWhitespace(parts.join('\n\n')),
      warnings: warnings
    };
  }

  function decodePdfUtf16OrAscii(rawBytes) {
    if (rawBytes.length >= 2 && rawBytes[0] === 0xFE && rawBytes[1] === 0xFF) {
      var out = '';
      for (var i = 2; i + 1 < rawBytes.length; i += 2) {
        out += String.fromCharCode((rawBytes[i] << 8) | rawBytes[i + 1]);
      }
      return out;
    }
    return decodeLatin1(rawBytes);
  }

  function decodePdfLiteralString(str) {
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      if (ch === 92 /* \ */ && i + 1 < str.length) {
        i += 1;
        var esc = str.charAt(i);
        if (esc === 'n') bytes.push(10);
        else if (esc === 'r') bytes.push(13);
        else if (esc === 't') bytes.push(9);
        else if (esc === 'b') bytes.push(8);
        else if (esc === 'f') bytes.push(12);
        else if (esc === '\n' || esc === '\r') {
          if (esc === '\r' && str.charAt(i + 1) === '\n') i += 1;
        } else if (esc >= '0' && esc <= '7') {
          var oct = esc;
          if (i + 1 < str.length && str.charAt(i + 1) >= '0' && str.charAt(i + 1) <= '7') oct += str.charAt(++i);
          if (i + 1 < str.length && str.charAt(i + 1) >= '0' && str.charAt(i + 1) <= '7') oct += str.charAt(++i);
          bytes.push(parseInt(oct, 8) & 0xFF);
        } else {
          bytes.push(esc.charCodeAt(0) & 0xFF);
        }
      } else {
        bytes.push(ch & 0xFF);
      }
    }
    return decodePdfUtf16OrAscii(new Uint8Array(bytes));
  }

  function parseCmapText(text, cmap) {
    // Parse beginbfchar ... endbfchar
    var charBlocks = text.match(/beginbfchar[\s\S]*?endbfchar/g) || [];
    for (var i = 0; i < charBlocks.length; i++) {
      var re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
      var m;
      while ((m = re.exec(charBlocks[i])) !== null) {
        var key = m[1].toUpperCase();
        var dstHex = m[2];
        var decoded = '';
        for (var p = 0; p + 3 < dstHex.length; p += 4) {
          decoded += String.fromCharCode(parseInt(dstHex.slice(p, p + 4), 16));
        }
        if (!decoded && dstHex.length === 2) {
          decoded = String.fromCharCode(parseInt(dstHex, 16));
        }
        if (decoded) cmap[key] = decoded;
      }
    }

    // Parse beginbfrange ... endbfrange
    var rangeBlocks = text.match(/beginbfrange[\s\S]*?endbfrange/g) || [];
    for (var j = 0; j < rangeBlocks.length; j++) {
      var rr = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
      var rm;
      while ((rm = rr.exec(rangeBlocks[j])) !== null) {
        var start = parseInt(rm[1], 16);
        var end = parseInt(rm[2], 16);
        var dst = parseInt(rm[3], 16);
        var keyLen = rm[1].length;
        if (end - start <= 512) {
          for (var code = start; code <= end; code++) {
            var hexKey = code.toString(16).toUpperCase();
            while (hexKey.length < keyLen) hexKey = '0' + hexKey;
            cmap[hexKey] = String.fromCharCode(dst + (code - start));
          }
        }
      }
    }
  }

  function decodePdfHexString(hexRaw, cmap) {
    var hex = hexRaw.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
    if (!hex) return '';
    if (hex.length % 2 === 1) hex += '0';

    if (cmap && Object.keys(cmap).length > 0) {
      var out = '';
      var stride = hex.length % 4 === 0 ? 4 : 2;
      for (var i = 0; i < hex.length; i += stride) {
        var chunk = hex.slice(i, i + stride);
        if (cmap[chunk] !== undefined) {
          out += cmap[chunk];
        } else if (stride === 4) {
          var hi = chunk.slice(0, 2);
          var lo = chunk.slice(2, 4);
          if (cmap[hi] !== undefined || cmap[lo] !== undefined) {
            out += (cmap[hi] || '') + (cmap[lo] || '');
          } else {
            out += String.fromCharCode(parseInt(chunk, 16));
          }
        } else {
          out += String.fromCharCode(parseInt(chunk, 16));
        }
      }
      return out;
    }

    var arr = new Uint8Array(hex.length / 2);
    for (var b = 0; b < arr.length; b++) {
      arr[b] = parseInt(hex.slice(b * 2, b * 2 + 2), 16);
    }
    return decodePdfUtf16OrAscii(arr);
  }

  function extractTextFromPdfContent(content, cmap) {
    var out = '';
    var btIdx = 0;
    while (true) {
      var start = content.indexOf('BT', btIdx);
      if (start === -1) break;
      var end = content.indexOf('ET', start + 2);
      if (end === -1) break;
      var block = content.slice(start + 2, end);
      btIdx = end + 2;

      var i = 0;
      var lastLineBreak = false;
      while (i < block.length) {
        var ch = block.charAt(i);
        // Literal string (...)
        if (ch === '(') {
          var depth = 1;
          var lit = '';
          i += 1;
          while (i < block.length && depth > 0) {
            var c = block.charAt(i);
            if (c === '\\' && i + 1 < block.length) {
              lit += c + block.charAt(i + 1);
              i += 2;
              continue;
            }
            if (c === '(') depth += 1;
            else if (c === ')') {
              depth -= 1;
              if (depth === 0) {
                i += 1;
                break;
              }
            }
            lit += c;
            i += 1;
          }
          out += decodePdfLiteralString(lit);
          lastLineBreak = false;
          continue;
        }
        // Hex string <...>
        if (ch === '<' && block.charAt(i + 1) !== '<') {
          var closeHex = block.indexOf('>', i + 1);
          if (closeHex !== -1) {
            out += decodePdfHexString(block.slice(i + 1, closeHex), cmap);
            i = closeHex + 1;
            lastLineBreak = false;
            continue;
          }
        }
        // Array [...] TJ
        if (ch === '[') {
          var arrEnd = block.indexOf(']', i + 1);
          if (arrEnd !== -1) {
            var arrStr = block.slice(i + 1, arrEnd);
            var p = 0;
            while (p < arrStr.length) {
              var ac = arrStr.charAt(p);
              if (ac === '(') {
                var d = 1;
                var seg = '';
                p += 1;
                while (p < arrStr.length && d > 0) {
                  var sc = arrStr.charAt(p);
                  if (sc === '\\' && p + 1 < arrStr.length) {
                    seg += sc + arrStr.charAt(p + 1);
                    p += 2;
                    continue;
                  }
                  if (sc === '(') d += 1;
                  else if (sc === ')') {
                    d -= 1;
                    if (d === 0) { p += 1; break; }
                  }
                  seg += sc;
                  p += 1;
                }
                out += decodePdfLiteralString(seg);
              } else if (ac === '<') {
                var chEnd = arrStr.indexOf('>', p + 1);
                if (chEnd !== -1) {
                  out += decodePdfHexString(arrStr.slice(p + 1, chEnd), cmap);
                  p = chEnd + 1;
                } else {
                  p += 1;
                }
              } else if (ac === '-' || (ac >= '0' && ac <= '9')) {
                var numMatch = arrStr.slice(p).match(/^-?\d+(?:\.\d+)?/);
                if (numMatch) {
                  var kern = parseFloat(numMatch[0]);
                  if (kern < -120) out += ' ';
                  p += numMatch[0].length;
                } else {
                  p += 1;
                }
              } else {
                p += 1;
              }
            }
            i = arrEnd + 1;
            lastLineBreak = false;
            continue;
          }
        }
        // Line break operators: Td, TD, T*, ', "
        if ((ch === 'T' && (block.charAt(i + 1) === 'd' || block.charAt(i + 1) === 'D' || block.charAt(i + 1) === '*')) ||
          ch === '\'') {
          if (!lastLineBreak) {
            out += '\n';
            lastLineBreak = true;
          }
          i += ch === 'T' ? 2 : 1;
          continue;
        }
        i += 1;
      }
      out += '\n';
    }
    return out;
  }

  async function parsePdfBytes(bytes) {
    var latin = decodeLatin1(bytes);
    var pageMatches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
    var pageCount = pageMatches ? pageMatches.length : 1;
    var warnings = [];

    var cmap = {};
    var streams = [];
    var searchIdx = 0;

    while (true) {
      var sPos = latin.indexOf('stream', searchIdx);
      if (sPos === -1) break;
      var headerStart = Math.max(0, sPos - 400);
      var dictSlice = latin.slice(headerStart, sPos);
      var objDictIdx = dictSlice.lastIndexOf('<<');
      var dict = objDictIdx !== -1 ? dictSlice.slice(objDictIdx) : dictSlice;

      // Advance past EOL after "stream"
      var dataStart = sPos + 6;
      if (latin.charCodeAt(dataStart) === 13 && latin.charCodeAt(dataStart + 1) === 10) {
        dataStart += 2;
      } else if (latin.charCodeAt(dataStart) === 10 || latin.charCodeAt(dataStart) === 13) {
        dataStart += 1;
      } else {
        searchIdx = sPos + 6;
        continue;
      }

      var ePos = latin.indexOf('endstream', dataStart);
      if (ePos === -1) break;
      var dataEnd = ePos;
      while (dataEnd > dataStart && (bytes[dataEnd - 1] === 10 || bytes[dataEnd - 1] === 13)) {
        dataEnd -= 1;
      }
      searchIdx = ePos + 9;

      if (/\/Subtype\s*\/Image\b/.test(dict)) continue;

      var rawStream = bytes.subarray(dataStart, dataEnd);
      var isFlate = /\/Filter\s*(?:\[\s*)?\/FlateDecode\b/.test(dict);
      var streamText = '';

      if (isFlate) {
        try {
          var inflated = await inflateStream(rawStream, 'deflate');
          streamText = decodeLatin1(inflated);
        } catch (_e1) {
          try {
            var rawInflated = await inflateStream(rawStream, 'deflate-raw');
            streamText = decodeLatin1(rawInflated);
          } catch (_e2) {
            continue;
          }
        }
      } else {
        streamText = decodeLatin1(rawStream);
      }

      if (streamText.indexOf('begincmap') !== -1) {
        parseCmapText(streamText, cmap);
      } else {
        streams.push(streamText);
      }
    }

    var textParts = [];
    for (var k = 0; k < streams.length; k++) {
      if (streams[k].indexOf('BT') !== -1 && streams[k].indexOf('ET') !== -1) {
        var chunk = extractTextFromPdfContent(streams[k], cmap);
        if (chunk.trim()) textParts.push(chunk);
      }
    }

    var combined = cleanWhitespace(textParts.join('\n'));
    var printableCount = (combined.match(/[A-Za-z0-9]/g) || []).length;
    var isScannedOrEmpty = printableCount < 25;

    if (isScannedOrEmpty) {
      warnings.push('No selectable text found (may be a scanned/image-only PDF). Please upload a searchable text PDF, DOCX, Markdown, or text/CSV export.');
    }

    return {
      text: combined,
      pageCount: pageCount,
      isScannedOrEmpty: isScannedOrEmpty,
      warnings: warnings
    };
  }

  async function parseDocumentBytes(fileName, inputBytes) {
    var ext = getExt(fileName);
    var bytes = toUint8(inputBytes);
    if (!isSupportedFile(fileName)) {
      return {
        fileName: fileName,
        ext: ext,
        text: '',
        pageCount: 0,
        isPdf: false,
        isScannedOrEmpty: true,
        warnings: ['Unsupported file extension: .' + ext]
      };
    }

    if (ext === 'pdf') {
      var pdf = await parsePdfBytes(bytes);
      return capExtractedDoc({
        fileName: fileName,
        ext: ext,
        text: pdf.text,
        pageCount: pdf.pageCount,
        isPdf: true,
        isScannedOrEmpty: pdf.isScannedOrEmpty,
        warnings: pdf.warnings
      });
    }

    if (ext === 'docx') {
      var docx = await parseDocxBytes(bytes);
      return capExtractedDoc({
        fileName: fileName,
        ext: ext,
        text: docx.text,
        pageCount: 0,
        isPdf: false,
        isScannedOrEmpty: docx.text.length < 10,
        warnings: docx.warnings
      });
    }

    var rawText = decodeUtf8(bytes);
    var finalText = rawText;
    if (ext === 'html' || ext === 'htm') {
      finalText = stripHtml(rawText);
    } else if (ext === 'rtf') {
      finalText = stripRtf(rawText);
    } else if (ext === 'json') {
      finalText = flattenJson(rawText);
    } else {
      finalText = cleanWhitespace(rawText);
    }

    return capExtractedDoc({
      fileName: fileName,
      ext: ext,
      text: finalText,
      pageCount: 0,
      isPdf: false,
      isScannedOrEmpty: finalText.length < 10,
      warnings: finalText.length < 10 ? ['Document appears mostly empty.'] : []
    });
  }

  function parseNumToken(raw, unit) {
    if (!raw) return NaN;
    var n = Number(String(raw).replace(/,/g, ''));
    if (!Number.isFinite(n)) return NaN;
    if (!unit) return n;
    var u = unit.toLowerCase();
    if (u === 'k') return n * 1e3;
    if (u === 'm' || u === 'mn' || u === 'million') return n * 1e6;
    if (u === 'l' || u === 'lac' || u === 'lacs' || u === 'lakh' || u === 'lakhs') return n * 1e5;
    if (u === 'cr' || u === 'crore' || u === 'crores') return n * 1e7;
    return n;
  }

  function matchLabeledNumber(text, regex) {
    var m = text.match(regex);
    if (!m) return null;
    var num = parseNumToken(m[1], m[2]);
    if (!Number.isFinite(num)) return null;
    return { value: num, snippet: m[0].trim().slice(0, 80) };
  }

  function countUniqueMatches(text, regex) {
    var matches = text.match(regex) || [];
    var seen = {};
    for (var i = 0; i < matches.length; i++) {
      seen[matches[i].toLowerCase().trim()] = true;
    }
    return Object.keys(seen).length;
  }

  function detectCurrency(text) {
    if (/₹|\bINR\b|\bRs\.?\s*\d|\b(?:lakh|lakhs|crore|crores)\b/i.test(text)) {
      return { value: 'INR', snippet: 'Detected INR/₹ marker' };
    }
    if (/€|\bEUR\b|\beuros?\b/i.test(text)) {
      return { value: 'EUR', snippet: 'Detected EUR/€ marker' };
    }
    if (/£|\bGBP\b|\bpounds?\b/i.test(text)) {
      return { value: 'GBP', snippet: 'Detected GBP/£ marker' };
    }
    if (/\$|\bUSD\b|\bdollars?\b/i.test(text)) {
      return { value: 'USD', snippet: 'Detected USD/$ marker' };
    }
    return null;
  }

  function derivePrdScope(combinedText, fileLabel) {
    var idReqs = countUniqueMatches(combinedText, /\b(?:FR|US|REQ|NFR)-\d+\b/gi);
    var stories = (combinedText.match(/\bas an?\s+[^,.\n]{2,45},\s*i\s+want\b/gi) || []).length;
    var modalReqs = (combinedText.match(/(?:^|\n)\s*(?:[-*•]|\d+[.)])\s+[^\n]*(?:\bshall\b|\bmust\b|\bwill allow\b)[^\n]*/gi) || []).length;
    var reqCount = Math.max(idReqs, stories) + (idReqs === 0 && stories === 0 ? modalReqs : Math.round(modalReqs * 0.25));

    var integrations = countUniqueMatches(
      combinedText,
      /\b(?:integration|webhook|oauth|sso|stripe|erp|crm|kafka|rest\s+api|graphql|salesforce|sap|twilio|sendgrid|payment\s+gateway)\b/gi
    );
    var screens = countUniqueMatches(
      combinedText,
      /\b(?:screen|dashboard|modal|portal|wizard|checkout|admin\s+panel|report\s+view|landing\s+page)\b/gi
    );
    var complexityFlags = countUniqueMatches(
      combinedText,
      /\b(?:hipaa|pci|soc\s*2|gdpr|multi-tenant|migration|real-time|offline|zero-downtime|encryption)\b/gi
    );

    if (reqCount === 0 && integrations === 0 && screens === 0) {
      return null;
    }

    var basePM = (reqCount * 1.1) + (integrations * 1.4) + (screens * 0.7) + 4;
    var complexityMult = 1 + Math.min(0.45, complexityFlags * 0.08);
    var effortPM = clamp(roundTo(basePM * complexityMult, 1), 3, 240);
    var teamSize = clamp(Math.round(Math.sqrt(effortPM * 1.25)), 2, 15);
    var evidence = fileLabel + ': PRD scope sizing (' +
      reqCount + ' reqs, ' + integrations + ' integrations, ' +
      screens + ' screens, ' + complexityFlags + ' complexity flags)';

    return {
      baselineEffortPM: effortPM,
      teamSize: teamSize,
      evidence: evidence,
      counts: { reqCount: reqCount, integrations: integrations, screens: screens, complexityFlags: complexityFlags }
    };
  }

  function extractSignalsFromDocuments(parsedDocs, targetTool) {
    var docs = (Array.isArray(parsedDocs) ? parsedDocs : []).filter(function (d) { return d && typeof d.text === 'string'; });
    var primaryName = docs.length ? docs[0].fileName : 'Uploaded Documents';
    var combined = docs.map(function (d) {
      return '--- FILE: ' + d.fileName + ' ---\n' + d.text;
    }).join('\n\n');

    var signals = {};
    var sources = {};
    var evidence = {};

    function setSignal(key, val, src, ev) {
      if (val === undefined || val === null || val === '') return;
      signals[key] = val;
      sources[key] = src || 'doc';
      evidence[key] = ev || primaryName;
    }

    function firstAcrossDocs(extractorFn) {
      for (var i = 0; i < docs.length; i++) {
        var found = extractorFn(docs[i].text, docs[i].fileName);
        if (found !== null && found !== undefined) {
          return { result: found, fileName: docs[i].fileName };
        }
      }
      return null;
    }

    // Detect document type & target tool
    var isFunnelSignal = /\b(?:3[- ]?year\s+npv|wau\b|weekly\s+active\s+users?|avoided\s+junior\s+hires?|tool\s+consolidation|portfolio\s+roi|it\s+services\s+pod|t&m\s+revenue)\b/i.test(combined);
    var isPrdSignal = /\b(?:prd|product\s+requirements?|functional\s+requirements?|user\s+stor(?:y|ies)|FR-\d+|US-\d+)\b/i.test(combined);
    var isSowSignal = /\b(?:sow|statement\s+of\s+work|fixed[- ]?fee|milestone|deliverables|proposal)\b/i.test(combined);

    var docType = isFunnelSignal ? 'cfo' : (isPrdSignal && !isSowSignal ? 'prd' : 'sow');
    var toolId = targetTool === 'funnel' ? 'funnel'
      : (targetTool === 'sow' ? 'sow' : (isFunnelSignal ? 'funnel' : 'sow'));

    // Project / Client / Kickoff metadata
    var projMatch = firstAcrossDocs(function (txt) {
      var m = txt.match(/(?:^|\n)\s*(?:\*\*?)?(?:Project|Engagement|Product|PRD|SOW)(?:\s+Name)?(?:\*\*?)?\s*[:\-]\s*([^\n*]{3,80})/i) ||
        txt.match(/(?:^|\n)\s*#\s+([^\n]{3,80})/);
      return m ? { value: m[1].trim(), snippet: m[0].trim().slice(0, 80) } : null;
    });
    var fallbackTitle = primaryName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    if (projMatch) {
      setSignal('sowName', projMatch.result.value, 'doc', projMatch.fileName + ': ' + projMatch.result.snippet);
    } else if (fallbackTitle) {
      setSignal('sowName', fallbackTitle, 'derived', 'Derived from filename: ' + primaryName);
    }

    var clientName = null;
    var clientMatch = firstAcrossDocs(function (txt) {
      var m = txt.match(/(?:^|\n)\s*(?:\*\*?)?(?:Client|Prepared\s+For|Customer)(?:\*\*?)?\s*[:\-]\s*([^\n*]{2,60})/i);
      return m ? { value: m[1].trim(), snippet: m[0].trim().slice(0, 80) } : null;
    });
    if (clientMatch) clientName = clientMatch.result.value;

    var kickoffDate = null;
    var kickoffMatch = firstAcrossDocs(function (txt) {
      var m = txt.match(/(?:^|\n)\s*(?:\*\*?)?(?:Target\s+Kickoff|Kickoff(?:\s+Date)?|Target\s+Start)(?:\*\*?)?\s*[:\-]\s*([^\n*]{3,40})/i);
      return m ? { value: m[1].trim(), snippet: m[0].trim().slice(0, 80) } : null;
    });
    if (kickoffMatch) kickoffDate = kickoffMatch.result.value;

    // Currency
    var curMatch = firstAcrossDocs(function (txt) { return detectCurrency(txt); });
    if (curMatch) {
      setSignal('currency', curMatch.result.value, 'doc', curMatch.fileName + ': ' + curMatch.result.snippet);
    }

    // Role headcounts (Senior / Mid / Junior)
    var srMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(\d+)\s*(?:senior|sr\.?)\s*(?:engineers?|developers?|devs?|ftes?)/i) ||
        matchLabeledNumber(txt, /senior\s*(?:engineers?|developers?|devs?)?\s*[:=,\s]\s*(\d+)/i);
    });
    var midMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(\d+)\s*(?:mid(?:-level)?)\s*(?:engineers?|developers?|devs?|ftes?)/i) ||
        matchLabeledNumber(txt, /mid(?:-level)?\s*(?:engineers?|developers?|devs?)?\s*[:=,\s]\s*(\d+)/i);
    });
    var jrMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(\d+)\s*(?:junior|jr\.?)\s*(?:engineers?|developers?|devs?|ftes?)/i) ||
        matchLabeledNumber(txt, /junior\s*(?:engineers?|developers?|devs?)?\s*[:=,\s]\s*(\d+)/i);
    });

    if (srMatch) setSignal('seniorCount', Math.round(srMatch.result.value), 'doc', srMatch.fileName + ': ' + srMatch.result.snippet);
    if (midMatch) setSignal('midCount', Math.round(midMatch.result.value), 'doc', midMatch.fileName + ': ' + midMatch.result.snippet);
    if (jrMatch) setSignal('juniorCount', Math.round(jrMatch.result.value), 'doc', jrMatch.fileName + ': ' + jrMatch.result.snippet);

    // Team Size
    var teamMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /team\s*size\s*(?:\([^)]*\))?\s*[:=,\-]\s*(\d+)/i) ||
        matchLabeledNumber(txt, /\b(\d+)\s*(?:developers?|engineers?|devs?|ftes?|full[- ]time\s+engineers?)\b/i);
    });
    if (teamMatch && teamMatch.result.value >= 1 && teamMatch.result.value <= 500) {
      setSignal('teamSize', Math.round(teamMatch.result.value), 'doc', teamMatch.fileName + ': ' + teamMatch.result.snippet);
    } else if (srMatch || midMatch || jrMatch) {
      var sumRoles = (srMatch ? srMatch.result.value : 0) + (midMatch ? midMatch.result.value : 0) + (jrMatch ? jrMatch.result.value : 0);
      if (sumRoles >= 1) {
        setSignal('teamSize', Math.round(sumRoles), 'derived', 'Sum of Senior/Mid/Junior headcount');
      }
    }

    // Effort (person-months, hours, or duration * teamSize)
    var pmMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(\d+(?:\.\d+)?)\s*(?:person[- ]?months?|man[- ]?months?|staff[- ]?months?|PM\b)/i) ||
        matchLabeledNumber(txt, /(?:baseline\s+)?effort\s*(?:\([^)]*\))?\s*[:=,\-]\s*(\d+(?:\.\d+)?)\s*(?:pm|person[- ]?months?)?/i);
    });
    var hoursMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(\d[\d,]*(?:\.\d+)?)\s*(?:engineering|dev|total|effort)?\s*(?:hours?|hrs?)\b/i);
    });
    var durMonthsMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(?:duration|timeline|schedule)\s*[:=,\-]\s*(\d+(?:\.\d+)?)\s*months?/i) ||
        matchLabeledNumber(txt, /\b(\d+(?:\.\d+)?)[- ]months?\s+(?:project|engagement|delivery|timeline|sow)\b/i);
    });
    var durWeeksMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(?:duration|timeline|schedule)\s*[:=,\-]\s*(\d+(?:\.\d+)?)\s*weeks?/i);
    });
    var durSprintsMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /\b(\d+)\s*(?:two[- ]week\s+)?sprints?\b/i);
    });

    if (pmMatch && pmMatch.result.value >= 0.1 && pmMatch.result.value <= 10000) {
      setSignal('baselineEffortPM', roundTo(pmMatch.result.value, 2), 'doc', pmMatch.fileName + ': ' + pmMatch.result.snippet);
    } else if (hoursMatch && hoursMatch.result.value >= 40) {
      setSignal('baselineEffortPM', roundTo(hoursMatch.result.value / 160, 2), 'derived', hoursMatch.fileName + ': ' + hoursMatch.result.snippet + ' (÷160 hrs/PM)');
    } else if (signals.teamSize && durMonthsMatch && durMonthsMatch.result.value >= 0.25) {
      setSignal('baselineEffortPM', roundTo(signals.teamSize * durMonthsMatch.result.value, 2), 'derived', durMonthsMatch.fileName + ': ' + signals.teamSize + ' devs × ' + durMonthsMatch.result.value + ' mo');
    } else if (signals.teamSize && durWeeksMatch && durWeeksMatch.result.value >= 1) {
      setSignal('baselineEffortPM', roundTo(signals.teamSize * (durWeeksMatch.result.value / 4.33), 2), 'derived', durWeeksMatch.fileName + ': ' + signals.teamSize + ' devs × ' + durWeeksMatch.result.value + ' wks');
    } else if (signals.teamSize && durSprintsMatch && durSprintsMatch.result.value >= 1) {
      setSignal('baselineEffortPM', roundTo(signals.teamSize * (durSprintsMatch.result.value * 0.46), 2), 'derived', durSprintsMatch.fileName + ': ' + signals.teamSize + ' devs × ' + durSprintsMatch.result.value + ' sprints');
    }

    // Monthly loaded cost / developer
    var monthlyRateMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /monthly\s+(?:loaded\s+)?(?:cost|rate)(?:\s*(?:per|\/)\s*(?:developer|dev|eng(?:ineer)?))?\s*[:=,\-]\s*[$₹€£]?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|lakh|lakhs|cr|crore)?/i) ||
        matchLabeledNumber(txt, /loaded\s+(?:cost|rate)\s*(?:per|\/)\s*(?:dev|developer|month)\s*[:=,\-]\s*[$₹€£]?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|lakh|lakhs|cr|crore)?/i);
    });
    var annualRateMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /annual\s+(?:loaded|burdened)?\s*(?:cost|salary)(?:\s*(?:per|\/)\s*(?:dev|developer|fte|eng(?:ineer)?))?\s*[:=,\-]\s*[$₹€£]?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|lakh|lakhs|cr|crore)?/i);
    });
    var hourlyCostMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(?:loaded|internal|blended)\s+hourly\s+(?:cost|rate)\s*[:=,\-]\s*[$₹€£]?\s*(\d[\d,]*(?:\.\d+)?)/i);
    });
    var billableMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /billable\s+(?:hourly\s+)?rate\s*[:=,\-]\s*[$₹€£]?\s*(\d[\d,]*(?:\.\d+)?)/i);
    });

    if (monthlyRateMatch && monthlyRateMatch.result.value > 0) {
      setSignal('monthlyLoadedRate', roundTo(monthlyRateMatch.result.value, 0), 'doc', monthlyRateMatch.fileName + ': ' + monthlyRateMatch.result.snippet);
    } else if (annualRateMatch && annualRateMatch.result.value > 0) {
      setSignal('monthlyLoadedRate', roundTo(annualRateMatch.result.value / 12, 0), 'derived', annualRateMatch.fileName + ': ' + annualRateMatch.result.snippet + ' (÷12 mo)');
    } else if (hourlyCostMatch && hourlyCostMatch.result.value > 0) {
      setSignal('monthlyLoadedRate', roundTo(hourlyCostMatch.result.value * 160, 0), 'derived', hourlyCostMatch.fileName + ': ' + hourlyCostMatch.result.snippet + ' (×160 hrs/mo)');
    }
    if (billableMatch && billableMatch.result.value > 0) {
      setSignal('billableHourlyRate', roundTo(billableMatch.result.value, 2), 'doc', billableMatch.fileName + ': ' + billableMatch.result.snippet);
    }

    // Commercial & AI budget percentages / numbers
    var marginMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(?:target\s+)?(?:gross\s+)?margin(?:\s*\(%\))?\s*[:=,\-]\s*(\d+(?:\.\d+)?)/i);
    });
    if (marginMatch && marginMatch.result.value >= 0 && marginMatch.result.value <= 70) {
      setSignal('targetMarginPct', marginMatch.result.value, 'doc', marginMatch.fileName + ': ' + marginMatch.result.snippet);
    }

    var contMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(?:rework\s+)?contingency(?:\s*\(%\))?\s*[:=,\-]\s*(\d+(?:\.\d+)?)/i);
    });
    if (contMatch && contMatch.result.value >= 0 && contMatch.result.value <= 40) {
      setSignal('riskContingencyPct', contMatch.result.value, 'doc', contMatch.fileName + ': ' + contMatch.result.snippet);
    }

    var aiCostMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /ai\s+(?:code[- ]?gen|tool)\s+spend(?:\s*\/\s*dev\s*\/\s*mo)?\s*[:=,\-]\s*[$₹€£]?\s*(\d[\d,]*(?:\.\d+)?)/i);
    });
    if (aiCostMatch && aiCostMatch.result.value >= 0) {
      setSignal('aiCostPerDevMo', aiCostMatch.result.value, 'doc', aiCostMatch.fileName + ': ' + aiCostMatch.result.snippet);
    }

    var splitMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(?:platform\s*\/\s*qa|enablement)\s+(?:budget\s+)?split(?:\s*\(%\))?\s*[:=,\-]\s*(\d+(?:\.\d+)?)/i);
    });
    if (splitMatch && splitMatch.result.value >= 0 && splitMatch.result.value <= 70) {
      setSignal('enablementSplitPct', splitMatch.result.value, 'doc', splitMatch.fileName + ': ' + splitMatch.result.snippet);
    }

    var wauMatch = firstAcrossDocs(function (txt) {
      return matchLabeledNumber(txt, /(?:wau|weekly\s+active(?:\s+ai)?\s+users?)(?:\s*\(%\))?\s*[:=,\-]\s*(\d+(?:\.\d+)?)/i);
    });
    if (wauMatch && wauMatch.result.value >= 0 && wauMatch.result.value <= 100) {
      setSignal('wauPct', wauMatch.result.value, 'doc', wauMatch.fileName + ': ' + wauMatch.result.snippet);
    }

    // Environment enums from keyword evidence
    if (/\b(?:greenfield|from\s+scratch|new\s+product|0[- ]to[- ]1)\b/i.test(combined)) {
      setSignal('codebaseType', 'greenfield', 'doc', 'Matched greenfield / from-scratch wording');
    } else if (/\b(?:legacy|monolith|mainframe|cobol|strangler|technical\s+debt)\b/i.test(combined)) {
      setSignal('codebaseType', 'legacy', 'doc', 'Matched legacy / monolith wording');
    } else if (/\b(?:modern|microservices?|react|next\.?js|typescript|cloud[- ]native)\b/i.test(combined)) {
      setSignal('codebaseType', 'modern', 'doc', 'Matched modern codebase wording');
    }

    if (/\b(?:manual\s+qa|manual\s+testing|no\s+automated\s+tests|weak\s+ci)\b/i.test(combined)) {
      setSignal('pipelineMaturity', 'low', 'doc', 'Matched manual QA / weak CI wording');
      setSignal('deliveryMaturity', 'low', 'doc', 'Matched manual QA / weak CI wording');
    } else if (/\b(?:ci\/cd|github\s+actions|gitlab\s+ci|automated\s+test|playwright|sast|sonarqube)\b/i.test(combined)) {
      setSignal('pipelineMaturity', 'high', 'doc', 'Matched automated CI/CD & testing gates');
      setSignal('deliveryMaturity', 'high', 'doc', 'Matched automated CI/CD & testing gates');
    }

    if (/\b(?:cold\s+start|first\s+ai|new\s+to\s+ai|months?\s*1\s*[–-]\s*3|pilot\s+team)\b/i.test(combined)) {
      setSignal('rolloutStage', 'cold_start', 'doc', 'Matched cold-start / pilot wording');
    } else if (/\b(?:steady\s+state|agents\.md|experienced\s+with\s+ai|mature\s+ai|6\+\s*months)\b/i.test(combined)) {
      setSignal('rolloutStage', 'steady_state', 'doc', 'Matched steady-state AI wording');
    } else if (/\b(?:ramping|3\s*[–-]\s*6\s*months)\b/i.test(combined)) {
      setSignal('rolloutStage', 'ramping', 'doc', 'Matched ramping (3–6 mo) wording');
    }

    if (/\b(?:prd|specs?|test\s+generation|pre[- ]review)\b/i.test(combined)) {
      setSignal('beyondCodingEnabled', true, 'doc', 'Beyond-coding AI (PRDs/tests/review) referenced');
    }

    // PRD Scope-Sizing fallback when SOW effort is missing
    var prdSizing = null;
    if (toolId === 'sow' && signals.baselineEffortPM === undefined) {
      prdSizing = derivePrdScope(combined, primaryName);
      if (prdSizing) {
        setSignal('baselineEffortPM', prdSizing.baselineEffortPM, 'derived', prdSizing.evidence);
        if (signals.teamSize === undefined) {
          setSignal('teamSize', prdSizing.teamSize, 'derived', prdSizing.evidence + ' → recommended team size');
        }
      }
    }

    return {
      toolId: toolId,
      docType: docType,
      clientName: clientName,
      kickoffDate: kickoffDate,
      signals: signals,
      sources: sources,
      evidence: evidence,
      prdSizing: prdSizing,
      combinedText: combined,
      files: docs.map(function (d) {
        return {
          fileName: d.fileName,
          ext: d.ext,
          pageCount: d.pageCount || 0,
          textLength: d.text.length,
          isPdf: Boolean(d.isPdf),
          isScannedOrEmpty: Boolean(d.isScannedOrEmpty),
          warnings: d.warnings || []
        };
      }),
      warnings: docs.reduce(function (acc, d) {
        return acc.concat(d.warnings || []);
      }, [])
    };
  }

  return {
    SUPPORTED_EXTS: SUPPORTED_EXTS,
    MAX_FILES: MAX_FILES,
    FILE_SIZE_LIMITS_BY_EXT: FILE_SIZE_LIMITS_BY_EXT,
    MAX_FILE_BYTES: MAX_FILE_BYTES,
    MAX_TOTAL_BYTES: MAX_TOTAL_BYTES,
    MAX_DOC_TEXT_CHARS: MAX_DOC_TEXT_CHARS,
    SAMPLE_DOC_PACK: SAMPLE_DOC_PACK,
    isSupportedFile: isSupportedFile,
    getMaxBytesForFile: getMaxBytesForFile,
    formatBytesLabel: formatBytesLabel,
    validateFileBatch: validateFileBatch,
    parseDocumentBytes: parseDocumentBytes,
    extractSignalsFromDocuments: extractSignalsFromDocuments,
    derivePrdScope: derivePrdScope
  };
}));
