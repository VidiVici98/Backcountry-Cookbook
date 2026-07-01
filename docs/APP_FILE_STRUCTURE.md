# Backcountry Cookbook App - File Structure & Contents

## 📂 New Directories Created

```
Backcountry-Cookbook/
├── app-server/          ← Backend API server
│   ├── server.js        ← Express app entry point
│   ├── README.md        ← Backend documentation
│   ├── routes/          ← API endpoint files
│   │   ├── recipes.js   ← Recipe listing and detail endpoints
│   │   ├── search.js    ← Search endpoints
│   │   ├── content.js   ← Content browsing endpoints
│   │   └── meal-planner.js ← Meal planning endpoints
│   └── lib/
│       └── search.js    ← Content indexing and search logic
│
└── app-ui/              ← Frontend web app
    ├── index.html       ← Main app shell
    ├── app.js           ← Frontend logic and interactions
    ├── styles.css       ← Complete styling
    └── README.md        ← Frontend documentation
```

## 📄 Documentation Files Created

At repository root:
- **APP_GETTING_STARTED.md** - User guide to start the app (recommended reading!)
- **APP_IMPLEMENTATION_SUMMARY.md** - Complete technical summary
- **APP_DEVELOPER_REFERENCE.md** - Developer quick reference

In app-server/:
- **README.md** - API documentation and backend overview

In app-ui/:
- **README.md** - Frontend documentation and design system

## 📊 Files Modified

- **package.json** - Added `npm run app:start` and `npm run app:dev` scripts

## 🎯 File-by-File Breakdown

### Backend Files

#### `app-server/server.js` (~60 lines)
- Express app setup
- Port 3001
- Serves static files from app-ui/
- Mounts API routers
- Initializes content index on startup
- Includes health check endpoint

#### `app-server/lib/search.js` (~240 lines)
- `initializeContentIndex()` - Scans recipes and content
- `searchContent(query)` - Full-text search implementation
- `getRecipe(id)` - Fetch single recipe
- `getRecipes(options)` - List recipes with filtering
- `getAllTags()` - Get available tags
- Implements substring matching and ranking

#### `app-server/routes/recipes.js` (~65 lines)
- `GET /api/recipes` - List with pagination and filtering
- `GET /api/recipes/tags` - Get all tags
- `GET /api/recipes/:id` - Get recipe details
- Handles sorting by title or calories

#### `app-server/routes/search.js` (~45 lines)
- `GET /api/search?q=query` - Search with limit parameter
- `POST /api/search/bulk` - Batch search capability
- Returns results with metadata

#### `app-server/routes/content.js` (~50 lines)
- `GET /api/content` - Content structure overview
- `GET /api/content/stats` - Cookbook statistics
- Includes tag breakdown and quick recipes count

#### `app-server/routes/meal-planner.js` (~50 lines)
- `POST /api/meal-planner/plan` - Create meal plan (placeholder)
- `GET /api/meal-planner/suggestions` - Meal suggestions (placeholder)
- Ready for algorithm implementation

### Frontend Files

#### `app-ui/index.html` (~280 lines)
- Complete app shell with all view sections
- Header with navigation
- 6 views: Home, Recipes, Search, Recipe Detail, Meal Planner, Stats
- Form controls for filters and input
- Semantic HTML structure
- No inline styles - all CSS in styles.css

#### `app-ui/app.js` (~500 lines)
- `APP` object managing application state
- `switchView()` - Navigation between views
- `loadRecipes()` - Fetch and display recipe list
- `performSearch()` - Search functionality
- `showRecipeDetail()` - Display single recipe
- `generateMealPlan()` - Meal planner interaction
- `loadStats()` - Display statistics
- Event listener setup and DOM manipulation
- Error handling and user feedback

#### `app-ui/styles.css` (~700 lines)
Key sections:
- `:root` CSS variables for colors, spacing, fonts
- Header and navigation styling
- View and animation definitions
- Card components for recipes and results
- Recipe detail layout with two-column design
- Responsive design with mobile breakpoints
- Form controls and buttons
- Search results and statistics styling
- Print-friendly design considerations

## 🔧 Configuration

### Colors (in app-ui/styles.css :root)
```css
--color-primary: #8b6f47;        /* Warm brown */
--color-primary-dark: #6d5833;   /* Darker brown */
--color-primary-light: #a88860;  /* Lighter brown */
--color-secondary: #d4a574;      /* Tan */
--color-accent: #c84c1a;         /* Burnt orange */
--color-bg: #f9f7f4;             /* Off-white */
--color-surface: #ffffff;        /* Card white */
--color-text-primary: #2c2416;   /* Dark text */
```

### Spacing (in app-ui/styles.css :root)
```css
--spacing-xs: 0.25rem;    /* 4px */
--spacing-sm: 0.5rem;     /* 8px */
--spacing-md: 1rem;       /* 16px */
--spacing-lg: 1.5rem;     /* 24px */
--spacing-xl: 2rem;       /* 32px */
--spacing-xxl: 3rem;      /* 48px */
```

### Fonts (in app-ui/styles.css :root)
```css
--font-primary: Georgia, 'Garamond', serif;  /* Headings */
--font-secondary: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;  /* Body */
```

## 📈 Code Statistics

| Component | Lines | Size |
|-----------|-------|------|
| Backend - server.js | 60 | 2KB |
| Backend - search.js | 240 | 8KB |
| Backend - routes (4 files) | 210 | 7KB |
| Frontend - HTML | 280 | 12KB |
| Frontend - CSS | 700 | 25KB |
| Frontend - JS | 500 | 15KB |
| **Total** | **~1,990** | **~70KB** |

Minified/gzipped: ~15KB (frontend alone)

## 🚀 Starting the App

```bash
cd /home/jon/Backcountry-Cookbook
npm run app:start
# Then open http://localhost:3001 in your browser
```

## 📚 Reading Guide

1. **Start here**: `APP_GETTING_STARTED.md` - Quick user guide
2. **Then read**: `APP_IMPLEMENTATION_SUMMARY.md` - What was built
3. **For development**: `APP_DEVELOPER_REFERENCE.md` - Quick reference
4. **Backend details**: `app-server/README.md` - API documentation
5. **Frontend details**: `app-ui/README.md` - UI documentation

## 🎨 Design System

### Visual Hierarchy
- Large serif titles for main headings
- Sans-serif body text for readability
- Color-coded tags for quick scanning
- Card-based layout for easy browsing

### Responsive Breakpoints
- **Desktop**: Multi-column grids, full navigation
- **Tablet (≤1024px)**: 2-3 column layouts
- **Mobile (≤768px)**: Single column, stacked buttons
- **Small phones (≤480px)**: Optimized text sizes

### Component Library
Buttons:
- `.btn-primary` - Main action (brown)
- `.btn-secondary` - Alternative (tan)
- `.btn-back` - Navigation

Cards:
- `.recipe-card` - Recipe listing
- `.stat-card` - Statistics display
- `.feature-card` - Home page features
- `.search-result-item` - Search results

Forms:
- `.form-control` - Input fields
- `.form-group` - Label + input wrapper

## 💾 Data Flow

```
User Browser
    ↓
app-ui/app.js (Frontend Logic)
    ↓
/api/* (HTTP Requests)
    ↓
app-server/routes/* (Route Handlers)
    ↓
app-server/lib/search.js (Business Logic)
    ↓
/data/*.json (Recipe/Content Files)
```

## 🔄 Content Indexing

On startup, `search.js`:
1. Scans `/data/recipes/` for JSON files
2. Parses each recipe's metadata
3. Builds search index with normalized terms
4. Scans `/data/content/` for chapters
5. Logs statistics: "✅ Indexed 50+ recipes"

Search is instant (in-memory lookup) after indexing.

## 🧪 API Testing

```bash
# List recipes
curl http://localhost:3001/api/recipes

# Get tags
curl http://localhost:3001/api/recipes/tags

# Search
curl "http://localhost:3001/api/search?q=bean"

# Get recipe details
curl http://localhost:3001/api/recipes/bean-burrito

# Get statistics
curl http://localhost:3001/api/content/stats

# Health check
curl http://localhost:3001/api/health
```

## ✅ Verification Checklist

- [ ] app-server/ directory exists with all files
- [ ] app-ui/ directory exists with HTML/CSS/JS
- [ ] package.json has `npm run app:start` script
- [ ] APP_GETTING_STARTED.md is readable
- [ ] APP_DEVELOPER_REFERENCE.md has useful info
- [ ] All documentation files created
- [ ] No syntax errors (check Node.js startup)

---

**Everything is ready to use!** Start with: `npm run app:start`
