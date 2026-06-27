/**
 * Floating Elements Animation Configuration
 * 
 * For use with the main Backcountry Cookbook app (app.js).
 * Selects elements from rendered recipe pages and applies 3D float animations.
 * 
 * IMPORTANT: This is for STATIC RECIPE PAGES ONLY, not page-turn renderer.
 * 
 * HOW TO TEST:
 * 1. Open index.html in browser (renders cookbook pages)
 * 2. Include floating-elements.js script in index.html
 * 3. In browser console, run:
 *    window.floatingElements.initialize(window.FLOATING_ELEMENTS_CONFIG);
 *    window.floatingElements.setDebug(true);
 * 4. Select a recipe page div
 * 5. Run loop to test frame animations (see TESTING.md)
 * 
 * ACTUAL SELECTORS THAT EXIST IN COOKBOOK:
 * - .hero img (hero image)
 * - .title (recipe title)
 * - .tags-container (tags area)
 * - .meta (metadata badges)
 * - ul li (ingredients in .left)
 * - ol li (instructions in .right)
 * - .note (notes/tips)
 * - .quote (quote section)
 */

window.FLOATING_ELEMENTS_CONFIG = {
  // Master enable/disable
  enabled: true,
  
  // Debug mode: outlines elements, shows selectors, logs warnings
  debug: false,

  // Target page and mode (informational)
  shot: {
    page: 2,
    mode: "recipe-focus"
  },

  // Global animation defaults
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

  // Selectors to never animate (page chrome, not content)
  excludeSelectors: [
    ".page-number",
    ".page-footer",
    ".page-header",
    "[data-page-chrome]",
    "[data-no-float]"
  ],

  // Animation groups - uses REAL selectors from cookbook template
  groups: [
    // Hero section: title + image + tags animate together
    {
      id: "hero",
      mode: "joined",
      selectors: [
        ".hero img",      // Hero image (REAL selector)
        ".title",         // Recipe title (REAL selector)
        ".tags-container" // Tags (REAL selector)
      ],
      preset: "heroLift",
      startFrame: 0,
      durationFrames: 50
    },

    // Metadata badges (servings, weight, time)
    {
      id: "metadata",
      mode: "joined",
      selectors: [
        ".meta"  // All metadata badges together (REAL selector)
      ],
      preset: "badgeLift",
      startFrame: 55
    },

    // Ingredients: each item pops independently
    {
      id: "ingredients",
      mode: "independent",
      selectors: [
        ".left ul li"  // Ingredient list items (REAL selector)
      ],
      preset: "listPop",
      startFrame: 100,
      staggerFrames: 4
    },

    // Instructions: each step pops independently
    {
      id: "instructions",
      mode: "independent",
      selectors: [
        ".right ol li"  // Instruction list items (REAL selector)
      ],
      preset: "listPop",
      startFrame: 140,
      staggerFrames: 5
    },

    // Notes and quote sections
    {
      id: "notes",
      mode: "independent",
      selectors: [
        ".note",   // Notes section (REAL selector)
        ".quote"   // Quote section (REAL selector)
      ],
      preset: "calloutLift",
      startFrame: 180
    }
  ],

  // Transform presets
  presets: {
    heroLift: {
      liftZ: 90,
      scale: 1.04,
      rotateX: -4,
      rotateY: 1.5,
      shadowBlur: 28,
      shadowOpacity: 0.28
    },

    badgeLift: {
      liftZ: 50,
      scale: 1.06,
      rotateX: -2,
      rotateY: 0.8,
      shadowBlur: 18,
      shadowOpacity: 0.22
    },

    listPop: {
      liftZ: 35,
      scale: 1.015,
      rotateX: -1,
      rotateY: 0.5,
      shadowBlur: 12,
      shadowOpacity: 0.18
    },

    calloutLift: {
      liftZ: 55,
      scale: 1.025,
      rotateX: -2.5,
      rotateY: 1,
      shadowBlur: 20,
      shadowOpacity: 0.24
    }
  }
};


