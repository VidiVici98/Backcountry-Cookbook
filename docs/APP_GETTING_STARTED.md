# 🏕️ Backcountry Cookbook App - Getting Started

Welcome! This is your proof-of-concept app for the Backcountry Cookbook. You can browse recipes, search for ingredients, and start building meal planning features.

## Quick Start (2 minutes)

### Step 1: Start the App
```bash
npm run app:start
```

You should see:
```
✅ Indexed 50+ recipes
✅ Indexed 20+ content pages
🍳 Backcountry Cookbook App running at http://localhost:3001
📱 Open your browser to start exploring!
```

### Step 2: Open Your Browser
Navigate to: **http://localhost:3001**

### Step 3: Explore!
- Click "Recipes" to browse all recipes
- Try "Search" to find recipes by ingredient
- Check "Stats" to see cookbook insights
- Try the "Meal Planner" beta feature

## What's Included

### Features Ready to Use ✅

| Feature | Status | Notes |
|---------|--------|-------|
| Recipe Browser | ✅ Complete | Browse 50+ recipes with filters |
| Search | ✅ Complete | Full-text search by recipe name, ingredients, tags |
| Recipe Details | ✅ Complete | Ingredients, steps, cooking time, calories |
| Statistics | ✅ Complete | Nutrition stats, tag breakdown, quick recipes |
| Responsive Design | ✅ Complete | Works on mobile, tablet, desktop |
| API Backend | ✅ Complete | REST API ready for more features |

### Features in Development 🚀

| Feature | Status | Notes |
|---------|--------|-------|
| Meal Planner | 🚀 Beta | UI in place, ready for algorithm |
| Shopping Lists | 📋 Planned | Export ingredients with quantities |
| Content Browser | 📖 Planned | Browse book chapters |
| User Accounts | 👤 Planned | Save favorites and meal plans |
| Export/Share | 💾 Planned | PDF and image export |

## How to Use

### Browse Recipes
1. Click **"Recipes"** in the header
2. Use the **tag filter** to narrow down (e.g., "Vegetarian", "One-Pot")
3. Sort by title or calories
4. Click any recipe card to see full details

### Search for Recipes
1. Click **"Search"**
2. Type what you're looking for:
   - Recipe name: "Bean Burrito"
   - Ingredient: "Cheese"
   - Tag: "Vegetarian"
3. Results appear instantly

### View Recipe Details
- All ingredients with quantities
- Cooking implements needed
- Step-by-step instructions
- Cooking time and calories
- Special notes from the author

### Check Statistics
- Total recipe count
- Average calories per recipe
- Breakdown by dietary category
- Quick recipes (< 5 minutes)

## Project Structure

```
Backcountry-Cookbook/
├── app-server/          # Backend (Express)
│   ├── server.js        # Main server
│   ├── routes/          # API endpoints
│   └── lib/
│       └── search.js    # Recipe indexing & search
│
├── app-ui/              # Frontend
│   ├── index.html       # App shell
│   ├── app.js           # Frontend logic
│   └── styles.css       # Styling
│
└── data/                # Content (recipes, chapters, etc.)
    ├── recipes/         # All recipe JSON files
    ├── content/         # Chapter content
    └── index.json       # Book manifest
```

## API Endpoints

The app provides a REST API. You can test it with `curl`:

### List all recipes
```bash
curl http://localhost:3001/api/recipes
```

### Search
```bash
curl "http://localhost:3001/api/search?q=bean"
```

### Get specific recipe
```bash
curl http://localhost:3001/api/recipes/bean-burrito
```

### Get statistics
```bash
curl http://localhost:3001/api/content/stats
```

See [app-server/README.md](app-server/README.md) for complete API documentation.

## Building Features

### Adding a Recipe to the Catalog
1. Create a new JSON file in `data/recipes/`
2. Follow the template at `data/recipes/0-recipe-template.json`
3. Restart the app - it will be automatically indexed

### Adding a New Search Filter
Edit `app-server/lib/search.js` to add more searchable fields.

### Adding a New View/Page
1. Add HTML section in `app-ui/index.html`
2. Add navigation button and view logic
3. Add styling to `app-ui/styles.css`
4. Add event handlers to `app-ui/app.js`

### Styling Customization
All colors, fonts, and spacing are in `app-ui/styles.css`:
- Look for `:root { --color-primary: ... }`
- Change colors to match your brand
- Fonts are Georgia (serif) and system sans-serif

## Troubleshooting

### "Cannot connect to server"
Make sure the server is running:
```bash
npm run app:start
```

### "No recipes found"
Check that the `data/recipes/` directory has JSON files. The app should output:
```
✅ Indexed 50+ recipes
```

### Recipes not appearing after adding one
Restart the app server:
```bash
Ctrl+C  # to stop
npm run app:start  # to restart
```

### Search not working
- Check browser console for errors (F12)
- Make sure backend server is responding: `curl http://localhost:3001/api/health`

## Next Steps

### For Users
- Explore all recipes
- Try different search queries
- Give feedback on the UI and features

### For Developers
1. Run the app and test the features
2. Read [app-server/README.md](app-server/README.md) for backend details
3. Read [app-ui/README.md](app-ui/README.md) for frontend details
4. Start building new features:
   - Implement meal planner algorithm
   - Add shopping list export
   - Create user authentication
   - Build sharing features

### Suggested First Features to Build
1. **Meal Planner**: Auto-generate meal plans based on calorie goals
2. **Shopping List**: Export ingredients grouped by category
3. **Favorites**: Save favorite recipes
4. **Print Recipe**: Print individual recipes
5. **Dietary Filters**: Filter by allergens, dietary restrictions

## Performance Notes

- **First load**: ~200ms (recipe indexing)
- **Search**: <50ms (in-memory search)
- **Recipe load**: ~100ms (network + rendering)
- **App size**: ~15KB (HTML, CSS, JS combined)

## Browser Support

- ✅ Chrome 90+
- ✅ Firefox 88+
- ✅ Safari 14+
- ✅ Edge 90+
- ✅ Mobile browsers (iOS Safari, Chrome Android)

## Architecture Decisions

### Why vanilla JavaScript?
- Lightweight (~10KB)
- No build process needed
- Perfect for proof of concept
- Easy to understand and modify
- Can upgrade to framework later if needed

### Why Express backend?
- Already in package.json
- Simple routing
- Easy to add features
- Good for APIs
- Can scale to larger systems

### Why in-memory indexing?
- Fast for current dataset (~50-100 recipes)
- No database setup needed
- Good for proof of concept
- Easy to migrate to database later

## Support & Feedback

As you use the app:
- Note what works well
- Note what could be better
- Test on different devices
- Check console for errors
- Consider user feedback

This is a foundation to build on! 🚀

---

**Next**: [Start the server with `npm run app:start` and explore!](http://localhost:3001)
