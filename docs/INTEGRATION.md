# Floating Elements - Integration (Main App)

For use with **Backcountry Cookbook main app ONLY** (not page-turn renderer).

## Setup

Add to `index.html`:

```html
<head>
  <link rel="stylesheet" href="marketing/page-turn/floating-elements.css">
</head>
<body>
  <!-- ... existing content ... -->
  
  <script src="marketing/page-turn/floating-elements.js"></script>
  <script src="marketing/page-turn/floating-elements.config.js"></script>
</body>
```

## Initialize

In `app.js` or browser console:

```javascript
window.floatingElements.initialize(window.FLOATING_ELEMENTS_CONFIG);
```

## Use in Render Loop

Call once per frame:

```javascript
// In your page render/animation loop
window.floatingElements.applyFloatingElements({
  frame: currentFrame++,
  page: currentPageNumber,
  root: document
});
```

## Test

See [TESTING.md](./TESTING.md) for quick 2-minute test.

## Configuration

Edit `floating-elements.config.js` to:
- Change animated selectors (use real ones from recipe template)
- Adjust timing and easing
- Add/remove animation groups
- Modify transform presets

See [FLOATING_ELEMENTS.md](./FLOATING_ELEMENTS.md) for full reference.

## Debug

```javascript
window.floatingElements.setDebug(true);   // Green outlines appear
window.floatingElements.getStatus();      // Check system status
```

---

That's it. Files included → initialize → call in loop → test.

