const state = {
  products: [],
  productMap: new Map(),
  previewPages: [],
  activePreviewIndex: 0,
  toastTimeout: null,
};

async function loadJSON(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path}`);
  }
  return response.json();
}

function clearElement(element) {
  if (!element) return;
  element.replaceChildren();
}

function appendTextItems(container, items, tagName) {
  clearElement(container);
  items.forEach((item) => {
    const child = document.createElement(tagName);
    child.textContent = item;
    container.appendChild(child);
  });
}

function createButton({ text, className, dataset = {}, onClick }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  Object.entries(dataset).forEach(([key, value]) => {
    button.dataset[key] = value;
  });
  if (onClick) {
    button.addEventListener('click', onClick);
  }
  return button;
}

function createElement(tagName, { className, text } = {}) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function showToast(message) {
  const toast = document.getElementById('site-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.dataset.visible = 'true';
  window.clearTimeout(state.toastTimeout);
  state.toastTimeout = window.setTimeout(() => {
    toast.dataset.visible = 'false';
  }, 2800);
}

function renderHero(hero) {
  document.getElementById('hero-eyebrow').textContent = hero.eyebrow;
  document.getElementById('hero-title-1').textContent = hero['title-1'] || '';
  document.getElementById('hero-title-2').textContent = hero['title-2'] || '';
  document.getElementById('hero-title-3').textContent = hero['title-3'] || '';
  document.getElementById('hero-title-4').textContent = hero['title-4'] || '';
  document.getElementById('hero-subtitle').textContent = hero.subtitle;

  const primaryButton = document.getElementById('hero-buy-button');
  const previewButton = document.getElementById('hero-preview-button');
  const featuredProduct = state.productMap.get(hero.primaryProductId) || state.products[0];

  primaryButton.textContent = hero.primaryCtaLabel;
  primaryButton.setAttribute('aria-label', hero.primaryCtaLabel);
  primaryButton.dataset.productId = featuredProduct?.id || '';
  primaryButton.dataset.stripePriceId = featuredProduct?.stripe_price_id || '';
  primaryButton.dataset.checkoutMode = featuredProduct?.checkout_mode || 'payment';

  previewButton.textContent = hero.secondaryCtaLabel;
  previewButton.setAttribute('aria-label', hero.secondaryCtaLabel);
  previewButton.addEventListener('click', () => openPreview(0));

  appendTextItems(document.getElementById('hero-availability'), hero.availability, 'li');
  appendTextItems(document.getElementById('hero-highlights'), hero.highlights, 'div');
}

function renderProblem(problem) {
  document.getElementById('problem-headline').textContent = problem.headline;
  appendTextItems(document.getElementById('problem-points'), problem.points, 'li');
}

function renderSolution(solution) {
  document.getElementById('solution-headline').textContent = solution.headline;
  document.getElementById('solution-body').textContent = solution.body;
  appendTextItems(document.getElementById('solution-pillars'), solution.pillars, 'li');
}

function renderProof(proof) {
  document.getElementById('proof-headline').textContent = proof.headline;
  const container = document.getElementById('proof-items');
  clearElement(container);
  proof.items.forEach((item) => {
    const article = createElement('article', { className: 'content-card' });
    article.appendChild(createElement('p', { text: item }));
    container.appendChild(article);
  });
}

function renderOffer(offer) {
  document.getElementById('offer-headline').textContent = offer.headline;
  document.getElementById('offer-body').textContent = offer.body;
  const container = document.getElementById('offer-actions');
  clearElement(container);

  offer.actions.forEach((action, index) => {
    const wrapper = createElement('div');
    wrapper.appendChild(createElement('p', { text: action }));

    if (index === 0) {
      const featured = state.products.find((product) => product.featured) || state.products[0];
      wrapper.appendChild(createButton({
        text: 'Buy the Book',
        className: 'button button-primary',
        dataset: {
          productId: featured?.id || '',
          stripePriceId: featured?.stripe_price_id || '',
          checkoutMode: featured?.checkout_mode || 'payment',
        },
      }));
    } else if (index === 1) {
      wrapper.appendChild(createButton({
        text: 'Read Preview',
        className: 'button button-secondary',
        dataset: { previewTrigger: 'true' },
      }));
    } else {
      wrapper.appendChild(createButton({
        text: 'Join the List',
        className: 'button button-secondary',
        dataset: { scrollTarget: '#signup' },
      }));
    }

    container.appendChild(wrapper);
  });
}

function createProductCard(product) {
  const article = createElement('article', {
    className: `product-card ${product.featured ? 'featured' : ''}`.trim(),
  });
  const header = createElement('div', { className: 'product-header' });
  const titleGroup = createElement('div');
  titleGroup.appendChild(createElement('p', { className: 'card-kicker', text: product.availability }));
  titleGroup.appendChild(createElement('h3', { text: product.title }));
  header.appendChild(titleGroup);
  header.appendChild(createElement('div', { className: 'product-price', text: product.price }));

  const description = createElement('p', { text: product.description });
  const meta = createElement('div', { className: 'product-meta' });
  meta.appendChild(createElement('span', { text: product.format }));
  meta.appendChild(createElement('span', { text: product.stripe_price_id }));

  const includedItems = createElement('ul');
  appendTextItems(includedItems, product.includedItems, 'li');

  article.append(header, description, meta, includedItems);
  article.appendChild(createButton({
    text: product.ctaLabel,
    className: `button ${product.featured ? 'button-primary' : 'button-secondary'}`,
    dataset: {
      productId: product.id,
      stripePriceId: product.stripe_price_id,
      checkoutMode: product.checkout_mode,
    },
  }));

  return article;
}

function renderProducts(products) {
  const grid = document.getElementById('product-grid');
  clearElement(grid);
  products.forEach((product) => {
    grid.appendChild(createProductCard(product));
  });
}

function createPreviewCard(page, index) {
  const article = createElement('article', { className: 'preview-card' });
  const image = document.createElement('img');
  image.src = page.image;
  image.alt = page.title;

  const meta = createElement('div', { className: 'preview-meta' });
  meta.appendChild(createElement('h3', { text: page.title }));
  meta.appendChild(createElement('span', { className: 'preview-type', text: page.type }));

  article.append(image, meta, createElement('p', { text: page.description }));
  article.appendChild(createButton({
    text: 'Open Preview',
    className: 'button button-secondary',
    dataset: { previewIndex: String(index) },
  }));
  return article;
}

function renderPreviewPages(pages) {
  const container = document.getElementById('preview-grid');
  clearElement(container);
  pages.forEach((page, index) => {
    container.appendChild(createPreviewCard(page, index));
  });
}

function renderSocialProof(section) {
  document.getElementById('social-headline').textContent = section.headline;
  const container = document.getElementById('social-grid');
  clearElement(container);
  section.items.forEach((item) => {
    const article = createElement('article', { className: 'social-card' });
    const image = document.createElement('img');
    image.src = item.image;
    image.alt = item.alt;
    article.append(
      image,
      createElement('h3', { text: item.title }),
      createElement('p', { text: item.description }),
    );
    container.appendChild(article);
  });
}

function updateReader() {
  const page = state.previewPages[state.activePreviewIndex];
  if (!page) return;

  document.getElementById('reader-type').textContent = page.type;
  document.getElementById('reader-title').textContent = page.title;
  document.getElementById('reader-description').textContent = page.description;
  const image = document.getElementById('reader-image');
  image.src = page.image;
  image.alt = page.title;
  document.getElementById('reader-count').textContent = `${state.activePreviewIndex + 1} / ${state.previewPages.length}`;
  document.getElementById('reader-prev').disabled = state.activePreviewIndex === 0;
  document.getElementById('reader-next').disabled = state.activePreviewIndex === state.previewPages.length - 1;
}

function openPreview(index) {
  if (!state.previewPages.length) return;
  state.activePreviewIndex = Math.max(0, Math.min(index, state.previewPages.length - 1));
  updateReader();
  const modal = document.getElementById('reader-modal');
  modal.dataset.open = 'true';
  modal.setAttribute('aria-hidden', 'false');
}

function closePreview() {
  const modal = document.getElementById('reader-modal');
  modal.dataset.open = 'false';
  modal.setAttribute('aria-hidden', 'true');
}

function startCheckout(productId) {
  const product = state.productMap.get(productId);
  if (!product) {
    showToast('Checkout coming soon. Product details are still being prepared.');
    return;
  }

  const checkoutIntent = {
    productId: product.id,
    title: product.title,
    stripePriceId: product.stripe_price_id,
    checkoutMode: product.checkout_mode,
  };

  console.log('Checkout placeholder intent', checkoutIntent);
  showToast(`Checkout coming soon for ${product.title}. Stripe hookup is still pending.`);
}

function handleSignupSubmit(event) {
  event.preventDefault();
  const email = document.getElementById('signup-email').value.trim();
  if (!email) {
    showToast('Enter an email address to test the signup placeholder.');
    return;
  }

  let signups = [];
  try {
    signups = JSON.parse(localStorage.getItem('site.testSignups') || '[]');
    if (!Array.isArray(signups)) {
      signups = [];
    }
  } catch (_error) {
    signups = [];
  }
  signups.push({ email, submittedAt: new Date().toISOString() });
  localStorage.setItem('site.testSignups', JSON.stringify(signups));
  event.target.reset();
  showToast('Signup integration coming soon. Your test signup was stored locally only.');
}

function bindEvents() {
  document.body.addEventListener('click', (event) => {
    const checkoutButton = event.target.closest('[data-product-id]');
    if (checkoutButton) {
      startCheckout(checkoutButton.dataset.productId);
      return;
    }

    const previewButton = event.target.closest('[data-preview-index], [data-preview-trigger="true"]');
    if (previewButton) {
      const index = Number(previewButton.dataset.previewIndex || 0);
      openPreview(index);
      return;
    }

    const scrollButton = event.target.closest('[data-scroll-target]');
    if (scrollButton) {
      document.querySelector(scrollButton.dataset.scrollTarget)?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (event.target.closest('[data-close-reader="true"]') || event.target.id === 'reader-close') {
      closePreview();
    }
  });

  document.getElementById('reader-prev').addEventListener('click', () => {
    if (state.activePreviewIndex > 0) {
      state.activePreviewIndex -= 1;
      updateReader();
    }
  });

  document.getElementById('reader-next').addEventListener('click', () => {
    if (state.activePreviewIndex < state.previewPages.length - 1) {
      state.activePreviewIndex += 1;
      updateReader();
    }
  });

  document.getElementById('signup-form').addEventListener('submit', handleSignupSubmit);

  document.addEventListener('keydown', (event) => {
    const modalOpen = document.getElementById('reader-modal').dataset.open === 'true';
    if (!modalOpen) return;

    if (event.key === 'Escape') {
      closePreview();
    } else if (event.key === 'ArrowRight' && state.activePreviewIndex < state.previewPages.length - 1) {
      state.activePreviewIndex += 1;
      updateReader();
    } else if (event.key === 'ArrowLeft' && state.activePreviewIndex > 0) {
      state.activePreviewIndex -= 1;
      updateReader();
    }
  });
}

async function init() {
  try {
    const [productsData, funnelData, previewData] = await Promise.all([
      loadJSON('data/products.json'),
      loadJSON('data/funnel.json'),
      loadJSON('data/preview-pages.json'),
    ]);

    state.products = productsData.products || [];
    state.productMap = new Map(state.products.map((product) => [product.id, product]));
    state.previewPages = previewData.pages || [];

    renderHero(funnelData.hero);
    renderProblem(funnelData.problem);
    renderSolution(funnelData.solution);
    renderProof(funnelData.proof);
    renderProducts(state.products);
    renderOffer(funnelData.offer);
    renderPreviewPages(state.previewPages);
    renderSocialProof(funnelData.socialProof);
    bindEvents();
  } catch (error) {
    console.error(error);
    showToast('Sales platform data failed to load. Check the JSON files and try again.');
  }
}

document.addEventListener('DOMContentLoaded', init);
window.startCheckout = startCheckout;
