# 📱 Backcountry Cookbook - Mobile App

A mobile-friendly book reader for the Backcountry Cookbook with a collapsible TOC sidebar. The app renders actual cookbook pages and content, not a simplified mobile interface.

## What's Different

✅ **Real Book Experience** - Renders actual cookbook pages, not simplified mobile UI  
✅ **Collapsible Sidebar TOC** - Swipe from left or tap menu button to open table of contents  
✅ **PDF-Like Layout** - Pages display like the printed book, just in a narrower viewport  
✅ **Uses Real Rendering** - Leverages the cookbook's actual `renderRecipe()` and `renderContent()` functions  
✅ **Proper Styling** - All content uses cookbook fonts (EB Garamond, Fredericka) and design tokens  
✅ **Mobile Optimized** - Responsive layout that works on any screen size  

## Architecture

- **Backend**: Express.js server (port 3001)
  - Loads content from cookbook's `data/` directories
  - Serves cookbook assets (fonts, images)
  - Provides REST API for content access
  
- **Frontend**: Single-page app (SPA)
  - Loads cookbook's `app.js` to use rendering functions
  - Loads cookbook's `styles.css` for styling
  - Creates mobile-optimized layout with sidebar

## Running the App

```bash
cd /home/jon/Backcountry-Cookbook
npm run mobile:start
```

Then open: **http://localhost:3001**

## How It Works

1. Click the **☰** button in the top-left to open the table of contents sidebar
2. Click any entry in the TOC to jump to that page
3. Pages render exactly like in the cookbook
4. Close the sidebar by clicking a TOC item or pressing Escape
5. Scroll through pages vertically

## Features

### 📖 Sidebar Navigation
- Collapsible table of contents on the left
- Smooth slide-in animation
- Click any entry to jump to that page
- Current page highlighted in TOC
- Auto-close when you select a page

### 🍳 Recipes
- Full page layout with hero image
- Ingredients and instructions properly formatted  
- All metadata and tags displayed
- Styled exactly like the book

### 📄 Content Pages
- All book content renders with proper formatting
- Sections, paragraphs, callouts, lists, quotes all styled correctly
- Layout matches the actual book perfectly

### ✨ Design System
- **Fonts**: EB Garamond (body), Fredericka (headings) - from cookbook
- **Colors**: Browns (#8b6f47), creams (#f9f7f4), exact cookbook palette
- **Spacing**: Uses cookbook CSS custom properties
- **Responsive**: Mobile-first, works from small phones to tablets

## File Structure

```
mobile-app/
├── app-server/
│   └── server.js              - Express backend, API routes
├── app-ui/
│   └── public/
│       ├── index.html         - HTML with sidebar + content area
│       ├── app.js             - Book reader, page loading, navigation
│       └── styles.css         - Mobile layout + cookbook integration
└── APP_README.md              - This file
```

## API Endpoints

```
GET /api/manifest              - Full book structure with page order
GET /api/recipe/<path>         - Recipe JSON data
GET /api/content/<path>        - Content page JSON data
GET /assets/fonts/*            - Font files
GET /assets/images/*           - Image files
GET /styles.css                - Cookbook styles
GET /app.js                    - Cookbook rendering functions
```

## Content Rendering

The app uses the cookbook's actual rendering engine:

- **Recipes**: `renderRecipe()` function from cookbook
- **Content**: `renderContent()` function for proper pagination
- **Blocks**: All block types automatically handled

This means content looks **identical** to the printed/web version.

## Browser Support

- Chrome/Edge (latest) ✅
- Safari iOS (latest) ✅
- Firefox (latest) ✅
- Mobile browsers ✅

## Responsive Breakpoints

- **Desktop** (>768px): Sidebar visible, pages displayed full-width
- **Tablet** (480-768px): Touch-friendly, sidebar slides in from left
- **Mobile** (<480px): Optimized for small screens, compact sidebar

## Troubleshooting

### Content not loading
- Check browser console (F12) for errors
- Verify server: `curl http://localhost:3001/api/health`
- Confirm data files exist in `data/recipes/` and `data/content/`

### Sidebar not working
- Tap the **☰** button in the header
- Or swipe from the left edge on mobile
- Press Escape to close

### Fonts look wrong
- Ensure `/assets/fonts/` is accessible
- Check browser DevTools Network tab for 404s
- Clear cache: Ctrl+Shift+Delete (or Cmd+Shift+Delete on Mac)

### Pages say "undefined"
- This was a bug in the previous version - now fixed!
- Backend now properly loads all JSON content
- App uses cookbook's real rendering functions

## Key Improvements Over Previous Version

✅ Real cookbook rendering, not simplified mobile UI  
✅ All content loads correctly (no "undefined" errors)  
✅ Uses actual cookbook styles and fonts  
✅ Collapsible sidebar instead of bottom tabs  
✅ Pages display like the actual book  
✅ Proper block rendering (sections, callouts, lists, etc.)  

## Future Enhancements

- [ ] Offline mode with service worker
- [ ] Favorites / bookmarks
- [ ] Dark mode
- [ ] Recipe scaling calculator
- [ ] Shopping list generator
- [ ] Meal plan persistence
- [ ] Advanced search filters
- [ ] Print-friendly layout

---

**Start with**: `npm run mobile:start` → Open **http://localhost:3001**


## Architecture

### Backend (`mobile-app/app-server/server.js`)

Express.js server that:
- Serves the static mobile app UI from `mobile-app/app-ui/public/`
- Provides REST APIs for content, recipes, and search
- Loads cookbook data from `data/` directories
- Shares fonts and images from the main cookbook

**Key APIs:**
- `GET /api/manifest` - Get the full book manifest
- `GET /api/recipes` - Get all recipes
- `GET /api/recipe/*` - Get a specific recipe
- `GET /api/content/*` - Get content pages
- `GET /api/search?q=query` - Search across all content
- `GET /api/sections` - Get all book sections
- `GET /api/health` - Health check

### Frontend (`mobile-app/app-ui/public/`)

Mobile-first single-page application with three main modules:

#### `index.html`
- Root HTML with app container
- Bottom navigation bar (5 main views)
- Single `<main>` content area populated by app logic

#### `styles.css`
- Mobile-first responsive design
- Uses cookbook's design system (fonts, colors, spacing)
- Optimized for touch interfaces
- Fixed bottom navigation with safe area support (notch/home indicator)
- All components inherit cookbook styling for consistency

#### `renderer.js`
- Block rendering engine adapted from main cookbook
- Converts JSON content to DOM elements
- Supports all cookbook block types:
  - `intro`, `paragraph`, `section`
  - `callout` (note, tip, warning variants)
  - `quote`, `list`, `checklist`
  - `table`, `grid`
- Special handlers for recipes with ingredients/steps
- Mobile-optimized rendering

#### `app.js`
- Main app controller with state management
- View management and routing
- Event handlers and navigation
- Features:
  - Browse book sections in table of contents
  - Recipe browser with filtering
  - Full-text search with instant results
  - Basic meal planner
  - Favorites management (localStorage)
  - Content loading and error handling

## Features

### 📖 Browse View
Navigate the cookbook like a traditional book:
- Organized by chapters/sections
- Click any section to read content
- Back button to return to TOC

### 🍳 Recipes View
- List all recipes from the cookbook
- Filter recipes by typing to search title/category/tags
- Click any recipe to see full details
- Displays ingredients, cooking instructions, and metadata

### 🔍 Search View
- Real-time search as you type (debounced)
- Searches across:
  - Recipe titles, categories, tags
  - Content page titles and sections
- Results grouped by type (recipes vs. content)
- Click any result to view details

### 📋 Meal Planner (POC)
- Set number of days and people
- Generates basic meal suggestions
- Placeholder for future expansion:
  - Recipe selection
  - Ingredient aggregation
  - Quantity calculations
  - Shopping lists

### ❤️ Favorites
- Add/remove recipes from favorites
- Stored in browser localStorage
- Persists across sessions

## Design & Styling

The mobile app reuses the cookbook's design system:

**Fonts:**
- Serif body text: EB Garamond (from cookbook)
- Display font: Fredericka (from cookbook)
- System fonts for UI labels

**Colors:**
- Primary: `#6d5833` (cookbook brown)
- Accent: `#c84c1a` (cookbook orange)
- Background: `#f9f7f4` (cream)
- Text: `#2c2416` (dark brown)

**Layout:**
- Mobile-first responsive design
- Max content width: 600px
- Fixed bottom navigation (56px height)
- Safe area support for notch/home indicator
- iOS-friendly scrolling with `-webkit-overflow-scrolling`

## Content Integration

The app directly consumes cookbook data:

```
data/
├── index.json (manifest - page ordering and structure)
├── recipes/*.json (all recipes)
└── content/*/*.json (content pages organized by section)
```

No content duplication - the app renders the exact same JSON that the print cookbook uses.

## Future Enhancements

### Planned Features:
- ✨ User accounts and cloud sync
- 🛒 Ingredient aggregation from meal plans
- 📲 Push notifications for trip prep
- 🗺️ Offline reading mode (service worker)
- 📸 Photo attachments to recipes
- 👥 Social sharing and recipe ratings
- 🎯 Advanced filters (dietary restrictions, difficulty, time)
- 📊 Nutrition calculations
- 🧮 Scalable recipe ingredients (by servings)
- 🗂️ Custom collections and lists

### Technical Improvements:
- Service worker for offline support
- Caching strategy optimization
- Image lazy loading optimization
- PWA installation capability
- Dark mode support
- Progressive enhancement

## Development Notes

### Adding New Views
1. Add a new `case` in `App.showView()` in `app.js`
2. Create a `renderXxxView()` method
3. Add a new tab button in `index.html` bottom nav
4. Style in `styles.css` with `.xxx-view` class

### Adding New Block Types
1. Add handler in `BlockRenderer.renderBlock()` switch statement
2. Create `renderNewBlockType()` method in `renderer.js`
3. Add CSS styles in `styles.css` for `.block-new-type`
4. Update cookbook data files to use new block type

### Debugging
- Open browser DevTools (F12)
- Check Console tab for logs and errors
- Use Network tab to inspect API responses
- Mobile Device Emulation for testing responsive design

## File Structure

```
mobile-app/
├── app-server/
│   ├── server.js (main Express server)
│   └── (other server files as needed)
└── app-ui/
    └── public/
        ├── index.html (root HTML)
        ├── app.js (main app controller)
        ├── renderer.js (block rendering engine)
        └── styles.css (mobile-first styles)
```

## Browser Support

- Chrome/Edge 88+
- Firefox 85+
- Safari 13+
- iOS Safari 13+
- Android Chrome 88+

## Performance

- Minimal dependencies (vanilla JS, no frameworks)
- Fast initial load
- Lazy loading of content
- Efficient search with client-side indexing
- CSS Grid for layout (no floats)

## Accessibility

- Semantic HTML structure
- Color contrast meets WCAG AA
- Touch-friendly button sizes (56px minimum)
- Keyboard navigation support
- Screen reader compatible block rendering

## License

Same as main Backcountry Cookbook project
