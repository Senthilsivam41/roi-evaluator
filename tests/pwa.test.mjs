import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

function readPngHeader(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8);
  assert.deepEqual(sig, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), `${filePath} invalid PNG signature`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, buf };
}

function readTopLeftPixel(buf) {
  let offset = 8;
  const idatChunks = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    if (type === 'IDAT') {
      idatChunks.push(buf.subarray(offset + 8, offset + 8 + len));
    }
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  // byte 0 is row filter byte (0), bytes 1..4 are RGBA of pixel (0, 0)
  return [raw[1], raw[2], raw[3], raw[4]];
}

test('manifest.json satisfies html-installable-app desktop PWA requirements', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.display_override[0], 'standalone');
  assert.equal(manifest.launch_handler.client_mode, 'navigate-existing');
  assert.equal(manifest.prefer_related_applications, false);
  assert.notEqual(manifest.orientation, 'portrait');
  assert.notEqual(manifest.orientation, 'portrait-primary');

  const requiredAny = ['48x48', '144x144', '150x150', '192x192', '256x256', '512x512'];
  for (const sz of requiredAny) {
    assert.ok(
      manifest.icons.some((i) => i.sizes === sz && i.purpose === 'any'),
      `Missing any-purpose icon ${sz}`
    );
  }
  assert.ok(
    manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'),
    'Missing 512x512 maskable icon'
  );
});

test('all PNG icons, favicon, and maskable padding are valid', () => {
  const expected = [
    ['icons/icon-48.png', 48],
    ['icons/icon-144.png', 144],
    ['icons/icon-150.png', 150],
    ['icons/icon-192.png', 192],
    ['icons/icon-256.png', 256],
    ['icons/icon-512.png', 512],
    ['icons/icon-maskable-512.png', 512],
    ['icons/apple-touch-icon.png', 180],
    ['favicon.png', 32]
  ];

  for (const [rel, dim] of expected) {
    const info = readPngHeader(path.join(ROOT, rel));
    assert.equal(info.width, dim, `${rel} width`);
    assert.equal(info.height, dim, `${rel} height`);
  }

  const maskable = readPngHeader(path.join(ROOT, 'icons/icon-maskable-512.png'));
  assert.deepEqual(readTopLeftPixel(maskable.buf), [15, 23, 42, 255]);

  const ico = fs.readFileSync(path.join(ROOT, 'favicon.ico'));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 1);
});

test('browserconfig.xml references 48, 150, 256 icons and #0f172a tile color', () => {
  const xml = fs.readFileSync(path.join(ROOT, 'browserconfig.xml'), 'utf8');
  assert.match(xml, /icon-48\.png/);
  assert.match(xml, /icon-150\.png/);
  assert.match(xml, /icon-256\.png/);
  assert.match(xml, /#0f172a/i);
});

test('HTML pages include PWA metas, install button, pwa-client.js, and valid scripts/links', () => {
  const htmlFiles = ['index.html', 'tools/roi-advisor-agent.html', 'tools/sow-roi-estimator.html', 'tools/process-finops-advisor.html', 'tools/value-funnel-estimator.html', 'tools/playbook.html'];
  for (const rel of htmlFiles) {
    const fullPath = path.join(ROOT, rel);
    const html = fs.readFileSync(fullPath, 'utf8');
    const dir = path.dirname(fullPath);

    assert.match(html, /rel="manifest"/);
    assert.match(html, /name="theme-color"/);
    assert.match(html, /name="mobile-web-app-capable"/);
    assert.match(html, /name="apple-mobile-web-app-capable"/);
    assert.match(html, /rel="apple-touch-icon"/);
    assert.match(html, /name="msapplication-TileColor"/);
    assert.match(html, /name="msapplication-TileImage"/);
    assert.match(html, /name="msapplication-config"/);
    assert.match(html, /id="btnInstallApp"/);
    assert.match(html, /pwa-client\.js/);

    const attrRegex = /(?:href|src)="([^"]+)"/g;
    let m;
    while ((m = attrRegex.exec(html)) !== null) {
      const target = m[1];
      if (target.startsWith('http') || target.startsWith('#')) continue;
      const cleanTarget = target.split('?')[0].split('#')[0];
      assert.ok(fs.existsSync(path.resolve(dir, cleanTarget)), `Broken link in ${rel}: ${target}`);
    }

    const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
    let s;
    let idx = 0;
    while ((s = scriptRegex.exec(html)) !== null) {
      new vm.Script(s[1], { filename: `${rel}#script-${++idx}` });
    }
  }

  const swCode = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  new vm.Script(swCode, { filename: 'sw.js' });
  assert.match(swCode, /\/tools\/roi-advisor-agent\.html/);
  assert.match(swCode, /\/src\/agent\/llm-client\.js/);
  assert.match(swCode, /\/src\/agent\/doc-extractor\.js/);
  assert.match(swCode, /\/src\/agent\/advisor-agent\.js/);
  assert.match(swCode, /\/src\/ui\/glossary\.js/);
  assert.match(swCode, /\/src\/ui\/print-memo\.js/);
  assert.match(swCode, /\/tools\/playbook\.html/);
  new vm.Script(fs.readFileSync(path.join(ROOT, 'src/pwa/pwa-client.js'), 'utf8'), { filename: 'src/pwa/pwa-client.js' });
  new vm.Script(fs.readFileSync(path.join(ROOT, 'src/agent/doc-extractor.js'), 'utf8'), { filename: 'src/agent/doc-extractor.js' });
  new vm.Script(fs.readFileSync(path.join(ROOT, 'src/ui/glossary.js'), 'utf8'), { filename: 'src/ui/glossary.js' });
  new vm.Script(fs.readFileSync(path.join(ROOT, 'src/ui/print-memo.js'), 'utf8'), { filename: 'src/ui/print-memo.js' });
});

test('all HTML pages use decluttered nav labels and Unicode ≤ symbol', () => {
  const htmlFiles = ['index.html', 'tools/roi-advisor-agent.html', 'tools/sow-roi-estimator.html', 'tools/process-finops-advisor.html', 'tools/value-funnel-estimator.html', 'tools/playbook.html'];
  for (const rel of htmlFiles) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(html, />Pricing<\/a>/, `${rel} missing short Pricing nav label`);
    assert.match(html, />Readiness<\/a>/, `${rel} missing short Readiness nav label`);
    assert.match(html, />Executive ROI<\/a>/, `${rel} missing short Executive ROI nav label`);
    assert.match(html, /pwa-status-dot/, `${rel} missing subtle status dot next to Install App`);
    assert.equal(html.includes('&lt;= $350'), false, `${rel} still contains ASCII <= $350`);
  }
  const hub = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(hub, /≤ \$350 \/ dev/);
  assert.match(hub, /id="hubTeamSize"/);

  const sowHtml = fs.readFileSync(path.join(ROOT, 'tools/sow-roi-estimator.html'), 'utf8');
  assert.match(sowHtml, /el\('decisionBanner'\)\.className = 'banner banner-red internal-only';/);
  assert.match(sowHtml, /banner\.className = 'banner internal-only '/);

  const advisorHtml = fs.readFileSync(path.join(ROOT, 'tools/roi-advisor-agent.html'), 'utf8');
  assert.match(advisorHtml, /id="docPrivacyNote"/);
  assert.match(advisorHtml, /id="docSizeLimits"/);
  assert.match(advisorHtml, /PDF ≤ 4 MB/);
  assert.match(advisorHtml, /DOCX ≤ 3 MB/);
  assert.match(advisorHtml, /≤ 12 MB batch/);
  assert.match(advisorHtml, /id="btnClearDocSession"/);
  assert.match(advisorHtml, /sessionStorage\.setItem\(DOC_SESSION_STORAGE_NAME/);
  assert.match(advisorHtml, /sessionStorage\.removeItem\(DOC_SESSION_STORAGE_NAME/);
  assert.equal(/localStorage\.setItem\(DOC_SESSION_STORAGE_NAME/.test(advisorHtml), false);
  assert.equal(/style="/.test(advisorHtml), false, 'roi-advisor-agent.html should not use static inline styles');
  for (const rel of ['tools/roi-advisor-agent.html', 'src/agent/llm-client.js', 'src/agent/doc-extractor.js', 'src/agent/advisor-agent.js']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/inlineData|inlineBase64|multimodal/i.test(content), false, `${rel} should not contain multimodal references`);
  }
});

test('all HTML pages and styles satisfy must-fix accessibility checks', () => {
  const css = fs.readFileSync(path.join(ROOT, 'tools/styles.css'), 'utf8');
  assert.match(css, /:focus-visible/);
  assert.match(css, /min-height:\s*40px/);
  assert.match(css, /pointer:\s*coarse/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /\.table-wrap\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /\.sr-only\s*\{/);

  const htmlFiles = [
    'index.html',
    'tools/roi-advisor-agent.html',
    'tools/sow-roi-estimator.html',
    'tools/process-finops-advisor.html',
    'tools/value-funnel-estimator.html',
    'tools/playbook.html'
  ];
  for (const rel of htmlFiles) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(html, /id="pwaSyncBadge"[^>]*role="img"/, `${rel} status dot missing role="img"`);
    assert.match(html, /id="pwaSyncText"[^>]*class="sr-only"/, `${rel} missing sr-only status text`);
    const tableCount = (html.match(/<table\b/g) || []).length;
    const wrapCount = (html.match(/class="table-wrap"/g) || []).length;
    assert.equal(wrapCount, tableCount, `${rel} has unwrapped table (${wrapCount}/${tableCount})`);
    if (html.includes('id="copyToast"')) {
      assert.match(html, /id="copyToast"[^>]*role="status"[^>]*aria-live="polite"/, `${rel} toast missing live region`);
    }
    if (html.includes('id="validationBanner"')) {
      assert.match(html, /id="validationBanner"[^>]*role="alert"/, `${rel} validationBanner missing role="alert"`);
    }
  }

  for (const rel of ['tools/value-funnel-estimator.html', 'tools/process-finops-advisor.html', 'tools/playbook.html']) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(html, /role="tablist"/, `${rel} missing role="tablist"`);
    assert.match(html, /role="tab"[^>]*aria-selected="true"/, `${rel} missing active tab aria-selected`);
    assert.match(html, /role="tab"[^>]*aria-selected="false"/, `${rel} missing inactive tab aria-selected`);
  }

  const funnel = fs.readFileSync(path.join(ROOT, 'tools/value-funnel-estimator.html'), 'utf8');
  assert.equal((funnel.match(/class="btn-preset"[^>]*aria-pressed="false"/g) || []).length, 3);
});

test('styles.css enforces tokens, >=12px font size, radius scale, reduced motion, and modal shadow', () => {
  const css = fs.readFileSync(path.join(ROOT, 'tools/styles.css'), 'utf8');
  assert.match(css, /--radius-xs:/);
  assert.match(css, /--radius-sm:/);
  assert.match(css, /--radius-pill:/);
  assert.match(css, /--shadow-modal:/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);

  const noPrint = css.replace(/@media print \{[\s\S]*?\n\}/, '');
  const afterRoot = noPrint.replace(/:root \{[\s\S]*?\n\}/, '');
  assert.deepEqual(afterRoot.match(/#[0-9a-fA-F]{3,6}\b/g) || [], [], 'Found raw hex color outside :root/@media print');
  assert.deepEqual(noPrint.match(/font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/g) || [], [], 'Found font-size below 12px');
  assert.deepEqual(noPrint.match(/border-radius:\s*\d+px/g) || [], [], 'Found hardcoded border-radius px outside token vars');
});

test('playbook.html provides interactive navigation and all pages link to it', () => {
  const playbook = fs.readFileSync(path.join(ROOT, 'tools/playbook.html'), 'utf8');
  for (let i = 1; i <= 7; i += 1) {
    assert.match(playbook, new RegExp(`id="sec-${i}"`), `Missing playbook section #sec-${i}`);
  }
  assert.match(playbook, /id="playbookSearch"/);
  assert.match(playbook, /id="btnCopyClauses"/);
  assert.equal((playbook.match(/data-phase="/g) || []).length, 5);
  assert.equal(/style="/.test(playbook), false, 'playbook.html should not use static inline styles');

  const hub = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(hub, /href="tools\/playbook\.html"/);
  for (const rel of ['tools/roi-advisor-agent.html', 'tools/sow-roi-estimator.html', 'tools/process-finops-advisor.html', 'tools/value-funnel-estimator.html', 'tools/playbook.html']) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(html, /href="playbook\.html"[^>]*>Playbook<\/a>/, `${rel} Playbook nav link should target playbook.html`);
  }
});

test('git-app-update script prints valid SHA-256 hash for local folder', () => {
  const repoSha = execFileSync('python3', ['scripts/git-app-update.py', '--repo', '.', '--print-sha'], {
    cwd: ROOT,
    encoding: 'utf8'
  }).trim();
  assert.match(repoSha, /^[a-f0-9]{64}$/);
});
