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

// -----------------------------
// RENDERERS
// -----------------------------

function renderCover(data, template) {
  const el = template.cloneNode(true);
  el.removeAttribute('style');

  const img = el.querySelector('img');

  if (img && data?.image) {
    if (data.image.src) img.src = data.image.src;
    if (data.image.alt) img.alt = data.image.alt;
  }

  return el;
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

  return el;
}

// ========================================
// BLOCK RENDERERS
// ========================================

function renderBlock(block) {
  if (!block || !block.type) return null;

  switch (block.type) {
    case 'intro':
      return renderIntro(block);
    case 'paragraph':
      return renderParagraph(block);
    case 'section':
      return renderSection(block);
    case 'callout':
      return renderCallout(block);
    case 'quote':
      return renderQuote(block);
    case 'list':
      return renderList(block);
    case 'checklist':
      return renderChecklist(block);
    case 'table':
      return renderTable(block);
    case 'grid':
      return renderGrid(block);
    default:
      console.warn(`Unknown block type: ${block.type}`);
      return null;
  }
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

function renderContent(data) {
  const PAGE_HEIGHT = 1056;
  const WRAPPER_MAX_HEIGHT = PAGE_HEIGHT - 80; // minus 40px top + 40px bottom padding

  // Temporary measurement container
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
    page.style.overflow = 'visible'; // Allow overflow during measurement
    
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

  // Add title if present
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
  const result = document.createElement('div');
  pages.forEach(({ page, wrapper }) => {
    // Reset page to fixed dimensions
    page.style.position = 'relative';
    page.style.height = '1056px';
    page.style.overflow = 'hidden';
    
    result.appendChild(page);
  });

  return result;
}

// -----------------------------
// MAIN ENGINE
// -----------------------------

async function initManifestRender() {
  const manifest = await loadManifest();
  if (!manifest.length) return;

  const book = document.getElementById('book');
  const recipeTemplate = document.querySelector('section.page.recipe[style*="display: none"]');
  const coverTemplate = document.querySelector('section.page.cover-template');

  if (!book || !recipeTemplate || !coverTemplate) return;

  const staticTocs = Array.from(document.querySelectorAll('section.page'))
    .filter(p => p.querySelector('.toc-nav'))
    .map(p => p.cloneNode(true));

  const reference = document.querySelector('#reference-guide');
  const referenceCopy = reference ? reference.cloneNode(true) : null;

  const pages = [];
  let tocIndex = 0;

  for (const entry of manifest) {
    if (entry.type === 'cover') pages.push({ type: 'cover', file: entry.file });
    else if (entry.type === 'chapter-cover') pages.push({ type: 'cover', file: entry.file });
    else if (entry.type === 'toc') pages.push({ type: 'toc', index: tocIndex++ });
    else if (entry.type === 'recipe') pages.push({ type: 'recipe', file: entry.file });
    else if (entry.type === 'content') pages.push({ type: 'content', file: entry.file });
    else if (entry.type === 'reference') pages.push({ type: 'reference' });
  }

  book.innerHTML = '';

  for (const p of pages) {
    let el = null;

    if (p.type === 'cover') {
      const data = await loadJSON(p.file);
      if (data) el = renderCover(data, coverTemplate);
    }

    if (p.type === 'recipe') {
      const data = await loadJSON(p.file);
      if (data) el = renderRecipe(data, recipeTemplate);
    }

    if (p.type === 'content') {
      const data = await loadJSON(p.file);
      if (data) el = renderContent(data);
    }

    if (p.type === 'toc') el = staticTocs[p.index] || null;
    if (p.type === 'reference') el = referenceCopy;

    if (el) {
      // For content, el may be a container with multiple pages
      if (el.classList && el.classList.contains('page')) {
        book.appendChild(el);
      } else if (el.children) {
        // Container with multiple pages, append each page
        Array.from(el.children).forEach(page => book.appendChild(page));
      } else {
        book.appendChild(el);
      }
    }
  }
}

// -----------------------------
// INIT
// -----------------------------

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initManifestRender);
} else {
  initManifestRender();
}