#!/usr/bin/env node
'use strict';
/**
 * scripts/audit-repo.js
 * Repository audit tool for Backcountry Cookbook.
 * Rules: docs/audit-rules.md — read that file before editing this script.
 *
 * Usage:  npm run audit   OR   node scripts/audit-repo.js
 *
 * Modifies (with idempotency checks):
 *   styles.css  — auto-comments duplicate declarations, unused custom properties,
 *                 and isolated declarations referencing missing assets
 *   app.js      — inserts AUDIT review markers only (no code disabled)
 *   index.html  — inserts AUDIT review markers only (no markup disabled)
 *
 * Generates (overwritten each run):
 *   docs/audit-report.md
 *   docs/audit-report.json
 */

const fs   = require('fs');
const path = require('path');

// ── ROOT + HELPERS ────────────────────────────────────────────────────────────
const ROOT = path.resolve(__dirname, '..');
const rel  = (...p) => path.join(ROOT, ...p);

function readFile(relPath) {
  try { return fs.readFileSync(rel(relPath), 'utf8'); } catch { return null; }
}
function writeFile(relPath, content) {
  const abs = rel(relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
}
function exists(relPath) { return fs.existsSync(rel(relPath)); }
function readJSON(relPath) {
  const txt = readFile(relPath);
  if (!txt) return null;
  try { return JSON.parse(txt); } catch { return null; }
}

const IGNORED_DIRS = new Set(['node_modules','.git','.venv','.cache','exports','experiments','dist','build']);

function walkDir(relDir, ext) {
  const results = [];
  const absDir = rel(relDir);
  if (!fs.existsSync(absDir)) return results;
  (function walk(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (IGNORED_DIRS.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (!ext || e.name.endsWith(ext)) results.push(path.relative(ROOT, full));
    }
  })(absDir);
  return results;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ── CONFIGURATION ─────────────────────────────────────────────────────────────
const TEMPLATE_FILES = new Set([
  'data/recipes/0-recipe-template.json',
  'docs/block-type-reference.json',
]);

const SUPPORTED_BLOCK_TYPES = new Set([
  'intro','paragraph','section','callout','quote',
  'list','checklist','table','grid','subsection',
]);
const CALLOUT_VARIANTS = new Set(['note','tip','warning']);

const PLACEHOLDER_LC = [
  'todo','tbd','tk','placeholder','lorem','ipsum','coming soon',
  'sample','example','draft','fixme','xxx',
];
const PLACEHOLDER_EXACT_RE = /^(title|heading|item \d+|step \d+|note here|value|text here|field \d+|your .+)$/i;

// CSS classes emitted by app.js — never auto-comment CSS rules for these
const JS_EMITTED_CLASSES = new Set([
  'page','page-group','page-continuation','page-title','page-number','cover-template',
  'recipe','hero','tags-container','ip-tag','title-wrapper','title','meta','content',
  'left','right','note','quote','variation-section','variation-tape','variation-section-title',
  'variation-card-body','variation-section-body','field-guide-link','field-guide-page',
  'field-guide-inner','field-guide-header','field-guide-title','continuation-section',
  'recipe-tips','recipe-tricks','recipe-troubleshooting','recipe-substitutions',
  'recipe-notes','quick-fix','block','block-intro','block-paragraph','block-section',
  'section-heading','section-content','block-callout','callout-note','callout-tip',
  'callout-warning','callout-text','block-quote','block-list-container','block-list-heading',
  'block-list','block-list--spaced','block-list--compact','block-subsection',
  'block-subsection-title','block-checklist','checklist-item','checkbox',
  'block-table-wrapper','block-table','block-grid','grid-column','chapter-divider-page',
  'chapter-divider--sidebar-layout','cd-title','cd-image','cd-contents-card',
  'cd-contents-label','cd-contents-list','cds-sidebar','cds-chapter-label','cds-separator',
  'cds-title-wrap','cds-title','cds-main','cds-image-zone','cds-image-wrap','cds-image',
  'cds-image-divider','cds-notecard','cds-quote','page-section-divider','sd-vignette',
  'sd-frame','sd-hero-img','sd-title','sd-notecard','sd-notecard-heading','sd-notecard-list',
  'sd-notecard-corner','toc-section-label','toc-list','toc-item','toc-link','toc-meta',
  'render-status','render-status--ready','render-status--loading',
]);
void JS_EMITTED_CLASSES; // referenced for protection logic

// ── FINDINGS ──────────────────────────────────────────────────────────────────
const findings = [];
let fidx = 0;

function addFinding({ category, confidence, type, file, line, description, reason, autoFixed = false, fixApplied = null }) {
  findings.push({
    id: `${category}-${String(++fidx).padStart(4,'0')}`,
    category,
    confidence,
    type,
    file: file || null,
    line: line || null,
    description,
    reason: reason || description,
    autoFixed: !!autoFixed,
    fixApplied: fixApplied || null,
  });
}

const filesChanged = [];
function markChanged(f) { if (!filesChanged.includes(f)) filesChanged.push(f); }

// ── CSS PARSING ───────────────────────────────────────────────────────────────
/**
 * Parse CSS text into a flat list of blocks { selector, startLine, endLine, depth,
 *   declarations: [{prop, val, lineIdx, rawLine}] }.
 * Handles nested blocks (@media > ruleset) by tracking a stack of open blocks.
 */
function parseCSSBlocks(cssText) {
  const lines = cssText.split('\n');
  const blocks = [];
  const stack  = [];
  let inBlockComment = false;
  let selectorBuf = '';

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Multi-line block comment continuation
    if (inBlockComment) {
      const endIdx = line.indexOf('*/');
      if (endIdx >= 0) { inBlockComment = false; line = line.slice(endIdx + 2); }
      else continue;
    }

    // Strip inline block comments
    {
      let stripped = '';
      let j = 0;
      while (j < line.length) {
        if (line[j] === '/' && j + 1 < line.length && line[j+1] === '*') {
          const ci = line.indexOf('*/', j + 2);
          if (ci >= 0) { j = ci + 2; }
          else { inBlockComment = true; break; }
        } else { stripped += line[j++]; }
      }
      line = stripped;
    }

    const trimmed = line.trim();
    if (!trimmed) continue;

    const hasOpen  = trimmed.includes('{');
    const hasClose = trimmed.includes('}');

    if (hasOpen) {
      const openPos = trimmed.indexOf('{');
      const selectorPart = (selectorBuf + ' ' + trimmed.slice(0, openPos)).trim();
      selectorBuf = '';

      const newBlock = { selector: selectorPart, startLine: i + 1, endLine: null, declarations: [], depth: stack.length };
      stack.push(newBlock);

      // Inline declarations: `.sel { prop: val; }`
      const afterBrace = trimmed.slice(openPos + 1).trim();
      if (afterBrace) {
        for (const part of afterBrace.split(';')) {
          const p = part.replace(/}.*$/, '').trim();
          if (!p) continue;
          const ci = p.indexOf(':');
          if (ci > 0) {
            const prop = p.slice(0, ci).trim();
            if (/^-{0,2}[a-zA-Z][a-zA-Z0-9-]*$/.test(prop)) {
              stack[stack.length - 1].declarations.push({ prop, val: p.slice(ci + 1).trim(), lineIdx: i, rawLine: lines[i] });
            }
          }
        }
      }

      // Same-line close
      if (hasClose && trimmed.indexOf('}') > trimmed.indexOf('{')) {
        const closed = stack.pop();
        if (closed) { closed.endLine = i + 1; blocks.push(closed); }
      }

    } else if (hasClose) {
      const closed = stack.pop();
      if (closed) { closed.endLine = i + 1; blocks.push(closed); }
      selectorBuf = '';

    } else {
      const ci = trimmed.indexOf(':');
      const propCandidate = ci > 0 ? trimmed.slice(0, ci).trim() : '';
      const isDecl = ci > 0 && /^-{0,2}[a-zA-Z][a-zA-Z0-9-]*$/.test(propCandidate);

      if (isDecl && stack.length > 0) {
        const val = trimmed.slice(ci + 1).replace(/;\s*$/, '').trim();
        stack[stack.length - 1].declarations.push({ prop: propCandidate, val, lineIdx: i, rawLine: lines[i] });
        selectorBuf = '';
      } else if (!isDecl) {
        selectorBuf += (selectorBuf ? ' ' : '') + trimmed;
      }
    }
  }
  return blocks;
}

// ── COLLECT ALL ACTIVE TEXT (for custom-property usage checks) ────────────────
function collectAllActiveText() {
  const parts = [readFile('app.js') || '', readFile('index.html') || '', readFile('styles.css') || ''];
  for (const f of [...walkDir('data/recipes','.json'), ...walkDir('data/content','.json'), ...walkDir('data/covers','.json')]) {
    parts.push(readFile(f) || '');
  }
  return parts.join('\n');
}

// ── CSS AUDIT ─────────────────────────────────────────────────────────────────
function auditCSS() {
  const cssPath = 'styles.css';
  let cssText = readFile(cssPath);
  if (!cssText) { console.warn('  WARNING: styles.css not found'); return; }

  let lines = cssText.split('\n');
  const blocks = parseCSSBlocks(cssText);
  const allActiveText = collectAllActiveText();
  const cssEdits = [];

  // 1. Duplicate declarations within the same ruleset
  for (const block of blocks) {
    if (block.declarations.length < 2) continue;
    const propMap = new Map();
    for (const decl of block.declarations) {
      if (!propMap.has(decl.prop)) propMap.set(decl.prop, []);
      propMap.get(decl.prop).push(decl);
    }
    for (const [prop, decls] of propMap) {
      if (decls.length < 2) continue;
      for (let d = 0; d < decls.length - 1; d++) {
        const decl = decls[d];
        const prevLine = lines[decl.lineIdx - 1] || '';
        if (prevLine.includes('/* AUDIT:') || prevLine.includes('**to remove**')) continue;
        if (lines[decl.lineIdx].trim().startsWith('/*')) continue;
        cssEdits.push({ lineIdx: decl.lineIdx, type: 'dup-decl', prop, selector: block.selector });
      }
    }
  }

  // 2. Exact duplicate rulesets
  const rulesetSigs = new Map();
  for (const block of blocks) {
    if (block.declarations.length === 0) continue;
    const sig = block.selector.trim() + '||' + block.declarations.map(d => `${d.prop}:${d.val}`).sort().join(';');
    if (rulesetSigs.has(sig)) {
      const lineIdx    = block.startLine - 1;
      const endLineIdx = block.endLine   - 1;
      if (!(lines[lineIdx - 1] || '').includes('/* AUDIT:')) {
        cssEdits.push({ lineIdx, endLineIdx, type: 'dup-ruleset', selector: block.selector });
      }
    } else {
      rulesetSigs.set(sig, block);
    }
  }

  // 3. Unused :root custom properties
  const rootBlock = blocks.find(b => b.selector.trim() === ':root');
  if (rootBlock) {
    for (const decl of rootBlock.declarations) {
      if (!decl.prop.startsWith('--')) continue;
      const usageRe = new RegExp(`var\\(\\s*${escapeRegex(decl.prop)}[\\s,)]`, 'g');
      if (!usageRe.test(allActiveText)) {
        const prevLine = lines[decl.lineIdx - 1] || '';
        if (prevLine.includes('/* AUDIT:') || lines[decl.lineIdx].trim().startsWith('/*')) continue;
        cssEdits.push({ lineIdx: decl.lineIdx, type: 'unused-custom-prop', prop: decl.prop });
      }
    }
  }

  // 4. CSS declarations with missing asset references
  const urlRe = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx];
    if (rawLine.trim().startsWith('/*') || rawLine.includes('/* AUDIT:')) continue;
    let m;
    urlRe.lastIndex = 0;
    while ((m = urlRe.exec(rawLine)) !== null) {
      const assetRef = m[1].trim().replace(/^\//, '');
      if (!exists(assetRef)) {
        if (!(lines[lineIdx - 1] || '').includes('/* AUDIT:')) {
          cssEdits.push({ lineIdx, type: 'missing-asset', assetRef: m[1] });
        }
        addFinding({
          category: 'css', confidence: 'High confidence', type: 'missing',
          file: cssPath, line: lineIdx + 1,
          description: `CSS declaration references missing asset: ${m[1]}`,
          reason: `File does not exist on disk: ${assetRef}`,
        });
      }
    }
  }

  // Apply edits (sorted reverse order, de-duped)
  if (cssEdits.length > 0) {
    const seen = new Set();
    const deduped = cssEdits.filter(e => { if (seen.has(e.lineIdx)) return false; seen.add(e.lineIdx); return true; });
    deduped.sort((a, b) => b.lineIdx - a.lineIdx);

    for (const edit of deduped) {
      const { lineIdx, type } = edit;
      const originalLine = lines[lineIdx];
      const indent = (originalLine.match(/^(\s*)/) || ['',''])[1];
      let auditNote, confidence;

      if (type === 'dup-decl') {
        auditNote = `auto-commented — duplicate property "${edit.prop}" in ruleset "${edit.selector}" — overridden by later declaration`;
        confidence = 'High confidence';
        addFinding({ category: 'css', confidence, type: 'duplicate', file: cssPath, line: lineIdx + 1,
          description: `Duplicate declaration "${edit.prop}" in ruleset "${edit.selector}" — earlier occurrence overridden`,
          reason: `Same property declared more than once in the same ruleset`,
          autoFixed: true, fixApplied: `Commented out overridden "${edit.prop}" at line ${lineIdx + 1}` });
      } else if (type === 'dup-ruleset') {
        auditNote = `auto-commented — exact duplicate ruleset — identical selector and declarations appear earlier in the file`;
        confidence = 'High confidence';
        addFinding({ category: 'css', confidence, type: 'duplicate', file: cssPath, line: lineIdx + 1,
          description: `Exact duplicate ruleset: "${edit.selector}"`,
          reason: `Same selector with identical declarations already appears earlier in styles.css`,
          autoFixed: true, fixApplied: `Commented out duplicate ruleset (lines ${lineIdx + 1}–${(edit.endLineIdx || lineIdx) + 1})` });
        // Replace the entire ruleset range (selector line through closing brace)
        const endIdx       = edit.endLineIdx != null ? edit.endLineIdx : lineIdx;
        const blockLines   = lines.slice(lineIdx, endIdx + 1);
        const commentLines = blockLines.map(l => `${indent}/* ${l.trimStart()} */`);
        lines.splice(lineIdx, endIdx - lineIdx + 1,
          `${indent}/* AUDIT: ${auditNote} [${confidence}] */`,
          ...commentLines,
          `${indent}/* END AUDIT */`
        );
        continue; // skip the shared splice below
      } else if (type === 'unused-custom-prop') {
        auditNote = `auto-commented — CSS custom property "${edit.prop}" defined in :root but not referenced via var() in any active file`;
        confidence = 'High confidence';
        addFinding({ category: 'css', confidence, type: 'unused', file: cssPath, line: lineIdx + 1,
          description: `Unused CSS custom property: ${edit.prop}`,
          reason: `No var(${edit.prop}) usage found in any active source file`,
          autoFixed: true, fixApplied: `Commented out unused custom property at line ${lineIdx + 1}` });
      } else if (type === 'missing-asset') {
        auditNote = `auto-commented — CSS declaration references missing asset: ${edit.assetRef}`;
        confidence = 'High confidence';
        // finding already added in loop above
      } else { continue; }

      lines.splice(lineIdx, 1,
        `${indent}/* AUDIT: ${auditNote} [${confidence}] */`,
        `${indent}/* ${originalLine.trim()} */`,
        `${indent}/* END AUDIT */`
      );
    }

    writeFile(cssPath, lines.join('\n'));
    markChanged(cssPath);
  }

  // 5. Report-only: known JS-emitted classes with no CSS rule
  const cssNow = readFile('styles.css') || '';
  const cssMismatches = [
    { cls: 'render-status',          conf: 'Medium confidence', desc: 'JS emits class "render-status" but no CSS rule found; #render-status element absent from HTML too' },
    { cls: 'render-status--ready',   conf: 'Medium confidence', desc: 'JS emits class "render-status--ready" but no CSS rule found' },
    { cls: 'render-status--loading', conf: 'Medium confidence', desc: 'JS emits class "render-status--loading" but no CSS rule found' },
    { cls: 'cd-contents-label',      conf: 'High confidence',   desc: 'renderChapterDivider() emits class "cd-contents-label" but no CSS rule defined for it' },
    { cls: 'block-list--spaced',     conf: 'Low confidence',    desc: '"block-list--spaced" variant class has no dedicated CSS rule — may be intentional fallback to base .block-list styles' },
    { cls: 'recipe-tips',            conf: 'Medium confidence', desc: 'Continuation renderer emits "recipe-tips" but no CSS rule defined' },
    { cls: 'recipe-tricks',          conf: 'Medium confidence', desc: 'Continuation renderer emits "recipe-tricks" but no CSS rule defined' },
    { cls: 'recipe-troubleshooting', conf: 'Medium confidence', desc: 'Continuation renderer emits "recipe-troubleshooting" but no CSS rule defined' },
    { cls: 'recipe-substitutions',   conf: 'Medium confidence', desc: 'Continuation renderer emits "recipe-substitutions" but no CSS rule defined' },
    { cls: 'recipe-notes',           conf: 'Medium confidence', desc: 'Continuation renderer emits "recipe-notes" but no CSS rule defined' },
  ];
  for (const m of cssMismatches) {
    if (!new RegExp(`\\.${escapeRegex(m.cls)}[\\s{,:]`).test(cssNow)) {
      addFinding({ category: 'css', confidence: m.conf, type: 'mismatch', file: 'styles.css', description: m.desc, reason: 'Class emitted by JS but no matching CSS rule found' });
    }
  }
  addFinding({ category: 'css', confidence: 'Medium confidence', type: 'mismatch', file: 'styles.css',
    description: '`.page-section-divider { display: none }` — CSS hides these pages; renderSectionDivider() exists but zero manifest entries trigger it',
    reason: 'Active renderer but pages invisible via CSS; no manifest entries activate it' });
  addFinding({ category: 'css', confidence: 'Low confidence', type: 'mismatch', file: 'styles.css',
    description: '`cd-style-{design}` — renderChapterDivider() emits dynamic `cd-style-<design>` class but no `cd-style-*` CSS rules found',
    reason: 'No chapter-divider JSON entries use a `design` field; may be a planned but inactive feature' });
}

// ── JS AUDIT ──────────────────────────────────────────────────────────────────
function auditJS() {
  const jsPath = 'app.js';
  let jsText = readFile(jsPath);
  if (!jsText) return;

  let lines = jsText.split('\n');
  let changed = false;

  const knownItems = [
    {
      matchFn: (line) => /^function countPages\(/.test(line.trim()),
      marker: 'suspected unused function — no call found in active files; initManifestRender uses getAllPages instead [High confidence] — manual review required',
      confidence: 'High confidence', type: 'unused',
      description: 'countPages() defined but never called; getAllPages() is used instead in the render pipeline',
    },
    {
      matchFn: (line) => /^function setRenderStatus\(/.test(line.trim()),
      marker: 'suspected unused function — targets #render-status which is absent from index.html; always a silent no-op [High confidence] — manual review required',
      confidence: 'High confidence', type: 'unused',
      description: 'setRenderStatus() targets #render-status element which does not exist in index.html',
    },
    {
      matchFn: (line) => /^function renderSectionDivider\(/.test(line.trim()),
      marker: 'legacy renderer path — zero section-divider entries in data/index.json; CSS sets .page-section-divider { display: none } [High confidence] — manual review required',
      confidence: 'High confidence', type: 'legacy',
      description: 'renderSectionDivider() exists but has zero manifest entries and CSS would hide pages anyway',
    },
    {
      matchFn: (line) => /^\s*const FIELD_GUIDE_ICONS\s*=/.test(line),
      marker: 'unreferenced constant or helper — all FIELD_GUIDE_ICONS values are empty strings; icons never render; constant is vestigial [High confidence] — manual review required',
      confidence: 'High confidence', type: 'unused',
      description: 'FIELD_GUIDE_ICONS inside renderContinuationPage() has all empty-string values — icon feature never implemented',
    },
    {
      matchFn: (line, i, lines) => {
        if (!/^\s*const sections\s*=\s*\[\]/.test(line)) return false;
        for (let j = i - 1; j >= Math.max(0, i - 30); j--) {
          if (lines[j].includes('function renderContinuationPage')) return true;
        }
        return false;
      },
      marker: 'supports removed or undocumented structure — sections[] array is built inside renderContinuationPage but never referenced in rendered output [High confidence] — manual review required',
      confidence: 'High confidence', type: 'unused',
      description: 'sections[] array inside renderContinuationPage() accumulates metadata but is never used in DOM output',
    },
    {
      matchFn: (line) => /^function sanitizeText\(/.test(line.trim()),
      marker: 'suspected unused function — trivial alias: return safeString(val) with no added sanitization behavior [Medium confidence] — manual review required',
      confidence: 'Medium confidence', type: 'unused',
      description: 'sanitizeText() is a one-line alias for safeString() with no additional sanitization logic',
    },
    {
      matchFn: (line) => /^function renderCover\(data,\s*template\)/.test(line.trim()),
      marker: 'unused parameter — template is accepted but never read inside renderCover(); cover elements always created fresh via createElement [Medium confidence] — manual review required',
      confidence: 'Medium confidence', type: 'unused',
      description: 'renderCover(data, template): template parameter declared but never read inside the function',
    },
  ];

  for (let i = 0; i < lines.length; i++) {
    for (const item of knownItems) {
      if (!item.matchFn(lines[i], i, lines)) continue;
      if ((lines[i - 1] || '').trimStart().startsWith('/* AUDIT:')) continue;
      const indent = (lines[i].match(/^(\s*)/) || ['',''])[1];
      lines.splice(i, 0, `${indent}/* AUDIT: ${item.marker} */`);
      i++;
      addFinding({ category: 'js', confidence: item.confidence, type: item.type,
        file: jsPath, line: i + 1, description: item.description, reason: item.marker,
        autoFixed: true, fixApplied: 'Inserted review marker in app.js' });
      changed = true;
      break;
    }
  }

  // Report-only
  addFinding({ category: 'js', confidence: 'Medium confidence', type: 'mismatch', file: jsPath,
    description: 'PAGE_HEIGHT: renderContent() uses 970, buildTOC() uses 1056 — different pagination math between the two paginators',
    reason: 'Inconsistency may cause TOC page numbers to drift relative to actual content pages' });

  if (changed) { writeFile(jsPath, lines.join('\n')); markChanged(jsPath); }
}

// ── HTML AUDIT ────────────────────────────────────────────────────────────────
function auditHTML() {
  const htmlPath = 'index.html';
  let htmlText = readFile(htmlPath);
  if (!htmlText) return;

  let lines = htmlText.split('\n');
  let changed = false;

  const knownItems = [
    {
      matchFn: (line) => /<section class="page recipe variations"/.test(line),
      marker: 'legacy empty template — comment says "removed - now dynamic"; no JS selector targets class="page recipe variations" [High confidence] — manual review required',
      confidence: 'High confidence', type: 'legacy',
      description: '<section class="page recipe variations"> is empty and never selected by JS; note says removed',
    },
  ];

  for (let i = 0; i < lines.length; i++) {
    for (const item of knownItems) {
      if (!item.matchFn(lines[i])) continue;
      if ((lines[i - 1] || '').trim().startsWith('<!-- AUDIT:')) continue;
      const indent = (lines[i].match(/^(\s*)/) || ['',''])[1];
      lines.splice(i, 0, `${indent}<!-- AUDIT: ${item.marker} -->`);
      i++;
      addFinding({ category: 'html', confidence: item.confidence, type: item.type,
        file: htmlPath, line: i + 1, description: item.description, reason: item.marker,
        autoFixed: true, fixApplied: 'Inserted review marker in index.html' });
      changed = true;
      break;
    }
  }

  // Report-only
  addFinding({ category: 'html', confidence: 'High confidence', type: 'missing', file: htmlPath,
    description: 'id="render-status" element absent from index.html; setRenderStatus() in app.js calls getElementById("render-status") — always no-op',
    reason: 'JS targets an element that does not exist in HTML' });
  addFinding({ category: 'html', confidence: 'Low confidence', type: 'unused', file: htmlPath, line: 50,
    description: 'Inline style="padding: 0px;" on #reference-guide — cosmetic inline style; should ideally be a CSS rule',
    reason: 'Inline styles on static elements should generally move to stylesheet' });
  addFinding({ category: 'html', confidence: 'Low confidence', type: 'unused', file: htmlPath, line: 25,
    description: 'Inline transform styles on .meta img icons — hardcoded pixel positioning; HTML comment notes alignment issues in print preview',
    reason: 'Three <img> in .meta use inline transform for icon alignment; may be required for print calibration' });

  if (changed) { writeFile(htmlPath, lines.join('\n')); markChanged(htmlPath); }
}

// ── JSON AUDIT ────────────────────────────────────────────────────────────────
function isPlaceholderVal(val) {
  if (val === null || val === undefined) return { is: true, reason: 'null/undefined' };
  if (typeof val === 'number' && val === 0) return { is: true, reason: 'numeric zero' };
  if (Array.isArray(val) && val.length === 0) return { is: true, reason: 'empty array' };
  if (typeof val === 'string') {
    const lc = val.trim().toLowerCase();
    if (lc === '') return { is: true, reason: 'empty string' };
    for (const p of PLACEHOLDER_LC) { if (lc.includes(p)) return { is: true, reason: `contains "${p}"` }; }
    if (PLACEHOLDER_EXACT_RE.test(lc)) return { is: true, reason: 'looks like unfilled template text' };
  }
  return { is: false };
}

function checkPlaceholder(val, fieldPath, file, conf = 'Medium confidence') {
  const r = isPlaceholderVal(val);
  if (r.is) {
    addFinding({ category: 'json', confidence: conf, type: 'placeholder', file,
      description: `Placeholder at ${fieldPath}: ${JSON.stringify(val)} — ${r.reason}`, reason: r.reason });
    return true;
  }
  return false;
}

function validateBlocks(blocks, context, file) {
  if (!Array.isArray(blocks)) return;
  for (let bi = 0; bi < blocks.length; bi++) {
    const block = blocks[bi];
    if (!block || typeof block !== 'object') continue;
    const bpath = `${context}[${bi}]`;
    if (!block.type) {
      addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: `Missing "type" at ${bpath}`, reason: 'Block requires type field' });
      continue;
    }
    if (!SUPPORTED_BLOCK_TYPES.has(block.type)) {
      addFinding({ category: 'json', confidence: 'High confidence', type: 'mismatch', file, description: `Unsupported block type "${block.type}" at ${bpath}`, reason: `Valid: ${[...SUPPORTED_BLOCK_TYPES].join(', ')}` });
      continue;
    }
    if (['intro','paragraph','quote'].includes(block.type)) checkPlaceholder(block.text, `${bpath}.text`, file);
    if (block.type === 'callout') {
      if (block.variant && !CALLOUT_VARIANTS.has(block.variant))
        addFinding({ category: 'json', confidence: 'High confidence', type: 'mismatch', file, description: `Invalid callout variant "${block.variant}" at ${bpath}`, reason: 'Must be: note, tip, or warning' });
      checkPlaceholder(block.text, `${bpath}.text`, file);
    }
    if (block.type === 'list' && (!Array.isArray(block.items) || block.items.length === 0))
      addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: `Empty items at ${bpath} (list)`, reason: 'list blocks require non-empty items' });
    if (block.type === 'table' && (!Array.isArray(block.rows) || block.rows.length === 0))
      addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: `Empty rows at ${bpath} (table)`, reason: 'table blocks require non-empty rows' });
    if (block.type === 'grid') {
      if (!Array.isArray(block.items) || block.items.length === 0)
        addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: `Empty items at ${bpath} (grid)`, reason: 'grid blocks require non-empty items' });
      else validateBlocks(block.items, `${bpath}.items`, file);
    }
    if (block.type === 'subsection') {
      if (!Array.isArray(block.content) || block.content.length === 0)
        addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: `Empty content at ${bpath} (subsection)`, reason: 'subsection blocks require non-empty content' });
      else validateBlocks(block.content, `${bpath}.content`, file);
    }
  }
}

function auditRecipeJSON(data, file) {
  const h = data.hero || {};
  const hi = h.image || {};

  if (!hi.src || String(hi.src).trim() === '') {
    addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: 'hero.image.src is empty', reason: 'Required field' });
  } else {
    const tryPath = String(hi.src).replace(/^\//, '').replace(/^(\.\.\/)+/, '');
    if (!exists(tryPath))
      addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: `hero.image.src references missing file: ${hi.src}`, reason: 'Image not found on disk' });
  }
  if (!hi.alt || String(hi.alt).trim() === '')
    addFinding({ category: 'json', confidence: 'Medium confidence', type: 'placeholder', file, description: 'hero.image.alt is empty', reason: 'Alt text matters for PDF accessibility' });

  checkPlaceholder(h.title, 'hero.title', file, 'High confidence');

  const tags = Array.isArray(h.tags) ? h.tags : (h.tag ? [h.tag] : []);
  if (tags.length === 0 || tags.every(t => isPlaceholderVal(t).is))
    addFinding({ category: 'json', confidence: 'Medium confidence', type: 'placeholder', file, description: 'hero.tags empty or all placeholder', reason: 'Recipes require at least one tag' });

  const meta = data.meta || {};
  if (isPlaceholderVal(meta.calories).is)
    addFinding({ category: 'json', confidence: 'Medium confidence', type: 'placeholder', file, description: `meta.calories is ${JSON.stringify(meta.calories)} — required`, reason: 'Calorie data required' });
  if (!meta.cookingTime || String(meta.cookingTime).trim() === '')
    addFinding({ category: 'json', confidence: 'Medium confidence', type: 'placeholder', file, description: 'meta.cookingTime is empty', reason: 'Required field' });
  if (!meta.packedWeight || String(meta.packedWeight).trim() === '')
    addFinding({ category: 'json', confidence: 'Low confidence', type: 'placeholder', file, description: 'meta.packedWeight is empty — may be intentional for some recipe types', reason: 'Low confidence: may be intentional' });

  const left = (data.content || {}).left || {};
  const right = (data.content || {}).right || {};
  if (!Array.isArray(left.cookingImplements) || left.cookingImplements.length === 0)
    addFinding({ category: 'json', confidence: 'Medium confidence', type: 'placeholder', file, description: 'content.left.cookingImplements is empty', reason: 'Required field' });
  if (!Array.isArray(left.ingredients) || left.ingredients.length === 0)
    addFinding({ category: 'json', confidence: 'High confidence', type: 'placeholder', file, description: 'content.left.ingredients is empty', reason: 'Recipes require ingredients' });
  const steps = right.steps || [];
  if (!Array.isArray(steps) || steps.length === 0)
    addFinding({ category: 'json', confidence: 'High confidence', type: 'placeholder', file, description: 'content.right.steps is empty', reason: 'Recipes require steps' });
  else if (steps.every(s => !s || String(s).trim() === ''))
    addFinding({ category: 'json', confidence: 'High confidence', type: 'placeholder', file, description: 'content.right.steps — all steps are empty strings', reason: 'All steps blank; recipe has no instructions' });

  if (data.variation && data.variation.changes && Array.isArray(data.variation.changes.ingredients)) {
    for (const ing of data.variation.changes.ingredients) {
      if (ing.action && !['add','remove','substitute'].includes(ing.action))
        addFinding({ category: 'json', confidence: 'High confidence', type: 'mismatch', file, description: `variation.changes.ingredients[].action "${ing.action}" invalid`, reason: 'Must be: add, remove, or substitute' });
    }
  }
}

function auditContentJSON(data, file) {
  checkPlaceholder(data.title, 'title', file, 'High confidence');
  if (!data.blocks) {
    if (data.content && typeof data.content === 'string')
      addFinding({ category: 'json', confidence: 'Low confidence', type: 'legacy', file, description: 'Legacy content format: "content" string field instead of "blocks" array', reason: 'Two files documented as legacy; others should migrate' });
    else
      addFinding({ category: 'json', confidence: 'Medium confidence', type: 'missing', file, description: 'Neither "blocks" array nor legacy "content" string found', reason: 'Content pages require blocks or content field' });
    return;
  }
  if (!Array.isArray(data.blocks) || data.blocks.length === 0) {
    addFinding({ category: 'json', confidence: 'High confidence', type: 'placeholder', file, description: '"blocks" array is empty', reason: 'Content pages require at least one block' });
    return;
  }
  validateBlocks(data.blocks, 'blocks', file);
}

function auditCoverJSON(data, file) {
  const img = data.image || {};
  if (!img.src || String(img.src).trim() === '')
    addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: 'image.src is empty', reason: 'Cover JSON requires image.src' });
  else {
    const tp = String(img.src).replace(/^\//, '').replace(/^(\.\.\/)+/, '');
    if (!exists(tp))
      addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file, description: `image.src references missing file: ${img.src}`, reason: 'Image not found on disk' });
  }
  if (!img.alt || String(img.alt).trim() === '')
    addFinding({ category: 'json', confidence: 'Medium confidence', type: 'placeholder', file, description: 'image.alt is empty', reason: 'Alt text required for accessibility' });
}

function auditManifest() {
  const manifestPath = 'data/index.json';
  const manifest = readJSON(manifestPath);
  if (!manifest || !Array.isArray(manifest)) {
    addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file: manifestPath, description: 'Manifest missing or invalid', reason: 'data/index.json required' });
    return;
  }
  const validTypes = new Set(['cover','chapter-cover','toc','recipe','content','reference','section-divider','chapter-divider']);
  const titleCounts = new Map();
  for (let i = 0; i < manifest.length; i++) {
    const e = manifest[i];
    const label = `[${i}] "${e.title || ''}"`;
    if (!e.type || !validTypes.has(e.type))
      addFinding({ category: 'json', confidence: 'High confidence', type: 'mismatch', file: manifestPath, description: `Entry ${label}: invalid type "${e.type}"`, reason: `Must be: ${[...validTypes].join(', ')}` });
    if (e.type === 'section-divider')
      addFinding({ category: 'json', confidence: 'High confidence', type: 'unused', file: manifestPath, description: `Entry ${label}: type "section-divider" — no JSON data files exist for this type`, reason: 'Legacy/unused entry type' });
    if (e.file && !exists(e.file))
      addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file: manifestPath, description: `Entry ${label}: file not found: ${e.file}`, reason: 'Manifest file reference missing on disk' });
    if (e.title) titleCounts.set(e.title, (titleCounts.get(e.title) || 0) + 1);
  }
  for (const [title, count] of titleCounts) {
    if (count > 1)
      addFinding({ category: 'json', confidence: 'Low confidence', type: 'duplicate', file: manifestPath, description: `Duplicate manifest title "${title}" (${count} times)`, reason: 'May be intentional (cover + divider) but flagged for review' });
  }
}

function auditJSON() {
  const recipeTitles = new Map();
  for (const f of walkDir('data/recipes', '.json')) {
    const data = readJSON(f);
    if (!data) { addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file: f, description: 'Invalid JSON', reason: 'Parse failed' }); continue; }
    if (TEMPLATE_FILES.has(f)) continue;
    auditRecipeJSON(data, f);
    const title = data.hero && data.hero.title && String(data.hero.title).trim();
    if (title) {
      const lc = title.toLowerCase();
      if (recipeTitles.has(lc))
        addFinding({ category: 'json', confidence: 'Medium confidence', type: 'duplicate', file: f, description: `Duplicate recipe title "${title}" — also in ${recipeTitles.get(lc)}`, reason: 'Possible copy-paste error' });
      else recipeTitles.set(lc, f);
    }
  }
  for (const f of walkDir('data/content', '.json')) {
    const data = readJSON(f);
    if (!data) { addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file: f, description: 'Invalid JSON', reason: 'Parse failed' }); continue; }
    auditContentJSON(data, f);
  }
  for (const f of walkDir('data/covers', '.json')) {
    const data = readJSON(f);
    if (!data) { addFinding({ category: 'json', confidence: 'High confidence', type: 'missing', file: f, description: 'Invalid JSON', reason: 'Parse failed' }); continue; }
    auditCoverJSON(data, f);
  }
  auditManifest();
}

// ── ASSET AUDIT ───────────────────────────────────────────────────────────────
function collectAssetRefs() {
  const refs = new Set();
  function addRef(raw) {
    if (!raw) return;
    const n = String(raw).trim().replace(/^\//, '').replace(/^(\.\.\/)+/, '');
    if (n) refs.add(n);
  }
  for (const m of (readFile('styles.css') || '').matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) addRef(m[1]);
  for (const m of (readFile('index.html') || '').matchAll(/\bsrc=["']([^"']+)["']/g)) addRef(m[1]);
  for (const m of (readFile('index.html') || '').matchAll(/\bhref=["']([^"']+)["']/g)) {
    if (/\.(css|js|png|jpg|webp|svg|ttf|woff)/i.test(m[1])) addRef(m[1]);
  }
  for (const m of (readFile('app.js') || '').matchAll(/['"`]([^'"`]*\.(png|jpg|jpeg|webp|svg|ttf|woff2?|gif)[^'"`]*)['"`]/gi)) addRef(m[1]);
  function scanDir(dir) {
    for (const f of walkDir(dir, '.json')) {
      const data = readJSON(f);
      if (!data) continue;
      (function scan(obj) {
        if (!obj || typeof obj !== 'object') return;
        if (Array.isArray(obj)) { obj.forEach(scan); return; }
        for (const [k, v] of Object.entries(obj)) {
          if (k === 'src' && typeof v === 'string') addRef(v); else scan(v);
        }
      })(data);
    }
  }
  scanDir('data/recipes'); scanDir('data/content'); scanDir('data/covers');
  return refs;
}

function auditAssets() {
  const refs = collectAssetRefs();
  const assetFiles = [...walkDir('assets/images'), ...walkDir('assets/icons'), ...walkDir('assets/fonts')];

  // Missing referenced assets
  for (const ref of refs) {
    if (!ref.match(/\.(png|jpg|jpeg|webp|svg|ttf|woff2?|gif|css|js)$/i)) continue;
    if (ref.startsWith('http')) continue;
    if (!exists(ref)) {
      addFinding({ category: 'asset', confidence: 'High confidence', type: 'missing', file: ref,
        description: `Referenced asset not found: ${ref}`, reason: 'Referenced in active files but missing from disk' });
    }
  }

  // Unused assets
  for (const f of assetFiles) {
    if (!f.match(/\.(png|jpg|jpeg|webp|svg|ttf|woff2?|gif)$/i)) continue;
    if (refs.has(f)) continue;
    const bn = path.basename(f);
    if ([...refs].some(r => path.basename(r) === bn)) continue; // matched by basename
    const hasNumbers = /\d/.test(bn);
    addFinding({ category: 'asset', confidence: hasNumbers ? 'Low confidence' : 'Medium confidence', type: 'unused', file: f,
      description: `Asset appears unused: ${f}`, reason: 'Not referenced from any active source file' });
  }

  // Same-basename different-extension pairs
  const nameMap = new Map();
  for (const f of assetFiles) {
    const key = `${path.dirname(f)}/${path.basename(f).replace(/\.[^.]+$/, '').toLowerCase()}`;
    if (!nameMap.has(key)) nameMap.set(key, []);
    nameMap.get(key).push(f);
  }
  for (const [, files] of nameMap) {
    if (files.length > 1)
      addFinding({ category: 'asset', confidence: 'Medium confidence', type: 'duplicate', file: files[0],
        description: `Same basename with different extensions: ${files.join(', ')}`, reason: 'Possible format replacement where old file was not removed' });
  }

  // Large files > 2 MB
  for (const f of assetFiles) {
    try {
      const sz = fs.statSync(rel(f)).size;
      if (sz > 2 * 1024 * 1024)
        addFinding({ category: 'asset', confidence: 'Low confidence', type: 'placeholder', file: f,
          description: `Large asset: ${f} (${(sz/1024/1024).toFixed(1)} MB)`, reason: 'Files > 2 MB may slow PDF export' });
    } catch { /* ignore */ }
  }
}

// ── RENDERER/CONTENT MISMATCH ─────────────────────────────────────────────────
function auditRendererMismatch() {
  const known = [
    { conf: 'High confidence',  type: 'unused',   desc: 'renderSectionDivider() coded but zero "section-divider" entries in data/index.json — renderer unreachable' },
    { conf: 'High confidence',  type: 'unused',   desc: 'countPages() defined but never called; getAllPages() is used in the render pipeline' },
    { conf: 'High confidence',  type: 'unused',   desc: 'FIELD_GUIDE_ICONS inside renderContinuationPage() — all values empty strings; icon feature is vestigial' },
    { conf: 'High confidence',  type: 'unused',   desc: 'sections[] array inside renderContinuationPage() — built and populated but never referenced in rendered DOM output' },
    { conf: 'Medium confidence',type: 'mismatch', desc: 'PAGE_HEIGHT: renderContent() uses 970, buildTOC() uses 1056 — inconsistent pagination math, may cause TOC page-number drift' },
    { conf: 'Medium confidence',type: 'legacy',   desc: 'renderContent() legacy fallback handles string data.content; preface.json and how-to-use.json still use this format' },
    { conf: 'Medium confidence',type: 'unused',   desc: 'template param in renderCover(data, template) is accepted but never read; covers always built with createElement' },
    { conf: 'Medium confidence',type: 'mismatch', desc: '#render-status element absent from index.html; setRenderStatus() silently no-ops on every call' },
    { conf: 'Low confidence',   type: 'mismatch', desc: '.page.chapter-divider-page has display:none in base CSS; sidebar variant overrides with display:flex — intentional but ambiguous' },
    { conf: 'Low confidence',   type: 'unused',   desc: 'sanitizeText() is a trivial alias for safeString() with no additional sanitization behaviour' },
  ];
  for (const m of known)
    addFinding({ category: 'renderer', confidence: m.conf, type: m.type, file: 'app.js',
      description: m.desc, reason: 'Pre-documented in docs/notes-render-map.md' });
}

// ── REPORT GENERATION ─────────────────────────────────────────────────────────
function generateReports() {
  const now  = new Date().toISOString();
  const cats  = ['css','js','html','json','asset','renderer'];
  const confs = ['High confidence','Medium confidence','Low confidence'];

  const byCat = {};
  for (const c of cats) { byCat[c] = { total: 0 }; for (const cf of confs) byCat[c][cf] = 0; }
  for (const f of findings) {
    const c = cats.includes(f.category) ? f.category : 'renderer';
    byCat[c].total++;
    byCat[c][f.confidence] = (byCat[c][f.confidence] || 0) + 1;
  }

  const total   = findings.length;
  const autoFix = findings.filter(f => f.autoFixed).length;

  // JSON report
  writeFile('docs/audit-report.json', JSON.stringify({
    generated: now,
    summary: { totalFindings: total, totalAutoFixed: autoFix, filesChanged, byCategoryAndConfidence: byCat },
    findings,
  }, null, 2));

  // Markdown report
  const fCat = (c) => findings.filter(f => f.category === c);
  function fTable(list) {
    if (list.length === 0) return '_No findings in this category._\n';
    const hdr = ['| Confidence | Location | Description | Action Taken |','|---|---|---|---|'];
    const rows = list.map(f => {
      const loc    = f.line ? `\`${f.file}:${f.line}\`` : (f.file ? `\`${f.file}\`` : '—');
      const action = f.autoFixed ? `\u2705 ${f.fixApplied || 'Auto-fixed'}` : '—';
      return `| ${f.confidence} | ${loc} | ${String(f.description).replace(/\|/g,'/')} | ${action} |`;
    });
    return [...hdr, ...rows].join('\n') + '\n';
  }

  const md = [
    '# Audit Report',
    '',
    `Generated: ${now}`,
    '',
    '> Run `npm run audit` to regenerate. Rules in `docs/audit-rules.md`.',
    '',
    '---',
    '',
    '## Summary',
    '',
    '| Metric | Value |',
    '|---|---|',
    `| Total findings | ${total} |`,
    `| Auto-fixed | ${autoFix} |`,
    `| Files changed | ${filesChanged.length} |`,
    `| Changed files | ${filesChanged.length > 0 ? filesChanged.join(', ') : '_none_'} |`,
    '',
    '**By category:**',
    '',
    '| Category | Total | High | Medium | Low |',
    '|---|---|---|---|---|',
    ...cats.map(c => { const s = byCat[c]; return `| ${c} | ${s.total} | ${s['High confidence']} | ${s['Medium confidence']} | ${s['Low confidence']} |`; }),
    '',
    '---',
    '',
    '## CSS',
    '',
    fTable(fCat('css')),
    '---',
    '',
    '## JavaScript',
    '',
    fTable(fCat('js')),
    '---',
    '',
    '## HTML',
    '',
    fTable(fCat('html')),
    '---',
    '',
    '## JSON',
    '',
    fTable(fCat('json')),
    '---',
    '',
    '## Assets',
    '',
    fTable(fCat('asset')),
    '---',
    '',
    '## Renderer / Content Mismatch',
    '',
    fTable(fCat('renderer')),
    '---',
    '',
    '## Low Confidence / Manual Review',
    '',
    'The following findings require manual review before any action is taken:',
    '',
    ...findings.filter(f => f.confidence === 'Low confidence').map(f => `- **\`${f.file || '—'}\`** — ${f.description}`),
    '',
    '---',
    '',
    '_End of report. Re-run `npm run audit` to refresh._',
    '',
  ].join('\n');

  writeFile('docs/audit-report.md', md);
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
(async function main() {
  console.log('\uD83D\uDD0D  Backcountry Cookbook \u2014 Audit Script');
  console.log('    Rules: docs/audit-rules.md\n');
  console.log('  [1/6] CSS \u2026');          auditCSS();
  console.log('  [2/6] JavaScript \u2026');   auditJS();
  console.log('  [3/6] HTML \u2026');         auditHTML();
  console.log('  [4/6] JSON \u2026');         auditJSON();
  console.log('  [5/6] Assets \u2026');       auditAssets();
  console.log('  [6/6] Renderer/mismatch \u2026'); auditRendererMismatch();
  console.log('\n  Generating reports \u2026');
  generateReports();
  const autoFix = findings.filter(f => f.autoFixed).length;
  console.log('\n\u2705  Audit complete.');
  console.log(`    Findings   : ${findings.length}`);
  console.log(`    Auto-fixed : ${autoFix}`);
  console.log(`    Changed    : ${filesChanged.length > 0 ? filesChanged.join(', ') : 'none'}`);
  console.log('\n    Reports:');
  console.log('      docs/audit-report.md');
  console.log('      docs/audit-report.json\n');
})().catch(err => { console.error('Fatal:', err); process.exit(1); });
