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

function renderContent(data) {
  const section = document.createElement('section');
  section.className = 'page';

  const wrapper = document.createElement('div');
  wrapper.style.padding = '40px';

  if (data?.title) {
    const h1 = document.createElement('h1');
    h1.textContent = safeString(data.title);
    wrapper.appendChild(h1);
  }

  if (typeof data?.content === 'string') {
    const p = document.createElement('p');
    p.textContent = data.content;
    wrapper.appendChild(p);
  }
  

  section.appendChild(wrapper);
  return section;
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

    if (el) book.appendChild(el);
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