const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const siteRoot = path.join(repoRoot, 'site');

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function readJson(relativePath) {
  const filePath = path.join(siteRoot, relativePath);
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

const requiredFiles = [
  'index.html',
  'styles.css',
  'app.js',
  'README.md',
  path.join('data', 'products.json'),
  path.join('data', 'funnel.json'),
  path.join('data', 'preview-pages.json'),
];

requiredFiles.forEach((relativePath) => {
  assert(fs.existsSync(path.join(siteRoot, relativePath)), `Missing required site file: ${relativePath}`);
});

const products = readJson(path.join('data', 'products.json')).products;
assert(Array.isArray(products) && products.length > 0, 'products.json must include a non-empty products array');
products.forEach((product, index) => {
  ['id', 'title', 'description', 'price', 'format', 'ctaLabel', 'stripe_price_id', 'checkout_mode'].forEach((key) => {
    assert(product[key], `products.json product ${index} is missing ${key}`);
  });
  assert(Array.isArray(product.includedItems) && product.includedItems.length > 0, `products.json product ${index} must include includedItems`);
});

const funnel = readJson(path.join('data', 'funnel.json'));
['hero', 'problem', 'solution', 'proof', 'offer', 'socialProof'].forEach((key) => {
  assert(funnel[key], `funnel.json is missing ${key}`);
});

const previewPages = readJson(path.join('data', 'preview-pages.json')).pages;
assert(Array.isArray(previewPages) && previewPages.length > 0, 'preview-pages.json must include at least one preview page');
previewPages.forEach((page, index) => {
  ['title', 'type', 'image', 'description'].forEach((key) => {
    assert(page[key], `preview-pages.json page ${index} is missing ${key}`);
  });
  assert(fs.existsSync(path.join(siteRoot, page.image)), `Preview image is missing for ${page.title}: ${page.image}`);
});

const html = fs.readFileSync(path.join(siteRoot, 'index.html'), 'utf8');
assert(html.includes('data-product-id') === false, 'Product button hooks should be rendered by app.js, not hard-coded in index.html');
assert(html.includes('site/data/products.json') || html.includes('data/products.json'), 'index.html should describe the JSON-driven product source');

const appJs = fs.readFileSync(path.join(siteRoot, 'app.js'), 'utf8');
assert(appJs.includes('function startCheckout(productId)'), 'app.js must expose startCheckout(productId)');
assert(appJs.includes('Checkout coming soon'), 'app.js must include the checkout placeholder message');

console.log('Static sales site validation passed.');
