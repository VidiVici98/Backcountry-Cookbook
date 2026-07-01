const express = require('express');
const { getRecipe } = require('../lib/search');

const router = express.Router();

/**
 * POST /api/meal-planner/plan - Create a meal plan
 */
router.post('/plan', (req, res) => {
  try {
    const { days, peopleCount, preferredTags } = req.body;

    if (!days || !peopleCount) {
      return res.status(400).json({ 
        error: 'days and peopleCount are required' 
      });
    }

    // Placeholder: Generate mock meal plan
    const plan = {
      id: `plan-${Date.now()}`,
      days: parseInt(days),
      peopleCount: parseInt(peopleCount),
      createdAt: new Date().toISOString(),
      meals: [],
      totalCalories: 0,
      totalWeight: 0,
      status: 'This is a proof of concept. Full meal planning coming soon!'
    };

    res.json(plan);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/meal-planner/suggestions - Get meal suggestions
 */
router.get('/suggestions', (req, res) => {
  try {
    const { days, peopleCount, calorieTarget } = req.query;

    res.json({
      message: 'Meal suggestions coming soon',
      placeholder: 'This endpoint will generate personalized meal plans',
      parameters: { days, peopleCount, calorieTarget }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
