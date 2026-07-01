const express = require('express');
const { getRecipes } = require('../lib/search');

const router = express.Router();

/**
 * GET /api/content - Get all content sections (stub for now)
 */
router.get('/', (req, res) => {
  try {
    // For now, return a summary of the book structure
    res.json({
      chapters: [
        { id: 'foundations', title: 'Foundations of Backcountry Cooking', type: 'chapter' },
        { id: 'stove-cooking', title: 'Stove Cooking', type: 'chapter' },
        { id: 'fire-cooking', title: 'Fire Cooking', type: 'chapter' },
        { id: 'water', title: 'Water Sourcing & Treatment', type: 'chapter' },
        { id: 'make-ahead', title: 'Make-Ahead Meals', type: 'chapter' }
      ],
      message: 'Content browsing coming soon'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/content/stats - Get content statistics
 */
router.get('/stats', (req, res) => {
  try {
    const recipes = getRecipes();
    
    const stats = {
      totalRecipes: recipes.length,
      avgCalories: Math.round(recipes.reduce((sum, r) => sum + (r.calories || 0), 0) / recipes.length),
      tags: {},
      vegetarianCount: 0,
      quickRecipes: 0 // Less than 5 minutes
    };

    recipes.forEach(r => {
      r.tags.forEach(tag => {
        stats.tags[tag] = (stats.tags[tag] || 0) + 1;
      });
      
      if (r.tags.includes('Vegetarian')) {
        stats.vegetarianCount++;
      }

      const cookTime = r.cookingTime?.toLowerCase() || '';
      if (cookTime.includes('~5') || cookTime.includes('~1') || cookTime.includes('~2')) {
        stats.quickRecipes++;
      }
    });

    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
