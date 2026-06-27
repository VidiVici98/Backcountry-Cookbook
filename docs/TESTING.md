# Floating Elements - Testing & Quick Start

**For the main Backcountry Cookbook app ONLY** (not page-turn renderer).

## Prerequisites

Floating elements files must be included in `index.html`:

```html
<head>
  <link rel="stylesheet" href="marketing/page-turn/floating-elements.css">
  <script src="marketing/page-turn/floating-elements.js"></script>
  <script src="marketing/page-turn/floating-elements.config.js"></script>
</head>
```

## Quickest Test (2 minutes)

1. **Open index.html** in browser
2. **Open browser console** (F12)
3. **Paste this**:

```javascript
// Initialize with real config
window.floatingElements.initialize(window.FLOATING_ELEMENTS_CONFIG);
window.floatingElements.setDebug(true);

// Select a recipe page (visible on screen)
const page = document.querySelector('.page.recipe');

// Animate through 120 frames (2 seconds at 60fps)
let frame = 0;
const animateTest = setInterval(() => {
  window.floatingElements.applyFloatingElements({
    frame: frame,
    page: 52,
    root: page
  });
  frame++;
  
  if (frame >= 120) clearInterval(animateTest);
}, 16); // ~60fps
```

4. **Watch the page** - you should see elements with green outlines floating up
5. **Check console** - warnings about any selectors that don't match

## Understanding the Test

The config targets these **real selectors** in cookbook recipes:

```javascript
// These actually exist in index.html recipe template:
.hero img          → Hero image
.title             → Recipe title
.tags-container    → Tags
.meta              → Metadata (servings, weight, time)
.left ul li        → Ingredients
.right ol li       → Instructions
.note              → Notes/tips
.quote             → Quote section
```

If console shows:
```
"No elements found for group 'ingredients'"
```

Then the page doesn't have that element, or selector is wrong.

## Frame Timing

Config uses frame-based timing:

- **Frame 0-50**: Hero section (title, image, tags)
- **Frame 55-99**: Metadata badges
- **Frame 100-139**: Ingredient items (staggered by 4 frames each)
- **Frame 140-179**: Instruction items (staggered by 5 frames each)
- **Frame 180+**: Notes and quotes

Change `startFrame` to shift when animations begin.

## Debug Mode

Enable to see which elements are selected:

```javascript
// In console:
window.floatingElements.setDebug(true);

// Elements get green outline
// Unmatched selectors logged to console
```

## Custom Testing

Test with a specific frame:

```javascript
// Show frame 0 (before any animation)
window.floatingElements.applyFloatingElements({
  frame: 0,
  page: 52,
  root: document.querySelector('.page.recipe')
});

// Show frame 50 (hero lifting)
window.floatingElements.applyFloatingElements({
  frame: 50,
  page: 52,
  root: document.querySelector('.page.recipe')
});

// Show frame 120 (everything at peak)
window.floatingElements.applyFloatingElements({
  frame: 120,
  page: 52,
  root: document.querySelector('.page.recipe')
});
```

## Check Status

```javascript
// In console:
window.floatingElements.getStatus()

// Returns:
{
  enabled: true,
  loaded: true,
  groups: 5,
  cachedElements: 23,
  warnedSelectors: 0
}
```

## Stop Animation

```javascript
window.floatingElements.stop(document.querySelector('.page.recipe'));
```

## Common Issues

### "No elements found" warnings

Check if the selector exists on your recipe page:

```javascript
// In console:
document.querySelectorAll('.hero img')    // Should return elements
document.querySelectorAll('.left ul li')  // Should return multiple
```

If empty, that element doesn't exist on this recipe page.

### Elements not moving

1. Check `enabled: true` in config
2. Check `frame` is within `startFrame` to `startFrame + durationFrames`
3. Check selector matches (use debug mode)
4. Verify CSS is loaded: `window.getComputedStyle(document.querySelector('.page.recipe')).perspective`

### Performance lag

Limit animated elements:
- Disable groups you don't need in config
- Use `mode: "joined"` instead of `"independent"` where possible

## Modify Animation Timing

Edit `floating-elements.config.js`:

```javascript
defaults: {
  durationFrames: 45,  // Change to 60, 30, etc
  staggerFrames: 6,    // Change spacing between items
  liftZ: 60,          // Change lift height
  scale: 1.025,       // Change size increase
}
```

## Add New Animation Group

In `floating-elements.config.js`, add to `groups`:

```javascript
{
  id: "my-new-group",
  mode: "independent",
  selectors: [".some-selector"],
  preset: "listPop",
  startFrame: 200,
  staggerFrames: 5
}
```

Test with:

```javascript
window.floatingElements.initialize(window.FLOATING_ELEMENTS_CONFIG);
// Run animation loop again
```

## Production Use

Once working:

1. Place animation calls in your render/animation loop
2. Ensure `enabled: true` in config
3. Set `debug: false` for production
4. Export frames with floating elements active
5. Import into video editor

## Real-World Example

```javascript
// Page render loop
let currentFrame = 0;

function renderPage() {
  // Apply floating animations
  window.floatingElements.applyFloatingElements({
    frame: currentFrame,
    page: getCurrentPageNumber(),
    root: document
  });
  
  // Your page rendering logic...
  updatePageDisplay();
  
  currentFrame++;
}

// Start animation
setInterval(renderPage, 16); // ~60fps
```

## Need Help?

1. **Check selectors exist**: `document.querySelectorAll('.selector')`
2. **Enable debug**: `window.floatingElements.setDebug(true)`
3. **Check status**: `window.floatingElements.getStatus()`
4. **Read config**: `window.FLOATING_ELEMENTS_CONFIG`
5. **Check real cookbook HTML** in [index.html](../../index.html)

---

That's it. Open browser → paste code → watch animations.
