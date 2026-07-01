# Backcountry Cookbook Mobile App - Integration Guide

## Overview

The mobile app is now a **fully functional proof-of-concept** that:

✅ **Reads the entire cookbook** - All content, recipes, and sections
✅ **Uses cookbook design system** - Fonts, colors, and styling
✅ **Mobile-first UI** - Touch-optimized interface with bottom navigation
✅ **Full-featured search** - Search recipes, content, and sections
✅ **Recipe browser** - View all recipes with details
✅ **Content viewing** - Read any section of the book
✅ **Meal planner** - Basic meal planning (expandable)
✅ **Favorites system** - Save favorite recipes

## How It Works

### Architecture

```
Browser (http://localhost:3001)
    ↓
Mobile App UI (vanilla JS, no frameworks)
    ↓
Backend API (Express.js)
    ↓
Cookbook Data (JSON from data/ directory)
```

### Key Components

**1. Backend Server** (`mobile-app/app-server/server.js`)
- Express.js server on port 3001
- Serves the UI from `public/` directory
- Provides REST APIs for content access
- Loads data from main cookbook JSON files
- Shares fonts/images from main cookbook

**2. Frontend UI** (`mobile-app/app-ui/public/`)
- **Single-page application** with bottom navigation
- **Four main views:**
  - Browse: Read book by sections (TOC)
  - Recipes: Filter and view all recipes
  - Search: Full-text search across book
  - Planner: Meal planning tool

**3. Rendering Engine** (`renderer.js`)
- Converts cookbook JSON blocks to HTML
- Supports all cookbook block types
- Optimized for mobile display
- Reuses cookbook's content structure

**4. App Controller** (`app.js`)
- State management
- View routing and navigation
- Event handling
- API integration
- Search functionality

**5. Mobile Styling** (`styles.css`)
- Mobile-first responsive design
- Uses cookbook's design tokens
- Bottom navigation (iOS safe area support)
- Touch-friendly interface

## What's Inside the Mobile App

### `/mobile-app/app-server/`
```
server.js (Express backend)
```

### `/mobile-app/app-ui/public/`
```
index.html          - Root HTML structure
app.js              - Main app controller (navigation, state, features)
renderer.js         - Block rendering engine (converts JSON to DOM)
styles.css          - Mobile-first styling
```

### `/mobile-app/`
```
APP_README.md       - Feature documentation
start.sh            - Quick start script
```

## Running the App

### Option 1: Using npm (Easiest)

```bash
cd /home/jon/Backcountry-Cookbook
npm run mobile:start
```

Then open: **http://localhost:3001**

### Option 2: Using the shell script

```bash
cd /home/jon/Backcountry-Cookbook/mobile-app
./start.sh
```

### Option 3: Direct Node

```bash
node mobile-app/app-server/server.js
```

## Features Explained

### 📖 Browse View
- Table of contents organized by chapters
- Click any section to read the full content
- Back button to return to TOC
- Full content rendering with all block types

### 🍳 Recipes View
- Lists all recipes from the cookbook
- Live filtering as you type
- Shows recipe categories and tags
- Click to view full recipe with ingredients and steps

### 🔍 Search View
- Real-time search (debounced 300ms)
- Searches across:
  - Recipe titles
  - Recipe categories
  - Recipe tags
  - Content page titles
  - Content sections
- Results grouped by type
- Instant navigation to full content

### 📋 Meal Planner
- Basic proof-of-concept implementation
- Set trip duration and number of people
- Generates simple meal suggestions
- **Expandable for:**
  - Recipe selection
  - Ingredient aggregation
  - Quantity calculations
  - Shopping list generation
  - Nutrition tracking

### ❤️ Favorites System
- Add/remove recipes from favorites
- Stored in browser localStorage
- Persists across browser sessions
- Foundation for future cloud sync

## Design System Integration

### Fonts (From Cookbook)
```css
--font-serif: 'EB_Garamond' (body text)
--font-display: 'Fredericka' (headings/decorative)
--font-sans: System fonts (UI)
```

### Colors (From Cookbook)
```css
--color-primary: #6d5833 (brown)
--color-primary-light: #8b6f47 (lighter brown)
--color-accent: #c84c1a (orange)
--color-bg: #f9f7f4 (cream)
--color-text: #2c2416 (dark brown)
```

### Layout
```css
--max-content-width: 600px (mobile optimized)
--nav-height: 56px (iOS safe area compatible)
--space-* (consistent spacing)
```

## Content Structure

The mobile app reads directly from the cookbook's content structure:

```
data/
├── index.json
│   └── Manifest listing all pages (type, title, file)
├── recipes/
│   ├── breakfast/
│   ├── lunch/
│   ├── dinner/
│   └── ... (organized by category)
└── content/
    ├── foundations/
    ├── fire-cooking/
    ├── backpacking-stoves/
    └── ... (organized by section)
```

Each JSON file contains:
- **Recipes:** title, ingredients, steps, metadata
- **Content:** title, blocks (paragraphs, sections, callouts, etc.)

The renderer converts these JSON blocks to mobile-optimized HTML.

## API Endpoints

### Content APIs
```
GET /api/manifest
└─ Returns full book manifest

GET /api/recipes
└─ Returns list of all recipes

GET /api/recipe/*
└─ Returns specific recipe (e.g., /api/recipe/breakfast/pancakes)

GET /api/content/*
└─ Returns specific content (e.g., /api/content/foundations/safety)
```

### Search APIs
```
GET /api/search?q=query
└─ Returns search results (recipes and content)

GET /api/sections
└─ Returns all book sections/chapters
```

### Utility APIs
```
GET /api/health
└─ Health check and API status
```

## How It Works: User Interaction Flow

### Viewing a Recipe
1. User taps "Recipes" tab
2. App loads recipe list from `/api/recipes`
3. Displays recipes in scrollable list
4. User taps recipe → loads full details via `/api/recipe-details/*`
5. Renderer converts JSON to mobile HTML
6. User can add to favorites (saved in localStorage)

### Browsing Content
1. User taps "Browse" tab
2. App organizes manifest by sections
3. Displays TOC with chapters and pages
4. User taps section → loads content via `/api/content-details/*`
5. Renderer displays blocks (paragraphs, callouts, etc.)
6. Back button returns to TOC

### Searching
1. User taps "Search" tab
2. Types query
3. `/api/search?q=query` called after 300ms debounce
4. Results grouped by type (recipes vs. content)
5. Tap result → full content view

## Technical Stack

- **Frontend:** Vanilla JavaScript (no frameworks)
- **Backend:** Node.js + Express.js
- **Styling:** CSS3 (mobile-first, no framework)
- **Data:** JSON (cookbook's existing format)
- **Storage:** Browser localStorage (favorites)

### Why No Frameworks?
- Lighter weight
- Faster load times
- Easier to understand and modify
- Better mobile performance
- Aligns with cookbook's philosophy (print-first, structured content)

## Customization Points

### Adding New View
1. Add case in `App.showView()` in `app.js`
2. Create render method
3. Add tab button in `index.html`

### Styling Adjustments
- All CSS variables in `:root` in `styles.css`
- Mobile-first breakpoints for larger screens
- Color scheme tied to cookbook design tokens

### Adding Features
1. **New meal planner features:** Extend `generateMealPlan()` in `app.js`
2. **New search options:** Add filter parameters to `/api/search`
3. **New block types:** Add rendering in `renderer.js`
4. **API enhancement:** Add routes in `server.js`

## Testing Locally

### Desktop Browser (Chrome DevTools)
1. Open http://localhost:3001
2. Press F12 for DevTools
3. Enable Device Emulation (Ctrl+Shift+M)
4. Select iPhone or Android device
5. Test navigation and interactions

### Mobile Device
1. Find your computer's IP: `ipconfig getifaddr en0` (Mac) or `hostname -I` (Linux)
2. On mobile, navigate to: `http://YOUR_IP:3001`
3. Test features and responsiveness

### API Testing
```bash
# Health check
curl http://localhost:3001/api/health

# Search
curl http://localhost:3001/api/search?q=bread

# Recipes
curl http://localhost:3001/api/recipes

# Specific recipe (adjust path)
curl http://localhost:3001/api/recipe-details/breakfast/pancakes
```

## Performance Considerations

- Minimal dependencies → fast load
- Lazy loading of content → efficient scrolling
- Client-side search indexing → instant results
- CSS Grid layout → no layout thrashing
- localStorage for favorites → instant access

## Browser Support

✅ Chrome/Edge 88+
✅ Firefox 85+
✅ Safari 13+
✅ iOS Safari 13.4+
✅ Android Chrome 88+

## Next Steps / Future Improvements

### Phase 2 (Immediate)
- [ ] Improve meal planner UI and logic
- [ ] Add recipe scaling (adjust servings)
- [ ] Ingredient totaling for meal plans
- [ ] Recipe ratings/reviews UI

### Phase 3 (Short-term)
- [ ] Service worker for offline mode
- [ ] PWA installation capability
- [ ] Advanced filters (dietary, difficulty, time)
- [ ] Custom recipe collections

### Phase 4 (Medium-term)
- [ ] User accounts
- [ ] Cloud sync of favorites
- [ ] Share recipes via URL
- [ ] Nutrition information display

### Phase 5 (Long-term)
- [ ] Push notifications
- [ ] Recipe modifications/notes
- [ ] Community features
- [ ] Mobile app store versions (React Native)

## Troubleshooting

### Server Won't Start
```bash
# Check if port 3001 is in use
lsof -i :3001

# Try different port
PORT=3000 npm run mobile:start
```

### Can't Connect to Server
- Verify server is running: check terminal
- Check port 3001 is accessible
- Try localhost vs IP address
- Check firewall settings

### Search Returns No Results
- Verify manifest loads: check browser Network tab
- API response should show results
- Check search query length (min 2 chars)

### Styles Look Broken
- Clear browser cache (Ctrl+Shift+Delete)
- Check font files loading (Network tab)
- Verify CSS file loads without 404 errors

### Recipes Don't Load
- Check data files exist in `data/recipes/`
- Verify file paths match manifest
- Check browser console for errors
- Try different recipe

## Files Modified/Created

```
✅ mobile-app/app-server/server.js (refactored)
✅ mobile-app/app-ui/public/index.html (created)
✅ mobile-app/app-ui/public/app.js (created)
✅ mobile-app/app-ui/public/renderer.js (created)
✅ mobile-app/app-ui/public/styles.css (created)
✅ mobile-app/APP_README.md (created)
✅ mobile-app/start.sh (created)
✅ package.json (updated with mobile:start script)
```

## Support

For issues or questions:
1. Check the API response in Network tab
2. Review console logs
3. Verify data files exist
4. Test with simple queries first
5. Check documentation in APP_README.md

---

**The mobile app is now ready for preview and interaction!**

Start with: `npm run mobile:start` then open http://localhost:3001

Test all features to identify improvements needed before next iteration.
