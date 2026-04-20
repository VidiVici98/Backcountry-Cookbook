# Recipe System Update

## 1) New Schema Documentation

### Variation object
Each recipe may include one optional `variation` object at the top level:

```json
"variation": {
  "title": "Variation Name",
  "changes": {
    "ingredients": [
      {
        "action": "add",
        "item": "Ingredient Name",
        "quantity": 1,
        "unit": "cup"
      },
      {
        "action": "substitute",
        "item": "Original Ingredient -> New Ingredient"
      },
      {
        "action": "remove",
        "item": "Ingredient Name"
      }
    ],
    "steps": [
      "Step modification instruction if needed"
    ]
  },
  "note": "1–2 sentence practical explanation of why/when to use this variation"
}
```

### Design philosophy: delta over duplication
- Variation content stores only the **difference** from the base recipe.
- Base ingredients and base steps stay in `content.left.ingredients` and `content.right.steps`.
- Variation should not repeat full ingredient or step lists.
- This keeps files smaller, clearer, and easier to maintain.

### Why this improves efficiency and layout
- Avoids duplicated recipe bodies in JSON.
- Keeps print layout compact by rendering a focused variation block.
- Makes edits safer: one base recipe + one small delta block.
- Improves field usability by showing practical substitutions quickly.

### Field-by-field breakdown
- `variation.title` (string): short label shown in recipe UI.
- `variation.changes.ingredients` (array): change records using:
  - `action: "add"` with `item`, `quantity`, `unit`
  - `action: "remove"` with `item`
  - `action: "substitute"` with `item` using `Original -> New` (ASCII-safe format)
- `variation.changes.steps` (array of strings): only step-level changes from base flow.
- `variation.note` (string): practical when/why guidance (1–2 sentences).

---

## 2) Renderer Update Plan (JavaScript)

### ADD THIS FUNCTION (`app.js`)

Add this function in `app.js` near the existing recipe render helpers (next to `renderRecipe` and before block renderers) to keep renderer organization consistent.

```javascript
function renderVariation(variation) {
  if (!variation) return null;

  const container = document.createElement('div');
  container.className = 'recipe-variation';

  const title = document.createElement('h3');
  title.className = 'variation-title';
  title.textContent = `Variation: ${safeString(variation.title)}`;
  container.appendChild(title);

  const ingredientChanges = variation?.changes?.ingredients;
  if (Array.isArray(ingredientChanges) && ingredientChanges.length > 0) {
    const ingredientSection = document.createElement('div');
    ingredientSection.className = 'variation-changes variation-ingredients';

    const ingredientHeading = document.createElement('h4');
    ingredientHeading.textContent = 'Ingredient Changes';
    ingredientSection.appendChild(ingredientHeading);

    const ingredientList = document.createElement('ul');
    ingredientChanges.forEach(change => {
      const li = document.createElement('li');
      const action = safeString(change?.action).toLowerCase();
      const qty = change?.quantity ?? '';
      const unit = safeString(change?.unit);
      const item = safeString(change?.item);

      if (action === 'add') {
        li.textContent = ['Add:', qty, unit, item].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      } else if (action === 'remove') {
        li.textContent = `Remove: ${item}`;
      } else if (action === 'substitute') {
        li.textContent = `Substitute: ${item}`;
      } else {
        li.textContent = item;
      }

      ingredientList.appendChild(li);
    });

    ingredientSection.appendChild(ingredientList);
    container.appendChild(ingredientSection);
  }

  const stepChanges = variation?.changes?.steps;
  if (Array.isArray(stepChanges) && stepChanges.length > 0) {
    const stepSection = document.createElement('div');
    stepSection.className = 'variation-changes variation-steps';

    const stepHeading = document.createElement('h4');
    stepHeading.textContent = 'Step Changes';
    stepSection.appendChild(stepHeading);

    const stepList = document.createElement('ul');
    stepChanges.forEach(step => {
      const li = document.createElement('li');
      li.textContent = safeString(step);
      stepList.appendChild(li);
    });

    stepSection.appendChild(stepList);
    container.appendChild(stepSection);
  }

  if (variation.note) {
    const note = document.createElement('p');
    note.className = 'variation-note';
    note.textContent = safeString(variation.note);
    container.appendChild(note);
  }

  return container;
}
```

### MODIFY THIS SECTION (`app.js`, inside `renderRecipe(data, template)`)

Add this block after quote assignment and before `return el;`:

Place the variation block before the quote so recipe instructions stay primary, then variation deltas, then closing quote.

```javascript
// Inside renderRecipe(data, template), after quote assignment and before return el;
const variationEl = renderVariation(data?.variation);
if (variationEl) {
  const quote = el.querySelector('.quote');
  if (quote && quote.parentNode) {
    quote.parentNode.insertBefore(variationEl, quote);
  } else {
    el.appendChild(variationEl);
  }
}
```

---

## 3) Integration Instructions

- **File to update:** `/app.js`
- Add `renderVariation()` near other render helpers.
- Call it from `renderRecipe()` so variation appears under main recipe content and before quote.
- Keep insertion conditional (`if (variationEl)`) so existing recipes without `variation` render unchanged.
- Do not alter base recipe parsing (`hero`, `meta`, `content.left`, `content.right`, `quote`).
- No required JSON migration beyond adding optional `variation` objects.

Safe rollout sequence:
1. Add function.
2. Add render hook in `renderRecipe()`.
3. Load a recipe with and without `variation` to verify no regression.

---

## 4) Continuation Page Plan (FUTURE, NOT IMPLEMENTED)

### Proposed `continuation` structure

```json
"continuation": {
  "enabled": true,
  "sections": [
    {
      "type": "variations",
      "items": [
        {
          "title": "Variation Name",
          "changes": {
            "ingredients": [
              { "action": "add", "item": "...", "quantity": 1, "unit": "tbsp" }
            ],
            "steps": ["..."]
          },
          "note": "..."
        }
      ]
    },
    {
      "type": "table",
      "title": "Nutrition Facts",
      "headers": ["Serving", "Calories", "Protein"],
      "rows": [
        ["Base", "520", "21g"],
        ["Variation", "560", "24g"]
      ]
    },
    {
      "type": "extended-content",
      "title": "Meal Planning Notes",
      "blocks": [
        { "type": "paragraph", "text": "..." },
        { "type": "list", "items": ["...", "..."] }
      ]
    }
  ]
}
```

### Future capability
- Supports multiple curated variations without bloating primary recipe page.
- Supports tables (nutrition, meal planning, substitution matrix).
- Supports longer instructional content via existing block types.

### Future pagination approach
- Measure main recipe page height during render.
- If variation/table/extended blocks exceed available space, push overflow sections to auto-generated continuation page(s).
- Reuse existing content pagination measurement strategy for continuity.
- Keep continuation pages visually subordinate to main recipe to preserve hierarchy.

---

## 5) Suggested HTML Structure

```html
<div class="recipe-variation">
  <h3 class="variation-title">Variation: Chocolate Chip</h3>

  <div class="variation-changes variation-ingredients">
    <h4>Ingredient Changes</h4>
    <ul>
      <li>Add: 1/4 cup mini chocolate chips</li>
      <li>Substitute: Pepperoni -> Summer sausage</li>
      <li>Remove: Turkey gravy powder</li>
    </ul>
  </div>

  <div class="variation-changes variation-steps">
    <h4>Step Changes</h4>
    <ul>
      <li>Fold chips into batter just before steaming.</li>
    </ul>
  </div>

  <p class="variation-note">Use this on cold mornings when you want extra calories and morale.</p>
</div>
```

---

## 6) Suggested CSS

```css
.recipe-variation {
  margin-top: var(--spacing-md);
  padding: var(--spacing-sm) var(--spacing-md);
  border: 1px solid #d7d7d7;
  border-left: 4px solid #8a8a8a;
  background: #fafafa;
  page-break-inside: avoid;
}

.variation-title {
  margin: 0 0 var(--spacing-xs) 0;
  font-size: 1rem;
  font-weight: 700;
}

.variation-changes {
  margin-top: var(--spacing-xs);
}

.variation-changes h4 {
  margin: 0 0 0.25rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}

.variation-changes ul {
  margin: 0;
  padding-left: 1.1rem;
}

.variation-changes li {
  margin: 0.15rem 0;
  line-height: 1.35;
}

.variation-note {
  margin-top: var(--spacing-xs);
  font-size: 0.9rem;
  color: #444;
}

/* Keep variation visually secondary on smaller layouts */
@media (max-width: 900px) {
  .recipe-variation {
    margin-top: var(--spacing-sm);
    padding: var(--spacing-sm);
  }

  .variation-title {
    font-size: 0.95rem;
  }
}
```

Guidelines:
- Keep tone and contrast below hero/title emphasis.
- Keep spacing tight so recipe core content remains dominant.
- Preserve print cohesion with `page-break-inside: avoid`.
