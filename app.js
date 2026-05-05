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
  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`Failed: ${path}`);
    return await res.json();
  } catch (e) {
    console.error(e);
    return null;
  }
}
// -----------------------------
// SAFE HELPERS
// -----------------------------
function safeString(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return '';
  return String(v);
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
if (block.marginLeft) el.style.marginLeft = safeString(block.marginLeft);
if (block.marginRight) el.style.marginRight = safeString(block.marginRight);
if (block.width) el.style.width = safeString(block.width);
if (block.maxWidth) el.style.maxWidth = safeString(block.maxWidth);
if (block.minHeight) el.style.minHeight = safeString(block.minHeight);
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
    case 'section-divider': return `section--${entryFileSlug(entry)}`;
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
        li.textContent = safeString(s);
        ol.appendChild(li);
      });
    }
    const note = right.querySelector('.note');
    if (note) note.textContent = safeString(data.content.right.note);
  }
  const quote = el.querySelector('.quote');
  if (quote) quote.textContent = safeString(data?.quote);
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
    const varTitle = document.createElement('h3');
    varTitle.className = 'variation-section-title';
    varTitle.textContent = sanitizeText(variation.title || 'Variation');
    variationSection.appendChild(varTitle);
    // Inner safe writing area: all body content goes inside this wrapper
    const bodyWrapper = document.createElement('div');
    bodyWrapper.className = 'variation-card-body';
    if (variation.content) {
      const varBody = document.createElement('p');
      varBody.className = 'variation-section-body';
      varBody.textContent = sanitizeText(variation.content);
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
            li.textContent = `Add: ${parts.join(' ')}`;
          } else if (action === 'remove') {
            li.textContent = `Remove: ${sanitizeText(change.item || '')}`;
          } else {
            // substitute: item field contains "old -> new"
            li.textContent = sanitizeText(change.item || '').replace(' -> ', ' → ');
          }
          ul.appendChild(li);
        });
        bodyWrapper.appendChild(ul);
      }
      if (Array.isArray(changes.steps) && changes.steps.length > 0) {
        changes.steps.forEach(step => {
          const p = document.createElement('p');
          p.className = 'variation-section-body';
          p.textContent = sanitizeText(step);
          bodyWrapper.appendChild(p);
        });
      }
    }
    if (variation.note) {
      const noteEl = document.createElement('p');
      noteEl.className = 'variation-section-body';
      noteEl.textContent = sanitizeText(variation.note);
      bodyWrapper.appendChild(noteEl);
    }
    variationSection.appendChild(bodyWrapper);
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
  /* AUDIT: unreferenced constant or helper — all FIELD_GUIDE_ICONS values are empty strings; icons never render; constant is vestigial [High confidence] — manual review required */
  const FIELD_GUIDE_ICONS = {
    tips: '',
    tricks: '',
    troubleshooting: '',
    substitutions: '',
    notes: ''
  };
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
  /* AUDIT: supports removed or undocumented structure — sections[] array is built inside renderContinuationPage but never referenced in rendered output [High confidence] — manual review required */
  const sections = [];
  if (normalizeArray(c.tips).length > 0) sections.push({ id: 'fg-tips', label: 'Tips' });
  if (normalizeArray(c.tricks).length > 0) sections.push({ id: 'fg-tricks', label: 'Tricks' });
  if (normalizeArray(c.troubleshooting).length > 0) sections.push({ id: 'fg-troubleshooting', label: 'Troubleshooting' });
  if (normalizeArray(c.notes).length > 0) sections.push({ id: 'fg-notes', label: 'Field Notes' });
  const tips = normalizeArray(c.tips);
  if (tips.length > 0) {
    inner.appendChild(renderContinuationSubsection('fg-tips', FIELD_GUIDE_ICONS.tips, 'Tips', tips, 'recipe-tips'));
  }
  const tricks = normalizeArray(c.tricks);
  if (tricks.length > 0) {
    inner.appendChild(renderContinuationSubsection('fg-tricks', FIELD_GUIDE_ICONS.tricks, 'Tricks', tricks, 'recipe-tricks'));
  }
  const troubleshooting = normalizeArray(c.troubleshooting);
  if (troubleshooting.length > 0) {
    const section = renderContinuationSubsection(
      'fg-troubleshooting',
      FIELD_GUIDE_ICONS.troubleshooting,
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
    inner.appendChild(renderContinuationSubsection('fg-notes', FIELD_GUIDE_ICONS.notes, 'Field Notes', notes, 'recipe-notes'));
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
    heading.textContent = safeString(block.heading);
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
  container.className = `block block-callout callout-${variant}`;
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
  if (block.title) {
  const title = document.createElement('div');
  title.className = 'callout-title';
  title.textContent = safeString(block.title);
  container.appendChild(title);
}

const inner = document.createElement('p');
inner.className = 'callout-text';
setInlineFormattedText(inner, block.text);
container.appendChild(inner);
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
    heading.textContent = safeString(block.heading);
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
    heading.textContent = safeString(block.title);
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
function renderTable(block) {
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
      th.textContent = safeString(header);
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);
  }
  if (Array.isArray(block.rows) && block.rows.length > 0) {
    const tbody = document.createElement('tbody');
    block.rows.forEach(rowData => {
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
    caption.textContent = safeString(block.caption);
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
/* AUDIT: legacy renderer path — zero section-divider entries in data/index.json; CSS sets .page-section-divider { display: none } [High confidence] — manual review required */
function renderSectionDivider(data) {
  const page = document.createElement('section');
  page.className = 'page page-section-divider';
  // Dark vignette overlay (decorative)
  const vignette = document.createElement('div');
  vignette.className = 'sd-vignette';
  vignette.setAttribute('aria-hidden', 'true');
  page.appendChild(vignette);
  // Rounded frame
  const frame = document.createElement('div');
  frame.className = 'sd-frame';
  // Hero illustration
  const heroSrc = safeString(data.heroImage);
  if (heroSrc) {
    const img = document.createElement('img');
    img.className = 'sd-hero-img';
    img.src = heroSrc;
    img.alt = safeString(data.title);
    const heroScale = (data.style && data.style.heroScale != null) ? Number(data.style.heroScale) : 1;
    img.style.setProperty('--sd-hero-scale', heroScale);
    frame.appendChild(img);
  }
  // Section title with CSS underline via ::after
  const title = document.createElement('h1');
  title.className = 'sd-title';
  title.textContent = safeString(data.title);
  frame.appendChild(title);
  page.appendChild(frame);
  // Note card
  if (data.note) {
    const rotation = (data.style && data.style.cardRotation != null) ? Number(data.style.cardRotation) : -2.5;
    const offsetX = (data.style && data.style.cardOffsetX != null) ? Number(data.style.cardOffsetX) : 0;
    const offsetY = (data.style && data.style.cardOffsetY != null) ? Number(data.style.cardOffsetY) : 0;
    const card = document.createElement('div');
    card.className = 'sd-notecard';
    card.style.setProperty('--sd-card-rotation', `${rotation}deg`);
    card.style.setProperty('--sd-card-offset-x', `${offsetX}px`);
    card.style.setProperty('--sd-card-offset-y', `${offsetY}px`);
    if (data.note.title) {
      const heading = document.createElement('p');
      heading.className = 'sd-notecard-heading';
      heading.textContent = safeString(data.note.title);
      card.appendChild(heading);
    }
    if (Array.isArray(data.note.items)) {
      const ul = document.createElement('ul');
      ul.className = 'sd-notecard-list';
      data.note.items.forEach(item => {
        const li = document.createElement('li');
        li.textContent = safeString(item);
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }
    // Folded corner at bottom-right (decorative)
    const corner = document.createElement('div');
    corner.className = 'sd-notecard-corner';
    corner.setAttribute('aria-hidden', 'true');
    card.appendChild(corner);
    page.appendChild(card);
  }
  return page;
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
    // Folded corner decoration — shared .sd-notecard-corner component class (decorative)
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
      h1.textContent = safeString(data.title);
      currentPageWrapper.appendChild(h1);
    }
    // Add all blocks with pagination
    data.blocks.forEach((block) => {
      const blockEl = renderBlock(block);
      if (!blockEl) return;
      // Add to current page
      currentPageWrapper.appendChild(blockEl);
      // Check wrapper height against the footer-safe limit
      const wrapperHeight = currentPageWrapper.scrollHeight;
      if (wrapperHeight > WRAPPER_MAX_HEIGHT) {
        // Overflow — remove the block from the current page
        currentPageWrapper.removeChild(blockEl);
        if (currentPageWrapper.children.length > 0) {
          // Defer block to a new page
          console.info(
            `[pagination] Deferred "${block.type}" block to new page in "${safeString(data.title)}" ` +
            `(page ${pageCount}: ${wrapperHeight}px > ${WRAPPER_MAX_HEIGHT}px limit)`
          );
          startNewPage();
          currentPageWrapper.appendChild(blockEl);
          // Warn if the block alone already exceeds the safe limit
          if (currentPageWrapper.scrollHeight > WRAPPER_MAX_HEIGHT) {
            console.warn(
              `[pagination] Oversized block: "${block.type}" in "${safeString(data.title)}" ` +
              `measures ${currentPageWrapper.scrollHeight}px, which exceeds the ` +
              `${WRAPPER_MAX_HEIGHT}px footer-safe limit on its own page. ` +
              `Content may overlap the footer or be clipped.`
            );
          }
        } else {
          // Block is too big for a page on its own — keep it and warn
          currentPageWrapper.appendChild(blockEl);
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
      h1.textContent = safeString(data.title);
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
// -----------------------------
// HANDWRITTEN VARIATION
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
// See docs/handwritten-quotes.md for full tuning guide.
const HW_VARIATION_CONFIG = {
  // Intensity presets: each value controls the strength of one effect component.
  // Production ranges (visible but tasteful):
  //   arcStrength:      ±2 – ±5 px line arc influence
  //   wordRotation:     ±0.35 – ±0.9 deg per-word noise
  //   wordShiftY:       ±0.6 – ±1.5 px per-word y-noise
  //   wordShiftX:       ±0.4 – ±1.0 px per-word x-noise
  //   lineDriftStrength: 0.25 – 0.55 (fraction of arcStrength applied as linear drift)
  presets: {
    light: {
      arcStrength:      2.5,   // max px baseline arc influence on y (sine envelope)
      arcTangentFactor: 0.40,  // fraction of arc slope applied as per-word rotation
      wordRotation:     0.70,  // max ±deg random rotation per word
      wordShiftY:       1.0,   // max ±px random y-noise per word
      wordShiftX:       0.60,  // max ±px random x-noise per word
      letterSpacing:    0.018, // max ±em letter-spacing variation
      scaleRange:       0.016, // max ±fraction scale variation
      bleedOpacity:     0.16,
      bleedBlur:        '0.55px',
      bleedOffset:      '0.30px',
      pressureStrength: 0.50,  // how strongly pressure modulates bleed/ink (0=flat, 1=full)
      lineDriftStrength: 0.35, // subtle linear y-drift added to each line's arc
    },
    medium: {
      arcStrength:      4.0,
      arcTangentFactor: 0.55,
      wordRotation:     1.1,
      wordShiftY:       1.5,
      wordShiftX:       0.90,
      letterSpacing:    0.024,
      scaleRange:       0.020,
      bleedOpacity:     0.22,
      bleedBlur:        '0.75px',
      bleedOffset:      '0.40px',
      pressureStrength: 0.60,
      lineDriftStrength: 0.45,
    },
    rough: {
      arcStrength:      6.0,
      arcTangentFactor: 0.70,
      wordRotation:     1.8,
      wordShiftY:       2.5,
      wordShiftX:       1.40,
      letterSpacing:    0.032,
      scaleRange:       0.028,
      bleedOpacity:     0.30,
      bleedBlur:        '1.00px',
      bleedOffset:      '0.60px',
      pressureStrength: 0.75,
      lineDriftStrength: 0.60,
    },
    // Debug/verification preset — deliberately exaggerated so all effects are
    // unmistakably visible.  Enable with data-handwriting-intensity="debug".
    debug: {
      arcStrength:      12.0,
      arcTangentFactor: 0.90,
      wordRotation:     3.5,
      wordShiftY:       5.0,
      wordShiftX:       3.0,
      letterSpacing:    0.050,
      scaleRange:       0.045,
      bleedOpacity:     0.45,
      bleedBlur:        '1.80px',
      bleedOffset:      '1.20px',
      pressureStrength: 0.90,
      lineDriftStrength: 0.75,
    },
  },
  // Default intensity per selector; override per-element with data-handwriting-intensity
  defaults: { '.block-quote': 'medium', '.quote': 'light' },
  // Probability weights for font variants A→E.
  // A is near-reference; E has the strongest slant and roughness.
  // Even distribution ensures content words show visible glyph variation.
  fontVariantWeights: [0.25, 0.24, 0.22, 0.17, 0.12],
  // Short function/connector words use only the two lightest variants so they
  // don't draw the eye away from content words.
  connectorWords: new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'of',
    'for', 'is', 'it', 'be', 'as', 'by', 'up', 'if', 'so', 'do', 'my',
    'no', 'we', 'us', 'he', 'she', 'its', 'not', 'are', 'was', 'has',
  ]),
  ornamentDefault: 'default', // 'default' retains existing border-left bar
  textureEnabled: true,  // ink/graphite gradient fill via background-clip: text
  bleedEnabled:   true,  // faint duplicate layer simulating ink bleed / pressure
  debug:          false, // set true to add data-hw-* attributes and log details
  // Test phrase used by the debug specimen overlay (_hwRenderSpecimenBlock).
  // Shows all 5 variant fonts side-by-side for visual comparison.
  specimenPhrase: 'A recipe is the starting point. Your route, weather, water, appetite, and gear decide the final version.',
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
        if (HW_VARIATION_CONFIG.bleedEnabled) span.dataset.word = token;
        wordSpans.push(span);
        frag.appendChild(span);
      }
    });
    textNode.parentNode.replaceChild(frag, textNode);
  });
}
// Ordered list of font variant class names cycled per word.
// Matches the CSS .hw-font-{a-e} classes and the generated TTF families.
const HW_FONT_VARIANTS = ['hw-font-a', 'hw-font-b', 'hw-font-c', 'hw-font-d', 'hw-font-e'];
// Select a variant index using the weighted probability table in HW_VARIATION_CONFIG.
// rngVal is a uniform 0..1 value from the font variant RNG stream.
function _hwPickWeightedVariant(rngVal) {
  const weights = HW_VARIATION_CONFIG.fontVariantWeights;
  let cum = 0;
  for (let i = 0; i < weights.length; i++) {
    cum += weights[i];
    if (rngVal < cum) return i;
  }
  return weights.length - 1;
}
// Measure word positions, group into visual lines, then apply the full set of
// combined arc + per-word CSS custom properties.  RNG calls are consumed in
// wordSpans (document) order so the sequence is stable regardless of layout.
function _hwApplyTransforms(el, wordSpans, rng, preset, elSeed) {
  if (!wordSpans.length) return;
  const elRect = el.getBoundingClientRect();
  const rects  = wordSpans.map(function (s) { return s.getBoundingClientRect(); });
  // Group words into visual lines by y-centre proximity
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
  // Sort each line left→right; compute stable per-line arc + drift parameters
  lineGroups.forEach(function (line, lineIdx) {
    line.words.sort(function (a, b) { return a.rect.left - b.rect.left; });
    const lineSeed = (elSeed ^ (lineIdx * 0x9e3779b9 + 0x6c62272e)) >>> 0;
    const lr = _hwSeededRng(lineSeed);
    line.lineLeft  = line.words[0].rect.left;
    line.lineWidth = Math.max(
      line.words[line.words.length - 1].rect.right - line.lineLeft, 1
    );
    // Arc direction: full ±[0.5, 1.0] so each line has a visible curve shape
    line.arcDir   = (lr() > 0.5 ? 1 : -1) * (0.5 + lr() * 0.5);
    // Per-line tilt: ±0.6 deg — noticeable gentle slope like a real hand
    line.lineTilt = (lr() - 0.5) * 1.2;
    // Small linear y-drift added to the sine arc so each line is asymmetric:
    // the baseline dips or rises slightly left→right, like a tired hand.
    line.lineDrift = (lr() - 0.5) * 2 * preset.arcStrength * (preset.lineDriftStrength || 0.35);
    // Store lineIdx so the word loop can reference it without indexOf()
    line.lineIdx = lineIdx;
  });
  if (HW_VARIATION_CONFIG.debug) {
    console.log('[HW] Lines detected:', lineGroups.length,
      '| arcStrength:', preset.arcStrength,
      '| wordRotation:', preset.wordRotation,
      '| wordShiftY:', preset.wordShiftY,
      '| wordShiftX:', preset.wordShiftX);
    lineGroups.forEach(function (line, li) {
      console.log('[HW]   line', li, '| arcDir:', line.arcDir.toFixed(3),
        '| lineTilt:', line.lineTilt.toFixed(3) + 'deg',
        '| lineDrift:', line.lineDrift.toFixed(2) + 'px');
    });
  }
  // Separate RNG for font variant selection, derived from the same element seed
  // but with a different salt so the existing 5-call transform rng sequence is
  // preserved exactly — no existing CSS values change.
  const fontVariantRng = _hwSeededRng((elSeed ^ 0x7f4a9c3b) >>> 0);
  // Separate RNG for pressure rhythm — another salt keeps all three streams
  // independent so adding/removing features doesn't shift other values.
  const pressureRng = _hwSeededRng((elSeed ^ 0x4b9e7a1f) >>> 0);
  // Apply transforms in document order so the rng sequence is always stable
  wordSpans.forEach(function (span, i) {
    const rect = rects[i];
    const line = wordToLine[i];
    // 5 rng() calls per word — always consumed in document order (unchanged)
    const wordRot = (rng() - 0.5) * 2 * preset.wordRotation;
    const wordY   = (rng() - 0.5) * 2 * preset.wordShiftY;
    const wordX   = (rng() - 0.5) * 2 * preset.wordShiftX;
    const spacing = (rng() - 0.5) * 2 * preset.letterSpacing;
    const scale   = 1 + (rng() - 0.5) * 2 * preset.scaleRange;
    // Normalized horizontal position within the line (0 = left, 1 = right)
    const t = (rect.left + rect.width * 0.5 - line.lineLeft) / line.lineWidth;
    // Arc: sine curve across the line (0 at edges, peak at centre) plus a
    // gentle linear drift that makes each line's baseline asymmetric
    const arcY = preset.arcStrength * line.arcDir * Math.sin(t * Math.PI)
               + line.lineDrift * t;
    // Arc tangent → slight rotation tracking the curve shape
    const arcSlope     = preset.arcStrength * line.arcDir * Math.PI * Math.cos(t * Math.PI) / line.lineWidth;
    const arcTangentDeg = Math.atan(arcSlope) * (180 / Math.PI) * preset.arcTangentFactor;
    // Precision: 3dp for rotation (smooth deg), 2dp for px, 4dp for em/scale
    span.style.setProperty('--hw-rotation', (line.lineTilt + arcTangentDeg + wordRot).toFixed(3) + 'deg');
    span.style.setProperty('--hw-shift-y',  (arcY + wordY).toFixed(2)   + 'px');
    span.style.setProperty('--hw-shift-x',  wordX.toFixed(2)            + 'px');
    span.style.setProperty('--hw-spacing',  spacing.toFixed(4)          + 'em');
    span.style.setProperty('--hw-scale',    scale.toFixed(4));
    if (HW_VARIATION_CONFIG.textureEnabled) {
      // Anchor ink texture so it reads as continuous across the whole quote
      span.style.setProperty('--hw-noise-x', (rect.left - elRect.left).toFixed(1) + 'px');
      span.style.setProperty('--hw-noise-y', (rect.top  - elRect.top ).toFixed(1) + 'px');
    }
    // ── Pressure rhythm ──────────────────────────────────────────────────────
    // Writers apply slightly more force at the start/end of each stroke and at
    // the beginning of a new line.  Model that with a cosine envelope over t,
    // a per-line wave, and per-word noise from the dedicated pressure stream.
    const pressureNoise = pressureRng();
    // High at line ends (t≈0 & t≈1), lower at mid-line (t≈0.5)
    const linePhasePressure = 0.50 + 0.40 * Math.abs(Math.cos(t * Math.PI));
    // Slow per-line variation using golden-ratio phase to avoid repetition
    const lineWaveMod = 0.50 + 0.50 * Math.sin(line.lineIdx * 2.399 + 0.7);
    const pressure = linePhasePressure * 0.40 + lineWaveMod * 0.20 + pressureNoise * 0.40;
    const pStr = preset.pressureStrength || 0.35;
    const bleedOp      = Math.min(0.45, preset.bleedOpacity * (0.55 + pressure * pStr));
    const bleedBlurNum = parseFloat(preset.bleedBlur) * (0.65 + (1.0 - pressure) * 0.50);
    const bleedOffNum  = parseFloat(preset.bleedOffset) * (0.60 + pressure * 0.60);
    // Ink density: high pressure → darker stroke, low pressure → slightly lighter.
    // Maps pressure 0..1 → lightness shift ±4 points in the HSL ink colour.
    const inkDensity = 0.50 + (pressure - 0.50) * pStr;  // 0..1, centred at 0.5
    // Subtle gradient-angle variation gives each word a slightly different
    // internal stroke direction — like natural pen-angle variation.
    const inkAngle = (pressureNoise - 0.50) * 18;
    span.style.setProperty('--hw-pressure',      pressure.toFixed(3));
    span.style.setProperty('--hw-bleed-opacity',  bleedOp.toFixed(3));
    span.style.setProperty('--hw-bleed-blur',     bleedBlurNum.toFixed(2) + 'px');
    span.style.setProperty('--hw-bleed-offset',   bleedOffNum.toFixed(2)  + 'px');
    span.style.setProperty('--hw-ink-angle',      inkAngle.toFixed(1)     + 'deg');
    // Ink density shifts the dark-stop and base-stop HSL lightness slightly per word
    // so high-pressure strokes are visibly darker, low-pressure are lighter.
    // inkDensity > 0.5 → subtract from lightness (darker); < 0.5 → raise it (lighter).
    // Base lightness values match the CSS fallback defaults:
    //   --hw-ink-dark:  L=14  (range 10–18 via ±4 shift at full pressureStrength)
    //   --hw-ink-base:  L=26  (range 23–29 via ±3 shift)
    //   --hw-ink-light: L=38  (range 34–42 via ±4 shift; inverted — lighter ink → higher L)
    // Multipliers (8 and 6) set the maximum lightness swing and are calibrated so
    // the darkest words read as ~10% heavier than the lightest — perceptible but not garish.
    const inkDarkL  = Math.round(14 - (inkDensity - 0.50) * 8);   // 10..18
    const inkBaseL  = Math.round(26 - (inkDensity - 0.50) * 6);   // 23..29
    const inkLightL = Math.round(38 + (0.50 - inkDensity) * 8);   // 34..42
    span.style.setProperty('--hw-ink-dark',  `hsla(222, 28%, ${inkDarkL}%, 0.97)`);
    span.style.setProperty('--hw-ink-base',  `hsla(222, 25%, ${inkBaseL}%, 0.91)`);
    span.style.setProperty('--hw-ink-light', `hsla(218, 18%, ${inkLightL}%, 0.82)`);
    // ── Font variant ─────────────────────────────────────────────────────────
    // Weighted selection keeps lighter variants (A/B) dominant and avoids
    // ransom-note appearance.  Short connector/function words are pinned to
    // variants A or B so they don't visually compete with content words.
    HW_FONT_VARIANTS.forEach(function (cls) { span.classList.remove(cls); });
    const rawVariantRng = fontVariantRng();
    const wordText      = span.textContent.toLowerCase().replace(/[^a-z]/g, '');
    const isConnector   = wordText.length <= 3 &&
                          HW_VARIATION_CONFIG.connectorWords.has(wordText);
    const variantIdx = isConnector
      ? (rawVariantRng < 0.60 ? 0 : 1)   // connector: A 60%, B 40%
      : _hwPickWeightedVariant(rawVariantRng);
    span.classList.add(HW_FONT_VARIANTS[variantIdx]);
    // ── Debug data attributes (off by default) ───────────────────────────────
    if (HW_VARIATION_CONFIG.debug) {
      span.dataset.hwLine      = String(line.lineIdx);
      span.dataset.hwX         = t.toFixed(3);
      span.dataset.hwVariant   = HW_FONT_VARIANTS[variantIdx];
      span.dataset.hwPressure  = pressure.toFixed(3);
      span.dataset.hwBleed     = bleedOp.toFixed(3);
      span.dataset.hwInk       = inkDensity.toFixed(3);
      span.dataset.hwRotation  = (line.lineTilt + arcTangentDeg + wordRot).toFixed(2) + 'deg';
      span.dataset.hwShiftX    = wordX.toFixed(2) + 'px';
      span.dataset.hwShiftY    = (arcY + wordY).toFixed(2) + 'px';
      span.dataset.hwArcY      = arcY.toFixed(2) + 'px';
      span.dataset.hwWordRot   = wordRot.toFixed(2) + 'deg';
      span.dataset.hwTangent   = arcTangentDeg.toFixed(2) + 'deg';
    }
  });
}
// Build an in-page variant specimen block showing the test phrase rendered in
// each of the 5 font variants stacked vertically.  Injected only when debug
// mode is active; idempotent via the #hw-specimen-block guard.
function _hwRenderSpecimenBlock() {
  if (document.getElementById('hw-specimen-block')) return;
  const specimenPhrase = HW_VARIATION_CONFIG.specimenPhrase;
  const container = document.createElement('div');
  container.id = 'hw-specimen-block';
  container.setAttribute('aria-hidden', 'true');
  container.style.cssText = [
    'position:fixed',
    'bottom:0',
    'right:0',
    'width:520px',
    'background:rgba(252,248,240,0.97)',
    'border-top:2px solid hsla(35,40%,30%,0.4)',
    'border-left:2px solid hsla(35,40%,30%,0.4)',
    'padding:12px 16px',
    'z-index:9999',
    'font-size:12px',
    'line-height:1.4',
    'box-shadow:-2px -2px 8px rgba(0,0,0,0.12)',
    'overflow:auto',
    'max-height:260px',
    'pointer-events:none',
  ].join(';');
  const title = document.createElement('div');
  title.style.cssText = 'font-family:monospace;font-size:10px;color:#666;margin-bottom:6px;font-weight:bold;';
  title.textContent = '[ HW VARIANT SPECIMEN — debug mode ]';
  container.appendChild(title);
  ['A','B','C','D','E'].forEach(function (letter) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:baseline;gap:8px;margin-bottom:4px;';
    const label = document.createElement('span');
    label.style.cssText = 'font-family:monospace;font-size:9px;color:#999;min-width:14px;';
    label.textContent = letter;
    const phrase = document.createElement('span');
    phrase.style.cssText = [
      'font-family: "Backcountry Hand ' + letter + '", SquarePeg, cursive',
      'font-size:14px',
      'color:hsla(222,28%,16%,0.90)',
      'line-height:1.2',
      'display:block',
    ].join(';');
    phrase.textContent = specimenPhrase;
    row.appendChild(label);
    row.appendChild(phrase);
    container.appendChild(row);
  });
  document.body.appendChild(container);
}
// Apply subtle handwritten visual variation to .block-quote and .quote elements.
// Idempotent: elements already processed carry the .handwritten-varied class.
// Preserves accessible text via aria-label so screen readers use the original text.
// Preserves inline emphasis (em/strong) by cloning children and walking text nodes.
function applyHandwrittenVariation() {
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
      // Log variant distribution for this quote element
      const variantCounts = {};
      wordSpans.forEach(function (s) {
        const cls = HW_FONT_VARIANTS.find(function (c) { return s.classList.contains(c); }) || 'none';
        variantCounts[cls] = (variantCounts[cls] || 0) + 1;
      });
      console.log('[HW]   Variant distribution:', JSON.stringify(variantCounts));
      // Sample computed font-family for first 3 words
      wordSpans.slice(0, 3).forEach(function (s, si) {
        const computed = window.getComputedStyle(s).fontFamily;
        console.log('[HW]   word[' + si + '] "' + s.textContent + '" → font: ' + computed +
          ' | variant: ' + s.dataset.hwVariant +
          ' | rotation: ' + s.dataset.hwRotation +
          ' | pressure: ' + s.dataset.hwPressure);
      });
    }
  });
  if (HW_VARIATION_CONFIG.debug) {
    const total = document.querySelectorAll('.block-quote.handwritten-varied, .quote.handwritten-varied').length;
    console.log('[HW] Total processed quote elements:', total);
    // Log font load status for all 5 variant families
    if (document.fonts && document.fonts.check) {
      ['A','B','C','D','E'].forEach(function (letter) {
        const family = 'Backcountry Hand ' + letter;
        const loaded = document.fonts.check('16px "' + family + '"');
        console.log('[HW] Font "' + family + '" loaded:', loaded);
      });
    }
    // Inject variant specimen overlay for visual confirmation
    _hwRenderSpecimenBlock();
  }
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
  const section = page.dataset.section || '';
  footer.innerHTML = '';
  if (section) {
    const sectionEl = document.createElement('span');
    sectionEl.className = 'page-footer-section';
    sectionEl.textContent = section;
    footer.appendChild(sectionEl);
  }
  const numberEl = document.createElement('span');
  numberEl.className = 'page-footer-number';
  numberEl.textContent = pageNum;
  footer.appendChild(numberEl);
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
async function initManifestRender() {
  setRenderStatus('loading');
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
    else if (entry.type === 'section-divider') pageStructure.push({ type: 'section-divider', file: entry.file, title: entry.title });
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
    if (entry.type === 'section-divider') {
      const data = await loadJSON(entry.file);
      if (data) el = renderSectionDivider(data);
    }
    if (entry.type === 'chapter-divider') {
      // Derive child entries from the manifest: collect all 'content' entries
      // that follow this chapter-divider until the next chapter-level boundary.
      const entryIdx = pageStructure.indexOf(entry);
      const derivedItems = [];
      for (let k = entryIdx + 1; k < pageStructure.length; k++) {
        const next = pageStructure[k];
        if (next.type === 'chapter-cover' || next.type === 'chapter-divider' ||
            next.type === 'cover' || next.type === 'section-divider') break;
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
  entry.type === 'chapter-divider' ||
  entry.type === 'section-divider'
) {
  currentSectionTitle = entry.title;
}
pages.forEach(page => {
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
    if (entry.type === 'chapter-divider') {
      // Chapter dividers are display:none — excluded from page numbering.
      // Map to pageNum (which will be assigned to the next visible page) so
      // TOC links point forward correctly.
      entryToPageMap[entry.title] = pageNum;
      continue;
    }
    if (entry.type !== 'continuation') {
      entryToPageMap[entry.title] = pageNum;
    }
    for (const page of pages) {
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
  // Chapter-divider pages are display:none and excluded from PDF — no footer assigned.
  // Cover pages are counted in the sequence but their footer is not rendered.
  const allPages = Array.from(book.querySelectorAll('section.page'));
  let sequentialPageNum = 1;
  allPages.forEach((page) => {
    if (page.classList.contains('chapter-divider-page')) {
      return; // Not counted, no footer
    }
    if (!page.classList.contains('cover-template')) {
      addPageFooter(page, sequentialPageNum);
    }
    sequentialPageNum++;
  });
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
  // Step 7: Apply deterministic handwritten variation after fonts are ready.
  // document.fonts.ready ensures the generated Backcountry Hand fonts have
  // fully loaded before line-position measurements are taken.  Moving
  // setRenderStatus inside the callback means the PDF export pipeline waits
  // for the complete visual state before capturing pages.
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve())
    .then(function () {
      applyHandwrittenVariation();
      setRenderStatus('ready');
    });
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
    if (entry.type === 'chapter-cover' || entry.type === 'section-divider' || entry.type === 'chapter-divider') {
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
// -----------------------------
// INIT
// -----------------------------
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initManifestRender);
} else {
  initManifestRender();
}