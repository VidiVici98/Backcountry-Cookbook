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

const DEBUG_MODE = false; // Set to true to enable debug overlays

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

function sanitizeText(val) {
  return safeString(val);
}

function validatePage(data, file) {
  if (!data) throw new Error(`Page data is null or undefined (file: ${file})`);
  if (!data.title) throw new Error(`Page missing title (file: ${file})`);
  if (!Array.isArray(data.blocks)) throw new Error(`Page 'blocks' is not an array (file: ${file})`);
  data.blocks.forEach((block, index) => {
    if (!block || typeof block !== 'object') throw new Error(`Block at index ${index} is not an object (file: ${file})`);
    if (!block.type) throw new Error(`Block at index ${index} is missing 'type' (file: ${file})`);
  });
  return true;
}

function applyDebugBlockMetadata(el, blockType) {
  if (!DEBUG_MODE || !el) return;
  el.setAttribute('data-block-type', safeString(blockType || 'unknown'));
  const label = document.createElement('span');
  label.className = 'debug-label';
  label.textContent = `block: ${safeString(blockType || 'unknown')}`;
  el.prepend(label);
}

function applyDebugPageMetadata(pages, pageFile) {
  if (!DEBUG_MODE || !Array.isArray(pages)) return;
  pages.forEach((page) => {
    page.setAttribute('data-page-file', safeString(pageFile || ''));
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

function renderTextOnlyCover(title) {
  const el = document.createElement('section');
  el.className = 'page cover-template cover-text-only';

  const heading = document.createElement('div');
  heading.className = 'cover-text-only-title';
  heading.textContent = safeString(title);
  el.appendChild(heading);

  return el;
}

function renderErrorPage(title, message) {
  const page = document.createElement('section');
  page.className = 'page';

  const content = document.createElement('div');
  content.className = 'error-page';

  const heading = document.createElement('h2');
  heading.className = 'error-page-title';
  heading.textContent = `Render Error: ${safeString(title)}`;

  const details = document.createElement('p');
  details.className = 'error-page-message';
  details.textContent = safeString(message || 'Unknown render failure');

  content.appendChild(heading);
  content.appendChild(details);
  page.appendChild(content);
  return page;
}

function renderRecipe(data, template) {
  const el = template.cloneNode(true);
  el.removeAttribute('style');

  const heroImg = el.querySelector('.hero img');
  const heroTag = el.querySelector('.hero .tag');
  const heroTitle = el.querySelector('.hero .title');

  if (data?.hero) {
    if (heroImg && data.hero.image?.src) heroImg.src = data.hero.image.src;
    if (heroImg && data.hero.image?.alt) heroImg.alt = data.hero.image.alt;
    if (heroTag) heroTag.textContent = safeString(data.hero.tag);
    if (heroTitle) heroTitle.textContent = safeString(data.hero.title);
  }

  if (data?.meta) {
    const spans = el.querySelectorAll('.meta span');
    if (spans[0]) spans[0].innerHTML = `Calories: <strong>${safeString(data.meta.calories)}</strong>`;
    if (spans[1]) spans[1].innerHTML = `Weight: <strong>${safeString(data.meta.packedWeight)}</strong>`;
    if (spans[2]) spans[2].innerHTML = `Time: <strong>${safeString(data.meta.cookingTime)}</strong>`;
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
    const ul = right.querySelector('ul');
    if (ul && Array.isArray(data.content.right.steps)) {
      ul.innerHTML = '';
      data.content.right.steps.forEach(s => {
        const li = document.createElement('li');
        li.textContent = safeString(s);
        ul.appendChild(li);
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

    const varTitle = document.createElement('h3');
    varTitle.className = 'variation-section-title';
    varTitle.textContent = sanitizeText(variation.title || 'Variation');
    variationSection.appendChild(varTitle);

    if (variation.content) {
      const varBody = document.createElement('p');
      varBody.className = 'variation-section-body';
      varBody.textContent = sanitizeText(variation.content);
      variationSection.appendChild(varBody);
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
        variationSection.appendChild(ul);
      }

      if (Array.isArray(changes.steps) && changes.steps.length > 0) {
        changes.steps.forEach(step => {
          const p = document.createElement('p');
          p.className = 'variation-section-body';
          p.textContent = sanitizeText(step);
          variationSection.appendChild(p);
        });
      }
    }

    if (variation.note) {
      const noteEl = document.createElement('p');
      noteEl.className = 'variation-section-body';
      noteEl.textContent = sanitizeText(variation.note);
      variationSection.appendChild(noteEl);
    }

    el.appendChild(variationSection);
  }

  if (hasContinuationContent(data?.continuation)) {
    const fieldGuideLink = document.createElement('div');
    fieldGuideLink.className = 'field-guide-link';
    fieldGuideLink.textContent = 'See Field Guide →';
    el.appendChild(fieldGuideLink);
  }

  return el;
}

function renderContinuationSubsection(id, icon, title, items, cssClass) {
  const section = document.createElement('section');
  section.className = `continuation-section ${cssClass}`;
  section.id = id;

  const h2 = document.createElement('h2');
  h2.textContent = `${icon} ${title}`;
  section.appendChild(h2);

  const ul = document.createElement('ul');
  items.forEach(item => {
    const li = document.createElement('li');
    li.textContent = sanitizeText(item);
    ul.appendChild(li);
  });

  section.appendChild(ul);
  return section;
}

function renderContinuationPage(data, recipeName) {
  if (!hasContinuationContent(data?.continuation)) return null;

  const c = data.continuation;
  const FIELD_GUIDE_ICONS = {
    tips: '💡',
    tricks: '🔧',
    troubleshooting: '⚠️',
    substitutions: '🔄',
    notes: '📓'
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

  const sections = [];
  if (normalizeArray(c.tips).length > 0) sections.push({ id: 'fg-tips', label: 'Tips' });
  if (normalizeArray(c.tricks).length > 0) sections.push({ id: 'fg-tricks', label: 'Tricks' });
  if (normalizeArray(c.troubleshooting).length > 0) sections.push({ id: 'fg-troubleshooting', label: 'Troubleshooting' });
  if (Array.isArray(c.substitutions) && c.substitutions.length > 0) sections.push({ id: 'fg-substitutions', label: 'Substitutions' });
  if (normalizeArray(c.notes).length > 0) sections.push({ id: 'fg-notes', label: 'Field Notes' });

  if (sections.length > 1) {
    const toc = document.createElement('nav');
    toc.className = 'field-guide-toc';

    const tocLabel = document.createElement('span');
    tocLabel.className = 'field-guide-toc-label';
    tocLabel.textContent = 'In this guide: ';
    toc.appendChild(tocLabel);

    sections.forEach((s, i) => {
      const span = document.createElement('span');
      span.className = 'field-guide-toc-item';
      span.textContent = s.label;
      toc.appendChild(span);
      if (i < sections.length - 1) {
        const sep = document.createElement('span');
        sep.className = 'field-guide-toc-sep';
        sep.textContent = ' · ';
        toc.appendChild(sep);
      }
    });

    inner.appendChild(toc);
  }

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

    const h2 = document.createElement('h2');
    h2.textContent = `${FIELD_GUIDE_ICONS.substitutions} Substitutions`;
    subsSection.appendChild(h2);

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
  if (!block || typeof block !== 'object') {
    const debugEl = document.createElement('div');
    debugEl.className = 'block block-unknown';
    debugEl.textContent = '⚠️ Unknown block type: "invalid-block"';
    applyDebugBlockMetadata(debugEl, 'invalid-block');
    return debugEl;
  }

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
    default:
      console.warn(`[Block Render] Unknown block type: "${block.type}"`);
      el = document.createElement('div');
      el.className = 'block block-unknown';
      el.textContent = `⚠️ Unknown block type: "${safeString(block.type)}"`;
      break;
  }

  applyDebugBlockMetadata(el, block.type);
  return el;
}

function renderIntro(block) {
  const el = document.createElement('p');
  el.className = 'block block-intro';
  el.textContent = safeString(block.text);
  return el;
}

function renderParagraph(block) {
  const el = document.createElement('p');
  el.className = 'block block-paragraph';
  el.textContent = safeString(block.text);
  return el;
}

function renderSection(block) {
  const container = document.createElement('section');
  container.className = 'block block-section';

  if (block.heading) {
    const heading = document.createElement('h2');
    heading.className = 'section-heading';
    heading.textContent = safeString(block.heading);
    container.appendChild(heading);
  }

  if (block.content) {
    const content = document.createElement('p');
    content.className = 'section-content';
    content.textContent = safeString(block.content);
    container.appendChild(content);
  }

  return container;
}

function renderCallout(block) {
  const container = document.createElement('div');
  const variant = block.variant || 'note';
  container.className = `block block-callout callout-${variant}`;

  const inner = document.createElement('p');
  inner.className = 'callout-text';
  inner.textContent = safeString(block.text);
  container.appendChild(inner);

  return container;
}

function renderQuote(block) {
  const el = document.createElement('blockquote');
  el.className = 'block block-quote';
  el.textContent = safeString(block.text);
  return el;
}

function renderList(block) {
  const ul = document.createElement('ul');
  ul.className = 'block block-list';

  if (Array.isArray(block.items)) {
    block.items.forEach(item => {
      const li = document.createElement('li');
      li.textContent = safeString(item);
      ul.appendChild(li);
    });
  }

  return ul;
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
      checkbox.setAttribute('aria-label', 'checkbox');
      
      const text = document.createElement('span');
      text.textContent = safeString(item);
      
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
          td.textContent = safeString(cell);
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

function renderContent(data, pageFile) {
  const PAGE_HEIGHT = 1056;
  const SAFETY_BUFFER = 30;
  // wrapper.scrollHeight includes the wrapper's own padding, so compare
  // directly against PAGE_HEIGHT (not PAGE_HEIGHT minus padding).
  const WRAPPER_MAX_HEIGHT = PAGE_HEIGHT - SAFETY_BUFFER;

  // Temporary measurement container — use print-equivalent CSS variable
  // values so block heights measure the same as they will in print output.
  const tempContainer = document.createElement('div');
  tempContainer.style.position = 'fixed';
  tempContainer.style.top = '0';
  tempContainer.style.left = '0';
  tempContainer.style.width = '816px';
  tempContainer.style.visibility = 'hidden';
  tempContainer.style.pointerEvents = 'none';
  tempContainer.style.fontSize = '14.67px';
  tempContainer.style.lineHeight = '1.5';
  // CSS custom properties must use setProperty
  tempContainer.style.setProperty('--base-size', '14.67px');
  tempContainer.style.setProperty('--step--1', '12px');
  tempContainer.style.setProperty('--step-0', '14.67px');
  tempContainer.style.setProperty('--step-1', '17.33px');
  tempContainer.style.setProperty('--step-2', '22.67px');
  tempContainer.style.setProperty('--step-3', '29.33px');
  tempContainer.style.setProperty('--space-xs', '4px');
  tempContainer.style.setProperty('--space-sm', '8px');
  tempContainer.style.setProperty('--space-md', '13.33px');
  tempContainer.style.setProperty('--space-lg', '21.33px');
  tempContainer.style.setProperty('--space-xl', '32px');
  tempContainer.style.setProperty('--space-xxl', '48px');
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
    if (DEBUG_MODE) {
      page.setAttribute('data-page-file', safeString(pageFile || data?.title || ''));
    }
    page.style.position = 'static';
    page.style.height = 'auto'; // Allow to grow during measurement
    
    const wrapper = document.createElement('div');
    wrapper.style.padding = '40px';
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

      // Check wrapper height
      const wrapperHeight = currentPageWrapper.scrollHeight;
      
      if (wrapperHeight > WRAPPER_MAX_HEIGHT) {
        // Overflow! Remove the block
        currentPageWrapper.removeChild(blockEl);

        // Start new page
        if (currentPageWrapper.children.length > 0) {
          startNewPage();
          currentPageWrapper.appendChild(blockEl);
        } else {
          // Block is too big for a page on its own, keep it anyway
          currentPageWrapper.appendChild(blockEl);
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
// MAIN ENGINE
// -----------------------------

// Helper: count pages in rendered element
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
    page.appendChild(footer);
  }
  footer.textContent = pageNum;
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
  if (DEBUG_MODE) {
    book.classList.add('debug-mode');
  } else {
    book.classList.remove('debug-mode');
  }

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
    else if (entry.type === 'reference') pageStructure.push({ type: 'reference', title: entry.title });
  }
  console.log('[Book Render] Pages being rendered:', pageStructure.map(p => `${p.type}: ${p.title} (${p.file || 'no file'})`));
  const alcoholStoveEntry = pageStructure.find(p => p.file && p.file.includes('make-alcohol-stove'));
  if (alcoholStoveEntry) {
    console.log('[Debug] make-alcohol-stove entry found in pipeline:', alcoholStoveEntry);
  } else {
    console.warn('[Debug] make-alcohol-stove entry NOT found in pipeline!');
  }

  book.innerHTML = '';
  const renderedContent = [];

  // Step 1: Render all content (skip TOC for now)
  for (const entry of pageStructure) {
    if (entry.type === 'toc') continue; // Skip TOC entries for now

    let el = null;

    if (entry.type === 'cover' || entry.type === 'chapter-cover') {
      try {
        if (entry.file) {
          const data = await loadJSON(entry.file);
          if (!data) throw new Error(`Failed to load cover JSON: ${entry.file}`);
          if (DEBUG_MODE) console.log(`[Debug] Raw JSON for ${entry.type}: ${entry.file}`, data);
          el = renderCover(data, coverTemplate);
        } else {
          el = renderTextOnlyCover(entry.title);
        }
      } catch (err) {
        console.error(`[Render Error] Failed to render cover page: ${entry.title}`, err);
        el = renderErrorPage(entry.title, err.message);
      }
    }

    if (entry.type === 'recipe') {
      try {
        const data = await loadJSON(entry.file);
        if (!data) throw new Error(`Failed to load recipe JSON: ${entry.file}`);
        if (DEBUG_MODE) console.log(`[Debug] Raw JSON for recipe: ${entry.file}`, data);
        el = renderRecipe(data, recipeTemplate);
        const recipeName = data?.hero?.title || entry.title || 'Recipe';
        const continuationEl = renderContinuationPage(data, recipeName);
        if (continuationEl) {
          const recipePages = getAllPages(el);
          applyDebugPageMetadata(recipePages, entry.file);
          applyDebugPageMetadata([continuationEl], `${entry.file}#field-guide`);
          renderedContent.push({ entry, pages: recipePages });
          renderedContent.push({
            entry: { ...entry, title: `${entry.title} — Field Guide`, type: 'continuation' },
            pages: [continuationEl]
          });
          continue;
        }
      } catch (err) {
        console.error(`[Render Error] Failed to render recipe page: ${entry.title}`, err);
        el = renderErrorPage(entry.title, err.message);
      }
    }

    if (entry.type === 'content') {
      try {
        const data = await loadJSON(entry.file);
        if (!data) throw new Error(`Failed to load content JSON: ${entry.file}`);
        if (DEBUG_MODE) console.log(`[Debug] Raw JSON for content: ${entry.file}`, data);
        validatePage(data, entry.file);
        el = renderContent(data, entry.file);
      } catch (err) {
        console.error(`[Render Error] Failed to render content page: ${entry.title}`, err);
        el = renderErrorPage(entry.title, err.message);
      }
    }

    if (entry.type === 'reference') {
      try {
        el = referenceCopy;
      } catch (err) {
        console.error(`[Render Error] Failed to render reference page: ${entry.title}`, err);
        el = renderErrorPage(entry.title, err.message);
      }
    }

    if (el) {
      const pages = getAllPages(el);
      applyDebugPageMetadata(pages, entry.file || entry.title);
      renderedContent.push({ entry, pages });
    }
  }

  // Step 2: Build page map with actual page numbers
  const pageMap = [];
  let pageNum = 1;
  const entryToPageMap = {}; // Maps entry title to starting page number

  for (const { entry, pages } of renderedContent) {
    if (entry.type !== 'continuation') {
      entryToPageMap[entry.title] = pageNum;
    }
    for (const page of pages) {
      pageMap.push({ page, entry, startPage: pageNum });
      pageNum++;
    }
  }

  // Step 3: Generate TOC with accurate page numbers
  const tocPages = buildTOC(pageStructure, entryToPageMap, pageNum);

  // Step 4: Assemble final book
  book.innerHTML = '';

  // Add first rendered item (front cover) if it's a cover type
  if (renderedContent.length > 0 && (renderedContent[0].entry.type === 'cover' || renderedContent[0].entry.type === 'chapter-cover')) {
    renderedContent[0].pages.forEach(page => book.appendChild(page));
    renderedContent.shift();
  }

  // Add TOC pages
  tocPages.forEach(tocPage => book.appendChild(tocPage));

  // Add remaining content
  for (const { pages } of renderedContent) {
    pages.forEach(page => book.appendChild(page));
  }

  // Step 5: Number all pages
  const allPages = Array.from(book.querySelectorAll('section.page'));
  allPages.forEach((page, idx) => {
    addPageFooter(page, idx + 1);
  });

  setRenderStatus('ready');
}

// Build dynamic table of contents with proper pagination
function buildTOC(pageStructure, entryToPageMap, nextPageNum) {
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
    
    if (entry.type === 'chapter-cover') {
      // Start new chapter
      currentChapter = {
        title: entry.title,
        pageNum: entryToPageMap[entry.title],
        items: []
      };
      chapters.push(currentChapter);
    } else if (entry.type === 'content' && currentChapter) {
      // Add content to current chapter
      currentChapter.items.push({
        title: entry.title,
        pageNum: entryToPageMap[entry.title]
      });
    }
  }

  // Use actual height measurement for pagination (like renderContent)
  const PAGE_HEIGHT = 1056;
  // TOC items use hardcoded px padding (10px per item, 32px section margins)
  // not CSS variables, so we need extra buffer to avoid overflow.
  const SAFETY_BUFFER = 60;
  const WRAPPER_MAX_HEIGHT = PAGE_HEIGHT - SAFETY_BUFFER;

  // Persistent item counter across all pages
  let globalItemCounter = 0;

  // Temporary measurement container
  const tempContainer = document.createElement('div');
  tempContainer.style.position = 'fixed';
  tempContainer.style.top = '0';
  tempContainer.style.left = '0';
  tempContainer.style.width = '816px';
  tempContainer.style.visibility = 'hidden';
  tempContainer.style.pointerEvents = 'none';
  tempContainer.style.fontSize = '14.67px';
  tempContainer.style.lineHeight = '1.5';
  tempContainer.style.setProperty('--base-size', '14.67px');
  tempContainer.style.setProperty('--step--1', '12px');
  tempContainer.style.setProperty('--step-0', '14.67px');
  tempContainer.style.setProperty('--step-1', '17.33px');
  tempContainer.style.setProperty('--step-2', '22.67px');
  tempContainer.style.setProperty('--step-3', '29.33px');
  tempContainer.style.setProperty('--space-xs', '4px');
  tempContainer.style.setProperty('--space-sm', '8px');
  tempContainer.style.setProperty('--space-md', '13.33px');
  tempContainer.style.setProperty('--space-lg', '21.33px');
  tempContainer.style.setProperty('--space-xl', '32px');
  tempContainer.style.setProperty('--space-xxl', '48px');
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
    sectionLabel.textContent = chapter.title;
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
      link.textContent = item.title;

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
