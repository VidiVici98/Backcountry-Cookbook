/**
 * Manifest-driven book rendering system
 * Uses data/index.json as single source of truth for recipe structure
 * Keeps static HTML pages in place, injects recipes dynamically
 */

// Load the manifest from data/index.json
async function loadManifest() {
  try {
    const response = await fetch('data/index.json');
    if (!response.ok) throw new Error('Failed to load manifest');
    return await response.json();
  } catch (error) {
    console.error('Error loading manifest:', error);
    return [];
  }
}

// Load a single recipe JSON file
async function loadRecipe(filepath) {
  try {
    const response = await fetch(filepath);
    if (!response.ok) throw new Error(`Failed to load ${filepath}`);
    return await response.json();
  } catch (error) {
    console.error(`Error loading recipe ${filepath}:`, error);
    return null;
  }
}

// Render a cover page from JSON data
function renderCover(coverData, template) {
  if (!template) {
    console.error('Cover template not provided');
    return null;
  }
  
  const clone = template.cloneNode(true);
  clone.removeAttribute('style'); // Remove all inline styles from template
  clone.style.padding = '0'; // Reapply just the padding, not the display:none
  
  const img = clone.querySelector('img');
  
  if (img && coverData.image) {
    if (coverData.image.src) {
      img.src = coverData.image.src;
    }
    if (coverData.image.alt) {
      img.alt = coverData.image.alt;
    }
  }
  
  return clone;
}

// Render a recipe page from JSON data
function renderRecipe(recipeData, template) {
  if (!template) {
    console.error('Recipe template not provided');
    return null;
  }
  
  const clone = template.cloneNode(true);
  clone.removeAttribute('style'); // Remove display:none from template

  // Hero section
  const heroImg = clone.querySelector('.hero img');
  const heroTag = clone.querySelector('.hero .tag');
  const heroTitle = clone.querySelector('.hero .title');

  if (recipeData.hero) {
    if (heroImg && recipeData.hero.image?.src) {
      heroImg.src = recipeData.hero.image.src;
    }
    if (heroImg && recipeData.hero.image?.alt) {
      heroImg.alt = recipeData.hero.image.alt;
    }
    if (heroTag) {
      heroTag.textContent = recipeData.hero.tag || '';
    }
    if (heroTitle) {
      heroTitle.textContent = recipeData.hero.title || '';
    }
  }

  // Meta section
  if (recipeData.meta) {
    const metaSpans = clone.querySelectorAll('.meta span');
    if (metaSpans[0]) {
      metaSpans[0].innerHTML = `Approximate Calories: <strong>${recipeData.meta.calories || ''}</strong>`;
    }
    if (metaSpans[1]) {
      metaSpans[1].innerHTML = `Packed Weight: <strong>${recipeData.meta.packedWeight || ''}</strong>`;
    }
    if (metaSpans[2]) {
      metaSpans[2].innerHTML = `Cooking Time: <strong>${recipeData.meta.cookingTime || ''}</strong>`;
    }
  }

  // Content - Left section
  const leftDiv = clone.querySelector('.content .left');
  if (leftDiv && recipeData.content?.left) {
    const implementsParagraph = leftDiv.querySelector('p');
    if (implementsParagraph && recipeData.content.left.cookingImplements?.length) {
      implementsParagraph.textContent = recipeData.content.left.cookingImplements.join(', ') || '';
    }

    const ingredientsList = leftDiv.querySelector('ul');
    if (ingredientsList && recipeData.content.left.ingredients?.length) {
      populateIngredients(ingredientsList, recipeData.content.left.ingredients);
    }
  }

  // Content - Right section
  const rightDiv = clone.querySelector('.content .right');
  if (rightDiv && recipeData.content?.right) {
    const stepsList = rightDiv.querySelector('ul');
    if (stepsList && recipeData.content.right.steps?.length) {
      populateList(stepsList, recipeData.content.right.steps);
    }

    const noteElement = rightDiv.querySelector('.note');
    if (noteElement) {
      noteElement.textContent = recipeData.content.right.note || '';
    }
  }

  // Quote section
  const quoteDiv = clone.querySelector('.quote');
  if (quoteDiv) {
    quoteDiv.textContent = recipeData.quote || '';
  }

  return clone;
}

// Load and render dynamic content (recipes and covers) from manifest in order
async function initManifestRender() {
  const manifest = await loadManifest();
  
  if (!manifest || manifest.length === 0) {
    console.warn('Manifest is empty or failed to load');
    return;
  }

  // Find templates  
  const recipeTemplate = document.querySelector('section.page.recipe[style*="display: none"]');
  const coverTemplate = document.querySelector('section.page.cover-template');
  
  if (!recipeTemplate) {
    console.error('Recipe template not found');
    return;
  }
  if (!coverTemplate) {
    console.error('Cover template not found');
    return;
  }

  const book = document.getElementById('book');
  if (!book) {
    console.error('Book container not found');
    return;
  }

  // Clone all static pages BEFORE clearing the book
  const staticCover = book.querySelector('section.page[data-id="cover"]');
  const staticTocs = Array.from(book.querySelectorAll('section.page')).filter(p => p.querySelector('.toc-nav')).map(p => p.cloneNode(true));
  const staticReference = book.querySelector('#reference-guide');
  const staticReferenceCopy = staticReference ? staticReference.cloneNode(true) : null;
  
  // Build list of pages to render, maintaining manifest order
  const pagesToBuild = [];
  let tocIndex = 0;

  for (const entry of manifest) {
    if (entry.type === 'cover' && entry.file) {
      pagesToBuild.push({ type: 'cover-json', file: entry.file });
    } else if (entry.type === 'toc' && tocIndex < staticTocs.length) {
      pagesToBuild.push({ type: 'toc-static', index: tocIndex });
      tocIndex++;
    } else if (entry.type === 'chapter-cover' && entry.file) {
      pagesToBuild.push({ type: 'cover-json', file: entry.file });
    } else if (entry.type === 'recipe' && entry.file) {
      pagesToBuild.push({ type: 'recipe-json', file: entry.file });
    } else if (entry.type === 'reference') {
      pagesToBuild.push({ type: 'reference-static' });
    }
  }

  // Clear book and rebuild with pages in manifest order
  book.innerHTML = '';

  for (const pageSpec of pagesToBuild) {
    let pageElement = null;

    if (pageSpec.type === 'cover-json') {
      const data = await loadRecipe(pageSpec.file);
      if (data) {
        pageElement = renderCover(data, coverTemplate);
      }
    } else if (pageSpec.type === 'recipe-json') {
      const data = await loadRecipe(pageSpec.file);
      if (data) {
        pageElement = renderRecipe(data, recipeTemplate);
      }
    } else if (pageSpec.type === 'toc-static') {
      if (staticTocs[pageSpec.index]) {
        pageElement = staticTocs[pageSpec.index];
      }
    } else if (pageSpec.type === 'reference-static') {
      if (staticReferenceCopy) {
        pageElement = staticReferenceCopy;
      }
    }

    if (pageElement) {
      book.appendChild(pageElement);
    }
  }
}

// Populate ingredients list with quantity, unit, and item
function populateIngredients(container, ingredients) {
  if (!ingredients || ingredients.length === 0) return;
  
  container.innerHTML = '';
  ingredients.forEach(ingredient => {
    const li = document.createElement('li');
    let text = '';
    if (ingredient.quantity) text += ingredient.quantity;
    if (ingredient.unit) text += ` ${ingredient.unit}`;
    if (ingredient.item) text += ` ${ingredient.item}`;
    li.textContent = text.trim() || '';
    container.appendChild(li);
  });
}

// Populate a simple list with items
function populateList(container, items) {
  if (!items || items.length === 0) return;
  
  container.innerHTML = '';
  items.forEach(item => {
    const li = document.createElement('li');
    li.textContent = item || '';
    container.appendChild(li);
  });
}

// Run when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initManifestRender);
} else {
  initManifestRender();
}
