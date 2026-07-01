const express = require('express');
const { getRecipes, getRecipe, getAllTags } = require('../lib/search');

const router = express.Router();

/**
 * GET /api/recipes - Get all recipes with optional filtering
 * Query params:
 *   - tag: filter by tag
 *   - sortBy: 'title' or 'calories'
 *   - limit: max results
 *   - offset: pagination offset
 */
router.get('/', (req, res) => {
  try {
    const recipes = getRecipes({
      tag: req.query.tag,
      sortBy: req.query.sortBy
    });

    const offset = parseInt(req.query.offset) || 0;
    const limit = parseInt(req.query.limit) || 50;
    
    const paginated = recipes.slice(offset, offset + limit);
    
    res.json({
      total: recipes.length,
      offset,
      limit,
      count: paginated.length,
      recipes: paginated.map(r => ({
        id: r.id,
        title: r.title,
        tags: r.tags,
        calories: r.calories,
        cookingTime: r.cookingTime,
        packedWeight: r.packedWeight
      }))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/recipes/tags - Get all available tags
 */
router.get('/tags', (req, res) => {
  try {
    res.json({ tags: getAllTags() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/recipes/:id - Get a specific recipe
 */
router.get('/:id', (req, res) => {
  try {
    const recipe = getRecipe(req.params.id);
    if (!recipe) {
      return res.status(404).json({ error: 'Recipe not found' });
    }

    res.json({
      id: recipe.id,
      title: recipe.title,
      tags: recipe.tags,
      calories: recipe.calories,
      cookingTime: recipe.cookingTime,
      packedWeight: recipe.packedWeight,
      cookingImplements: recipe.fullData.content?.left?.cookingImplements || [],
      ingredients: recipe.fullData.content?.left?.ingredients || [],
      steps: recipe.fullData.content?.right?.steps || [],
      note: recipe.fullData.content?.right?.note || '',
      hero: recipe.fullData.hero || {}
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
