# Floating Elements Animation System

3D animation layer for cookbook recipe page elements.

## Overview

Floating elements lets you select specific HTML elements from cookbook recipe pages and apply deterministic 3D transform animations (lift, scale, rotate, shadow).

**Use Case**: Marketing videos of recipe pages where content elements "float" off the page.

**Not For**: Page-turn animations (that's separate). Only static recipe pages in the main app.

## Quick Start

### 1. Include in index.html

```html
<head>
  <link rel="stylesheet" href="marketing/page-turn/floating-elements.css">
</head>
<body>
  <!-- ... -->
  <script src="marketing/page-turn/floating-elements.js"></script>
  <script src="marketing/page-turn/floating-elements.config.js"></script>
</body>
```

### 2. Initialize & Test

In browser console:

```javascript
window.floatingElements.initialize(window.FLOATING_ELEMENTS_CONFIG);
window.floatingElements.setDebug(true);

let frame = 0;
const page = document.querySelector('.page.recipe');

const test = setInterval(() => {
  window.floatingElements.applyFloatingElements({
    frame: frame++,
    page: 52,
    root: page
  });
  if (frame >= 120) clearInterval(test);
}, 16);
```

See [TESTING.md](./TESTING.md) for full testing guide.

## API Reference

### Initialize

```javascript
window.floatingElements.initialize(configObject)
```

Pass the config (usually `window.FLOATING_ELEMENTS_CONFIG`).

### Apply Animation

```javascript
window.floatingElements.applyFloatingElements({
  frame: 0,              // Frame number (0-based)
  page: 52,              // Page number (optional, for config matching)
  root: document         // Element to search within (default: document)
})
```

Call this once per frame in your animation loop.

### Debug Toggle

```javascript
window.floatingElements.setDebug(true);  // Show green outlines
window.floatingElements.setDebug(false);
```

### Get Status

```javascript
window.floatingElements.getStatus()
// {
//   enabled: true,
//   loaded: true,
//   groups: 5,
//   cachedElements: 23,
//   warnedSelectors: 0
// }
```

### Stop Animation

```javascript
window.floatingElements.stop(root)
```

Clear all transforms and cleanup.

## Configuration

Edit `floating-elements.config.js`:

### Basic Structure

```javascript
window.FLOATING_ELEMENTS_CONFIG = {
  enabled: true,
  debug: false,
  
  shot: {
    page: 52,
    mode: "recipe-focus"
  },
  
  defaults: {
    liftZ: 60,
    scale: 1.025,
    rotateX: -3,
    rotateY: 2,
    shadowOpacity: 0.2,
    durationFrames: 45,
    staggerFrames: 6,
    easing: "easeOutCubic"
  },
  
  excludeSelectors: [
    ".page-number",
    ".page-footer"
  ],
  
  groups: [ /* ... */ ],
  
  presets: { /* ... */ }
}
```

### Groups

Define animations:

```javascript
groups: [
  {
    id: "hero",
    mode: "joined",        // All move together
    selectors: [
      ".hero img",         // Real selector from cookbook
      ".title",            // Real selector
      ".tags-container"    // Real selector
    ],
    preset: "heroLift",
    startFrame: 0,
    durationFrames: 50
  },
  
  {
    id: "ingredients",
    mode: "independent",   // Each item animates separately
    selectors: [".left ul li"],
    preset: "listPop",
    startFrame: 100,
    staggerFrames: 4       // 4-frame delay between items
  }
]
```

### Presets

```javascript
presets: {
  heroLift: {
    liftZ: 90,
    scale: 1.04,
    rotateX: -4,
    rotateY: 1.5,
    shadowBlur: 28,
    shadowOpacity: 0.28
  },
  
  listPop: {
    liftZ: 35,
    scale: 1.015,
    rotateX: -1,
    shadowBlur: 12,
    shadowOpacity: 0.18
  }
}
```

## Real Selectors in Cookbook

These selectors actually exist in recipe pages:

```javascript
.hero img          // Hero image
.title             // Recipe title
.tags-container    // Tags area
.meta              // Metadata badges (servings, weight, time)
.left ul li        // Ingredients
.right ol li       // Instructions
.note              // Notes/tips
.quote             // Quote section
```

**Don't use selectors that don't exist in the recipe template!**

## Easing Functions

- `linear` - Constant speed
- `easeOutCubic` - Smooth deceleration (default)
- `easeInCubic` - Slow start
- `easeInOutCubic` - Slow start & end
- `easeInQuad`, `easeOutQuad`, `easeInOutQuad`
- `easeInQuart`, `easeOutQuart`
- `easeInExpo`, `easeOutExpo`
- `easeOutBack` - Overshoot end

## Group Modes

**`joined`** - All matched elements move as one unit:

```javascript
{
  id: "hero",
  mode: "joined",
  selectors: [".hero img", ".title"],  // Move together
  preset: "heroLift",
  startFrame: 0
}
```

**`independent`** - Each matched element animates separately with stagger:

```javascript
{
  id: "ingredients",
  mode: "independent",
  selectors: [".left ul li"],
  preset: "listPop",
  startFrame: 100,
  staggerFrames: 4  // 4-frame delay between each item
}
```

## Performance

- **Deterministic**: Same config + frame = identical output
- **No randomness**: Safe for video export
- **GPU-accelerated**: Uses CSS transforms
- **Frame-driven**: No browser-based timing
- **Efficient**: Only modified elements per frame

## Troubleshooting

### Console shows "No elements found"

Selector doesn't match anything. Check:

```javascript
document.querySelectorAll('.selector')  // Should return elements
```

Use real selectors from the recipe template.

### Elements not animating

1. Check `enabled: true`
2. Check `frame` is between `startFrame` and `startFrame + durationFrames`
3. Use debug mode: `window.floatingElements.setDebug(true)`
4. Check CSS loaded: Recipe page should have `perspective: 1000px`

### Animations too fast/slow

Adjust `durationFrames`:

```javascript
defaults: {
  durationFrames: 60  // Slower (frames at 60fps)
}
```

### Performance lag

- Reduce number of elements in selectors
- Use `mode: "joined"` instead of `"independent"`
- Disable groups you don't need

## CSS Classes Applied

**`.floating-element-active`** - Applied during animation

```css
.floating-element-active {
  transform: translateZ(Xpx) scale(Y) rotateX(Adeg) rotateY(Bdeg);
  box-shadow: 0 Zpx Wpx rgba(0,0,0,opacity);
}
```

**`.floating-element-debug`** - Applied in debug mode

```css
.floating-element-debug {
  outline: 2px solid rgba(0, 255, 100, 0.6);
}
```

## Testing Guide

See [TESTING.md](./TESTING.md) for:
- Quick 2-minute test
- Frame-by-frame debugging
- Custom testing patterns
- Common issues

## Files

- `floating-elements.js` - Runtime module
- `floating-elements.config.js` - Configuration
- `floating-elements.css` - Styles & perspective
- `TESTING.md` - Testing & debugging guide
- This file - API reference

---

**For static recipe pages in main app ONLY.**

**Not for page-turn renderer.**

