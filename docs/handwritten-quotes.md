# Handwritten Quote System

## Overview

The handwriting simulation applies visible per-word variation to `.block-quote` and `.quote` elements so that repeated letters look like they came from a real hand rather than a digital stamp.  Every effect is deterministic: the same text always produces the same output.

The system lives in three files:

| File | Role |
|------|------|
| `app.js` — `HW_VARIATION_CONFIG`, `applyHandwrittenVariation()`, `_hwApplyTransforms()`, `_hwRenderSpecimenBlock()` | Rendering logic |
| `styles.css` — `.hw-word`, `@supports (-webkit-background-clip: text)` block, `.hw-font-{a-e}` | Visual styling |
| `assets/fonts/generated/BackcountryHand-{A-E}.ttf` | Five sibling glyph-variant fonts |
| `scripts/generate-handwriting-font-variants.py` | Offline tool to regenerate the fonts |

---

## Rendering Pipeline

```
applyHandwrittenVariation()
  ├─ Query all .block-quote / .quote that lack .handwritten-varied
  ├─ Derive deterministic seed from element text + index
  ├─ Wrap each word in a .hw-word <span> (preserves inline markup)
  ├─ Mark element .handwritten-varied (idempotent guard)
  └─ _hwApplyTransforms()
       ├─ Measure word bounding boxes via getBoundingClientRect()
       ├─ Group words into visual lines by y-centre proximity
       ├─ Per-line: compute arcDir, lineTilt, lineDrift (seeded per line)
       └─ Per-word: compute and set CSS custom properties
            --hw-rotation    (lineTilt + arcTangent + wordNoise)
            --hw-shift-x     (word x noise)
            --hw-shift-y     (arcY + word y noise)
            --hw-spacing     (letter-spacing variation)
            --hw-scale       (subtle scale noise)
            --hw-noise-x/y   (texture anchor: word offset within the quote)
            --hw-pressure    (0–1 model of writing pressure)
            --hw-bleed-opacity/blur/offset  (pressure-modulated)
            --hw-ink-angle   (stroke angle for gradient tilt)
            --hw-ink-dark/base/light  (pressure-shifted ink colours)
            font-family class (.hw-font-a … .hw-font-e)
```

CSS then applies `transform: rotate(…) translateX(…) translateY(…) scale(…)` and the two-layer `background-image` texture to each `.hw-word` span.

---

## Font Variants

Five TTF fonts are derived from **Square Peg Regular** (SIL OFL 1.1) using `scripts/generate-handwriting-font-variants.py`:

| Variant | CSS class | Personality |
|---------|-----------|-------------|
| A | `.hw-font-a` | Near-reference, gentle point wobble only |
| B | `.hw-font-b` | Right-leaning, slightly condensed, moderate roughness |
| C | `.hw-font-c` | Left-leaning, slightly wider, mild baseline lift |
| D | `.hw-font-d` | Strongest left lean, compressed, heavier wobble |
| E | `.hw-font-e` | Strong right lean, widest, roughest graphite character |

Variants are siblings: they all look like the same hand, but A–E have visibly different slant, width, and stroke roughness at normal render size (~36px for quotes).

### Regenerating fonts

```bash
pip install fonttools
python3 scripts/generate-handwriting-font-variants.py
```

To make variants stronger or weaker, edit `VARIANT_CONFIGS` in the script.  Key parameters:

- `slant` — horizontal shear.  At UPM=1000, 36px render: slant≈0.10 ≈ 3.6px shift at cap-height.  Values 0.05–0.12 give visible but tasteful lean.
- `jitter` — max ±font-units of random per-point noise.  At UPM=1000, 36px render: 28 font-units ≈ ±1px of visible wobble.  Values 20–90 span subtle→rough.
- `x_scale` — width fraction (0.94–1.06 gives a visible width difference).
- `MAX_JITTER_CLAMP` — hard cap on per-point noise; set high enough to allow your `jitter` values.

### Verifying fonts loaded

In browser DevTools console with `debug: true`:

```js
HW_VARIATION_CONFIG.debug = true;
// Re-run (or reload) to see:
// [HW] Font "Backcountry Hand A" loaded: true
// …
```

Or check directly:

```js
['A','B','C','D','E'].forEach(l =>
  console.log(l, document.fonts.check(`16px "Backcountry Hand ${l}"`))
);
```

---

## Intensity Presets

Set in `HW_VARIATION_CONFIG.presets`.  The default per-selector is controlled by `HW_VARIATION_CONFIG.defaults`:

```js
defaults: { '.block-quote': 'medium', '.quote': 'light' }
```

Override per-element with the `data-handwriting-intensity` attribute:

```html
<blockquote class="block-quote" data-handwriting-intensity="rough">…</blockquote>
```

Available presets: `light`, `medium`, `rough`, `debug` (exaggerated for verification).

### Parameter reference

| Parameter | What it does | light | medium | rough |
|-----------|-------------|-------|--------|-------|
| `arcStrength` | Max px of sine arc on each line | 2.5 | 4.0 | 6.0 |
| `arcTangentFactor` | Fraction of arc slope applied as per-word rotation | 0.40 | 0.55 | 0.70 |
| `wordRotation` | Max ±deg random per-word rotation noise | 0.70 | 1.10 | 1.80 |
| `wordShiftY` | Max ±px random per-word y-noise | 1.0 | 1.5 | 2.5 |
| `wordShiftX` | Max ±px random per-word x-noise | 0.60 | 0.90 | 1.40 |
| `letterSpacing` | Max ±em letter-spacing noise | 0.018 | 0.024 | 0.032 |
| `scaleRange` | Max ±fraction scale noise | 0.016 | 0.020 | 0.028 |
| `bleedOpacity` | Base bleed layer opacity (pressure-modulated) | 0.16 | 0.22 | 0.30 |
| `bleedBlur` | Base bleed blur radius | 0.55px | 0.75px | 1.00px |
| `bleedOffset` | Base bleed x/y offset | 0.30px | 0.40px | 0.60px |
| `pressureStrength` | How strongly pressure modulates bleed/ink (0=flat) | 0.50 | 0.60 | 0.75 |
| `lineDriftStrength` | Fraction of arcStrength applied as linear per-line drift | 0.35 | 0.45 | 0.60 |

---

## Writer-Model Curve (Line Arc)

Each visual line gets:

1. **Sine arc** — `arcStrength × arcDir × sin(t × π)` where `t` is the word's normalised x-position (0=left, 1=right) within its line.  Produces a gentle hill or valley across the line.
2. **Linear drift** — `lineDrift × t` — slight rise or fall from left to right, as if the writer's hand tilted.
3. **Line tilt** — constant `±0.6°` rotation applied to all words on that line.
4. **Arc tangent rotation** — the slope of the arc at position `t` is converted to a small additional word rotation so words "sit on" the curve rather than being merely displaced.

All per-line parameters (`arcDir`, `lineTilt`, `lineDrift`) are seeded from `elSeed XOR (lineIdx × 0x9e3779b9 + 0x6c62272e)` so they are stable per line regardless of element order.

---

## Pressure Rhythm

Pressure is a synthetic 0–1 value computed per-word:

```
pressure = linePhasePressure × 0.40   // high at line ends, low in middle
         + lineWaveMod × 0.20          // slow sinusoidal per-line wave
         + pressureNoise × 0.40        // per-word random noise
```

Pressure drives:
- **Ink darkness**: high pressure → darker `--hw-ink-dark/base/light` HSL lightness values; low pressure → lighter strokes.
- **Bleed opacity**: higher pressure → stronger bleed layer.
- **Bleed blur**: lower pressure → slightly more blur (ink spreads when less force).
- **Bleed offset**: higher pressure → larger offset (ink pushed further into paper).

---

## Glyph Interior Texture

The texture is applied via `background-clip: text` using two stacked background layers:

1. **Primary gradient** (layer 1): a wide diagonal gradient at `128° + --hw-ink-angle` creates the main stroke-shading direction.  The angle varies ±9° per word to simulate natural pen-tilt variation.
2. **Fiber lines** (layer 2): a fine repeating-linear-gradient at a perpendicular angle (~38°) at 30% opacity creates paper-tooth interruptions and faint dry spots inside the stroke body.

Both layers share the same `background-position` anchor (`--hw-noise-x/y`), which equals the word's offset within the quote element.  This makes the texture look like one continuous ink sheet, not per-word resets.

**Fallback**: `@supports (-webkit-background-clip: text)` wraps both layers.  Browsers without this support fall back to the flat `color: hsla(222, 25%, 30%, 0.55)` set on `.hw-word`.

### Known PDF limitations

Chromium/Playwright renders `background-clip: text` correctly in the headless PDF pipeline.  If the texture disappears in PDF output, check:
1. Whether `--hw-noise-x/y` are being set (requires fonts to be loaded before transforms run — the renderer calls `applyHandwrittenVariation()` after `document.fonts.ready`).
2. Whether the bleed pseudo-elements are inheriting `transparent` from their parent's `-webkit-text-fill-color`.  The explicit `color` and `-webkit-text-fill-color` declarations on `::before`/`::after` prevent this.

---

## Debug Mode

Set `HW_VARIATION_CONFIG.debug = true` in `app.js` (or toggle in DevTools):

```js
HW_VARIATION_CONFIG.debug = true;
applyHandwrittenVariation(); // re-run; idempotent if already processed
```

When enabled:
- Every `.hw-word` span receives `data-hw-*` attributes for all computed values.
- Console logs: lines detected, per-line arc/tilt/drift, per-quote variant distribution, computed font-family for the first 3 words, and font-load status for variants A–E.
- A fixed-position specimen overlay is injected showing the test phrase in each of the 5 variant fonts.
- A faint coloured outline is drawn around each `.hw-word` (via CSS `[data-hw-variant]` selector), colour-coded by variant.

### Debug data attributes

| Attribute | Value |
|-----------|-------|
| `data-hw-line` | Visual line index (0-based) |
| `data-hw-x` | Normalised x-position within line (0=left, 1=right) |
| `data-hw-variant` | Applied font-variant CSS class (`hw-font-a` … `hw-font-e`) |
| `data-hw-pressure` | Computed pressure value (0–1) |
| `data-hw-bleed` | Applied bleed opacity |
| `data-hw-ink` | Ink density value (0–1, centred at 0.5) |
| `data-hw-rotation` | Final combined word rotation in degrees |
| `data-hw-shift-x` | Applied x-shift in px (word noise only) |
| `data-hw-shift-y` | Applied y-shift in px (arc + word noise) |
| `data-hw-arc-y` | Arc contribution to y-shift in px |
| `data-hw-word-rot` | Word-noise rotation component in degrees |
| `data-hw-tangent` | Arc-tangent rotation component in degrees |

### Debug intensity preset

Use `data-handwriting-intensity="debug"` on any quote element for exaggerated transforms that make every effect unmistakably visible:

```html
<blockquote class="block-quote" data-handwriting-intensity="debug">…</blockquote>
```

---

## Tuning Guide

| You want to… | Change |
|---|---|
| Stronger line arc (more visibly curved baselines) | Increase `arcStrength` |
| More per-word rotation | Increase `wordRotation` |
| More vertical word scatter | Increase `wordShiftY` |
| More horizontal word scatter | Increase `wordShiftX` |
| Words track the arc curve more tightly | Increase `arcTangentFactor` |
| More visible ink pressure variation | Increase `pressureStrength` |
| More visible bleed/softness | Increase `bleedOpacity` and `bleedBlur` |
| Darker overall text | Lower lightness values in `--hw-ink-dark/base` CSS vars |
| More ransom-note feel (more variant mixing) | Flatten `fontVariantWeights` e.g. `[0.2, 0.2, 0.2, 0.2, 0.2]` |
| Less ransom-note feel | Concentrate `fontVariantWeights` on A/B e.g. `[0.50, 0.30, 0.12, 0.05, 0.03]` |
| Stronger font variant differences | Re-run `generate-handwriting-font-variants.py` with larger `slant`/`jitter` |
| Stronger fiber texture | Decrease `--hw-fiber-scale` in CSS (e.g. 28px) or increase layer 2 opacity |

---

## Determinism and Idempotency

- All randomness is sourced from `_hwSeededRng(seed)` (mulberry32 PRNG).
- The element seed is `_hwHashString(text) + elIdx × HW_INDEX_MULTIPLIER`, so the same text at the same position always produces identical output.
- Per-line seeds are derived as `elSeed XOR (lineIdx × 0x9e3779b9 + 0x6c62272e)`.
- Separate RNG streams for transforms, font variants, and pressure ensure adding/removing features does not shift other values.
- The `.handwritten-varied` class prevents double-processing; calling `applyHandwrittenVariation()` twice is safe.

---

## Safety for PDF / Playwright Export

- No animations, transitions, or scroll-event handlers.
- `pointer-events: none` and `user-select: none` on bleed pseudo-elements prevent interaction artefacts.
- `page-break-inside: avoid` on the parent `.block-quote` / `.quote` keeps the whole quote on one page.
- `background-clip: text` is rendered correctly by Chromium at print resolution.
- The `#hw-specimen-block` debug overlay uses `position: fixed` and `aria-hidden="true"` — it does not appear in the normal page flow and will not affect PDF pagination.  Remove it before exporting by disabling `debug` mode.
