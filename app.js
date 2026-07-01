window.__DOC = {
  files: {}
};
window.__BLOCK_INDEX = {};
// -----------------------------
// LOADERS
// -----------------------------
async function loadManifest() {
  try {
    const res = await fetch('data/index.json');
    if (!res.ok) throw new Error('Manifest load failed');
    return await res.json();
  } catch (e) {
    console.error(e);
    return [];
  }
}
async function loadJSON(path) {
  window.__CURRENT_FILE__ = path;
  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`Failed: ${path}`);
    const data = await res.json();
    // register into document graph
    window.__DOC.files[path] = data;
    indexBlocks(data, path);
    return data;
  } catch (e) {
    console.error(e);
    return null;
  }
}
// -----------------------------
// SAFE HELPERS
// -----------------------------
function indexBlocks(json, filePath) {
  function walk(node, path = []) {
    if (!node || typeof node !== "object") return;
    // If it's a block
    if (node.id) {
      window.__BLOCK_INDEX[node.id] = {
        ref: node,
        file: filePath,
        path
      };
      // Attach path directly to block for getBlockPath() to use
      node.__path = path;
    }
    if (Array.isArray(node)) {
      node.forEach((item, i) => walk(item, [...path, i]));
    } else {
      for (const key in node) {
        walk(node[key], [...path, key]);
      }
    }
  }
  walk(json);
}
function safeString(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return '';
  return String(v);
}
function applyCalloutWearVariation() {
  document.querySelectorAll('.callout-tip-wrapper, .callout-warning-wrapper').forEach((wrapper, index) => {
    const inner = wrapper.querySelector('.callout-tip, .callout-warning');
    if (!inner) return;

    const variant = inner.classList.contains('callout-warning') ? 'warning' : 'tip';
    const seedText = [
      variant,
      inner.textContent?.trim(),
      index
    ].filter(Boolean).join('|');
    const rng = _hwSeededRng(_hwHashString(seedText) >>> 0);
    const baseShadowX = variant === 'warning' ? 4 : 3;
    const baseShadowY = variant === 'warning' ? 4 : 3;
    const baseShadowBlur = variant === 'warning' ? 6 : 5;
    const baseShadowOpacity = variant === 'warning' ? 0.65 : 0.55;
    const shadowX = (baseShadowX + (rng() - 0.5) * 1.2).toFixed(2);
    const shadowY = (baseShadowY + (rng() - 0.5) * 1.4).toFixed(2);
    const shadowBlur = (baseShadowBlur + (rng() - 0.5) * 1.6).toFixed(2);
    const shadowOpacity = (baseShadowOpacity + (rng() - 0.5) * 0.08).toFixed(3);
    const wearOpacity = (0.025 + rng() * 0.35).toFixed(9);
    const wearX = Math.round(28 + rng() * 48);
    const wearY = Math.round(22 + rng() * 56);
    const wearAngle = Math.round(85 + rng() * 70);
    wrapper.style.setProperty('--callout-shadow-x', `${shadowX}px`);
    wrapper.style.setProperty('--callout-shadow-y', `${shadowY}px`);
    wrapper.style.setProperty('--callout-shadow-blur', `${shadowBlur}px`);
    wrapper.style.setProperty('--callout-shadow-opacity', shadowOpacity);
    wrapper.style.setProperty('--callout-wear-opacity', wearOpacity);
    wrapper.style.setProperty('--callout-wear-x', `${wearX}%`);
    wrapper.style.setProperty('--callout-wear-y', `${wearY}%`);
    wrapper.style.setProperty('--callout-wear-angle', `${wearAngle}deg`);
  });
}
function applyTopoEdgeVariation(pageEl, index = 0) {
  if (!pageEl) return;
  const seedText = [
    pageEl.id,
    pageEl.dataset.pageId,
    pageEl.querySelector('.page-title, .hero .title, .field-guide-title')?.textContent?.trim(),
    index
  ].filter(Boolean).join('|');
  const rng = _hwSeededRng(_hwHashString(seedText || `topo-page-${index}`));
  const bgX = Math.round(rng() * 100);
  const bgY = Math.round(rng() * 100);
  const size = Math.round(1650 + rng() * 450);
  const opacity = (0.5 + rng() * 0.025).toFixed(3);
  pageEl.classList.add('has-topo-edge');
  pageEl.style.setProperty('--topo-bg-x', `${bgX}%`);
  pageEl.style.setProperty('--topo-bg-y', `${bgY}%`);
  pageEl.style.setProperty('--topo-bg-size', `${size}px auto`);
  pageEl.style.setProperty('--topo-opacity', opacity);
}
function applyTopoEdges(root = document) {
  root.querySelectorAll('.page').forEach((pageEl, index) => {
    if (
      pageEl.classList.contains('cover-template') ||
      pageEl.classList.contains('chapter-divider-page') ||
      pageEl.classList.contains('toc-page')
    ) {
      return;
    }
    applyTopoEdgeVariation(pageEl, index);
  });
}
function normalizeArray(val) {
  if (!val) return [];
  if (typeof val === 'string') return [val];
  if (Array.isArray(val)) return val;
  return [];
}
/* AUDIT: suspected unused function — trivial alias: return safeString(val) with no added sanitization behavior [Medium confidence] — manual review required */
function sanitizeText(val) {
  return safeString(val);
}
function applyDividerVariation(el, seedText) {
  if (!el) return;
  const seed = _hwHashString(seedText || el.textContent || 'divider');
  const rng = _hwSeededRng(seed);
  const masterWidth = 3622;
  const visibleWidth = 450;
  const maxOffset = masterWidth - visibleWidth;
  const cropX = -Math.round(rng() * maxOffset);
  el.style.setProperty('--divider-bg-x', `${cropX}px`);
  el.style.setProperty('--divider-bg-y', 'center');
}
function clampNumber(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function getTextMeasureNode(el) {
  return el.querySelector('.variation-title-text, .heading-divider-text') || el;
}
function measureRenderedTextWidth(el) {
  const node = getTextMeasureNode(el);
  const range = document.createRange();
  range.selectNodeContents(node);
  const rect = range.getBoundingClientRect();
  range.detach?.();
  return rect.width || 0;
}
function getDividerAvailableWidth(el) {
  const parent = el.parentElement;
  const parentRect = parent?.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const style = parent ? getComputedStyle(parent) : null;
  const paddingLeft = style ? parseFloat(style.paddingLeft) || 0 : 0;
  const paddingRight = style ? parseFloat(style.paddingRight) || 0 : 0;
  const parentInnerWidth = parentRect
    ? parentRect.width - paddingLeft - paddingRight
    : elRect.width;
  return Math.max(0, parentInnerWidth);
}
function applyHeadingDivider(el, index = 0) {
  if (!el) return;
  const isVariationTitle = el.classList.contains('variation-section-title');
  const masterWidth = 3622;
  const fallbackWidth = isVariationTitle ? 450 : 180;
  const minWidth = isVariationTitle ? 450 : 90;
  const maxWidth = isVariationTitle ? 450 : getDividerAvailableWidth(el);
  const overhang = isVariationTitle ? 0 : 48;
  const textWidth = measureRenderedTextWidth(el);
  const dividerWidth = isVariationTitle
    ? 450
    : Math.round(clampNumber(textWidth + overhang, minWidth, maxWidth));
  const seedText = [
    el.textContent?.trim(),
    el.closest('[data-recipe-slug]')?.dataset.recipeSlug,
    index
  ].filter(Boolean).join('|');
  const seed = _hwHashString(seedText || `divider-${index}`);
  const rng = _hwSeededRng(seed);
  const maxCrop = Math.max(0, masterWidth - dividerWidth);
  const cropX = -Math.round(rng() * maxCrop);
  el.style.setProperty('--divider-width', `${dividerWidth || fallbackWidth}px`);
  el.style.setProperty('--heading-text-width', `${Math.round(textWidth)}px`);
  el.style.setProperty('--heading-veil-width', `${Math.round(dividerWidth)}px`);
  el.style.setProperty('--divider-bg-x', `${cropX}px`);
  el.style.setProperty('--divider-bg-y', 'center');
}
function appendInlineFormattedText(parent, value) {
  const text = safeString(value);
  const pattern = /(\*\*\*.+?\*\*\*|\*\*.+?\*\*|\*.+?\*)/g;
  let lastIndex = 0;
  text.replace(pattern, (match, _unused, index) => {
    if (index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, index)));
    }
    let node;
    if (match.startsWith('***') && match.endsWith('***')) {
      const strong = document.createElement('strong');
      const em = document.createElement('em');
      em.textContent = match.slice(3, -3);
      strong.appendChild(em);
      node = strong;
    } else if (match.startsWith('**') && match.endsWith('**')) {
      node = document.createElement('strong');
      node.textContent = match.slice(2, -2);
    } else {
      node = document.createElement('em');
      node.textContent = match.slice(1, -1);
    }
    parent.appendChild(node);
    lastIndex = index + match.length;
    return match;
  });
  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
  return parent;
}
function setInlineFormattedText(parent, value) {
  parent.textContent = '';
  return appendInlineFormattedText(parent, value);
}
function applyBlockLayout(el, block) {
if (!el || !block) return el;
if (block.marginTop) el.style.marginTop = safeString(block.marginTop);
if (block.marginBottom) el.style.marginBottom = safeString(block.marginBottom);
if (block.marginLeft) {
el.style.marginLeft = safeString(block.marginLeft);
el.dataset.marginLeftOverride = 'true';
}
if (block.marginRight) {
el.style.marginRight = safeString(block.marginRight);
el.dataset.marginRightOverride = 'true';
}
if (block.width) el.style.width = safeString(block.width);
if (block.maxWidth) el.style.maxWidth = safeString(block.maxWidth);
if (block.minHeight) el.style.minHeight = safeString(block.minHeight);
if (_positionParseNumber(block.rotation) !== null) {
el.dataset.rotation = safeString(block.rotation);
}
if (block.align === 'center') {
el.style.marginLeft = 'auto';
el.style.marginRight = 'auto';
}
return el;
}
// -----------------------------
// STABLE ID / SLUG UTILITIES
// -----------------------------
// Generate a URL-safe slug from any string.
function generateSlug(str) {
  return String(str)
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
// Derive a base slug from a manifest entry's file path, or fall back to title.
function entryFileSlug(entry) {
  if (entry.file) {
    return entry.file.replace(/\\/g, '/').split('/').pop().replace(/\.json$/i, '');
  }
  return generateSlug(entry.title || '');
}
// Build a namespaced page ID for a manifest entry (before deduplication).
function buildEntryPageId(entry) {
  switch (entry.type) {
    case 'recipe':          return `recipe--${entryFileSlug(entry)}`;
    case 'content':         return `content--${entryFileSlug(entry)}`;
    case 'cover':
    case 'chapter-cover':   return `cover--${entryFileSlug(entry)}`;
    case 'chapter-divider': return `chapter--${generateSlug(entry.title || '')}`;
    case 'toc':             return 'toc';
    case 'reference':       return 'reference';
    case 'index':           return `index--${entryFileSlug(entry)}`;
    case 'continuation':    return `recipe--${entryFileSlug(entry)}--field-guide`;
    default:                return `page--${entryFileSlug(entry)}`;
  }
}
// Assign stable DOM ids to an array of .page elements.
// First page gets baseId; subsequent pages get baseId--p2, --p3, …
function assignPageIds(pages, baseId) {
  if (!baseId) return;
  pages.forEach((page, i) => {
    page.id = i === 0 ? baseId : `${baseId}--p${i + 1}`;
  });
}
function hasContinuationContent(continuation) {
  if (!continuation) return false;
  // New block-based structure
  if (Array.isArray(continuation.blocks) && continuation.blocks.length > 0) return true;
  // Legacy: backward compat with old categorized structure
  const { tips, tricks, troubleshooting, substitutions, notes } = continuation;
  return (
    normalizeArray(tips).length > 0 ||
    normalizeArray(tricks).length > 0 ||
    normalizeArray(troubleshooting).length > 0 ||
    (Array.isArray(substitutions) && substitutions.length > 0) ||
    normalizeArray(notes).length > 0
  );
}
// -----------------------------
// RENDERERS
// -----------------------------
/* AUDIT: unused parameter — template is accepted but never read inside renderCover(); cover elements always created fresh via createElement [Medium confidence] — manual review required */
function renderCover(data, template) {
  const el = document.createElement('section');
  el.className = 'page cover-template';
  if (data?.image?.src) {
    const img = document.createElement('img');
    img.src = data.image.src;
    img.alt = data.image.alt || '';
    // width: 816px, height: auto — image scales proportionally to fill width.
    // The section clips the bottom via overflow:hidden, avoiding object-fit
    // which can behave unexpectedly in Chrome's print-to-PDF engine.
    img.style.cssText = 'display:block;width:816px;height:auto;';
    el.appendChild(img);
  }
  return el;
}
function renderRecipe(data, template) {
  const el = template.cloneNode(true);
  el.removeAttribute('style');
  const heroImg = el.querySelector('.hero img');
  const heroTagsContainer = el.querySelector('.hero .tags-container');
  const heroTitle = el.querySelector('.hero .title');
  if (data?.hero) {
    if (heroImg && data.hero.image?.src) heroImg.src = data.hero.image.src;
    if (heroImg && data.hero.image?.alt) heroImg.alt = data.hero.image.alt;
    if (heroTagsContainer) {
      heroTagsContainer.innerHTML = '';
      const tagsRaw = data.hero.tags !== undefined ? data.hero.tags : data.hero.tag;
      const tags = normalizeArray(tagsRaw).map(t => safeString(t)).filter(t => t.length > 0);
      tags.forEach(tag => {
        const span = document.createElement('span');
        span.className = 'ip-tag';
        span.textContent = tag;
        heroTagsContainer.appendChild(span);
      });
    }
    if (heroTitle) heroTitle.textContent = safeString(data.hero.title);
  }
  if (data?.meta) {
    const spans = el.querySelectorAll('.meta span');
    if (spans[0]) {
      spans[0].innerHTML = `<strong>${safeString(data.meta.calories)} cal</strong>`;
      spans[0].setAttribute('aria-label', `Calories: ${safeString(data.meta.calories)} cal`);
    }
    if (spans[1]) {
      spans[1].innerHTML = `<strong>${safeString(data.meta.packedWeight)}</strong>`;
      spans[1].setAttribute('aria-label', `Packed weight: ${safeString(data.meta.packedWeight)}`);
    }
    if (spans[2]) {
      spans[2].innerHTML = `<strong>${safeString(data.meta.cookingTime)}</strong>`;
      spans[2].setAttribute('aria-label', `Cooking time: ${safeString(data.meta.cookingTime)}`);
    }
  }
  const left = el.querySelector('.content .left');
  if (left && data?.content?.left) {
    const p = left.querySelector('p');
    if (p && Array.isArray(data.content.left.cookingImplements)) {
      p.textContent = data.content.left.cookingImplements.join(', ');
    }
    const ul = left.querySelector('ul');
    if (ul && Array.isArray(data.content.left.ingredients)) {
      ul.innerHTML = '';
      data.content.left.ingredients.forEach(i => {
        const li = document.createElement('li');
        li.textContent = `${i.quantity || ''} ${i.unit || ''} ${i.item || ''}`.trim();
        ul.appendChild(li);
      });
    }
  }
  const right = el.querySelector('.content .right');
  if (right && data?.content?.right) {
    const ol = right.querySelector('ol');
    if (ol && Array.isArray(data.content.right.steps)) {
      ol.innerHTML = '';
      data.content.right.steps.forEach(s => {
        const li = document.createElement('li');
        setInlineFormattedText(li, s);
        ol.appendChild(li);
      });
    }
    const note = right.querySelector('.note');
    if (note) setInlineFormattedText(note, data.content.right.note);
  }
  const quote = el.querySelector('.quote');
  if (quote) setInlineFormattedText(quote, data?.quote);
  const variation = data?.variation;
  if (variation && (variation.content || variation.changes)) {
    const variationSection = document.createElement('div');
    variationSection.className = 'variation-section';
    const tapeEl = document.createElement('img');
    tapeEl.className = 'variation-tape';
    tapeEl.src = '/assets/images/tape.png';
    tapeEl.setAttribute('alt', '');
    tapeEl.setAttribute('aria-hidden', 'true');
    variationSection.appendChild(tapeEl);
    const varTitleWrapper = document.createElement('div');
    varTitleWrapper.className = 'variation-title-wrap';
    const varTitle = document.createElement('h3');
    varTitle.className = 'variation-section-title';
    const varTitleText = document.createElement('span');
    varTitleText.className = 'variation-title-text';
setInlineFormattedText(varTitleText, variation.title || 'Variation');
varTitle.appendChild(varTitleText);
applyHeadingDivider(varTitle, 0);
varTitleWrapper.appendChild(varTitle);
    variationSection.appendChild(varTitleWrapper);
    // Inner safe writing area: all body content goes inside this wrapper
    const bodyWrapper = document.createElement('div');
    bodyWrapper.className = 'variation-card-body';
    if (variation.content) {
      const varBody = document.createElement('p');
      varBody.className = 'variation-section-body';
      setInlineFormattedText(varBody, variation.content);
      bodyWrapper.appendChild(varBody);
    } else if (variation.changes) {
      const changes = variation.changes;
      if (Array.isArray(changes.ingredients) && changes.ingredients.length > 0) {
        const ul = document.createElement('ul');
        changes.ingredients.forEach(change => {
          const li = document.createElement('li');
          const action = safeString(change.action);
          if (action === 'add') {
            const parts = [safeString(change.quantity || ''), safeString(change.unit || ''), sanitizeText(change.item || '')].filter(Boolean);
            setInlineFormattedText(li, `Add: ${parts.join(' ')}`);
          } else if (action === 'remove') {
            setInlineFormattedText(li, `Remove: ${sanitizeText(change.item || '')}`);
          } else {
            // substitute: item field contains "old -> new"
            setInlineFormattedText(li, sanitizeText(change.item || '').replace(' -> ', ' → '));
          }
          ul.appendChild(li);
        });
        bodyWrapper.appendChild(ul);
      }
      if (Array.isArray(changes.steps) && changes.steps.length > 0) {
        changes.steps.forEach(step => {
          const p = document.createElement('p');
          p.className = 'variation-section-body';
          setInlineFormattedText(p, step);
          bodyWrapper.appendChild(p);
        });
      }
    }
    if (variation.note) {
      const noteEl = document.createElement('p');
      noteEl.className = 'variation-section-body';
      setInlineFormattedText(noteEl, variation.note);
      bodyWrapper.appendChild(noteEl);
    }
    variationSection.appendChild(bodyWrapper);
    applyBlockLayout(variationSection, variation);
    el.appendChild(variationSection);
  }
  if (hasContinuationContent(data?.continuation)) {
    const fieldGuideLink = document.createElement('div');
    fieldGuideLink.className = 'field-guide-link';
    fieldGuideLink.textContent = '';
    el.appendChild(fieldGuideLink);
  }
  return el;
}
function renderContinuationSubsection(id, icon, title, items, cssClass) {
  const section = document.createElement('section');
  section.className = `continuation-section ${cssClass}`;
  section.id = id;
  if (title) {
    const heading = document.createElement('h2');
    heading.className = 'continuation-section-heading';
    heading.textContent = safeString(title);
    section.appendChild(heading);
  }
  // Items can be plain strings or block objects — render in order,
  // grouping consecutive strings into a single <ul>.
  let currentUl = null;
  items.forEach(item => {
    if (typeof item === 'string') {
      if (!currentUl) {
        currentUl = document.createElement('ul');
        section.appendChild(currentUl);
      }
      const li = document.createElement('li');
      li.textContent = sanitizeText(item);
      currentUl.appendChild(li);
    } else if (typeof item === 'object' && item !== null && item.type) {
      currentUl = null;
      const blockEl = renderBlock(item);
      if (blockEl) section.appendChild(blockEl);
    }
  });
  return section;
}
function renderContinuationPage(data, recipeName) {
  if (!hasContinuationContent(data?.continuation)) return null;
  const c = data.continuation;
  const page = document.createElement('section');
  page.className = 'page page-continuation field-guide-page';
  const inner = document.createElement('div');
  inner.className = 'field-guide-inner';
  const header = document.createElement('header');
  header.className = 'field-guide-header';
  const h1 = document.createElement('h1');
  h1.className = 'field-guide-title';
  h1.textContent = `${sanitizeText(recipeName)} — Field Guide`;
  header.appendChild(h1);
  inner.appendChild(header);
  if (Array.isArray(c.blocks) && c.blocks.length > 0) {
    // New block-based structure: render blocks directly
    c.blocks.forEach(block => {
      const el = renderBlock(block);
      if (el) inner.appendChild(el);
    });
  } else {
    // Legacy fallback: render old categorized structure
    const tips = normalizeArray(c.tips);
    if (tips.length > 0) {
      inner.appendChild(renderContinuationSubsection('fg-tips', '', 'Tips', tips, 'recipe-tips'));
    }
    const tricks = normalizeArray(c.tricks);
    if (tricks.length > 0) {
      inner.appendChild(renderContinuationSubsection('fg-tricks', '', 'Tricks', tricks, 'recipe-tricks'));
    }
    const troubleshooting = normalizeArray(c.troubleshooting);
    if (troubleshooting.length > 0) {
      const section = renderContinuationSubsection(
        'fg-troubleshooting',
        '',
        'Troubleshooting',
        troubleshooting,
        'recipe-troubleshooting'
      );
      const ul = section.querySelector('ul');
      if (ul) {
        Array.from(ul.querySelectorAll('li')).forEach(li => {
          li.className = 'quick-fix';
        });
      }
      inner.appendChild(section);
    }
    if (Array.isArray(c.substitutions) && c.substitutions.length > 0) {
      const subsSection = document.createElement('section');
      subsSection.className = 'continuation-section recipe-substitutions';
      subsSection.id = 'fg-substitutions';
      const ul = document.createElement('ul');
      c.substitutions.forEach(sub => {
        const li = document.createElement('li');
        const ingredient = sanitizeText(sub?.ingredient || '');
        const alts = normalizeArray(sub?.alternatives).map(a => sanitizeText(a)).join(', ');
        li.textContent = `${ingredient} → ${alts}`;
        ul.appendChild(li);
      });
      subsSection.appendChild(ul);
      inner.appendChild(subsSection);
    }
    const notes = normalizeArray(c.notes);
    if (notes.length > 0) {
      inner.appendChild(renderContinuationSubsection('fg-notes', '', 'Field Notes', notes, 'recipe-notes'));
    }
  }
  page.appendChild(inner);
  return page;
}
// ========================================
// BLOCK RENDERERS
// ========================================
function renderBlock(block) {
if (!block || !block.type) return null;
let el = null;
switch (block.type) {
case 'intro':
el = renderIntro(block);
break;
case 'paragraph':
el = renderParagraph(block);
break;
case 'section':
el = renderSection(block);
break;
case 'callout':
el = renderCallout(block);
break;
case 'quote':
el = renderQuote(block);
break;
case 'list':
el = renderList(block);
break;
case 'checklist':
el = renderChecklist(block);
break;
case 'table':
el = renderTable(block);
break;
case 'grid':
el = renderGrid(block);
break;
case 'image':
el = renderImage(block);
break;
case 'subsection':
el = renderSubsection(block);
break;
case 'spacer':
el = renderSpacer(block);
break;
default:
console.warn(`Unknown block type: ${block.type}`);
return null;
}
if (el && block.id) {
  el.setAttribute("data-block-id", block.id);
}
return applyBlockLayout(el, block);
}
function renderIntro(block) {
  const el = document.createElement('p');
  el.className = 'block block-intro';
setInlineFormattedText(el, block.text);  return el;
}
function renderParagraph(block) {
  const el = document.createElement('p');
  el.className = 'block block-paragraph';
    if (block.id) {
    el.id = block.id;
  }
  setInlineFormattedText(el, block.text);
  return el;
}
function renderSection(block) {
  const container = document.createElement('section');
  container.className = 'block block-section';
  if (block.id) container.id = safeString(block.id);
  if (block.heading) {
    const heading = document.createElement('h2');
    heading.className = 'section-heading';
    const headingText = document.createElement('span');
headingText.className = 'heading-divider-text';
setInlineFormattedText(headingText, block.heading);
heading.appendChild(headingText);
    container.appendChild(heading);
  }
  if (block.content) {
    const content = document.createElement('p');
    content.className = 'section-content';
    setInlineFormattedText(content, block.content);
    container.appendChild(content);
  }
  return container;
}
function renderCallout(block) {
  const container = document.createElement('div');
  const variant = block.variant || 'note';
  // SVG-framed variants get no 'block block-callout' prefix — the outer
  // wrapper element carries those classes instead.
  container.className = (variant === 'warning' || variant === 'tip')
    ? `callout-${variant}`
    : `block block-callout callout-${variant}`;
  // The callout type label is rendered visually via CSS ::before, which may not
  // survive into PDF tag trees. This sr-only span ensures AT and PDFs see it.
const CALLOUT_LABELS = {
  note: 'Note',
  tip: 'Trail Tip',
  warning: 'Caution',
  copyright: 'Copyright'
};
  const labelText = CALLOUT_LABELS[variant] || 'Note';
  const labelEl = document.createElement('span');
  labelEl.className = 'sr-only';
  labelEl.textContent = labelText + ': ';
  container.appendChild(labelEl);
  if (variant === 'warning') {
    // Warning variant: wrap right-side content in .callout-body so the
    // .callout-label heading and .callout-text stack vertically as a single
    // flex child.  .callout-frame overlays the SVG placard border on top.
    const body = document.createElement('div');
    body.className = 'callout-body';

    const headingEl = document.createElement('div');
    headingEl.className = 'callout-label';
    headingEl.setAttribute('aria-hidden', 'true'); // sr-only span already covers a11y
    headingEl.textContent = 'CAUTION';
    body.appendChild(headingEl);

    const inner = document.createElement('p');
    inner.className = 'callout-text';
    setInlineFormattedText(inner, block.text);
    body.appendChild(inner);

    container.appendChild(body);

    const frameEl = document.createElement('div');
    frameEl.className = 'callout-frame';
    frameEl.setAttribute('aria-hidden', 'true');
    container.appendChild(frameEl);

    const wrapper = document.createElement('div');
    wrapper.className = 'block block-callout callout-warning-wrapper';
    wrapper.appendChild(container);
    return wrapper;
  } else if (variant === 'tip') {
    // Trail Tip: SVG-framed placard using callout-trail-tip.svg.
    // Mirrors warning structure: wrapper carries drop-shadow/rotation,
    // inner flex row with a left spacer for the icon and .callout-body for text.
    const body = document.createElement('div');
    body.className = 'callout-body';

    const headingEl = document.createElement('div');
    headingEl.className = 'callout-label';
    headingEl.setAttribute('aria-hidden', 'true'); // sr-only span already covers a11y
    headingEl.textContent = 'Trail Tip';
    body.appendChild(headingEl);

    const inner = document.createElement('p');
    inner.className = 'callout-text';
    setInlineFormattedText(inner, block.text);
    body.appendChild(inner);

    container.appendChild(body);

    const wrapper = document.createElement('div');
    wrapper.className = 'block block-callout callout-tip-wrapper';
    wrapper.appendChild(container);
    return wrapper;
  } else {
    if (block.title) {
      const title = document.createElement('div');
      title.className = 'callout-title';
      setInlineFormattedText(title, block.title);
      container.appendChild(title);
    }
    const inner = document.createElement('p');
    inner.className = 'callout-text';
    setInlineFormattedText(inner, block.text);
    container.appendChild(inner);
  }
  return container;
}
function renderQuote(block) {
  const el = document.createElement('blockquote');
  el.className = 'block block-quote';
  setInlineFormattedText(el, block.text);
  return el;
}
function renderList(block) {
  const variant = block.variant || 'spaced';
  const container = document.createElement('div');
  container.className = 'block block-list-container';
  if (block.heading) {
    const heading = document.createElement('h4');
    heading.className = 'block-list-heading';
    setInlineFormattedText(heading, block.heading);
    container.appendChild(heading);
  }
  const ul = document.createElement('ul');
  ul.className = `block-list block-list--${variant}`;
  if (Array.isArray(block.items)) {
    block.items.forEach(item => {
      const li = document.createElement('li');
      setInlineFormattedText(li, item);
      ul.appendChild(li);
    });
  }
  container.appendChild(ul);
  return container;
}
function renderSubsection(block) {
  const container = document.createElement('div');
  container.className = 'block block-subsection';
  if (block.id) container.id = safeString(block.id);
  if (block.title) {
    const heading = document.createElement('h3');
    heading.className = 'block-subsection-title';
    setInlineFormattedText(heading, block.title);
    container.appendChild(heading);
  }
  if (Array.isArray(block.content)) {
    block.content.forEach(childBlock => {
      const childEl = renderBlock(childBlock);
      if (childEl) container.appendChild(childEl);
    });
  }
  return container;
}
function renderChecklist(block) {
  const ul = document.createElement('ul');
  ul.className = 'block block-checklist';
  if (Array.isArray(block.items)) {
    block.items.forEach(item => {
      const li = document.createElement('li');
      li.className = 'checklist-item';
      const checkbox = document.createElement('span');
      checkbox.className = 'checkbox';
      checkbox.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      setInlineFormattedText(text, item);
      li.appendChild(checkbox);
      li.appendChild(text);
      ul.appendChild(li);
    });
  }
  return ul;
}
function renderTable(block, rowsOverride = null) {
  const container = document.createElement('div');
  container.className = 'block block-table-wrapper';
  const table = document.createElement('table');
  table.className = 'block-table';
  if (Array.isArray(block.headers) && block.headers.length > 0) {
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    block.headers.forEach(header => {
      const th = document.createElement('th');
      th.setAttribute('scope', 'col');
      setInlineFormattedText(th, header);
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);
  }
  const rows = Array.isArray(rowsOverride) ? rowsOverride : block.rows;
  if (Array.isArray(rows) && rows.length > 0) {
    const tbody = document.createElement('tbody');
    rows.forEach(rowData => {
      const tr = document.createElement('tr');
      if (Array.isArray(rowData)) {
        rowData.forEach(cell => {
          const td = document.createElement('td');
          setInlineFormattedText(td, cell);
          tr.appendChild(td);
        });
      }
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
  }
  container.appendChild(table);
  return container;
}
function renderGrid(block) {
  const container = document.createElement('div');
  container.className = 'block block-grid';
  if (block.id) {
    container.id = block.id;
  }
  const columns = block.columns || 2;
  container.style.setProperty('--grid-columns', columns);
  if (Array.isArray(block.items)) {
    block.items.forEach(item => {
      const column = document.createElement('div');
      column.className = 'grid-column';
      const blockEl = renderBlock(item);
      if (blockEl) {
        column.appendChild(blockEl);
        container.appendChild(column);
      }
    });
  }
  return container;
}
function renderImage(block) {
  const container = document.createElement('figure');
  container.className = 'block block-image';
  const img = document.createElement('img');
  img.src = safeString(block.src);
  img.alt = safeString(block.alt);
  if (block.width) img.style.width = safeString(block.width);
  if (block.height) img.style.height = safeString(block.height);
  container.appendChild(img);
  if (block.caption) {
    const caption = document.createElement('figcaption');
    caption.className = 'image-caption';
    setInlineFormattedText(caption, block.caption);
    container.appendChild(caption);
  }
  return container;
}
function renderSpacer(block) {
const el = document.createElement('div');
el.className = 'block block-spacer';
el.setAttribute('aria-hidden', 'true');
el.style.height = safeString(block.height || '16px');
if (block.width) el.style.width = safeString(block.width);
return el;
}
function renderChapterDividerSidebarLayout(data, items) {
  const page = document.createElement('section');
  page.className = 'page chapter-divider-page chapter-divider--sidebar-layout';
  // Sidebar (left dark column)
  const sidebar = document.createElement('div');
  sidebar.className = 'cds-sidebar';
  // Optional "Chapter X" label near the top of the sidebar
  const chapterLabel = safeString(data.chapterLabel);
  if (chapterLabel) {
    const labelEl = document.createElement('span');
    labelEl.className = 'cds-chapter-label';
    labelEl.textContent = chapterLabel;
    sidebar.appendChild(labelEl);
  }
  // Decorative separator (top)
  const sep1 = document.createElement('div');
  sep1.className = 'cds-separator';
  sep1.setAttribute('aria-hidden', 'true');
  sidebar.appendChild(sep1);
  // Title wrap with rotated chapter title
  const titleWrap = document.createElement('div');
  titleWrap.className = 'cds-title-wrap';
  const titleEl = document.createElement('h1');
  titleEl.className = 'cds-title';
  titleEl.textContent = safeString(data.chapter);
  titleWrap.appendChild(titleEl);
  sidebar.appendChild(titleWrap);
  // Decorative separator (bottom)
  const sep2 = document.createElement('div');
  sep2.className = 'cds-separator';
  sep2.setAttribute('aria-hidden', 'true');
  sidebar.appendChild(sep2);
  page.appendChild(sidebar);
  // Main content area (right parchment panel)
  const main = document.createElement('div');
  main.className = 'cds-main';
  // Hero sketch in image zone
  const imageZone = document.createElement('div');
  imageZone.className = 'cds-image-zone';
  const imageSrc = safeString(data.image);
  if (imageSrc) {
    const imageWrap = document.createElement('div');
    imageWrap.className = 'cds-image-wrap';
    const img = document.createElement('img');
    img.className = 'cds-image';
    img.src = imageSrc;
    img.alt = safeString(data.chapter);
    imageWrap.appendChild(img);
    imageZone.appendChild(imageWrap);
  }
  // Subtle horizontal divider below sketch
  const dividerRule = document.createElement('hr');
  dividerRule.className = 'cds-image-divider';
  imageZone.appendChild(dividerRule);
  main.appendChild(imageZone);
  // Notecard — reuses existing cd-contents-card visual component
  if (items.length > 0) {
    const card = document.createElement('div');
    card.className = 'cd-contents-card cds-notecard';
    const ul = document.createElement('ul');
    ul.className = 'cd-contents-list';
    items.forEach(item => {
      const li = document.createElement('li');
      li.textContent = safeString(item);
      ul.appendChild(li);
    });
    card.appendChild(ul);
    // Folded corner decoration — uses .sd-notecard-corner class whose CSS is commented out with the section-divider block
    const corner = document.createElement('div');
    corner.className = 'sd-notecard-corner';
    corner.setAttribute('aria-hidden', 'true');
    card.appendChild(corner);
    main.appendChild(card);
  }
  // Optional handwritten-style quote below the notecard
  const quoteText = safeString(data.quote);
  if (quoteText) {
    const quoteEl = document.createElement('p');
    quoteEl.className = 'cds-quote';
    quoteEl.textContent = quoteText;
    main.appendChild(quoteEl);
  }
  page.appendChild(main);
  return page;
}
function renderChapterDivider(data, derivedItems) {
  // Normalise the items list once — both branches need it
  const items = (derivedItems && derivedItems.length > 0)
    ? derivedItems
    : normalizeArray(data.items).map(i => safeString(i)).filter(Boolean);
  // Delegate to the sidebar variant when requested
  if (data.layout === 'sidebar') {
    return renderChapterDividerSidebarLayout(data, items);
  }
  const page = document.createElement('section');
  page.className = 'page chapter-divider-page';
  if (data.design) {
    page.classList.add('cd-style-' + safeString(data.design));
  }
  // Large chapter title
  const titleEl = document.createElement('h1');
  titleEl.className = 'cd-title';
  titleEl.textContent = safeString(data.chapter);
  page.appendChild(titleEl);
  // Foreground/hero image
  const imageSrc = safeString(data.image);
  if (imageSrc) {
    const img = document.createElement('img');
    img.className = 'cd-image';
    img.src = imageSrc;
    img.alt = safeString(data.chapter);
    page.appendChild(img);
  }
  // "In this chapter:" contents panel (items already normalised above)
  if (items.length > 0) {
    const card = document.createElement('div');
    card.className = 'cd-contents-card';
    const label = document.createElement('p');
    label.className = 'cd-contents-label';
    label.textContent = '';
    card.appendChild(label);
    const ul = document.createElement('ul');
    ul.className = 'cd-contents-list';
    items.forEach(item => {
      const li = document.createElement('li');
      li.textContent = safeString(item);
      ul.appendChild(li);
    });
    card.appendChild(ul);
    page.appendChild(card);
  }
  return page;
}
function renderContent(data) {
  // ── Footer-safe content area ─────────────────────────────────────────────
  // The page is 1056px tall.  The .page-number footer uses
  //   position: absolute; bottom: 30px;
  // and is roughly 40px tall, so its top edge sits at ~986px from the page top.
  // We leave a 30px visual buffer above the footer → safe content limit = 956px.
  // wrapper.scrollHeight includes the wrapper's own 40px top + 40px bottom
  // padding, so usable content height = 956 − 80 = 876px.
  const WRAPPER_MAX_HEIGHT = 956; // 1056px page − 70px footer zone − 30px buffer
  // Temporary measurement container.
  // IMPORTANT: do NOT override :root CSS custom properties here.
  // We let the browser compute them at the current viewport so measured block
  // heights match what the user actually sees.  Overriding to a smaller
  // fixed value caused systematic under-measurement (blocks appeared ~16%
  // shorter than their rendered height at wide viewports), which let the
  // engine pack more content per page than physically fit, pushing content
  // into the footer zone.
  const tempContainer = document.createElement('div');
  tempContainer.style.position = 'fixed';
  tempContainer.style.top = '0';
  tempContainer.style.left = '0';
  tempContainer.style.width = '816px';
  tempContainer.style.visibility = 'hidden';
  tempContainer.style.pointerEvents = 'none';
  document.body.appendChild(tempContainer);
  const pages = [];
  let currentPageWrapper = null;
  let pageCount = 0;
  function startNewPage() {
    // Remove old page from temp container before adding new one
    if (currentPageWrapper) {
      tempContainer.innerHTML = '';
    }
    const page = document.createElement('section');
    page.className = 'page';
    page.style.position = 'static';
    page.style.height = 'auto'; // Allow to grow during measurement
    const wrapper = document.createElement('div');
    wrapper.style.padding = '40px';
    // This class allows CSS to scope rules to the first block on a page
    // (e.g. reducing the .block-section .section-heading top margin so it
    // does not waste space at the very top of a new page).
    wrapper.className = 'page-content-wrapper';
    page.appendChild(wrapper);
    tempContainer.appendChild(page);
    pages.push({ page, wrapper });
    currentPageWrapper = wrapper;
    pageCount++;
  }
  // Start first page
  startNewPage();
  if (Array.isArray(data?.blocks)) {
    if (data.title) {
      const h1 = document.createElement('h1');
      h1.className = 'page-title';
      const h1Text = document.createElement('span');
h1Text.className = 'heading-divider-text';
h1Text.textContent = safeString(data.title);
h1.appendChild(h1Text);
      currentPageWrapper.appendChild(h1);
applyHeadingDivider(h1, 0);
    }
    function applyHeadingDividersWithin(root, baseIndex = 0) {
  if (!root) return;

  root
    .querySelectorAll('.section-heading, .page-title, .variation-section-title')
    .forEach((el, index) => {
      applyHeadingDivider(el, baseIndex + index);
    });
}
    function measureTableFragment(block, rows) {
      const fragment = renderTable(block, rows);
      currentPageWrapper.appendChild(fragment);
      applyHeadingDividersWithin(fragment);
      const fragmentHeight = currentPageWrapper.scrollHeight;
      currentPageWrapper.removeChild(fragment);
      return fragmentHeight;
    }
    function appendTableBlockWithPagination(block) {
      const rows = Array.isArray(block.rows) ? block.rows.slice() : [];
      if (rows.length === 0) {
        const tableEl = renderTable(block);
        currentPageWrapper.appendChild(tableEl);
        applyHeadingDividersWithin(tableEl);
        return;
      }

      let remainingRows = rows;
      while (remainingRows.length > 0) {
        let low = 1;
        let high = remainingRows.length;
        let bestFit = 0;

        while (low <= high) {
          const mid = Math.floor((low + high) / 2);
          const fragmentHeight = measureTableFragment(block, remainingRows.slice(0, mid));
          if (fragmentHeight <= WRAPPER_MAX_HEIGHT) {
            bestFit = mid;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }

        if (bestFit === 0) {
          if (currentPageWrapper.children.length > 0) {
            startNewPage();
            continue;
          }

          const tableEl = renderTable(block);
          currentPageWrapper.appendChild(tableEl);
          applyHeadingDividersWithin(tableEl);
          console.warn(
            `[pagination] Oversized table block in "${safeString(data.title)}" ` +
            `exceeds the ${WRAPPER_MAX_HEIGHT}px footer-safe limit even on an empty page. ` +
            `Rows may still clip if individual rows are taller than the page.`
          );
          return;
        }

        const chunkRows = remainingRows.slice(0, bestFit);
        const fragment = renderTable(block, chunkRows);
        currentPageWrapper.appendChild(fragment);
        applyHeadingDividersWithin(fragment);
        remainingRows = remainingRows.slice(bestFit);

        if (remainingRows.length > 0) {
          startNewPage();
        }
      }
    }
    // Add all blocks with pagination
    data.blocks.forEach((block) => {
      if (!block || !block.type) return;
      if (block.type === 'table') {
        appendTableBlockWithPagination(block);
        return;
      }

      const blockEl = renderBlock(block);
      if (!blockEl) return;
      currentPageWrapper.appendChild(blockEl);
      applyHeadingDividersWithin(blockEl);
      const wrapperHeight = currentPageWrapper.scrollHeight;
      if (wrapperHeight > WRAPPER_MAX_HEIGHT) {
        currentPageWrapper.removeChild(blockEl);
        if (currentPageWrapper.children.length > 0) {
          console.info(
            `[pagination] Deferred "${block.type}" block to new page in "${safeString(data.title)}" ` +
            `(page ${pageCount}: ${wrapperHeight}px > ${WRAPPER_MAX_HEIGHT}px limit)`
          );
          startNewPage();
          currentPageWrapper.appendChild(blockEl);
          applyHeadingDividersWithin(blockEl);
          if (currentPageWrapper.scrollHeight > WRAPPER_MAX_HEIGHT) {
            console.warn(
              `[pagination] Oversized block: "${block.type}" in "${safeString(data.title)}" ` +
              `measures ${currentPageWrapper.scrollHeight}px, which exceeds the ` +
              `${WRAPPER_MAX_HEIGHT}px footer-safe limit on its own page. ` +
              `Content may overlap the footer or be clipped.`
            );
          }
        } else {
          currentPageWrapper.appendChild(blockEl);
          applyHeadingDividersWithin(blockEl);
          console.warn(
            `[pagination] Oversized atomic block: "${block.type}" in "${safeString(data.title)}" ` +
            `is the only block on page ${pageCount} but measures ` +
            `${currentPageWrapper.scrollHeight}px > ${WRAPPER_MAX_HEIGHT}px. ` +
            `Content may overlap the footer or be clipped.`
          );
        }
      }
    });
  } else {
    // Fallback for old string-based content
    if (data?.title) {
      const h1 = document.createElement('h1');
      const h1Text = document.createElement('span');
h1Text.className = 'heading-divider-text';
h1Text.textContent = safeString(data.title);
h1.appendChild(h1Text);
      currentPageWrapper.appendChild(h1);
    }
    if (typeof data?.content === 'string') {
      const p = document.createElement('p');
      p.textContent = data.content;
      currentPageWrapper.appendChild(p);
    }
  }
  // Extract pages from pages array and clean up
  document.body.removeChild(tempContainer);
  // Build result with actual page styling
  const result = document.createElement('section');
  // Structural wrapper only; getAllPages unwraps inner .page elements.
  result.className = 'page-group';
  pages.forEach(({ page, wrapper }) => {
    // Reset page to fixed dimensions
    page.style.position = 'relative';
    page.style.height = '1056px';
    result.appendChild(page);
  });
  return result;
}
const BLOCK_POSITION_VARIATION_DEFAULTS = {
  pageInsetPx: 20,
  callout: {
    marginShiftMin: -12,
    marginShiftMax: 12,
    rotationMin: -0.9,
    rotationMax: 0.9
  },
  recipeVariationCard: {
    marginShiftMin: -10,
    marginShiftMax: 10,
    rotationMin: -0.8,
    rotationMax: 0.8
  }
};
let BLOCK_POSITION_VARIATION_CONFIG = JSON.parse(JSON.stringify(BLOCK_POSITION_VARIATION_DEFAULTS));
const BOOK_LAYOUT_DEFAULTS = {
  includeFrontCoverSpacer: false,
  renderFrontCoverSpacer: false
};
let BOOK_LAYOUT_CONFIG = { ...BOOK_LAYOUT_DEFAULTS };

function _positionParseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function _positionToPx(value) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function _positionRandomInRange(rng, min, max) {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  return low + (high - low) * rng();
}

function _positionGroupConfig(groupKey) {
  const defaults = BLOCK_POSITION_VARIATION_DEFAULTS[groupKey] || {};
  const config = BLOCK_POSITION_VARIATION_CONFIG[groupKey] || {};
  return {
    marginShiftMin: _positionParseNumber(config.marginShiftMin) ?? defaults.marginShiftMin,
    marginShiftMax: _positionParseNumber(config.marginShiftMax) ?? defaults.marginShiftMax,
    rotationMin: _positionParseNumber(config.rotationMin) ?? defaults.rotationMin,
    rotationMax: _positionParseNumber(config.rotationMax) ?? defaults.rotationMax
  };
}

async function loadBlockPositionVariationConfig() {
  const config = await loadJSON('config/block-position-variation.config.json');
  if (!config || typeof config !== 'object') return;
  BLOCK_POSITION_VARIATION_CONFIG = {
    ...BLOCK_POSITION_VARIATION_DEFAULTS,
    ...config,
    callout: {
      ...BLOCK_POSITION_VARIATION_DEFAULTS.callout,
      ...(config.callout || {})
    },
    recipeVariationCard: {
      ...BLOCK_POSITION_VARIATION_DEFAULTS.recipeVariationCard,
      ...(config.recipeVariationCard || {})
    }
  };
}

async function loadBookLayoutConfig() {
  const config = await loadJSON('config/export-pdf.config.json');
  const layout = config?.bookLayout;
  if (!layout || typeof layout !== 'object') {
    BOOK_LAYOUT_CONFIG = { ...BOOK_LAYOUT_DEFAULTS };
    return;
  }
  BOOK_LAYOUT_CONFIG = {
    includeFrontCoverSpacer: layout.includeFrontCoverSpacer === true,
    renderFrontCoverSpacer: layout.renderFrontCoverSpacer === true
  };
}

function applyCardPositionVariation() {
const pageInsetPx = _positionParseNumber(BLOCK_POSITION_VARIATION_CONFIG.pageInsetPx) ?? BLOCK_POSITION_VARIATION_DEFAULTS.pageInsetPx;
  const entries = [
    {
      selector: '.block-callout',
      groupKey: 'callout',
      rotationCssVar: '--callout-random-rotation'
    },
    {
      selector: '.variation-section',
      groupKey: 'recipeVariationCard',
      rotationCssVar: '--variation-random-rotation'
    }
  ];

  entries.forEach(({ selector, groupKey, rotationCssVar }) => {
    const groupConfig = _positionGroupConfig(groupKey);
    document.querySelectorAll(selector).forEach((el, idx) => {
      // Deterministic seeding keeps each element's jitter stable across renders
      // while still producing unique values per selector group and position.
      const seedSource = `${groupKey}|${idx}`;
      const rng = _hwSeededRng(_hwHashString(seedSource) >>> 0);

      const hasManualMarginOverride = el.dataset.marginLeftOverride === 'true' || el.dataset.marginRightOverride === 'true';
      if (!hasManualMarginOverride) {
        let shift = _positionRandomInRange(rng, groupConfig.marginShiftMin, groupConfig.marginShiftMax);
        const pageEl = el.closest('.page');
        const pageRect = pageEl ? pageEl.getBoundingClientRect() : null;
        const elRect = el.getBoundingClientRect();
        if (pageRect) {
          const minShift = (pageRect.left + pageInsetPx) - elRect.left;
          const maxShift = (pageRect.right - pageInsetPx) - elRect.right;
          shift = Math.max(minShift, Math.min(maxShift, shift));
        }
        const computed = getComputedStyle(el);
        const baseMarginLeft = _positionToPx(computed.marginLeft);
        const baseMarginRight = _positionToPx(computed.marginRight);
        el.style.marginLeft = `${(baseMarginLeft + shift).toFixed(2)}px`;
        el.style.marginRight = `${(baseMarginRight - shift).toFixed(2)}px`;
      }

      const manualRotation = _positionParseNumber(el.dataset.rotation);
      const rotation = manualRotation !== null
        ? manualRotation
        : _positionRandomInRange(rng, groupConfig.rotationMin, groupConfig.rotationMax);
      el.style.setProperty(rotationCssVar, `${rotation.toFixed(3)}deg`);
    });
  });
}
// -----------------------------
// HANDWRITTEN VARIATION
// -----------------------------
// -----------------------------
// Seeded pseudo-random number generator (mulberry32)
function _hwSeededRng(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Simple string hash (djb2 variant) for deterministic seeding
function _hwHashString(str) {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash * 33) ^ str.charCodeAt(i)) >>> 0;
  }
  return hash;
}
// Configuration for the handwriting simulation — tune these to adjust the effect.
const HW_VARIATION_CONFIG = {
  // Intensity presets: each value controls the strength of one effect component.
  presets: {
    light: {
      arcStrength:      10.0,   // max px baseline arc influence on y
      arcTangentFactor: 0.95,  // fraction of arc slope applied as rotation (deg)
      wordRotation:     5.0,   // max ±deg random rotation per word
      wordShiftY:       3.5,   // max ±px random y-noise per word
      wordShiftX:       3.0,   // max ±px random x-noise per word
      letterSpacing:    0.03, // max ±em letter-spacing variation
      scaleRange:       0.017, // max ±fraction scale variation
      bleedOpacity:     0.10,
      bleedBlur:        '0.20px',
      bleedOffset:      '0.14px',
      quoteOffsetRange:   90,  // max ±px horizontal offset for whole quote
      quoteRotationRange: 2.7, // max ±deg rotation for whole quote (centered at -1.5°)
      lineOffsetRange:    20,  // max ±px line-start horizontal offset per line
    },
    medium: {
      arcStrength:      2.0,
      arcTangentFactor: 0.35,
      wordRotation:     0.8,
      wordShiftY:       0.8,
      wordShiftX:       0.4,
      letterSpacing:    0.020,
      scaleRange:       0.015,
      bleedOpacity:     0.14,
      bleedBlur:        '0.28px',
      bleedOffset:      '0.20px',
      quoteOffsetRange:   12,
      quoteRotationRange: 2.0,
      lineOffsetRange:    10,
    },
    rough: {
      arcStrength:      3.0,
      arcTangentFactor: 0.50,
      wordRotation:     1.2,
      wordShiftY:       1.2,
      wordShiftX:       0.6,
      letterSpacing:    0.025,
      scaleRange:       0.020,
      bleedOpacity:     0.18,
      bleedBlur:        '0.40px',
      bleedOffset:      '0.28px',
      quoteOffsetRange:   15,
      quoteRotationRange: 3.0,
      lineOffsetRange:    16,
    },
  },
  // Default intensity per selector; override per-element with data-handwriting-intensity
  defaults: { '.block-quote': 'light', '.quote': 'light' },
  textureEnabled: true,  // ink/graphite gradient fill via background-clip: text
  bleedEnabled:   false,  // quote text must render only once across screen and PDF
  debug:          false, // set true to log processing details to console
  // Grain debug mode — set true to exaggerate SVG filter texture for visual verification.
  // Renders a test phrase panel at top of #book with both filters side-by-side.
  grainDebug:       false,
  grainDebugPhrase: 'A recipe is the starting point. Your route, weather, water, appetite, and gear decide the final version.',
};
// Knuth multiplicative constant: distributes sequential element indices
// uniformly across the 32-bit seed space before mixing with the text hash
const HW_INDEX_MULTIPLIER = 2654435761;
// Walk all text nodes inside root and replace each word with a .hw-word span.
// Space tokens become plain text nodes so CSS handles line-wrapping naturally.
// Collects created word spans into wordSpans (document order).
function _hwWrapTextNodes(root, wordSpans) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeValue && node.nodeValue.trim().length > 0) textNodes.push(node);
  }
  textNodes.forEach(function (textNode) {
    const frag = document.createDocumentFragment();
    textNode.nodeValue.split(/(\s+)/).forEach(function (token) {
      if (/^\s+$/.test(token)) {
        frag.appendChild(document.createTextNode(token));
      } else if (token.length > 0) {
        const span = document.createElement('span');
        span.className = 'hw-word';
        span.textContent = token;
        wordSpans.push(span);
        frag.appendChild(span);
      }
    });
    textNode.parentNode.replaceChild(frag, textNode);
  });
}
// Measure word positions, group into visual lines, then apply the full set of
// combined arc + per-word CSS custom properties.  RNG calls are consumed in
// wordSpans (document) order so the sequence is stable regardless of layout.
//
// Model hierarchy (outer → inner):
//   1. Quote-level writer model  — single arc direction, amplitude, peak center,
//      asymmetry, base slant, and vertical drift; derived once per quote.
//   2. Line-level variation      — small perturbations within the quote model;
//      never inverts arc direction; uses a per-line sub-rng.
//   3. Word position along path  — t normalised against quote container width
//      so short lines read as part of the same continuous path.
//   4. Word-level imperfection   — small jitter from main rng (5 calls/word).
//
// Collision safety: effective arc amplitude is clamped so no word can shift
// more than 35% of the smallest line gap, preventing line overlap.
// Scale variation is disabled in this pass; the scale rng slot is consumed
// for sequence stability so it can be re-enabled later without drift.
function _hwApplyTransforms(el, wordSpans, rng, preset, elSeed) {
  if (!wordSpans.length) return;
  const elRect     = el.getBoundingClientRect();
  const quoteWidth = Math.max(elRect.width, 1);
  const rects      = wordSpans.map(function (s) { return s.getBoundingClientRect(); });

  // ── 1. Quote-level writer model ──────────────────────────────────────────
  // Uses a separate sub-rng so these draws don't shift the per-word sequence.
  const qr = _hwSeededRng((elSeed ^ 0x9b2a4c3e) >>> 0);
  // Arc direction is fixed for every line in this quote — no per-line inversion.
  // +1 → middle rises above edges (start lower, peak higher, end lower).
  const quoteArcDir  = qr() > 0.5 ? 1 : +1;
  const quoteAmpMult = 0.75 + qr() * 0.25;           // amplitude multiplier  [0.75, 1.00]
  const quoteCenter  = 0.42 + qr() * 0.16;           // peak x-position       [0.42, 0.58]
  const quoteAsym    = (qr() - 0.5) * 0.28;          // left/right asymmetry  [±0.14]
  const quoteSlant   = (qr() - 0.5) * preset.wordRotation * 0.25; // base writing tilt
  const quoteDriftPx = (qr() - 0.5) * 1.2;           // vertical drift/line   [±0.6 px]
  // Whole-quote horizontal offset and rotation — applied directly to element
  const quoteOffsetX  = (qr() - 0.5) * 2 * preset.quoteOffsetRange;
  const quoteRotation = (qr() - 0.5) * 2 * preset.quoteRotationRange - 1.5;
  // Clamp offset so the quote respects a 20px minimum margin from each page edge.
  // Skip clamping when marginLeft or marginRight are manually set via inline style.
  let clampedOffsetX = quoteOffsetX;
  if (!el.style.marginLeft && !el.style.marginRight) {
    const pageEl   = el.closest('.page');
    const pageRect = pageEl ? pageEl.getBoundingClientRect() : null;
    if (pageRect) {
      const minOffset = (pageRect.left + 20) - elRect.left;
      const maxOffset = (pageRect.right - 20) - elRect.right;
      clampedOffsetX = Math.max(minOffset, Math.min(maxOffset, quoteOffsetX));
    }
  }
  el.style.setProperty('--hw-quote-offset-x', clampedOffsetX.toFixed(2) + 'px');
  el.style.setProperty('--hw-quote-rotation', quoteRotation.toFixed(3) + 'deg');

  // ── 2a. Group words into visual lines ────────────────────────────────────
  const lineGroups = [];
  const wordToLine = []; // parallel to wordSpans
  rects.forEach(function (rect, i) {
    const yc = rect.top + rect.height * 0.5;
    let matched = null;
    for (let g = 0; g < lineGroups.length; g++) {
      // 0.6× height: tight enough to distinguish adjacent lines, loose enough
      // to tolerate sub-pixel baseline jitter within a single line
      if (Math.abs(lineGroups[g].yCenterRef - yc) < rect.height * 0.6) {
        matched = lineGroups[g]; break;
      }
    }
    if (!matched) {
      matched = { yCenterRef: yc, words: [] };
      lineGroups.push(matched);
    }
    matched.words.push({ rect: rect, idx: i });
    wordToLine.push(matched);
  });
  // Sort line groups by vertical position; assign stable lineIndex
  lineGroups.sort(function (a, b) { return a.yCenterRef - b.yCenterRef; });
  lineGroups.forEach(function (line, li) { line.lineIndex = li; });

  // ── 2b. Collision safety ─────────────────────────────────────────────────
  // Arc displacement is clamped to ≤35% of the smallest gap between adjacent
  // line centres so lines cannot visually overlap even with large debug values.
  let minLineGap = Infinity;
  for (let g = 1; g < lineGroups.length; g++) {
    const gap = lineGroups[g].yCenterRef - lineGroups[g - 1].yCenterRef;
    if (gap > 0 && gap < minLineGap) minLineGap = gap;
  }
  const maxSafeArcY = minLineGap === Infinity
    ? preset.arcStrength
    : Math.min(preset.arcStrength * quoteAmpMult, minLineGap * 0.35);

  // ── 2c. Per-line model (inherits quote model) ─────────────────────────────
  lineGroups.forEach(function (line, lineIdx) {
    line.words.sort(function (a, b) { return a.rect.left - b.rect.left; });
    line.lineLeft  = line.words[0].rect.left;
    line.lineWidth = Math.max(
      line.words[line.words.length - 1].rect.right - line.lineLeft, 1
    );
    const lineSeed = (elSeed ^ (lineIdx * 0x9e3779b9 + 0x6c62272e)) >>> 0;
    const lr = _hwSeededRng(lineSeed);
    // Arc direction always inherited — never inverted per line
    line.arcDir    = quoteArcDir;
    // Small amplitude variation: ±15% around quote base
    line.ampMult   = quoteAmpMult * (1 + (lr() - 0.5) * 0.30);
    // Small peak-center shift: ±8% around quote center, clamped to [0.2, 0.8]
    line.center    = Math.max(0.2, Math.min(0.8, quoteCenter + (lr() - 0.5) * 0.16));
    // Small asymmetry variation
    line.asymmetry = quoteAsym + (lr() - 0.5) * 0.12;
    // Line tilt: quote base slant + tiny per-line wobble
    line.lineTilt  = quoteSlant + (lr() - 0.5) * 0.35;
    // Vertical offset accumulates naturally per line (wrist drift)
    line.vertOffset  = lineIdx * quoteDriftPx;
    // Per-line horizontal start offset — breaks typeset alignment
    line.lineOffsetX = (lr() - 0.5) * 2 * preset.lineOffsetRange;
  });

  if (HW_VARIATION_CONFIG.debug) {
    console.log(
      '[HW] Lines:', lineGroups.length,
      '| arcDir:', quoteArcDir,
      '| minGap:', minLineGap === Infinity ? '—' : minLineGap.toFixed(1) + 'px',
      '| maxSafeArcY:', maxSafeArcY.toFixed(2) + 'px',
      '| center:', quoteCenter.toFixed(3),
      '| drift:', quoteDriftPx.toFixed(2) + 'px/line'
    );
  }

  // ── 3 & 4. Per-word transforms ───────────────────────────────────────────
  // Always 5 rng() calls per word to keep the sequence stable across refactors.
  wordSpans.forEach(function (span, i) {
    const rect = rects[i];
    const line = wordToLine[i];
    // 7 rng() draws per word: 4 position/rotation + 1 scale slot + 2 shading/texture
    const wordRot     = (rng() - 0.5) * 2 * preset.wordRotation * 0.4; // imperfection only
    const wordY       = (rng() - 0.5) * 2 * preset.wordShiftY;
    const wordX       = (rng() - 0.5) * 2 * preset.wordShiftX;
    const spacing     = (rng() - 0.5) * 2 * preset.letterSpacing;
    void rng();                                      // scale slot — consumed for stability
    const wordOpacity   = 0.62 + rng() * 0.38;       // [0.62, 1.00] wide pressure range
    const gradientAngle = 128 + (rng() - 0.5) * 80;  // [88°, 168°]  wide stroke direction
    const pressure      = 0.30 + rng() * 0.70;        // [0.30, 1.00] pencil pressure: 0=light touch
    const grainPos      = 28  + rng() * 38;            // [28%, 66%]   cross-grain streak position

    // Normalised x-position relative to the full quote container, not the
    // individual line width — ensures coherent arc across all lines including
    // short continuation lines.
    const wordCenterX = rect.left + rect.width * 0.5;
    const t = Math.max(0, Math.min(1, (wordCenterX - elRect.left) / quoteWidth));

    // Asymmetric sine-peak: rises from 0 at left edge, peaks at line.center,
    // falls back to 0 at right edge.  arcT ∈ [0, 1].
    const c = line.center;
    const arcT = t <= c
      ? Math.sin((t / c)           * (Math.PI * 0.5))
      : Math.sin(((1 - t) / (1 - c)) * (Math.PI * 0.5));

    // Effective amplitude: clamped by collision-safety limit
    const effArc = Math.min(preset.arcStrength * line.ampMult, maxSafeArcY);

    // arcY: negative CSS Y = visually UP.
    // quoteArcDir +1 → peak goes UP → start/end lower, middle higher.
    const arcY = -effArc * line.arcDir * arcT + line.vertOffset;

    // Derivative of arcT w.r.t. t (normalised), for tangent-based rotation
    let dArcT_dt;
    if (t <= c) {
      dArcT_dt =  (Math.PI * 0.5) / c         * Math.cos((t / c)           * (Math.PI * 0.5));
    } else {
      dArcT_dt = -(Math.PI * 0.5) / (1 - c)   * Math.cos(((1 - t) / (1 - c)) * (Math.PI * 0.5));
    }
    // Convert to px/px slope then to degrees; negative because arcY is negated
    const arcSlope_px   = -effArc * line.arcDir * dArcT_dt / quoteWidth;
    const arcTangentDeg = Math.atan(arcSlope_px) * (180 / Math.PI) * preset.arcTangentFactor;

    // Rotation: path tangent is the primary signal; word imperfection is noise
    const finalRot = line.lineTilt + arcTangentDeg + wordRot;

    span.style.setProperty('--hw-rotation',     finalRot.toFixed(3)                    + 'deg');
    span.style.setProperty('--hw-shift-y',      (arcY + wordY).toFixed(2)              + 'px');
    span.style.setProperty('--hw-shift-x',      (wordX + line.lineOffsetX).toFixed(2)  + 'px');
    span.style.setProperty('--hw-spacing',      spacing.toFixed(4)                     + 'em');
    span.style.setProperty('--hw-scale',        '1.0000'); // scale disabled for this pass
    span.style.setProperty('--hw-word-opacity', wordOpacity.toFixed(3));
    if (HW_VARIATION_CONFIG.textureEnabled) {
      // Graphite color: pressure 0=light touch (light grey), 1=heavy press (near-black)
      // Wide L range so word-to-word variation is unmistakably visible:
      //   dark stop:  L 10% (heavy) → 28% (light)  — 18 stops
      //   mid stop:   L 24% (heavy) → 48% (light)  — 24 stops
      //   light stop: L 50% (heavy) → 70% (light)  — 20 stops
      const darkL  = Math.round(10 + (1 - pressure) * 18);
      const midL   = Math.round(24 + (1 - pressure) * 24);
      const lightL = Math.round(50 + (1 - pressure) * 20);
      const grainL = Math.round(36 + (1 - pressure) * 20);
      span.style.setProperty('--hw-ink-dark-c',  'hsla(28, 10%, '  + darkL  + '%, 0.97)');
      span.style.setProperty('--hw-ink-mid-c',   'hsla(24,  9%, '  + midL   + '%, 0.89)');
      span.style.setProperty('--hw-ink-light-c', 'hsla(200, 6%, '  + lightL + '%, 0.74)');
      span.style.setProperty('--hw-ink-grain-c', 'hsla(30, 14%, '  + grainL + '%, 0.60)');
      span.style.setProperty('--hw-grain-pos',   grainPos.toFixed(1) + '%');
      span.style.setProperty('--hw-gradient-angle', gradientAngle.toFixed(1) + 'deg');
      // Main texture: anchored to word position so gradient reads continuous across quote
      span.style.setProperty('--hw-noise-x', (rect.left - elRect.left).toFixed(1) + 'px');
      span.style.setProperty('--hw-noise-y', (rect.top  - elRect.top ).toFixed(1) + 'px');
      // Cross-grain offset: shifted relative to main so streaks hit different spots
      span.style.setProperty('--hw-grain-x', ((rect.left - elRect.left) * 0.55 + rect.width  * 0.4).toFixed(1) + 'px');
      span.style.setProperty('--hw-grain-y', ((rect.top  - elRect.top ) * 0.55 + rect.height * 0.5).toFixed(1) + 'px');
    }
    if (HW_VARIATION_CONFIG.debug) {
      span.dataset.hwLine   = line.lineIndex;
      span.dataset.hwT      = t.toFixed(3);
      span.dataset.hwArcT   = arcT.toFixed(3);
      span.dataset.hwArcY   = arcY.toFixed(2);
      span.dataset.hwAmpEff = effArc.toFixed(3);
      span.dataset.hwShiftX = (wordX + line.lineOffsetX).toFixed(2);
      span.dataset.hwShiftY = (arcY + wordY).toFixed(2);
      span.dataset.hwRot    = finalRot.toFixed(3);
    }
  });
}
// Apply subtle handwritten visual variation to .block-quote and .quote elements.
// Idempotent: elements already processed carry the .handwritten-varied class.
// Preserves accessible text via aria-label so screen readers use the original text.
// Preserves inline emphasis (em/strong) by cloning children and walking text nodes.

// ─────────────────────────────────────────────────────────────────────────────
// SVG filter injection — inserts the graphite grain filter defs once per page.
//
// The filter uses feTurbulence (fractalNoise, 5 octaves) to generate real pixel-
// level non-smooth noise.  The noise is:
//   1. Desaturated to graphite greyscale
//   2. Clamped to [0.55, 1.0] so it never destroys the glyph (no shredding)
//   3. Composited IN to the glyph alpha shape
//   4. Multiply-blended with SourceGraphic — darkens the stroke up to 45%
//      in the heaviest grain spots, lighter elsewhere
//
// Production filter (hw-graphite-grain): slope=0.45, intercept=0.55
//   → noise always ≥0.55, text loses max 45% brightness → readable, visible grain
//
// Debug filter (hw-graphite-grain-debug): slope=2.5, intercept=-0.75
//   → high-contrast bands from near-black to near-original → obviously non-uniform
//   → proves texture is real and applied per-glyph
// ─────────────────────────────────────────────────────────────────────────────
function _hwInjectSvgFilters() {
  if (document.getElementById('hw-svg-filter-defs')) return; // already injected
  const ns  = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.id = 'hw-svg-filter-defs';
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
  const defs = document.createElementNS(ns, 'defs');

  function makeFilter(id, slope, intercept) {
    const f = document.createElementNS(ns, 'filter');
    f.id = id;
    // Expand filter region so the noise tiles don't clip at glyph edges
    f.setAttribute('x',      '-4%');
    f.setAttribute('y',      '-10%');
    f.setAttribute('width',  '108%');
    f.setAttribute('height', '125%');
    f.setAttribute('color-interpolation-filters', 'sRGB');
    // fractalNoise: organic, multi-scale grain.  5 octaves covers:
    //   base ~22 px (pressure variation), down to ~1.4 px (paper tooth)
    // seed=4 chosen because it produces clearly visible diagonal streaking
    // at the SquarePeg 36px size used for quotes.
    f.innerHTML = [
      '<feTurbulence type="fractalNoise" baseFrequency="0.045 0.028" numOctaves="5" seed="4" result="noise"/>',
      '<feColorMatrix type="saturate" values="0" in="noise" result="grey"/>',
      // Clamp / contrast-boost the noise:
      //   slope=0.45, intercept=0.55  → noise ∈ [0.55, 1.00]  (production: safe)
      //   slope=2.50, intercept=-0.75 → noise ∈ [0.00, 1.00]  (debug: obvious)
      '<feComponentTransfer in="grey" result="shaped">',
      '  <feFuncR type="linear" slope="' + slope + '" intercept="' + intercept + '"/>',
      '  <feFuncG type="linear" slope="' + slope + '" intercept="' + intercept + '"/>',
      '  <feFuncB type="linear" slope="' + slope + '" intercept="' + intercept + '"/>',
      '</feComponentTransfer>',
      // Clip grain to where the glyph is painted (respects background-clip:text fill)
      '<feComposite in="shaped" in2="SourceGraphic" operator="in" result="glyphGrain"/>',
      // Multiply blend: grain darkens stroke — heavy grain → heavier graphite deposit
      '<feBlend in="SourceGraphic" in2="glyphGrain" mode="multiply"/>',
    ].join('');
    return f;
  }

  defs.appendChild(makeFilter('hw-graphite-grain',       0.45, 0.55));   // production
  defs.appendChild(makeFilter('hw-graphite-grain-debug', 2.50, -0.75));  // debug
  svg.appendChild(defs);
  document.body.insertBefore(svg, document.body.firstChild);
}

// Renders a debug panel at the top of #book showing the test phrase at large size
// with both the production and the exaggerated debug filter applied side-by-side.
// Disable arc/rotation transforms so the texture is the only visible variable.
function _hwRenderGrainDebugPhrase() {
  if (document.getElementById('hw-grain-debug-panel')) return;
  const phrase = HW_VARIATION_CONFIG.grainDebugPhrase;
  const panel = document.createElement('div');
  panel.id = 'hw-grain-debug-panel';
  panel.className = 'hw-grain-debug-panel';

  const label = document.createElement('div');
  label.className = 'hw-grain-debug-label';
  label.textContent = 'GRAIN DEBUG — left: production filter (slope 0.45) | right: exaggerated filter (slope 2.50)';
  panel.appendChild(label);

  const row = document.createElement('div');
  row.className = 'hw-grain-debug-row';

  function makeDebugEl(cssClass, filterUrl) {
    const el = document.createElement('blockquote');
    el.className = 'block block-quote ' + cssClass;
    el.setAttribute('aria-label', phrase);
    el.setAttribute('data-handwriting', 'off'); // skip arc/rotation transforms
    // The CSS --hw-grain-filter custom property is inherited by .hw-word children
    el.style.setProperty('--hw-grain-filter', filterUrl);
    // Build hw-visual > hw-word spans manually (no transforms applied)
    const visual = document.createElement('span');
    visual.className = 'hw-visual';
    visual.setAttribute('aria-hidden', 'true');
    phrase.split(/\s+/).forEach(function (word) {
      const span = document.createElement('span');
      span.className = 'hw-word';
      span.textContent = word;
      // Set required custom properties to their neutral/default values
      span.style.setProperty('--hw-rotation', '0deg');
      span.style.setProperty('--hw-shift-x', '0px');
      span.style.setProperty('--hw-shift-y', '0px');
      span.style.setProperty('--hw-scale', '1');
      span.style.setProperty('--hw-spacing', '0em');
      span.style.setProperty('--hw-word-opacity', '1');
      // Inject per-word graphite color so the gradient fill is visible
      span.style.setProperty('--hw-ink-dark-c',  'hsla(28, 10%, 14%, 0.97)');
      span.style.setProperty('--hw-ink-mid-c',   'hsla(24,  9%, 30%, 0.89)');
      span.style.setProperty('--hw-ink-light-c', 'hsla(200, 6%, 54%, 0.74)');
      span.style.setProperty('--hw-ink-grain-c', 'hsla(30, 14%, 42%, 0.60)');
      span.style.setProperty('--hw-grain-pos',   '48%');
      span.style.setProperty('--hw-gradient-angle', '128deg');
      span.style.setProperty('--hw-noise-x', '0px');
      span.style.setProperty('--hw-noise-y', '0px');
      span.style.setProperty('--hw-grain-x', '0px');
      span.style.setProperty('--hw-grain-y', '0px');
      visual.appendChild(span);
      visual.appendChild(document.createTextNode(' '));
    });
    el.replaceChildren(visual);
    el.classList.add('handwritten-varied');
    return el;
  }

  row.appendChild(makeDebugEl('hw-grain-debug-prod', 'url(#hw-graphite-grain)'));
  row.appendChild(makeDebugEl('hw-grain-debug-exag', 'url(#hw-graphite-grain-debug)'));
  panel.appendChild(row);

  const book = document.getElementById('book');
  if (book) book.insertBefore(panel, book.firstChild);
  else document.body.appendChild(panel);
}

function applyHandwrittenVariation() {
  if (HW_VARIATION_CONFIG.grainDebug) {
    _hwInjectSvgFilters();
    _hwRenderGrainDebugPhrase();
  }
  document.querySelectorAll('.block-quote, .quote').forEach(function (el, elIdx) {
    if (el.classList.contains('handwritten-varied')) return;
    // Per-element opt-out: data-handwriting="off" or .no-handwriting-variation
    if (el.dataset.handwriting === 'off' || el.classList.contains('no-handwriting-variation')) return;
    const originalText = el.textContent.trim();
    if (!originalText) return;
    // Resolve intensity preset; data-handwriting-intensity overrides selector default
    const intensityKey = el.dataset.handwritingIntensity ||
      (el.classList.contains('block-quote') ? HW_VARIATION_CONFIG.defaults['.block-quote']
                                            : HW_VARIATION_CONFIG.defaults['.quote']);
    const preset = HW_VARIATION_CONFIG.presets[intensityKey] || HW_VARIATION_CONFIG.presets.medium;
    // Derive stable, content-based seed
    const elSeed = (_hwHashString(originalText) + elIdx * HW_INDEX_MULTIPLIER) >>> 0;
    const rng    = _hwSeededRng(elSeed);
    // Preserve original text for accessibility and debugging
    el.setAttribute('aria-label',         originalText);
    el.setAttribute('data-original-text', originalText);
    // Build the visual wrapper; hidden from assistive tech since aria-label covers it
    const visual = document.createElement('span');
    visual.className = 'hw-visual';
    visual.setAttribute('aria-hidden', 'true');
    // Clone existing children into visual — preserves inline em/strong markup
    Array.from(el.childNodes).forEach(function (n) {
      visual.appendChild(n.cloneNode(true));
    });
    // Wrap individual words in .hw-word spans while keeping markup structure intact
    const wordSpans = [];
    _hwWrapTextNodes(visual, wordSpans);
    el.replaceChildren(visual);
    el.classList.add('handwritten-varied');
    // Measure layout and apply combined arc + per-word transforms
    _hwApplyTransforms(el, wordSpans, rng, preset, elSeed);
    if (HW_VARIATION_CONFIG.debug) {
      console.log('[HW] Processed quote #' + elIdx + ' (' + intensityKey + '): "' +
        originalText.slice(0, 50) + (originalText.length > 50 ? '\u2026' : '') + '"');
    }
  });
}
// -----------------------------
// MAIN ENGINE
// -----------------------------
// Helper: count pages in rendered element
/* AUDIT: suspected unused function — no call found in active files; initManifestRender uses getAllPages instead [High confidence] — manual review required */
function countPages(el) {
  if (el.classList && el.classList.contains('page')) {
    return 1;
  }
  return Array.from(el.children || []).filter(child => child.classList && child.classList.contains('page')).length || 0;
}
// Helper: add page number footer to page
function addPageFooter(page, pageNum) {
  let footer = page.querySelector('.page-number');
  if (!footer) {
    footer = document.createElement('div');
    footer.className = 'page-number';
    footer.setAttribute('aria-hidden', 'true');
    page.appendChild(footer);
  }
  const section = safeString(page.dataset.section || '').trim();
  const entryTitle = safeString(page.dataset.entryTitle || '').trim();
  const parity = page.dataset.footerParity === 'even' ? 'even' : 'odd';
  const isMainContent = page.dataset.footerPhase === 'main';
  const sectionText = (isMainContent && parity === 'odd')
    ? (entryTitle || section)
    : section;

  footer.innerHTML = '';

  const sectionEl = document.createElement('span');
  sectionEl.className = 'page-footer-section';
  sectionEl.textContent = sectionText;

  const numberEl = document.createElement('span');
  numberEl.className = 'page-footer-number';
  numberEl.textContent = pageNum;

  if (parity === 'even') {
    footer.appendChild(sectionEl);
    footer.appendChild(numberEl);
  } else {
    footer.appendChild(numberEl);
    footer.appendChild(sectionEl);
  }
}
function toLowerRoman(num) {
  const value = Number(num);
  if (!Number.isInteger(value) || value <= 0) return '';
  const table = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'],
    [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'],
    [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']
  ];
  let n = value;
  let out = '';
  for (const [arabic, roman] of table) {
    while (n >= arabic) {
      out += roman;
      n -= arabic;
    }
  }
  return out;
}
// Helper: get all page elements from a rendering result
function getAllPages(el) {
  const pages = [];
  if (el.classList && (el.classList.contains('page') || el.classList.contains('page-group'))) {
    // If this element is an outer wrapper containing inner .page children
    // (as created by renderContent), return the inner pages directly so
    // they become proper siblings in #book rather than nested boxes.
    const innerPages = Array.from(el.children).filter(
      child => child.classList && child.classList.contains('page')
    );
    if (innerPages.length > 0) {
      pages.push(...innerPages);
    } else {
      pages.push(el);
    }
  } else if (el.children) {
    Array.from(el.children).forEach(child => {
      if (child.classList && child.classList.contains('page')) {
        pages.push(child);
      }
    });
  }
  return pages;
}
const pageVisibilityCache = new Map();
let pageVisibilityProbeHost = null;

function getPageVisibilityProbeHost() {
  if (pageVisibilityProbeHost && pageVisibilityProbeHost.isConnected) {
    return pageVisibilityProbeHost;
  }
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position: absolute; left: -10000px; top: 0; visibility: hidden; pointer-events: none;';
  document.body.appendChild(host);
  pageVisibilityProbeHost = host;
  return host;
}
function isPageVisibleForRender(page) {
  if (!page) return false;
  if (page.isConnected) {
    return getComputedStyle(page).display !== 'none';
  }
  const styleToken = safeString(page.getAttribute('style')).toLowerCase().replace(/\s+/g, ' ').trim();
  const classToken = safeString(page.className).toLowerCase().replace(/\s+/g, ' ').trim();
  const key = `${page.tagName}|${classToken}|${styleToken}`;
  if (pageVisibilityCache.has(key)) {
    return pageVisibilityCache.get(key);
  }
  const probeHost = getPageVisibilityProbeHost();
  const probe = page.cloneNode(false);
  probe.removeAttribute('id');
  probeHost.appendChild(probe);
  const isVisible = getComputedStyle(probe).display !== 'none';
  probe.remove();
  pageVisibilityCache.set(key, isVisible);
  return isVisible;
}
function countDisplayPages(pages) {
  return (pages || []).filter(page => isPageVisibleForRender(page)).length;
}

function getPhysicalPageIndexFromDisplayIndex(displayPageIndex) {
  if (!Number.isFinite(displayPageIndex) || displayPageIndex <= 0) return 0;
  if (!BOOK_LAYOUT_CONFIG.includeFrontCoverSpacer) return displayPageIndex;
  if (BOOK_LAYOUT_CONFIG.renderFrontCoverSpacer) return displayPageIndex;
  if (displayPageIndex === 1) return 1;
  return displayPageIndex + 1;
}

function isRectoStartEntry(entry) {
  const type = safeString(entry?.type || '');
  if (!type) return false;
  return type === 'cover' || type === 'chapter-cover' || type.includes('divider');
}
function isVersoStartEntry(entry) {
  const type = safeString(entry?.type || '');
  if (!type) return false;
  return type === 'recipe';
}
function estimateTocPageCount(pageStructure, renderedContent) {
  const entryToPageMap = {};
  let pageNum = 1;
  for (const { entry, pages } of renderedContent) {
    if (entry.type === 'chapter-divider') {
      entryToPageMap[entry.title] = pageNum;
      continue;
    }
    if (entry.type !== 'continuation') {
      entryToPageMap[entry.title] = pageNum;
    }
    pageNum += countDisplayPages(pages);
  }
  const tocPages = buildTOC(pageStructure, entryToPageMap, pageNum, new Map());
  return tocPages.length;
}
function getRectoAlignmentSignature(items) {
  return items
    .map(item => `${item.entry?.type || ''}:${item.entry?.title || ''}`)
    .join('|');
}

// Recto/verso spread model:
// - Physical page 1 (front cover) is RIGHT/RECTO.
// - Then pages flow in facing spreads: RIGHT then LEFT.
// This is modeled from spread slot position, not odd/even assumptions.
function getPhysicalSpreadSide(pageNumber) {
  if (!Number.isFinite(pageNumber) || pageNumber <= 0) return 'left';
  if (pageNumber === 1) return 'right';
  const slotInSpread = (pageNumber - 2) % 2;
  return slotInSpread === 0 ? 'right' : 'left';
}

function isRectoPhysicalPage(pageNumber) {
  return getPhysicalSpreadSide(pageNumber) === 'right';
}

function isRectoLegacyOffsetPage(pageNumber) {
  if (!Number.isFinite(pageNumber) || pageNumber <= 0) return false;
  return ((pageNumber + 1) % 2) === 1;
}

function createRectoBlankPage() {
  const blankPage = document.createElement('section');
  blankPage.className = 'page recto-blank-page';
  blankPage.setAttribute('aria-label', 'Page intentionally left blank');

  const note = document.createElement('p');
  note.className = 'recto-blank-note';
  note.textContent = 'Page intentionally left blank';
  blankPage.appendChild(note);

  return blankPage;
}

function createFrontCoverSpacerPage() {
  const spacerPage = document.createElement('section');
  spacerPage.className = 'page front-cover-spacer-page';
  spacerPage.setAttribute('aria-label', 'Inside front cover spacer');
  return spacerPage;
}

function injectFrontCoverSpacerItem(items) {
  if (!BOOK_LAYOUT_CONFIG.includeFrontCoverSpacer || !BOOK_LAYOUT_CONFIG.renderFrontCoverSpacer) {
    return items.slice();
  }

  const output = [];
  let inserted = false;
  for (const item of items) {
    output.push(item);
    if (!inserted && item.entry?.type === 'cover') {
      output.push({
        entry: { type: 'front-cover-spacer', title: 'Front Cover Spacer' },
        pages: [createFrontCoverSpacerPage()]
      });
      inserted = true;
    }
  }
  return output;
}

function insertRectoBlankPages(baseContent, pageStructure, tocPageCount) {
  const tocIndex = pageStructure.findIndex(entry => entry.type === 'toc');
  const output = [];
  let blankCount = 0;
  let displayPageNum = 1;
  let tocInserted = false;

  for (const item of baseContent) {
    const itemIndex = pageStructure.indexOf(item.entry);
    if (!tocInserted && tocIndex !== -1 && itemIndex > tocIndex) {
      displayPageNum += tocPageCount;
      tocInserted = true;
    }

    const itemDisplayPages = countDisplayPages(item.pages);
    const itemPhysicalStartPage = getPhysicalPageIndexFromDisplayIndex(displayPageNum);
    const needsRectoCorrection = isRectoStartEntry(item.entry) && itemDisplayPages > 0 && !isRectoPhysicalPage(itemPhysicalStartPage);
    const needsVersoCorrection = isVersoStartEntry(item.entry) && itemDisplayPages > 0 && isRectoPhysicalPage(itemPhysicalStartPage);

    const isFirstCover = displayPageNum === 1 && (item.entry?.type === 'cover' || item.entry?.type === 'chapter-cover');

    if (needsRectoCorrection && isFirstCover) {
      // Keep the front cover as the first physical page; if correction is needed
      // at book start, place the balancing blank immediately after it.
      output.push(item);
      displayPageNum += itemDisplayPages;

      blankCount += 1;
      output.push({
        entry: { type: 'recto-blank', title: `Recto Blank ${blankCount}` },
        pages: [createRectoBlankPage()]
      });
      displayPageNum += 1;
      continue;
    }

    if (needsRectoCorrection) {
      blankCount += 1;
      output.push({
        entry: { type: 'recto-blank', title: `Recto Blank ${blankCount}` },
        pages: [createRectoBlankPage()]
      });
      displayPageNum += 1;
    }

    if (needsVersoCorrection) {
      blankCount += 1;
      output.push({
        entry: { type: 'verso-blank', title: `Verso Blank ${blankCount}` },
        pages: [createRectoBlankPage()]
      });
      displayPageNum += 1;
    }

    output.push(item);
    displayPageNum += itemDisplayPages;
  }

  return output;
}
function alignRenderedContentToRecto(baseContent, pageStructure) {
  let aligned = baseContent.slice();
  let lastSignature = '';

  for (let i = 0; i < 8; i++) {
    const tocPages = estimateTocPageCount(pageStructure, aligned);
    const nextAligned = insertRectoBlankPages(baseContent, pageStructure, tocPages);
    const signature = `${tocPages}::${getRectoAlignmentSignature(nextAligned)}`;
    if (signature === lastSignature) {
      return nextAligned;
    }
    lastSignature = signature;
    aligned = nextAligned;
  }

  return aligned;
}
function classifyRectoStartPage(page) {
  const pageId = safeString(page?.dataset?.pageId || page?.id || '');
  if (!pageId || /--p\d+$/i.test(pageId)) return null;
  if (page.classList?.contains('recto-blank-page')) return null;
  if (pageId.startsWith('recipe--') && !pageId.endsWith('--field-guide')) {
    return { type: 'recipe', label: 'Recipe' };
  }
  if (pageId.startsWith('chapter--') || pageId.startsWith('section--') || pageId.startsWith('cover--')) {
    return { type: 'divider', label: 'Divider' };
  }
  return null;
}
function buildRectoVerificationReport(book) {
  const allPages = Array.from(book.querySelectorAll('section.page'));
  let visiblePageNum = 0;
  const recipes = [];
  const dividers = [];
  const violations = [];
  let previousVisiblePage = null;
  let totalBlankPagesInserted = 0;
  const visiblePages = [];
  let legacyFailures = 0;
  let physicalVsLegacyDisagreements = 0;
  let redundantBlankInsertions = 0;

  allPages.forEach(page => {
    if (!isPageVisibleForRender(page)) {
      return;
    }
    visiblePageNum += 1;
    const physicalPageNum = getPhysicalPageIndexFromDisplayIndex(visiblePageNum);
    const physicalSide = getPhysicalSpreadSide(physicalPageNum) === 'right' ? 'RIGHT/RECTO' : 'LEFT/VERSO';
    visiblePages.push({ page, displayPageNum: visiblePageNum, physicalPageNum, physicalSide });
    if (page.classList?.contains('recto-blank-page')) {
      totalBlankPagesInserted += 1;
    }
    const startType = classifyRectoStartPage(page);
    if (!startType) {
      previousVisiblePage = page;
      return;
    }
    const pageId = safeString(page.dataset.pageId || page.id || '');
    const isOpeningCover = visiblePageNum === 1 && pageId.startsWith('cover--');
    if (isOpeningCover) {
      previousVisiblePage = page;
      return;
    }

    const title = safeString(page.dataset.entryTitle || '').trim() || 'Untitled';
    const pass = isRectoPhysicalPage(physicalPageNum);
    const result = pass ? 'PASS' : 'FAIL';
    const legacyPass = isRectoLegacyOffsetPage(visiblePageNum);
    if (!legacyPass) legacyFailures += 1;
    if (legacyPass !== pass) physicalVsLegacyDisagreements += 1;

    if (previousVisiblePage && previousVisiblePage.classList?.contains('recto-blank-page') && pass) {
      redundantBlankInsertions += 1;
    }

    const record = {
      title,
      renderedPageIndex: visiblePageNum,
      physicalPageIndex: physicalPageNum,
      physicalSpreadSide: physicalSide,
      result
    };

    if (startType.type === 'recipe') {
      recipes.push(record);
    } else {
      dividers.push(record);
    }

    if (!pass) {
      violations.push({
        type: startType.type,
        label: startType.label,
        title,
        startPage: visiblePageNum,
        physicalPageIndex: physicalPageNum,
        physicalSpreadSide: physicalSide,
        result
      });
    }
    previousVisiblePage = page;
  });

  const recipesFailing = recipes.filter(item => item.result === 'FAIL').length;
  const dividersFailing = dividers.filter(item => item.result === 'FAIL').length;
  const remainingFailures = recipesFailing + dividersFailing;

  const coverRecord = visiblePages.find(item => item.page.classList?.contains('cover-template'));
  const firstInteriorPages = visiblePages
    .filter(item => !item.page.classList?.contains('cover-template') && !item.page.classList?.contains('front-cover-spacer-page'))
    .slice(0, 10)
    .map(item => ({
      title: safeString(item.page.dataset.entryTitle || '').trim() || safeString(item.page.id || 'Untitled'),
      renderedPageIndex: item.displayPageNum,
      physicalPageIndex: item.physicalPageNum,
      physicalSpreadSide: item.physicalSide
    }));

  const layoutModel = [];
  if (coverRecord) {
    layoutModel.push({
      type: 'cover',
      title: safeString(coverRecord.page.dataset.entryTitle || '').trim() || 'Cover',
      renderedPageIndex: coverRecord.displayPageNum,
      physicalPageIndex: coverRecord.physicalPageNum,
      physicalSpreadSide: coverRecord.physicalSide,
      rendered: true
    });
  }
  if (BOOK_LAYOUT_CONFIG.includeFrontCoverSpacer) {
    layoutModel.push({
      type: 'front-cover-spacer',
      title: 'Front Cover Spacer',
      renderedPageIndex: BOOK_LAYOUT_CONFIG.renderFrontCoverSpacer ? 2 : null,
      physicalPageIndex: 2,
      physicalSpreadSide: 'LEFT/VERSO',
      rendered: BOOK_LAYOUT_CONFIG.renderFrontCoverSpacer
    });
  }
  firstInteriorPages.forEach(item => {
    layoutModel.push({
      type: 'interior',
      ...item,
      rendered: true
    });
  });

  return {
    recipes,
    dividers,
    layoutModel,
    bookLayout: {
      includeFrontCoverSpacer: BOOK_LAYOUT_CONFIG.includeFrontCoverSpacer,
      renderFrontCoverSpacer: BOOK_LAYOUT_CONFIG.renderFrontCoverSpacer
    },
    totals: {
      recipesChecked: recipes.length,
      dividersChecked: dividers.length,
      recipesFailing,
      dividersFailing,
      totalBlankPagesInserted,
      remainingFailures
    },
    violations,
    rootCauseAnalysis: {
      incorrectParityOrigin: physicalVsLegacyDisagreements > 0,
      incorrectRectoDetection: physicalVsLegacyDisagreements > 0,
      incorrectBlankPageInsertion: redundantBlankInsertions > 0,
      coverInteriorOffsetAssumptions: physicalVsLegacyDisagreements > 0,
      spreadPositionCalculationErrors: false,
      diagnostics: {
        legacyModelFailures: legacyFailures,
        physicalVsLegacyDisagreements,
        redundantBlankInsertions
      }
    }
  };
}
function logRectoVerificationReport(report) {
  console.log('Recto placement audit report (spread-based):');
  console.log(`* Front cover spacer enabled: ${report.bookLayout.includeFrontCoverSpacer}`);
  console.log(`* Front cover spacer rendered: ${report.bookLayout.renderFrontCoverSpacer}`);
  console.log(`* Total recipes checked: ${report.totals.recipesChecked}`);
  console.log(`* Total dividers checked: ${report.totals.dividersChecked}`);
  console.log(`* Recipes failing recto requirements: ${report.totals.recipesFailing}`);
  console.log(`* Dividers failing recto requirements: ${report.totals.dividersFailing}`);
  console.log(`* Total blank pages inserted: ${report.totals.totalBlankPagesInserted}`);
  console.log(`* Remaining failures: ${report.totals.remainingFailures}`);

  report.recipes.forEach(item => {
    console.log(`Recipe: ${item.title}`);
    console.log(`Physical Side: ${item.physicalSpreadSide}`);
    console.log(`Result: ${item.result}`);
    console.log(`Rendered Page Index: ${item.renderedPageIndex}`);
    console.log(`Physical Page Index: ${item.physicalPageIndex}`);
  });

  report.dividers.forEach(item => {
    console.log(`Divider: ${item.title}`);
    console.log(`Physical Side: ${item.physicalSpreadSide}`);
    console.log(`Result: ${item.result}`);
    console.log(`Rendered Page Index: ${item.renderedPageIndex}`);
    console.log(`Physical Page Index: ${item.physicalPageIndex}`);
  });

  report.violations.forEach(item => {
    console.warn(
      `Recto placement violation: ${item.label} "${item.title}" starts on page ${item.startPage} (${item.physicalSpreadSide})`
    );
  });

  console.log('Root cause analysis:');
  console.log(`* Incorrect parity origin: ${report.rootCauseAnalysis.incorrectParityOrigin}`);
  console.log(`* Incorrect recto detection: ${report.rootCauseAnalysis.incorrectRectoDetection}`);
  console.log(`* Incorrect blank page insertion: ${report.rootCauseAnalysis.incorrectBlankPageInsertion}`);
  console.log(`* Cover/interior offset assumptions: ${report.rootCauseAnalysis.coverInteriorOffsetAssumptions}`);
  console.log(`* Spread position calculation errors: ${report.rootCauseAnalysis.spreadPositionCalculationErrors}`);
}
/* AUDIT: suspected unused function — targets #render-status which is absent from index.html; always a silent no-op [High confidence] — manual review required */
function setRenderStatus(state) {
  const el = document.getElementById('render-status');
  if (!el) return;
  if (state === 'ready') {
    el.textContent = '\u2713 Ready to export';
    el.className = 'render-status render-status--ready';
  } else {
    el.textContent = 'Rendering book\u2026';
    el.className = 'render-status render-status--loading';
  }
}

const DISPLAY_PAGE_TYPE_SPREAD_PLACEHOLDER = 'spreadPlaceholder';
const spreadPreviewState = {
  enabled: false,
  overlays: {
    trim: false,
    bleed: false,
    safe: false,
    gutter: false
  }
};

function createSpreadPlaceholderDescriptor(role, isTransparent) {
  return {
    type: DISPLAY_PAGE_TYPE_SPREAD_PLACEHOLDER,
    role: safeString(role || 'interior-auto'),
    transparent: Boolean(isTransparent)
  };
}

function getSpreadSlotSideFromPage(page, displayIndex) {
  const spreadSideToken = safeString(page?.dataset?.spreadSide || '').toLowerCase();
  if (spreadSideToken === 'left' || spreadSideToken === 'right') return spreadSideToken;
  const rectoVersoToken = safeString(page?.dataset?.rectoVerso || '').toLowerCase();
  if (rectoVersoToken === 'recto') return 'right';
  if (rectoVersoToken === 'verso') return 'left';
  return getPhysicalSpreadSide(displayIndex);
}

function sideToRectoVerso(side) {
  return side === 'right' ? 'recto' : 'verso';
}

function getLogicalPageNumberText(page) {
  const footerNum = page?.querySelector?.('.page-footer-number');
  if (footerNum) return safeString(footerNum.textContent).trim();
  return '';
}

function inferPageType(page, displayIndex, totalCount) {
  if (!page) return 'empty';
  if (page.classList?.contains('recto-blank-page')) return 'intentionally-left-blank';
  if (page.classList?.contains('front-cover-spacer-page')) return 'front-cover-spacer';
  if (page.classList?.contains('chapter-divider-page')) return 'chapter-divider';
  if (page.classList?.contains('toc-page')) return 'toc';
  if (safeString(page.id).startsWith('index--')) return 'index';
  if (safeString(page.id).startsWith('content--')) return 'content';
  if (safeString(page.id).startsWith('recipe--') && /--p\d+$/i.test(page.id)) return 'recipe-page';
  if (safeString(page.id).startsWith('recipe--')) return 'recipe-start';
  if (safeString(page.id).startsWith('chapter--')) return 'chapter-start';
  if (page.classList?.contains('cover-template')) {
    if (displayIndex === 1) return 'front-cover';
    if (displayIndex === totalCount) return 'back-cover';
    return 'cover';
  }
  return safeString(page.dataset?.entryTitle || page.id || 'page').trim() || 'page';
}

function getExpectedRectoVerso(page, displayIndex, totalCount) {
  if (!page) return '';
  if (page.classList?.contains('recto-blank-page')) return 'verso';
  if (page.classList?.contains('cover-template') && displayIndex === 1) return 'recto';
  if (page.classList?.contains('cover-template') && displayIndex === totalCount) return 'verso';
  const startType = classifyRectoStartPage(page);
  if (startType && startType.type === 'recipe') return 'recto';
  if (startType && startType.type === 'divider') return 'recto';
  return '';
}

function createSpreadDebugOverlay(meta) {
  const overlay = document.createElement('div');
  overlay.className = 'spread-debug-overlay';
  const expectedText = meta.expectedSide
    ? meta.expectedSide
    : 'n/a';
  overlay.innerHTML = [
    `<div>display index: ${meta.displayIndex}</div>`,
    `<div>physical index: ${meta.physicalIndex}</div>`,
    `<div>logical page number: ${meta.logicalPageNumber || 'n/a'}</div>`,
    `<div>page type: ${meta.pageType}</div>`,
    `<div>calculated side: ${meta.calculatedSide}</div>`,
    `<div>expected side: ${expectedText}</div>`
  ].join('');
  return overlay;
}

function buildBookReferenceSignature(book) {
  if (!book) return '';
  const tocSignature = Array.from(book.querySelectorAll('.toc-meta'))
    .map(node => safeString(node.textContent).trim())
    .join('|');
  const indexSignature = Array.from(book.querySelectorAll(':scope > section.page[id^="index--"]'))
    .map(node => safeString(node.id))
    .join('|');
  return `${tocSignature}::${indexSignature}`;
}

function runSpreadAudit(logicalPages, spreadPairs, book, signatureBefore) {
  const allPages = logicalPages || [];
  const pageMetaMap = new Map();
  allPages.forEach((page, idx) => {
    const displayIndex = idx + 1;
    const physicalIndex = Number(page.dataset.physicalPageIndex) || displayIndex;
    const calculatedSide = sideToRectoVerso(getSpreadSlotSideFromPage(page, displayIndex));
    const expectedSide = getExpectedRectoVerso(page, displayIndex, allPages.length);
    pageMetaMap.set(page, { displayIndex, physicalIndex, calculatedSide, expectedSide });
  });

  const frontCover = allPages[0] || null;
  const openingSpread = spreadPairs[0] || null;
  const frontCoverRightHand = Boolean(openingSpread && openingSpread.rightPage === frontCover);

  let blanksLeftHand = true;
  let chapterStartsRightHand = true;
  let recipeStartsRightHand = true;

  spreadPairs.forEach(pair => {
    const checks = [
      { page: pair.leftPage, side: 'left' },
      { page: pair.rightPage, side: 'right' }
    ];
    checks.forEach(({ page, side }) => {
      if (!page || page.type === DISPLAY_PAGE_TYPE_SPREAD_PLACEHOLDER) return;
      const meta = pageMetaMap.get(page);
      if (page.classList?.contains('recto-blank-page') && side !== 'left') {
        blanksLeftHand = false;
      }
      const startType = classifyRectoStartPage(page);
      if (startType?.type === 'divider' && side !== 'right') {
        chapterStartsRightHand = false;
      }
      if (startType?.type === 'recipe' && side !== 'right') {
        recipeStartsRightHand = false;
      }
      if (meta?.expectedSide === 'verso' && side !== 'left') {
        blanksLeftHand = false;
      }
    });
  });

  const numberingUnshifted = allPages.every((page, idx) => {
    const expectedPhysical = getPhysicalPageIndexFromDisplayIndex(idx + 1);
    const currentPhysical = Number(page.dataset.physicalPageIndex);
    return currentPhysical === expectedPhysical;
  });

  const signatureAfter = buildBookReferenceSignature(book);
  const referencesUnchanged = signatureBefore === signatureAfter;

  const report = {
    checks: {
      frontCoverRightHand,
      intentionallyLeftBlankPagesLeftHand: blanksLeftHand,
      chapterStartsRightHand,
      recipeStartsRightHand,
      noPageNumbersShifted: numberingUnshifted,
      tocIndexReferencesUnchanged: referencesUnchanged
    },
    passed: frontCoverRightHand && blanksLeftHand && chapterStartsRightHand && recipeStartsRightHand && numberingUnshifted && referencesUnchanged
  };

  console.log('[Spread Audit]', report);
  window.__spreadAuditReport = report;
  return report;
}

function getLogicalRenderablePages(book) {
  if (!book) return [];
  return Array.from(book.querySelectorAll(':scope > section.page')).filter(page => isPageVisibleForRender(page));
}

function buildSpreadPairs(logicalPages) {
  const spreads = [];
  if (!Array.isArray(logicalPages) || logicalPages.length === 0) return spreads;

  const frontCover = logicalPages[0] || null;
  const backCover = logicalPages.length > 1 ? logicalPages[logicalPages.length - 1] : null;
  const interiorPages = logicalPages.length > 2
    ? logicalPages.slice(1, logicalPages.length - 1)
    : [];

  spreads.push({
    leftPage: createSpreadPlaceholderDescriptor('opening-leading', true),
    rightPage: frontCover,
    spreadIndex: spreads.length + 1
  });

  let pendingLeft = null;
  let pendingRight = null;

  const flushInteriorSpread = () => {
    if (!pendingLeft && !pendingRight) return;
    spreads.push({
      leftPage: pendingLeft || createSpreadPlaceholderDescriptor('interior-auto', true),
      rightPage: pendingRight || createSpreadPlaceholderDescriptor('interior-auto', true),
      spreadIndex: spreads.length + 1
    });
    pendingLeft = null;
    pendingRight = null;
  };

  interiorPages.forEach((page, idx) => {
    const displayIndex = idx + 2;
    const slotSide = getSpreadSlotSideFromPage(page, displayIndex);
    if (slotSide === 'left') {
      if (pendingLeft) flushInteriorSpread();
      pendingLeft = page;
      if (pendingLeft && pendingRight) flushInteriorSpread();
      return;
    }
    if (pendingRight) flushInteriorSpread();
    pendingRight = page;
    if (pendingLeft && pendingRight) flushInteriorSpread();
  });

  flushInteriorSpread();

  if (backCover && backCover !== frontCover) {
    spreads.push({
      leftPage: backCover,
      rightPage: createSpreadPlaceholderDescriptor('closing-trailing', false),
      spreadIndex: spreads.length + 1
    });
  }

  return spreads;
}

function createSpreadPlaceholderNode(position, descriptor) {
  const page = document.createElement('section');
  page.className = 'page spread-placeholder-page';
  page.dataset.pageType = DISPLAY_PAGE_TYPE_SPREAD_PLACEHOLDER;
  page.dataset.spreadPlaceholder = '1';
  page.dataset.spreadPosition = position;
  page.dataset.spreadPlaceholderRole = safeString(descriptor?.role || 'interior-auto');
  if (descriptor?.transparent) page.classList.add('spread-placeholder-transparent');
  page.setAttribute('aria-label', 'Spread placeholder');

  const forceMarker = document.createElement('span');
  forceMarker.className = 'spread-placeholder-force';
  forceMarker.setAttribute('aria-hidden', 'true');
  forceMarker.textContent = '\u00a0';
  page.appendChild(forceMarker);

  if (!descriptor?.transparent) {
    const label = document.createElement('p');
    label.className = 'spread-placeholder-note';
    label.textContent = 'Display placeholder';
    page.appendChild(label);
  }

  return page;
}

function clonePageForSpreadPreview(sourcePage, debugMeta) {
  if (!sourcePage) return null;
  const clone = sourcePage.cloneNode(true);
  clone.classList.add('spread-preview-page-clone');
  clone.dataset.previewClone = '1';
  if (debugMeta) {
    clone.appendChild(createSpreadDebugOverlay(debugMeta));
  }
  return clone;
}

function setSpreadOverlayFlags(container) {
  if (!container) return;
  container.dataset.showTrim = spreadPreviewState.overlays.trim ? '1' : '0';
  container.dataset.showBleed = spreadPreviewState.overlays.bleed ? '1' : '0';
  container.dataset.showSafe = spreadPreviewState.overlays.safe ? '1' : '0';
  container.dataset.showGutter = spreadPreviewState.overlays.gutter ? '1' : '0';
}

function appendSpreadSlot(slot, pageDescriptor, position, pageMetaMap, totalCount) {
  const frame = document.createElement('div');
  frame.className = 'spread-page-frame';
  frame.dataset.spreadSlot = position;

  if (!pageDescriptor) {
    frame.classList.add('spread-page-frame-empty');
    slot.appendChild(frame);
    return null;
  }

  if (pageDescriptor.type === DISPLAY_PAGE_TYPE_SPREAD_PLACEHOLDER) {
    const placeholder = createSpreadPlaceholderNode(position, pageDescriptor);
    placeholder.appendChild(createSpreadDebugOverlay({
      displayIndex: 'n/a',
      physicalIndex: 'n/a',
      logicalPageNumber: 'n/a',
      pageType: DISPLAY_PAGE_TYPE_SPREAD_PLACEHOLDER,
      calculatedSide: sideToRectoVerso(position),
      expectedSide: ''
    }));
    frame.appendChild(placeholder);
    slot.appendChild(frame);
    return placeholder;
  }

  const meta = pageMetaMap.get(pageDescriptor) || {};
  const debugMeta = {
    displayIndex: meta.displayIndex || 'n/a',
    physicalIndex: meta.physicalIndex || 'n/a',
    logicalPageNumber: meta.logicalPageNumber || 'n/a',
    pageType: inferPageType(pageDescriptor, meta.displayIndex || 0, totalCount),
    calculatedSide: meta.calculatedSide || sideToRectoVerso(position),
    expectedSide: meta.expectedSide || ''
  };

  const clone = clonePageForSpreadPreview(pageDescriptor, debugMeta);
  if (clone) frame.appendChild(clone);
  slot.appendChild(frame);
  return pageDescriptor;
}

function renderSpreadPreview(book) {
  const container = document.getElementById('spread-preview-book');
  if (!container) return;

  const logicalPages = getLogicalRenderablePages(book);
  const referenceSignatureBefore = buildBookReferenceSignature(book);
  const spreadPairs = buildSpreadPairs(logicalPages);
  const pageMetaMap = new Map();
  logicalPages.forEach((page, idx) => {
    const displayIndex = idx + 1;
    const physicalIndex = Number(page.dataset.physicalPageIndex) || displayIndex;
    const calculatedSide = sideToRectoVerso(getSpreadSlotSideFromPage(page, displayIndex));
    pageMetaMap.set(page, {
      displayIndex,
      physicalIndex,
      logicalPageNumber: getLogicalPageNumberText(page),
      calculatedSide,
      expectedSide: getExpectedRectoVerso(page, displayIndex, logicalPages.length)
    });
  });

  container.innerHTML = '';
  setSpreadOverlayFlags(container);

  const exposedSpreads = [];
  spreadPairs.forEach(pair => {
    const spreadEl = document.createElement('section');
    spreadEl.className = 'spread-preview-item';
    spreadEl.dataset.spreadIndex = String(pair.spreadIndex);

    const leftSlot = document.createElement('div');
    leftSlot.className = 'spread-page-slot spread-page-slot-left';
    const rightSlot = document.createElement('div');
    rightSlot.className = 'spread-page-slot spread-page-slot-right';

    const leftPage = appendSpreadSlot(leftSlot, pair.leftPage, 'left', pageMetaMap, logicalPages.length);
    const rightPage = appendSpreadSlot(rightSlot, pair.rightPage, 'right', pageMetaMap, logicalPages.length);

    spreadEl.appendChild(leftSlot);
    spreadEl.appendChild(rightSlot);
    container.appendChild(spreadEl);

    exposedSpreads.push({
      leftPage,
      rightPage,
      spreadIndex: pair.spreadIndex
    });
  });

  window.__spreadPreviewSpreads = exposedSpreads;
  runSpreadAudit(logicalPages, spreadPairs, book, referenceSignatureBefore);
}

function teardownSpreadPreview() {
  const container = document.getElementById('spread-preview-book');
  if (!container) return;
  container.innerHTML = '';
  window.__spreadPreviewSpreads = [];
}

function syncSpreadPreviewMode(book) {
  const body = document.body;
  const container = document.getElementById('spread-preview-book');
  if (!body) return;

  if (spreadPreviewState.enabled) {
    body.classList.add('spread-preview-enabled');
    if (container) container.hidden = false;
    renderSpreadPreview(book);
    return;
  }

  body.classList.remove('spread-preview-enabled');
  if (container) container.hidden = true;
  teardownSpreadPreview();
}

function initSpreadPreviewControls(book) {
  const spreadToggle = document.getElementById('spread-preview-toggle');
  const overlayTrim = document.getElementById('spread-overlay-trim');
  const overlayBleed = document.getElementById('spread-overlay-bleed');
  const overlaySafe = document.getElementById('spread-overlay-safe');
  const overlayGutter = document.getElementById('spread-overlay-gutter');

  if (!spreadToggle) return;

  spreadToggle.checked = spreadPreviewState.enabled;
  if (overlayTrim) overlayTrim.checked = spreadPreviewState.overlays.trim;
  if (overlayBleed) overlayBleed.checked = spreadPreviewState.overlays.bleed;
  if (overlaySafe) overlaySafe.checked = spreadPreviewState.overlays.safe;
  if (overlayGutter) overlayGutter.checked = spreadPreviewState.overlays.gutter;

  spreadToggle.onchange = () => {
    spreadPreviewState.enabled = Boolean(spreadToggle.checked);
    syncSpreadPreviewMode(book);
  };

  if (overlayTrim) {
    overlayTrim.onchange = () => {
      spreadPreviewState.overlays.trim = Boolean(overlayTrim.checked);
      if (spreadPreviewState.enabled) renderSpreadPreview(book);
    };
  }
  if (overlayBleed) {
    overlayBleed.onchange = () => {
      spreadPreviewState.overlays.bleed = Boolean(overlayBleed.checked);
      if (spreadPreviewState.enabled) renderSpreadPreview(book);
    };
  }
  if (overlaySafe) {
    overlaySafe.onchange = () => {
      spreadPreviewState.overlays.safe = Boolean(overlaySafe.checked);
      if (spreadPreviewState.enabled) renderSpreadPreview(book);
    };
  }
  if (overlayGutter) {
    overlayGutter.onchange = () => {
      spreadPreviewState.overlays.gutter = Boolean(overlayGutter.checked);
      if (spreadPreviewState.enabled) renderSpreadPreview(book);
    };
  }

  syncSpreadPreviewMode(book);
}

async function initManifestRender() {
  pageVisibilityCache.clear();
  setRenderStatus('loading');
  await loadBlockPositionVariationConfig();
  await loadBookLayoutConfig();
  const manifest = await loadManifest();
  if (!manifest.length) return;
  const book = document.getElementById('book');
  const recipeTemplate = document.querySelector('section.page.recipe[style*="display: none"]');
  const coverTemplate = document.querySelector('section.page.cover-template');
  if (!book || !recipeTemplate || !coverTemplate) return;
  const reference = document.querySelector('#reference-guide');
  const referenceCopy = reference ? reference.cloneNode(true) : null;
  // Build page structure from manifest
  const pageStructure = [];
  for (const entry of manifest) {
    if (entry.type === 'cover') pageStructure.push({ type: 'cover', file: entry.file, title: entry.title });
    else if (entry.type === 'chapter-cover') pageStructure.push({ type: 'chapter-cover', file: entry.file, title: entry.title });
    else if (entry.type === 'toc') pageStructure.push({ type: 'toc', title: entry.title });
    else if (entry.type === 'recipe') pageStructure.push({ type: 'recipe', file: entry.file, title: entry.title });
    else if (entry.type === 'content') pageStructure.push({ type: 'content', file: entry.file, title: entry.title });
    else if (entry.type === 'index')   pageStructure.push({ type: 'index',   file: entry.file, title: entry.title });
    else if (entry.type === 'reference') pageStructure.push({ type: 'reference', title: entry.title });
    // else if (entry.type === 'section-divider') pageStructure.push({ type: 'section-divider', file: entry.file, title: entry.title }); // unused: no section-divider entries in manifest; renderSectionDivider() is commented out
    else if (entry.type === 'chapter-divider') pageStructure.push({ type: 'chapter-divider', file: entry.file, title: entry.title });
  }
  book.innerHTML = '';
  const renderedContent = [];
  // Step 1: Render all content (skip TOC for now)
  for (const entry of pageStructure) {
    if (entry.type === 'toc') continue; // Skip TOC entries for now
    let el = null;
    if (entry.type === 'cover' || entry.type === 'chapter-cover') {
      const data = await loadJSON(entry.file);
      if (data) el = renderCover(data, coverTemplate);
    }
    if (entry.type === 'recipe') {
      const data = await loadJSON(entry.file);
      if (data) {
        el = renderRecipe(data, recipeTemplate);
        const recipeName = data?.hero?.title || entry.title || 'Recipe';
        const continuationEl = renderContinuationPage(data, recipeName);
        if (continuationEl) {
          const recipePages = getAllPages(el);
          renderedContent.push({ entry, pages: recipePages });
          renderedContent.push({
            entry: { ...entry, title: `${entry.title} — Field Guide`, type: 'continuation' },
            pages: [continuationEl]
          });
          continue;
        }
      }
    }
    if (entry.type === 'content' || entry.type === 'index') {
      const data = await loadJSON(entry.file);
      if (data) el = renderContent(data);
    }
    if (entry.type === 'reference') {
      el = referenceCopy;
    }
    if (entry.type === 'chapter-divider') {
      // Derive child entries from the manifest: collect all 'content' entries
      // that follow this chapter-divider until the next chapter-level boundary.
      const entryIdx = pageStructure.indexOf(entry);
      const derivedItems = [];
      for (let k = entryIdx + 1; k < pageStructure.length; k++) {
        const next = pageStructure[k];
        if (next.type === 'chapter-cover' || next.type === 'chapter-divider' ||
            next.type === 'cover') break; // 'section-divider' removed: no entries in manifest
        if (next.type === 'content') derivedItems.push(next.title);
      }
      const data = entry.file
        ? await loadJSON(entry.file)
        : { chapter: entry.title, title: entry.title, items: derivedItems };
      if (data) {
        el = renderChapterDivider(data, derivedItems);
      }
    }
    if (el) {
      const pages = getAllPages(el);
      renderedContent.push({ entry, pages });
    }
  }
  const renderedWithSpacer = injectFrontCoverSpacerItem(renderedContent);
  const baseRenderedContent = renderedWithSpacer.slice();
  const rectoAlignedContent = alignRenderedContentToRecto(baseRenderedContent, pageStructure);
  renderedContent.length = 0;
  renderedContent.push(...rectoAlignedContent);
  // Step 1b: Assign stable page IDs; detect and log duplicate slugs
  const entryIdMap = new Map(); // entry object → stable base id
  const _usedPageIds = new Set();
  let currentSectionTitle = '';
  for (const { entry, pages } of renderedContent) {
    let baseId = buildEntryPageId(entry);
    if (_usedPageIds.has(baseId)) {
      let n = 2;
      while (_usedPageIds.has(`${baseId}--${n}`)) n++;
      console.warn(`[IDs] Duplicate page ID "${baseId}" for "${entry.title}" (${entry.file || entry.type}) — assigned "${baseId}--${n}"`);
      baseId = `${baseId}--${n}`;
    }
    if (
  entry.type === 'chapter-cover' ||
  entry.type === 'chapter-divider'
) {
  currentSectionTitle = entry.title;
}
pages.forEach(page => {
  if (entry.type === 'recto-blank') {
    page.dataset.entryTitle = '';
    page.dataset.section = '';
    return;
  }
  page.dataset.entryTitle = safeString(entry.title || '');
  page.dataset.section = currentSectionTitle;
});
    _usedPageIds.add(baseId);
    entryIdMap.set(entry, baseId);
    assignPageIds(pages, baseId);
  }
  // Step 2: Build page map with actual page numbers
  const pageMap = [];
  let pageNum = 1;
  const entryToPageMap = {}; // Maps entry title to starting page number
  for (const { entry, pages } of renderedContent) {
    const visiblePages = (pages || []).filter(page => isPageVisibleForRender(page));
    if (entry.type !== 'continuation') {
      entryToPageMap[entry.title] = pageNum;
    }
    for (const page of visiblePages) {
      pageMap.push({ page, entry, startPage: pageNum });
      pageNum++;
    }
  }
  // Step 3: Generate TOC with accurate page numbers
  const tocPages = buildTOC(pageStructure, entryToPageMap, pageNum, entryIdMap);
  // Apply TOC page offset: entryToPageMap was built before TOC pages were
  // inserted into the book. Every page number (except the front cover at 1)
  // is short by tocPages.length. Patch the rendered .toc-meta text directly.
  const tocOffset = tocPages.length;
  if (tocOffset > 0) {
    tocPages.forEach(tocPage => {
      tocPage.querySelectorAll('.toc-meta').forEach(meta => {
        const val = parseInt(meta.textContent, 10);
        if (!isNaN(val)) meta.textContent = String(val + tocOffset);
      });
    });
  }
  // Assign stable ids to TOC pages
  tocPages.forEach((page, i) => {
    page.id = i === 0 ? 'toc' : `toc--p${i + 1}`;
  });
  // TOC pages are generated outside renderedContent, so inherit front-matter
  // section metadata explicitly to ensure normal footer section rendering.
  const frontMatterSectionTitle = safeString(
    pageStructure.find(entry => entry.type === 'chapter-cover')?.title || ''
  );
  if (frontMatterSectionTitle) {
    tocPages.forEach(page => {
      page.dataset.section = frontMatterSectionTitle;
      page.dataset.entryTitle = 'Table of Contents';
    });
  }
// Step 4: Assemble final book
book.innerHTML = '';
const tocIndex = pageStructure.findIndex(entry => entry.type === 'toc');
let tocInserted = false;
for (const item of renderedContent) {
const itemIndex = pageStructure.indexOf(item.entry);
if (!tocInserted && tocIndex !== -1 && itemIndex > tocIndex) {
tocPages.forEach(tocPage => book.appendChild(tocPage));
tocInserted = true;
}
item.pages.forEach(page => book.appendChild(page));
}
if (!tocInserted) {
tocPages.forEach(tocPage => book.appendChild(tocPage));
}
  // Step 5: Number all pages
  // Display logic only:
  // - Front matter (before Field Cooking Philosophy) uses lowercase Roman numerals.
  // - Main content restarts at Arabic 1 on Field Cooking Philosophy.
  // Chapter-divider pages are display:none and excluded from PDF — no footer assigned.
  // Cover pages are still counted in main-content progression, but their footer
  // remains hidden to preserve existing behavior.
  const allPages = Array.from(book.querySelectorAll('section.page'));
  const mainStartId = 'content--field-philosophy';
  let mainStartIndex = allPages.findIndex(page => page.id === mainStartId);
  if (mainStartIndex === -1) {
    mainStartIndex = allPages.findIndex(page => {
      const heading = page.querySelector('.page-title');
      return safeString(heading?.textContent).trim() === 'Field Cooking Philosophy';
    });
  }
  let frontMatterNum = 0;
  let mainContentNum = 1;
  let printedPageIndex = 0;
  allPages.forEach((page, pageIndex) => {
    if (!isPageVisibleForRender(page)) {
      return;
    }

    printedPageIndex += 1;
    const physicalPageIndex = getPhysicalPageIndexFromDisplayIndex(printedPageIndex);
    const spreadSide = getPhysicalSpreadSide(physicalPageIndex);
    page.dataset.footerParity = spreadSide === 'left' ? 'even' : 'odd';
  page.dataset.physicalPageIndex = String(physicalPageIndex);
  page.dataset.spreadSide = spreadSide;
  page.dataset.rectoVerso = spreadSide === 'right' ? 'recto' : 'verso';

    const isCoverPage = page.classList.contains('cover-template') || page.classList.contains('front-cover-spacer-page');
    const isFrontMatter = mainStartIndex !== -1 && pageIndex < mainStartIndex;
    page.dataset.footerPhase = isFrontMatter ? 'front' : 'main';

    if (isFrontMatter) {
      if (!isCoverPage) {
        frontMatterNum += 1;
        addPageFooter(page, toLowerRoman(frontMatterNum));
      }
      return;
    }

    if (!isCoverPage) {
      addPageFooter(page, mainContentNum);
    }
    mainContentNum += 1;
  });
  const rectoReport = buildRectoVerificationReport(book);
  window.__rectoParityReport = rectoReport;
  window.__rectoReportReady = true;
  logRectoVerificationReport(rectoReport);
  // Step 6: Calibrate variation card header zones to match the PNG header band.
  // background-size: 100% 100% means the band (23.1% of image height) is always
  // 23.1% of the card's rendered height. A fixed pixel value only works at one
  // specific card height. Instead, derive the correct header height per card:
  //   headerH / (headerH + bodyH) = 0.231
  //   → headerH = (0.231 / 0.769) × bodyH = 0.3004 × bodyH
  // Minimum 38px = 23.1% of the 165px CSS min-height; covers very short cards.
  book.querySelectorAll('.variation-section').forEach(card => {
    const body = card.querySelector('.variation-card-body');
    if (!body) return;
    const bodyH = body.scrollHeight;
    const headerH = Math.max(Math.round(bodyH * 0.3004), 38);
    card.style.setProperty('--vc-header-height', headerH + 'px');
  });
  // Step 7: Apply deterministic paper-slip variation to callouts and variation cards
  applyCardPositionVariation();
  applyCalloutWearVariation();
  // applyCalloutEdgeWear(); — disabled (PNG mask approach did not render correctly)
  applyTopoEdges(document);
  // Step 8: Apply deterministic handwritten visual variation to all quote elements
  applyHandwrittenVariation();
  // Step 9: Apply divider PNG variation to TOC lists, recipe meta spans, and recipe steps
  applyInlineDividers();
  // Step 10: Wire spread preview presentation mode (display-only).
  initSpreadPreviewControls(book);
  setRenderStatus('ready');
}
// Build dynamic table of contents with proper pagination
function buildTOC(pageStructure, entryToPageMap, nextPageNum, entryIdMap) {
  // Build hierarchical TOC: chapter-covers as parents, content as children
  const chapters = [];
  let currentChapter = null;
  // Skip first entry (front cover)
  for (let i = 1; i < pageStructure.length; i++) {
    const entry = pageStructure[i];
    if (entry.type === 'toc') continue; // Skip TOC entries
    if (entry.type === 'recipe') continue; // Skip recipes
    if (entry.type === 'continuation') continue; // Skip continuation pages
    if (entry.type === 'reference') continue; // Skip reference
    if (entry.type === 'index') continue; // Skip generated index pages (kept out of TOC by design)
    if (entry.type === 'chapter-cover' || entry.type === 'chapter-divider') { // section-divider removed: no entries in manifest
      // Start new chapter
      currentChapter = {
        title: entry.title,
        pageNum: entryToPageMap[entry.title],
        id: entryIdMap ? entryIdMap.get(entry) : null,
        items: []
      };
      chapters.push(currentChapter);
    } else if (entry.type === 'content' && currentChapter) {
      // Add content to current chapter
      currentChapter.items.push({
        title: entry.title,
        pageNum: entryToPageMap[entry.title],
        id: entryIdMap ? entryIdMap.get(entry) : null
      });
    }
  }
  // ── Footer-safe content area (mirrors renderContent) ────────────────────
  // Same 956px limit: page 1056px, footer top ~986px, 30px visual buffer.
  // wrapper.scrollHeight includes 40px top + 40px bottom padding.
  const WRAPPER_MAX_HEIGHT = 956; // 1056px page − 70px footer zone − 30px buffer
  // Persistent item counter across all pages
  let globalItemCounter = 0;
  // Temporary measurement container.
  // Do NOT override :root CSS custom properties — let the browser use the
  // actual computed values so measured heights match rendered heights.
  const tempContainer = document.createElement('div');
  tempContainer.style.position = 'fixed';
  tempContainer.style.top = '0';
  tempContainer.style.left = '0';
  tempContainer.style.width = '816px';
  tempContainer.style.visibility = 'hidden';
  tempContainer.style.pointerEvents = 'none';
  document.body.appendChild(tempContainer);
  const tocPages = [];
  let currentPageWrapper = null;
  let currentPageChapters = [];
  let pageItemCountStart = 0;
  function startNewTOCPage() {
    if (currentPageWrapper) {
      tempContainer.innerHTML = '';
    }
    const page = document.createElement('section');
    page.className = 'page';
    page.style.position = 'static';
    page.style.height = 'auto';
    const wrapper = document.createElement('div');
    wrapper.style.padding = '40px';
    page.appendChild(wrapper);
    tempContainer.appendChild(page);
    return { page, wrapper };
  }
  // Start first TOC page
  let { page: currentPage, wrapper: currentWrapper } = startNewTOCPage();
  currentPageWrapper = currentWrapper;
  // Add title to first page
  const titleIndex = tocPages.length;
  const title = document.createElement('h1');
  title.className = 'page-title';
  title.textContent = `Table of Contents${titleIndex > 0 ? ` (Page ${titleIndex + 1})` : ''}`;
  currentPageWrapper.appendChild(title);
  // Add all chapters with pagination
  for (let chIdx = 0; chIdx < chapters.length; chIdx++) {
    const chapter = chapters[chIdx];
    // Skip chapters with no visible label and no items (e.g. Back Cover).
    // Front Cover is already excluded by starting the loop at i=1 above;
    // Back Cover has an empty title and zero items, so suppress it here to
    // prevent an empty toc-section-label / toc-list from being emitted.
    if (!chapter.title && chapter.items.length === 0) continue;
    // Create chapter section
    const sectionDiv = document.createElement('div');
    sectionDiv.style.breakInside = 'avoid';
    sectionDiv.style.pageBreakInside = 'avoid';
    const sectionLabel = document.createElement('div');
    sectionLabel.className = 'toc-section-label';
    if (chapter.id) {
      const a = document.createElement('a');
      a.href = `#${chapter.id}`;
      a.className = 'toc-anchor';
      a.textContent = chapter.title;
      sectionLabel.appendChild(a);
    } else {
      sectionLabel.textContent = chapter.title;
    }
    sectionDiv.appendChild(sectionLabel);
    const list = document.createElement('ol');
    list.className = 'toc-list';
    // Start counting from where we left off on previous page
    list.style.counterReset = `toc ${globalItemCounter}`;
    chapter.items.forEach(item => {
      const li = document.createElement('li');
      li.className = 'toc-item';
      const link = document.createElement('span');
      link.className = 'toc-link';
      if (item.id) {
        const a = document.createElement('a');
        a.href = `#${item.id}`;
        a.className = 'toc-anchor';
        a.textContent = item.title;
        link.appendChild(a);
      } else {
        link.textContent = item.title;
      }
      const meta = document.createElement('span');
      meta.className = 'toc-meta';
      meta.textContent = item.pageNum;
      li.appendChild(link);
      li.appendChild(meta);
      list.appendChild(li);
      globalItemCounter++;
    });
    sectionDiv.appendChild(list);
    // Try adding chapter to current page
    currentPageWrapper.appendChild(sectionDiv);
    // Check wrapper height
    const wrapperHeight = currentPageWrapper.scrollHeight;
    if (wrapperHeight > WRAPPER_MAX_HEIGHT) {
      // Overflow! Remove the chapter section
      currentPageWrapper.removeChild(sectionDiv);
      // If current page has content, save it and start new page
      if (currentPageWrapper.children.length > 1) { // Title + at least one chapter
        // Save current page
        tocPages.push({ page: currentPage, wrapper: currentPageWrapper });
        // Start new page
        const { page: newPage, wrapper: newWrapper } = startNewTOCPage();
        currentPage = newPage;
        currentPageWrapper = newWrapper;
        // Add title to new page
        const newTitle = document.createElement('h1');
        newTitle.className = 'page-title';
        newTitle.textContent = `Table of Contents (Page ${tocPages.length + 1})`;
        currentPageWrapper.appendChild(newTitle);
        // Add the chapter that didn't fit
        currentPageWrapper.appendChild(sectionDiv);
      } else {
        // Chapter is too big for a page on its own, keep it anyway
        currentPageWrapper.appendChild(sectionDiv);
      }
    }
  }
  // Add final page
  if (currentPageWrapper && currentPageWrapper.children.length > 1) {
    tocPages.push({ page: currentPage, wrapper: currentPageWrapper });
  }
  // Clean up temp container
  document.body.removeChild(tempContainer);
  // Reset all pages to fixed height and return
  return tocPages.map(({ page }) => {
    page.style.height = '1056px';
    page.style.position = 'relative';
    return page;
  });
}
// Apply deterministic divider variation to inline separator elements:
// .toc-list (footer), .meta span (recipe stats), .right ol li (recipe steps).
// Must be called after all pages are inserted into the DOM so that
// getBoundingClientRect() returns accurate widths.
function applyInlineDividers() {
  const masterWidth = 3622;
  function applyItemDivider(el, index, seedExtra) {
    const rect = el.getBoundingClientRect();
    const width = Math.round(Math.max(rect.width || 200, 60));
    const seedText = [
      el.textContent?.trim().slice(0, 40),
      el.closest('[id]')?.id || '',
      seedExtra,
      index
    ].filter(Boolean).join('|');
    const seed = _hwHashString(seedText || `item-divider-${index}`);
    const rng = _hwSeededRng(seed);
    const maxCrop = Math.max(0, masterWidth - width);
    const cropX = -Math.round(rng() * maxCrop);
    el.style.setProperty('--divider-width', `${width}px`);
    el.style.setProperty('--divider-bg-x', `${cropX}px`);
    el.style.setProperty('--divider-bg-y', 'center');
  }
  document.querySelectorAll('.toc-list').forEach((el, i) => {
    applyItemDivider(el, i, 'toc-list');
  });
  document.querySelectorAll('.meta span').forEach((el, i) => {
    applyItemDivider(el, i, 'meta-span');
  });
  document.querySelectorAll('.right ol li:not(:last-child)').forEach((el, i) => {
    applyItemDivider(el, i, 'step');
  });
}
// -----------------------------
// INIT
// -----------------------------
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initManifestRender);
} else {
  initManifestRender();
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-block-id]");
  if (!el) return;
  const id = el.dataset.blockId;
  const entry = window.__BLOCK_INDEX[id];
  if (!entry) {
    console.warn("Clicked block not in index:", id);
    return;
  }
  startInlineEditor(el, id);
});
function startInlineEditor(el, id) {
  let committed = false;
  const entry = window.__BLOCK_INDEX[id];
  if (!entry) return;

  const block = entry.ref;
  let originalValue = "";
  let isJSON = false;

  switch (block.type) {
    case "intro":
    case "paragraph":
    case "callout":
    case "quote":
      originalValue = block.text ?? "";
      break;
    case "section":
      originalValue = block.content ?? "";
      break;
    case "subsection":
      originalValue = block.title ?? "";
      break;
    case "list":
      originalValue = block.heading ?? "";
      break;
    case "checklist":
      originalValue = JSON.stringify(block.items ?? [], null, 2);
      isJSON = true;
      break;
    case "table":
      const tableData = {
        headers: block.headers ?? [],
        rows: block.rows ?? []
      };
      originalValue = JSON.stringify(tableData, null, 2);
      isJSON = true;
      break;
    case "image":
      const imageData = {
        alt: block.alt ?? "",
        caption: block.caption ?? ""
      };
      originalValue = JSON.stringify(imageData, null, 2);
      isJSON = true;
      break;
    case "spacer":
      originalValue = block.height ?? "16px";
      break;
    default:
      console.warn("Inline editor doesn't support:", block.type);
      return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = originalValue;
  textarea.className = "block-inline-editor";
  const minHeight = isJSON ? "200px" : "80px";
  textarea.style.cssText = `width: 100%; min-height: ${minHeight}; padding: 8px; font: ${isJSON ? 'monospace' : 'inherit'}; border: 2px solid #d4a574; border-radius: 4px; background-color: #fefdf8; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); font-size: ${isJSON ? '12px' : 'inherit'};`;

  el.style.display = "none";
  el.after(textarea);

  const statusEl = document.createElement("div");
  statusEl.style.cssText = "font-size: 12px; color: #666; margin-top: 4px; min-height: 16px;";
  const hint = isJSON ? "Edit JSON data (Ctrl+Enter to save, Esc to cancel)" : "Editing... (Ctrl+Enter to save, Esc to cancel)";
  statusEl.textContent = hint;
  textarea.after(statusEl);

  textarea.focus();
  textarea.select();

  function cleanup() {
    textarea.remove();
    statusEl.remove();
    el.style.display = "";
  }

  async function commit() {
    if (committed) return;
    committed = true;

    let newValue = textarea.value;
    
    // Validate JSON if needed
    if (isJSON) {
      try {
        JSON.parse(newValue);
      } catch (e) {
        statusEl.textContent = "Error: Invalid JSON - " + e.message;
        statusEl.style.color = "#c53030";
        textarea.disabled = false;
        committed = false;
        return;
      }
    }
    
    if (newValue === originalValue) {
      statusEl.textContent = "No changes";
      setTimeout(cleanup, 1000);
      return;
    }

    statusEl.textContent = "Saving...";
    textarea.disabled = true;

    try {
      await saveBlock(id, newValue, isJSON);
      statusEl.textContent = "Saved successfully!";
      setTimeout(cleanup, 1500);
    } catch (error) {
      statusEl.textContent = "Error: " + error.message;
      statusEl.style.color = "#c53030";
      textarea.disabled = false;
      committed = false;
    }
  }

  textarea.addEventListener("blur", () => {
    setTimeout(() => commit(), 0);
  });

  textarea.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.ctrlKey) {
      e.preventDefault();
      commit();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      cleanup();
    }
  });
}
// ========================================
// BLOCK MUTATION HELPERS
// ========================================

function applyBlockValue(block, value, isJSON = false) {
  if (isJSON) {
    try {
      const parsed = JSON.parse(value);
      switch (block.type) {
        case "checklist":
          if (Array.isArray(parsed)) {
            block.items = parsed;
          }
          break;
        case "table":
          if (parsed.headers) block.headers = parsed.headers;
          if (parsed.rows) block.rows = parsed.rows;
          break;
        case "image":
          if (parsed.alt !== undefined) block.alt = parsed.alt;
          if (parsed.caption !== undefined) block.caption = parsed.caption;
          break;
      }
    } catch (e) {
      console.error("Failed to parse JSON:", e);
    }
  } else {
    switch (block.type) {
      case "intro":
      case "paragraph":
      case "callout":
      case "quote":
        block.text = value;
        break;
      case "section":
        block.content = value;
        break;
      case "subsection":
        block.title = value;
        break;
      case "list":
        block.heading = value;
        break;
      case "spacer":
        block.height = value;
        break;
    }
  }
}
function getBlockPath(block) {
  return block.__path || null;
}
async function saveBlock(id, value, isJSON = false) {
  const entry = window.__BLOCK_INDEX[id];
  if (!entry) {
    throw new Error("Block not found in index");
  }

  const block = entry.ref;
  const blockPath = getBlockPath(block);

  if (!blockPath) {
    throw new Error("Cannot determine block path - unable to save");
  }

  // 1. apply local mutation immediately
  applyBlockValue(block, value, isJSON);

  // 2. build patch
  let patchValue = value;
  if (isJSON) {
    patchValue = JSON.parse(value);
  }
  
  const patch = {
    file: entry.file,
    blockId: id,
    type: block.type,
    path: blockPath,
    value: patchValue,
    isJSON: isJSON
  };

  // 3. send to backend
  try {
    const response = await fetch("/api/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || `HTTP ${response.status}`);
    }

    const result = await response.json();
    console.log("Commit successful:", result);

  } catch (error) {
    console.error("Commit failed:", error);
    throw error;
  }

  // 4. mark file as dirty
  const file = window.__DOC.files[entry.file];
  if (file) file.__dirty = true;

  // 5. re-render only this block
  rerenderBlock(id);
}
function rerenderBlock(id) {
  const entry = window.__BLOCK_INDEX[id];
  if (!entry) return;

  const oldEl = document.querySelector(`[data-block-id="${id}"]`);
  if (!oldEl) return;

  const newEl = renderBlock(entry.ref);
  if (!newEl) return;

  oldEl.replaceWith(newEl);
}