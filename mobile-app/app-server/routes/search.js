const express = require('express');
const { searchContent } = require('../lib/search');

const router = express.Router();

/**
 * GET /api/search - Search across recipes and content
 * Query params:
 *   - q: search query (required)
 *   - limit: max results (default: 20)
 *   - type: filter by 'recipe' or 'content'
 */
router.get('/', (req, res) => {
  try {
    const query = req.query.q || '';
    
    if (!query.trim()) {
      return res.status(400).json({ 
        error: 'Search query required (use ?q=yourquery)' 
      });
    }

    const limit = parseInt(req.query.limit) || 20;
    const results = searchContent(query, { limit });

    // Filter by type if specified
    if (req.query.type) {
      results.results = results.results.filter(r => r.type === req.query.type);
    }

    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/search/bulk - Bulk search (useful for analytics or batching)
 */
router.post('/bulk', (req, res) => {
  try {
    const { queries } = req.body;
    if (!Array.isArray(queries)) {
      return res.status(400).json({ error: 'Expected array of queries' });
    }

    const results = queries.map(q => searchContent(q, { limit: 10 }));
    res.json({ results });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
