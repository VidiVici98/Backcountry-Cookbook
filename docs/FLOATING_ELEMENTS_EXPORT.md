# Floating Elements Export - Quick Start

Complete, ready-to-test setup for exporting recipe pages with floating animations.

## What This Does

Renders cookbook recipe pages from **DOM** (not PNG), applies **floating element animations**, and exports as **PNG frame sequence**.

```
Recipe Page (JSON)
    ↓
app.js (renders to DOM)
    ↓
floating-elements-render.html (loads in headless browser)
    ↓
floating-elements-export.js (captures frames with animations)
    ↓
PNG sequence (1920×1080 frames)
```

## Setup (Already Done)

✅ `marketing/floating-elements-export.js` - Node.js export script  
✅ `marketing/floating-elements-render.html` - Browser renderer  
✅ `marketing/page-turn/floating-elements.js` - Animation engine  
✅ `marketing/page-turn/floating-elements.config.js` - Configuration  
✅ `marketing/page-turn/floating-elements.css` - Styles  

## Test It

### Step 1: Install Dependencies (if not done)

```bash
cd /home/jon/Backcountry-Cookbook
npm install playwright-core
```

### Step 2: Run Export

```bash
# Export page 52 as 120 frames to ./frames-floating-page-52/
node marketing/floating-elements-export.js 52 ./frames-floating-page-52 120
```

### Step 3: Check Output

```bash
ls -la frames-floating-page-52/
# Should show: frame_000000.png through frame_000119.png
```

## Common Commands

```bash
# Different page
node marketing/floating-elements-export.js 75 ./frames-page-75 120

# More frames (longer animation)
node marketing/floating-elements-export.js 52 ./frames-long 240

# Quick test (fewer frames)
node marketing/floating-elements-export.js 52 ./frames-test 30
```

## Configure Animations

Edit `marketing/page-turn/floating-elements.config.js`:

```javascript
shot: {
  page: 52,  // Change to target page
  mode: "recipe-focus"
},

groups: [
  {
    id: "hero",
    mode: "joined",
    selectors: [".hero img", ".title", ".tags-container"],
    preset: "heroLift",
    startFrame: 0,
    durationFrames: 50  // Change animation duration
  },
  // ... more groups
]
```

Then run export again - it will use new config.

## Debug Issues

### "Page not found"

If export can't find the page, make sure it's rendering:

```bash
# Start interactive preview
node -e "
const http = require('http');
const fs = require('fs');
const path = require('path');

const server = http.createServer((req, res) => {
  const file = path.join(process.cwd(), req.url === '/' ? 'marketing/floating-elements-render.html' : req.url);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.end(data);
  });
});

server.listen(8098);
console.log('Open: http://localhost:8098/');
"
```

Open `http://localhost:8098/` in browser and check console for errors.

### "Elements not found" in console

Check that selectors match actual recipe HTML:

1. Open `index.html` in browser
2. Open DevTools console
3. Check if selectors exist:
   ```javascript
   document.querySelectorAll('.hero img')     // Should return element
   document.querySelectorAll('.left ul li')   // Should return items
   ```

If empty, update selectors in `floating-elements.config.js`.

### Performance Issues

Reduce frame count or disable animations:

```javascript
// In floating-elements.config.js
enabled: false  // Disable all animations

// Or just reduce frames in export command
node marketing/floating-elements-export.js 52 ./frames 60  // 60 frames instead of 120
```

## What's Happening

1. **floating-elements-export.js** starts local HTTP server
2. Opens **floating-elements-render.html** in headless Chrome
3. floating-elements-render.html:
   - Loads app.js (renders cookbook pages to DOM)
   - Loads floating-elements.js and config
   - Initializes animations
4. Export script calls **window.floatingExport.renderFrame()** for each frame
5. Frame applies floating animation and captures to canvas
6. Canvas exported as PNG

## Integration with Video Pipeline

Once frames are exported, use your video tool:

```bash
# Convert PNG sequence to video (ffmpeg example)
ffmpeg -i frames-floating-page-52/frame_%06d.png -c:v libx264 -pix_fmt yuv420p output.mp4
```

Or import into video editor:
- Adobe Premiere: File → Import → Image Sequence
- DaVinci Resolve: File → Import → Image Sequence
- etc.

## Customization

### Animate Different Elements

Edit config groups:

```javascript
groups: [
  // Add new group for custom elements
  {
    id: "my-custom",
    mode: "independent",
    selectors: [".my-element"],  // Your CSS selector
    preset: "listPop",
    startFrame: 0,
    staggerFrames: 3
  }
]
```

### Add Custom Presets

```javascript
presets: {
  myCustom: {
    liftZ: 100,
    scale: 1.05,
    rotateX: -5,
    shadowOpacity: 0.3
  }
}
```

### Different Timing per Page

Create multiple configs:

```bash
# Edit config for page 52
node marketing/floating-elements-export.js 52 ./frames-52 120

# Edit config for page 75
node marketing/floating-elements-export.js 75 ./frames-75 120
```

## Files

- **floating-elements-export.js** - Main export script
- **floating-elements-render.html** - HTML renderer (loads in headless browser)
- **../page-turn/floating-elements.js** - Animation engine
- **../page-turn/floating-elements.config.js** - Configuration
- **../page-turn/floating-elements.css** - Styles

---

## TL;DR

1. `npm install playwright-core` (if needed)
2. `node marketing/floating-elements-export.js 52 ./frames 120`
3. Check `./frames/` for PNG sequence
4. That's it.

For customization, edit `marketing/page-turn/floating-elements.config.js` and re-run export.
