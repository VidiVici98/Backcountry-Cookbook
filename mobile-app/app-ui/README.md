# Backcountry Cookbook App - User Interface

This directory contains the frontend user interface for the Backcountry Cookbook App.

## Files

- **index.html** - Main application shell with all view sections
- **app.js** - Frontend logic for navigation, data loading, and interactions
- **styles.css** - Complete styling with responsive design

## Design System

The app uses a warm, earth-toned color palette appropriate for backcountry cooking:

- **Primary**: Warm brown (#8b6f47) - for headings and main elements
- **Secondary**: Warm tan (#d4a574) - for accents
- **Accent**: Burnt orange (#c84c1a) - for important actions

## Views

1. **Home** - Welcome page with feature overview
2. **Recipes** - Browsable list of all recipes with filtering
3. **Search** - Full-text search interface
4. **Recipe Detail** - Complete recipe view with ingredients and steps
5. **Meal Planner** - Trip planning calculator (beta)
6. **Statistics** - Cookbook statistics and analytics

## How It Works

The frontend communicates with the backend API (`../app-server`) to:

1. Fetch recipe listings
2. Perform searches
3. Retrieve recipe details
4. Calculate statistics
5. Generate meal plans

All data flows through REST API endpoints (see `../app-server/README.md`).

## Customization

### Colors
Edit CSS variables in `styles.css` `:root` section to change:
- Primary colors
- Text colors
- Background colors
- Accent colors

### Fonts
Two font families are defined:
- **Primary**: Georgia (serif) - for headings and titles
- **Secondary**: System sans-serif - for body text

### Layout
Responsive grid layouts automatically adapt to screen size:
- Desktop: Multi-column grid
- Tablet: 2-column layout
- Mobile: Single column

## Browser Support

Works on all modern browsers:
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

Mobile browsers:
- iOS Safari 14+
- Chrome Android 90+

## Performance

- No heavy JavaScript frameworks
- Vanilla JavaScript (~10KB)
- CSS Grid and Flexbox for layout
- CSS animations for smooth transitions
- Lazy loading of recipe details

## Accessibility

- Semantic HTML structure
- Keyboard navigation support
- ARIA labels where needed
- High contrast text
- Readable font sizes

## Development

To modify the app:

1. Edit HTML structure in `index.html`
2. Add view-specific logic in `app.js`
3. Update styling in `styles.css`
4. Changes are reflected immediately in browser

## Testing

Open the browser's developer tools (F12) to:
- Check console for errors
- View network requests to API
- Test responsive design with device emulation
- Debug JavaScript

## API Integration

The app expects the backend to be running on `http://localhost:3001`.

If the server is not available, the app will display an error message with instructions.

## Future Enhancements

- Progressive Web App (PWA) support
- Offline recipe access
- Dark mode
- Recipe favorites/bookmarks
- Shareable meal plans
- Image gallery for recipes
