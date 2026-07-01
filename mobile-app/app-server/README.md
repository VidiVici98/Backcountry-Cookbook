# Backcountry Cookbook App - Proof of Concept

This is a complete proof-of-concept app for browsing, searching, and planning meals from the Backcountry Cookbook.

## Features Implemented

### ✅ Complete
- **Recipe Browser**: Browse all recipes with filtering by tags and sorting options
- **Search System**: Full-text search across recipes, ingredients, and tags
- **Recipe Details**: View complete recipe information including ingredients, cooking implements, steps, and nutritional data
- **Cookbook Statistics**: View stats about recipes (total count, average calories, vegetarian recipes, etc.)
- **Responsive UI**: Works great on desktop and mobile devices
- **Content Indexing**: Automatic indexing of all recipes and content pages for fast searching

### 🚀 Coming Soon (Placeholders in Place)
- **Meal Planner**: Generate optimized meal plans for multi-day trips
- **Shopping Lists**: Export ingredient lists with quantities
- **Content Browser**: Browse book chapters and content pages
- **Nutrition Calculator**: Detailed nutritional information
- **User Preferences**: Save favorites and preferences

## Architecture

```
app-server/
  ├── server.js              # Express app entry point
  ├── routes/
  │   ├── recipes.js         # Recipe endpoints
  │   ├── search.js          # Search endpoints
  │   ├── content.js         # Content endpoints
  │   └── meal-planner.js    # Meal planner endpoints
  └── lib/
      └── search.js          # Content indexing and search logic

app-ui/
  ├── index.html             # Main app shell
  ├── app.js                 # Frontend logic
  └── styles.css             # Styling
```

## Getting Started

### Prerequisites
- Node.js 14+ (already in package.json dependencies)
- npm or yarn

### Installation & Running

1. Install dependencies:
```bash
npm install
```

2. Start the app server:
```bash
npm run app:start
```

This will start the server on **http://localhost:3001**

3. Open your browser and navigate to:
```
http://localhost:3001
```

## API Endpoints

The app provides a RESTful API for building additional features:

### Recipes
- `GET /api/recipes` - List all recipes with optional filtering
- `GET /api/recipes/:id` - Get a specific recipe
- `GET /api/recipes/tags` - Get all available recipe tags

### Search
- `GET /api/search?q=query` - Search across recipes and content
- `POST /api/search/bulk` - Perform multiple searches

### Content
- `GET /api/content` - Get content structure
- `GET /api/content/stats` - Get cookbook statistics

### Meal Planner
- `POST /api/meal-planner/plan` - Generate a meal plan
- `GET /api/meal-planner/suggestions` - Get meal suggestions

### Health
- `GET /api/health` - Check API status

## Usage Guide

### Browsing Recipes
1. Click "Recipes" in the navigation
2. Use the tag filter to see recipes with specific tags (e.g., "Vegetarian")
3. Sort by title or calories
4. Click any recipe card to view full details

### Searching
1. Click "Search" in the navigation (or use home page)
2. Type in the search box to find:
   - Recipe names
   - Ingredients
   - Recipe tags
3. Click a result to view full recipe details

### Viewing Statistics
1. Click "Stats" to see:
   - Total number of recipes
   - Average calories
   - Recipe tag breakdown
   - Quick recipes count

### Meal Planning (Beta)
1. Click "Meal Planner"
2. Set your trip duration and group size
3. Click "Generate Plan" to see the proof-of-concept interface

## Development Notes

### Adding New Features

1. **Backend**: Add new routes in `app-server/routes/`
2. **Frontend**: Add corresponding view sections in `app-ui/index.html` and logic in `app-ui/app.js`
3. **Search**: Extend `app-server/lib/search.js` to index new content types

### Content Structure

The app automatically indexes all JSON files from:
- `/data/recipes/` - Recipe files
- `/data/content/` - Content pages and chapters

To add a new recipe:
1. Create a new JSON file in `/data/recipes/`
2. Follow the template in `0-recipe-template.json`
3. The app will automatically index it on startup

### Styling

The app uses a custom design system with CSS variables:
- Colors are defined in `:root`
- Spacing uses standard increments
- Responsive grid layouts for different screen sizes

## Performance Notes

- **Content Indexing**: Happens at server startup (currently ~50-100ms for all recipes)
- **Search**: Uses in-memory index for instant results
- **API Responses**: Paginated to keep response sizes small
- **Frontend**: Vanilla JavaScript, no heavy dependencies

## Future Enhancements

1. **Database**: Store meal plans and favorites
2. **Authentication**: User accounts for saved plans
3. **Export**: PDF and image export for meal plans
4. **Sync**: Sync with nutrition databases
5. **Offline**: PWA support for offline access
6. **Mobile App**: Native iOS/Android versions

## Testing the App

### Quick Test
```bash
# Terminal 1: Start the server
npm run app:start

# Terminal 2: Test API endpoints
curl http://localhost:3001/api/recipes
curl http://localhost:3001/api/search?q=bean
curl http://localhost:3001/api/content/stats
```

### Manual Testing Checklist
- [ ] Can browse all recipes
- [ ] Recipe filtering by tag works
- [ ] Sorting by title and calories works
- [ ] Search returns relevant results
- [ ] Recipe detail page displays all information
- [ ] Statistics page shows correct numbers
- [ ] Responsive design works on mobile
- [ ] No console errors

## Troubleshooting

### "Cannot GET /" or connection refused
- Make sure the server is running: `npm run app:start`
- Check that port 3001 is not in use: `lsof -i :3001`

### Recipes not loading
- Check server console for errors
- Verify `/data/recipes/` directory exists
- Check that JSON files are valid

### Search returns no results
- Make sure you're connected to the server
- Try searching with shorter terms
- Check server console for indexing errors

## Contributors

This proof of concept was built to demonstrate the technical foundation for the Backcountry Cookbook App.

## License

See LICENSE.txt in the repository root.
