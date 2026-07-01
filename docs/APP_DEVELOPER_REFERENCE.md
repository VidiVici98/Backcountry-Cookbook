# Backcountry Cookbook App - Developer Quick Reference

## Essential Commands

```bash
# Start the app
npm run app:start

# API endpoint tests
curl http://localhost:3001/api/recipes
curl http://localhost:3001/api/search?q=bean
curl http://localhost:3001/api/recipes/bean-burrito
curl http://localhost:3001/api/content/stats
```

## Project Files at a Glance

| File | Purpose | Key Details |
|------|---------|------------|
| `app-server/server.js` | Express app | Port 3001, serves app-ui/ static |
| `app-server/lib/search.js` | Content indexing | Loads recipes, creates index |
| `app-server/routes/recipes.js` | Recipe API | GET /api/recipes, /api/recipes/:id |
| `app-server/routes/search.js` | Search API | GET /api/search?q=query |
| `app-server/routes/content.js` | Content API | GET /api/content/stats |
| `app-server/routes/meal-planner.js` | Planner API | POST /api/meal-planner/plan |
| `app-ui/index.html` | App shell | All view sections defined |
| `app-ui/app.js` | Frontend logic | View switching, data loading, events |
| `app-ui/styles.css` | Styling | CSS Grid, Flexbox, responsive |

## Code Patterns

### Adding a New API Endpoint

Create `app-server/routes/newfeature.js`:
```javascript
const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  try {
    const data = { /* your logic */ };
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
```

Register in `app-server/server.js`:
```javascript
const newFeatureRouter = require('./routes/newfeature');
app.use('/api/newfeature', newFeatureRouter);
```

### Adding a New View

Add to `app-ui/index.html`:
```html
<section id="newview-view" class="view">
  <h2>New View</h2>
  <div id="newview-content">Content here</div>
</section>
```

Add to `app-ui/app.js`:
```javascript
if (viewName === 'newview') {
  // Load data if needed
  this.loadNewViewData();
}
```

### Accessing Recipe Data

Frontend:
```javascript
// List recipes
const res = await fetch('/api/recipes');
const data = await res.json();
// data.recipes contains recipe array

// Get single recipe
const res = await fetch(`/api/recipes/${id}`);
const recipe = await res.json();
// recipe has: id, title, tags, calories, ingredients, steps
```

Backend:
```javascript
const { getRecipe, getRecipes, searchContent } = require('../lib/search');

const recipe = getRecipe('bean-burrito');
const allRecipes = getRecipes({ tag: 'Vegetarian' });
const results = searchContent('cheese');
```

## Color Variables (Customize These)

Edit `app-ui/styles.css` `:root`:
```css
--color-primary: #8b6f47;           /* Brown headings */
--color-primary-dark: #6d5833;      /* Darker brown */
--color-primary-light: #a88860;     /* Lighter brown */
--color-secondary: #d4a574;         /* Tan accents */
--color-accent: #c84c1a;            /* Orange for important */
--color-bg: #f9f7f4;                /* Light background */
--color-surface: #ffffff;           /* Card backgrounds */
--color-text-primary: #2c2416;      /* Main text */
```

## Spacing Variables

```css
--spacing-xs: 0.25rem;      /* 4px */
--spacing-sm: 0.5rem;       /* 8px */
--spacing-md: 1rem;         /* 16px */
--spacing-lg: 1.5rem;       /* 24px */
--spacing-xl: 2rem;         /* 32px */
--spacing-xxl: 3rem;        /* 48px */
```

## Common Tasks

### Search Implementation Details

The `search.js` module:
1. Scans `/data/recipes/` and `/data/content/` on startup
2. Builds `contentIndex.searchIndex` object with normalized terms
3. Maps terms to recipes/content for fast lookup
4. Performs substring matching for partial queries
5. Returns exact matches first, then partials

### Recipe Display Patterns

Ingredient display:
```javascript
{
  quantity: 1,
  unit: "cup",
  item: "Beans"
}
// Renders as: "1 cup Beans"
```

Tags display:
```javascript
tags: ["Vegetarian", "One-Pot"]
// Color-coded based on CSS class
```

Cooking implements:
```javascript
cookingImplements: ["Pot", "Stove"]
// Simple list, no quantities
```

Steps display:
```javascript
steps: ["Step 1...", "Step 2..."]
// Auto-numbered with CSS counter-reset
```

### Frontend State Management

App state is in `APP` object:
```javascript
APP = {
  currentView: 'home',        // Current page
  currentRecipe: null,        // Selected recipe
  recipes: [],               // Loaded recipes
  allTags: [],               // Available tags
}
```

View switching:
```javascript
APP.switchView('recipes');   // Changes current view
// Updates DOM, nav buttons, scrolls to top
```

### Error Handling

Backend:
```javascript
try {
  // operation
} catch (error) {
  res.status(500).json({ error: error.message });
}
```

Frontend:
```javascript
if (!res.ok) throw new Error('Request failed');
// .catch() shows error in UI
```

## Debugging Tips

### Console logging
```javascript
console.log('Value:', value);
console.error('Error:', error);
```

### Check indexing
```javascript
// In app-server/lib/search.js, logs show:
✅ Indexed 50 recipes
✅ Indexed 20 content pages
```

### API testing
```bash
curl http://localhost:3001/api/health  # Should return {"status":"ok"}
```

### Frontend debugging
- Open DevTools (F12)
- Check Console tab for errors
- Check Network tab for API calls
- Use debugger; statement in JS

## Performance Tips

- Search uses in-memory index (fast)
- Recipe loading paginated (default 50 at a time)
- Debounced search input (300ms)
- CSS animations use transform/opacity (GPU accelerated)
- No framework overhead

## Mobile Responsive Breakpoints

```css
@media (max-width: 768px) {
  /* Tablet and smaller */
}
```

Changes:
- Stack layouts vertically
- Full-width buttons
- Single column recipes list
- Adjust font sizes

## Common Recipe JSON Structure

```json
{
  "type": "recipe",
  "hero": {
    "title": "Recipe Name",
    "tags": ["Tag1", "Tag2"],
    "image": {
      "src": "../assets/images/name.webp",
      "alt": "Description"
    }
  },
  "meta": {
    "calories": 650,
    "packedWeight": "6oz",
    "cookingTime": "~5 Min"
  },
  "content": {
    "left": {
      "cookingImplements": ["Pot"],
      "ingredients": [
        {"quantity": 1, "unit": "cup", "item": "Beans"}
      ]
    },
    "right": {
      "steps": ["Step 1...", "Step 2..."],
      "note": "Optional tip"
    }
  }
}
```

## File Size Budget

- HTML: ~280 lines / 12KB
- CSS: ~700 lines / 25KB
- JS: ~500 lines / 15KB
- **Total**: ~1,480 lines / 52KB

## Testing Checklist

- [ ] Start: `npm run app:start`
- [ ] Browse recipes works
- [ ] Tag filter works
- [ ] Sort works
- [ ] Search returns results
- [ ] Recipe detail shows all fields
- [ ] Stats display correctly
- [ ] No console errors
- [ ] Works on mobile
- [ ] Meal planner UI appears

## Environment Variables

None currently required. To add:
```javascript
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';
```

## Future Architecture

When scaling:
- ✋ Database: Add MongoDB or PostgreSQL
- ✋ Authentication: Add JWT or OAuth
- ✋ Caching: Add Redis for search
- ✋ Frontend: Add React/Vue if needed
- ✋ Testing: Add Jest/Mocha
- ✋ Deployment: Docker + CI/CD

## Useful NPM Scripts

```bash
npm run app:start        # Run the app
npm run app:dev         # Same as above
npm install             # Install dependencies
npm test                # Run tests (when added)
```

---

**Quick Start**: `npm run app:start` → Open http://localhost:3001
