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
  document.getElementById('hero-title').textContent = hero.title;
  document.getElementById('hero-subtitle').textContent = hero.subtitle;

  const primaryButton = document.getElementById('hero-buy-button');
  const previewButton = document.getElementById('hero-preview-button');
  const featuredProduct = state.productMap.get(hero.primaryProductId) || state.products[0];

  primaryButton.textContent = hero.primaryCtaLabel;
  primaryButton.dataset.productId = featuredProduct?.id || '';
  primaryButton.dataset.stripePriceId = featuredProduct?.stripe_price_id || '';
  primaryButton.dataset.checkoutMode = featuredProduct?.checkout_mode || 'payment';

  previewButton.textContent = hero.secondaryCtaLabel;
  previewButton.addEventListener('click', () => openPreview(0));

  const availabilityList = document.getElementById('hero-availability');
  availabilityList.innerHTML = hero.availability.map((item) => `<li>${item}</li>`).join('');

  const highlights = document.getElementById('hero-highlights');
  highlights.innerHTML = hero.highlights.map((item) => `<div>${item}</div>`).join('');
}

function renderProblem(problem) {
  document.getElementById('problem-headline').textContent = problem.headline;
  document.getElementById('problem-points').innerHTML = problem.points.map((point) => `<li>${point}</li>`).join('');
}

function renderSolution(solution) {
  document.getElementById('solution-headline').textContent = solution.headline;
  document.getElementById('solution-body').textContent = solution.body;
  document.getElementById('solution-pillars').innerHTML = solution.pillars.map((pillar) => `<li>${pillar}</li>`).join('');
}

function renderProof(proof) {
  document.getElementById('proof-headline').textContent = proof.headline;
  document.getElementById('proof-items').innerHTML = proof.items
    .map((item) => `
      <article class="content-card">
        <p>${item}</p>
      </article>
    `)
    .join('');
}

function renderOffer(offer) {
  document.getElementById('offer-headline').textContent = offer.headline;
  document.getElementById('offer-body').textContent = offer.body;
  document.getElementById('offer-actions').innerHTML = offer.actions
    .map((action, index) => {
      if (index === 0) {
        const featured = state.products.find((product) => product.featured) || state.products[0];
        return `
          <div>
            <p>${action}</p>
            <button class="button button-primary" type="button" data-product-id="${featured?.id || ''}" data-stripe-price-id="${featured?.stripe_price_id || ''}" data-checkout-mode="${featured?.checkout_mode || 'payment'}">Buy the Book</button>
          </div>
        `;
      }
      if (index === 1) {
        return `
          <div>
            <p>${action}</p>
            <button class="button button-secondary" type="button" data-preview-trigger="true">Read Preview</button>
          </div>
        `;
      }
      return `
        <div>
          <p>${action}</p>
          <button class="button button-secondary" type="button" data-scroll-target="#signup">Join the List</button>
        </div>
      `;
    })
    .join('');
}

function createProductCard(product) {
  return `
    <article class="product-card ${product.featured ? 'featured' : ''}">
      <div class="product-header">
        <div>
          <p class="card-kicker">${product.availability}</p>
          <h3>${product.title}</h3>
        </div>
        <div class="product-price">${product.price}</div>
      </div>
      <p>${product.description}</p>
      <div class="product-meta">
        <span>${product.format}</span>
        <span>${product.stripe_price_id}</span>
      </div>
      <ul>
        ${product.includedItems.map((item) => `<li>${item}</li>`).join('')}
      </ul>
      <button
        class="button ${product.featured ? 'button-primary' : 'button-secondary'}"
        type="button"
        data-product-id="${product.id}"
        data-stripe-price-id="${product.stripe_price_id}"
        data-checkout-mode="${product.checkout_mode}"
      >${product.ctaLabel}</button>
    </article>
  `;
}

function renderProducts(products) {
  const grid = document.getElementById('product-grid');
  grid.innerHTML = products.map(createProductCard).join('');
}

function createPreviewCard(page, index) {
  return `
    <article class="preview-card">
      <img src="${page.image}" alt="${page.title}">
      <div class="preview-meta">
        <h3>${page.title}</h3>
        <span class="preview-type">${page.type}</span>
      </div>
      <p>${page.description}</p>
      <button class="button button-secondary" type="button" data-preview-index="${index}">Open Preview</button>
    </article>
  `;
}

function renderPreviewPages(pages) {
  document.getElementById('preview-grid').innerHTML = pages.map(createPreviewCard).join('');
}

function renderSocialProof(section) {
  document.getElementById('social-headline').textContent = section.headline;
  document.getElementById('social-grid').innerHTML = section.items
    .map((item) => `
      <article class="social-card">
        <img src="${item.image}" alt="${item.alt}">
        <h3>${item.title}</h3>
        <p>${item.description}</p>
      </article>
    `)
    .join('');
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

  const signups = JSON.parse(localStorage.getItem('site.testSignups') || '[]');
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
