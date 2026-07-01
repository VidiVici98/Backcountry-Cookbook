/**
 * Backcountry Cookbook Mobile App - Backend Server
 */

const express = require('express');
const path = require('path');
const fs = require('fs').promises;

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '../app-ui/public')));

// Serve cookbook assets
app.use('/assets/fonts', express.static(path.join(__dirname, '../../assets/fonts')));
app.use('/assets/images', express.static(path.join(__dirname, '../../assets/images')));
app.use('/assets/icons', express.static(path.join(__dirname, '../../assets/icons')));

// Serve cookbook's main styles and app.js so mobile app can use rendering functions
app.get('/styles.css', (req, res) => {
  res.sendFile(path.join(__dirname, '../../styles.css'));
});

app.get('/app.js', (req, res) => {
  res.sendFile(path.join(__dirname, '../../app.js'));
});

// ============================================================
// HELPERS
// ============================================================

async function loadJSON(filePath) {
  try {
    const fullPath = path.join(__dirname, '../../', filePath);
    const data = await fs.readFile(fullPath, 'utf-8');
    return JSON.parse(data);
  } catch (e) {
    return null;
  }
}

function buildSearchIndex(manifest) {
  const index = [];
  manifest.forEach((entry) => {
    if (entry.type === 'recipe') {
      const tags = Array.isArray(entry.tags) ? entry.tags : [];
      const category = entry.category || '';
      const searchTerms = `${entry.title} ${category} ${tags.join(' ')}`.toLowerCase();
      index.push({
        id: entry.file,
        type: 'recipe',
        title: entry.title,
        category: category,
        tags: tags,
        file: entry.file,
        searchTerms: searchTerms
      });
    } else if (entry.type === 'content') {
      const section = entry.section || entry.title || '';
      const searchTerms = `${entry.title} ${section}`.toLowerCase();
      index.push({
        id: entry.file,
        type: 'content',
        title: entry.title,
        section: section,
        file: entry.file,
        searchTerms: searchTerms
      });
    }
  });
  return index;
}

// ============================================================
// ROUTES
// ============================================================

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../app-ui/public/index.html'));
});

app.get('/api/manifest', async (req, res) => {
  const manifest = await loadJSON('data/index.json');
  res.json(manifest || []);
});

app.get('/api/recipe/*', async (req, res) => {
  const filePath = req.params[0];
  // Handle both full path (data/recipes/name.json) and name-only (name.json) formats
  let fullPath = filePath;
  if (!filePath.startsWith('data/')) {
    fullPath = `data/recipes/${filePath}`;
  }
  if (!fullPath.endsWith('.json')) {
    fullPath += '.json';
  }
  const data = await loadJSON(fullPath);
  res.json(data || {});
});

app.get('/api/content/*', async (req, res) => {
  const filePath = req.params[0];
  // Handle both full path (data/content/...) and name-only formats
  let fullPath = filePath;
  if (!filePath.startsWith('data/')) {
    fullPath = `data/content/${filePath}`;
  }
  if (!fullPath.endsWith('.json')) {
    fullPath += '.json';
  }
  const data = await loadJSON(fullPath);
  res.json(data || {});
});

app.get('/api/search', async (req, res) => {
  const query = (req.query.q || '').toLowerCase().trim();
  if (!query || query.length < 2) return res.json([]);

  const manifest = await loadJSON('data/index.json');
  const index = buildSearchIndex(manifest);
  const results = index
    .filter(item => item.searchTerms.includes(query))
    .slice(0, 50);
  res.json(results);
});

app.get('/api/recipes', async (req, res) => {
  const manifest = await loadJSON('data/index.json');
  const recipes = manifest.filter(entry => entry.type === 'recipe');
  res.json(recipes);
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// ============================================================
// START
// ============================================================

app.listen(PORT, () => {
  console.log(`📱 Backcountry Cookbook Mobile App`);
  console.log(`🚀 http://localhost:${PORT}`);
});
