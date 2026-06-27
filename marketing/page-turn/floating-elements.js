/**
 * Floating Elements Runtime Module
 * 
 * Applies configurable animation transforms to selected page elements.
 * Uses CSS transforms for deterministic, frame-based animation suitable for video export.
 * 
 * USAGE (as global):
 * window.floatingElements.initialize(config);
 * window.floatingElements.applyFloatingElements({
 *   frame: currentFrameNumber,
 *   shot: shotConfig,
 *   page: pageNumber,
 *   root: documentOrContainer
 * });
 * 
 * USAGE (in ES6 modules):
 * import floatingElements from './floating-elements.js';
 * floatingElements.initialize(config);
 * floatingElements.applyFloatingElements({...});
 * 
 * DETERMINISM:
 * - No random values unless explicitly seeded
 * - All animations driven by frame number
 * - Same config + frame = same output every time
 * - Safe for video export and frame-by-frame capture
 */

(function() {
  'use strict';

  // ========================================================================
  // EASING FUNCTIONS
  // ========================================================================

  const EasingFunctions = {
    linear: (t) => t,
    
    easeInQuad: (t) => t * t,
    easeOutQuad: (t) => t * (2 - t),
    easeInOutQuad: (t) => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
    
    easeInCubic: (t) => t * t * t,
    easeOutCubic: (t) => {
      const p = t - 1;
      return p * p * p + 1;
    },
    easeInOutCubic: (t) => 
      t < 0.5 
        ? 4 * t * t * t 
        : (t - 1) * (2 * (t - 2)) * (2 * (t - 2)) + 1,
    
    easeInQuart: (t) => t * t * t * t,
    easeOutQuart: (t) => {
      const p = t - 1;
      return p * p * p * (1 - t) + 1;
    },
    
    easeInExpo: (t) => t === 0 ? 0 : Math.pow(2, 10 * t - 10),
    easeOutExpo: (t) => t === 1 ? 1 : 1 - Math.pow(2, -10 * t),
    
    easeOutBack: (t) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return c3 * t * t * t - c1 * t * t;
    }
  };

  // ========================================================================
  // STATE & CACHE
  // ========================================================================

  let config = null;
  let elementCache = new Map();
  let animationState = new Map();
  let warnedSelectors = new Set();

  // ========================================================================
  // UTILITY FUNCTIONS
  // ========================================================================

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function getEasing(easingName) {
    return EasingFunctions[easingName] || EasingFunctions.linear;
  }

  function getMatchedElements(selector, root) {
    try {
      return Array.from(root.querySelectorAll(selector));
    } catch (e) {
      console.warn(`Invalid selector in floating-elements: "${selector}"`, e);
      return [];
    }
  }

  function shouldExclude(element, config) {
    if (!config.excludeSelectors || !Array.isArray(config.excludeSelectors)) {
      return false;
    }
    
    for (const excludeSelector of config.excludeSelectors) {
      if (element.matches(excludeSelector)) {
        return true;
      }
    }
    
    return false;
  }

  function generateCacheKey(groupId, elementIndex) {
    return `${groupId}_${elementIndex}`;
  }

  // ========================================================================
  // TRANSFORM APPLICATION
  // ========================================================================

  function applyTransform(element, transform) {
    // Build CSS transform string from transform object
    const parts = [];
    
    if (transform.translateZ !== undefined) {
      parts.push(`translateZ(${transform.translateZ}px)`);
    }
    if (transform.scale !== undefined) {
      parts.push(`scale(${transform.scale})`);
    }
    if (transform.rotateX !== undefined) {
      parts.push(`rotateX(${transform.rotateX}deg)`);
    }
    if (transform.rotateY !== undefined) {
      parts.push(`rotateY(${transform.rotateY}deg)`);
    }
    
    element.style.transform = parts.length > 0 ? parts.join(' ') : 'none';
    
    // Apply shadow if needed
    if (transform.shadowOpacity && transform.shadowOpacity > 0) {
      const shadow = `0 ${transform.shadowY || 12}px ${transform.shadowBlur || 16}px rgba(0,0,0,${transform.shadowOpacity})`;
      element.style.boxShadow = shadow;
    } else {
      element.style.boxShadow = 'none';
    }
  }

  function clearTransform(element) {
    element.style.transform = 'none';
    element.style.boxShadow = 'none';
  }

  // ========================================================================
  // ANIMATION CALCULATION
  // ========================================================================

  /**
   * Calculate animation progress for a group at a given frame
   * Returns: {active: boolean, progress: 0-1}
   */
  function getGroupAnimationProgress(group, frame, defaults) {
    const startFrame = group.startFrame || 0;
    const duration = group.durationFrames || defaults.durationFrames || 45;
    
    if (frame < startFrame) {
      return { active: false, progress: 0 };
    }
    
    const elapsed = frame - startFrame;
    if (elapsed >= duration) {
      return { active: true, progress: 1 };
    }
    
    return { active: true, progress: elapsed / duration };
  }

  /**
   * Calculate transform values for a given progress
   */
  function calculateTransform(progress, preset, easingFunc) {
    // Clamp progress to 0-1
    progress = clamp(progress, 0, 1);
    
    // Apply easing
    const easedProgress = easingFunc(progress);
    
    // Interpolate values
    return {
      translateZ: preset.liftZ * easedProgress,
      scale: 1 + (preset.scale - 1) * easedProgress,
      rotateX: preset.rotateX * easedProgress,
      rotateY: preset.rotateY * easedProgress,
      shadowOpacity: preset.shadowOpacity * easedProgress,
      shadowBlur: preset.shadowBlur,
      shadowY: 8 + preset.liftZ * easedProgress * 0.3
    };
  }

  // ========================================================================
  // ELEMENT SELECTION & ANIMATION
  // ========================================================================

  /**
   * Apply animation to a single element or group of elements
   */
  function animateGroup(group, frame, config, root) {
    const preset = config.presets[group.preset] || {};
    const defaults = config.defaults || {};
    
    // Merge preset with defaults
    const effectivePreset = {
      liftZ: preset.liftZ !== undefined ? preset.liftZ : defaults.liftZ,
      scale: preset.scale !== undefined ? preset.scale : defaults.scale,
      rotateX: preset.rotateX !== undefined ? preset.rotateX : defaults.rotateX,
      rotateY: preset.rotateY !== undefined ? preset.rotateY : defaults.rotateY,
      shadowOpacity: preset.shadowOpacity !== undefined ? preset.shadowOpacity : defaults.shadowOpacity,
      shadowBlur: preset.shadowBlur !== undefined ? preset.shadowBlur : defaults.shadowBlur
    };
    
    const easingName = group.easing || preset.easing || defaults.easing || 'easeOutCubic';
    const easingFunc = getEasing(easingName);
    
    // Get animation progress for this group
    const { active, progress } = getGroupAnimationProgress(group, frame, defaults);
    
    // Collect all matching elements
    let allElements = [];
    for (const selector of group.selectors) {
      const elements = getMatchedElements(selector, root);
      allElements = allElements.concat(elements);
    }
    
    // Filter out excluded elements
    allElements = allElements.filter(el => !shouldExclude(el, config));
    
    // Warn if no elements found
    if (allElements.length === 0) {
      const selectorKey = group.selectors.join(',');
      if (!warnedSelectors.has(selectorKey)) {
        console.warn(`Floating elements: No elements found for group "${group.id}" with selectors:`, group.selectors);
        warnedSelectors.add(selectorKey);
      }
    }
    
    // Apply animation to elements
    if (group.mode === 'joined') {
      // All elements move as one unit
      const transform = active ? calculateTransform(progress, effectivePreset, easingFunc) : {};
      for (const element of allElements) {
        if (active) {
          applyTransform(element, transform);
          element.classList.add('floating-element-active');
        } else {
          clearTransform(element);
          element.classList.remove('floating-element-active');
        }
      }
    } else if (group.mode === 'independent') {
      // Each element animates separately with stagger
      const stagger = group.staggerFrames || defaults.staggerFrames || 6;
      
      for (let i = 0; i < allElements.length; i++) {
        const element = allElements[i];
        const staggeredFrame = frame - (i * stagger);
        const { active: isActive, progress: itemProgress } = getGroupAnimationProgress(
          { startFrame: group.startFrame || 0, durationFrames: group.durationFrames || defaults.durationFrames },
          staggeredFrame,
          defaults
        );
        
        if (isActive) {
          const transform = calculateTransform(itemProgress, effectivePreset, easingFunc);
          applyTransform(element, transform);
          element.classList.add('floating-element-active');
        } else {
          clearTransform(element);
          element.classList.remove('floating-element-active');
        }
      }
    }
  }

  // ========================================================================
  // DEBUG VISUALIZATION
  // ========================================================================

  function debugHighlightElements(config, root) {
    if (!config.debug) return;
    
    // Clear previous debug outlines
    root.querySelectorAll('.floating-element-debug').forEach(el => {
      el.classList.remove('floating-element-debug');
    });
    
    // Add debug class to all floating elements
    for (const group of config.groups || []) {
      let allElements = [];
      for (const selector of group.selectors) {
        const elements = getMatchedElements(selector, root);
        allElements = allElements.concat(elements);
      }
      
      allElements = allElements.filter(el => !shouldExclude(el, config));
      
      for (const element of allElements) {
        element.classList.add('floating-element-debug');
      }
    }
  }

  // ========================================================================
  // PUBLIC API
  // ========================================================================

  const floatingElements = {
    /**
     * Initialize the floating elements system with a config object
     */
    initialize: function(cfg) {
      config = cfg;
      elementCache.clear();
      animationState.clear();
      warnedSelectors.clear();
      
      if (config.debug) {
        console.log('Floating elements initialized:', config);
      }
    },

    /**
     * Apply floating element animations for a specific frame
     * 
     * @param {Object} options
     * @param {number} options.frame - Current frame number
     * @param {Object} options.shot - Shot configuration (optional, for context)
     * @param {number} options.page - Page number (optional, used to match config.shot.page)
     * @param {Element} options.root - Root element to search within (defaults to document)
     */
    applyFloatingElements: function(options) {
      options = options || {};
      
      if (!config || !config.enabled) {
        return;
      }
      
      const frame = options.frame !== undefined ? options.frame : 0;
      const page = options.page;
      const root = options.root || document;
      
      // Check if this frame applies to the configured page
      if (config.shot && config.shot.page !== undefined && page !== undefined) {
        if (page !== config.shot.page) {
          // Clear all floating transforms for non-target pages
          root.querySelectorAll('.floating-element-active').forEach(el => {
            clearTransform(el);
            el.classList.remove('floating-element-active');
          });
          return;
        }
      }
      
      // Apply animations to each group
      if (config.groups && Array.isArray(config.groups)) {
        for (const group of config.groups) {
          animateGroup(group, frame, config, root);
        }
      }
      
      // Debug highlighting if enabled
      if (config.debug) {
        debugHighlightElements(config, root);
      }
    },

    /**
     * Stop all floating animations and clean up
     */
    stop: function(root) {
      if (!root) root = document;
      
      root.querySelectorAll('.floating-element-active').forEach(el => {
        clearTransform(el);
        el.classList.remove('floating-element-active');
        el.classList.remove('floating-element-debug');
      });
      
      elementCache.clear();
      animationState.clear();
    },

    /**
     * Get status/diagnostics
     */
    getStatus: function() {
      return {
        enabled: config && config.enabled,
        loaded: config !== null,
        groups: config ? config.groups.length : 0,
        cachedElements: elementCache.size,
        warnedSelectors: warnedSelectors.size
      };
    },

    /**
     * Toggle debug mode on/off
     */
    setDebug: function(enabled) {
      if (config) {
        config.debug = enabled;
      }
    }
  };

  // ========================================================================
  // EXPORT
  // ========================================================================

  // Export to global
  if (typeof window !== 'undefined') {
    window.floatingElements = floatingElements;
  }

  // Export for ES6 modules
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = floatingElements;
  }

  // Also support import as ES6 module via default export
  if (typeof window !== 'undefined' && !window.floatingElements) {
    window.floatingElements = floatingElements;
  }

})();

