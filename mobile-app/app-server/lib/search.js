const fs = require('fs');
const path = require('path');

let contentIndex = {
  recipes: [],
  content: [],
  searchIndex: {} // Maps searchable terms to content IDs
};

/**
 * Initialize the content index by scanning all JSON files
 */
function initializeContentIndex() {
  try {
    // Load all recipes
    const recipesDir = path.join(__dirname, '../../data/recipes');
    const recipeFiles = fs.readdirSync(recipesDir).filter(f => f.endsWith('.json') && f !== '0-recipe-template.json');
    
    recipeFiles.forEach(file => {
      const filePath = path.join(recipesDir, file);
      try {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        if (data.type === 'recipe') {
          contentIndex.recipes.push({
            id: file.replace('.json', ''),
            file: `data/recipes/${file}`,
            title: data.hero?.title || '',
            tags: data.hero?.tags || [],
            calories: data.meta?.calories || 0,
            cookingTime: data.meta?.cookingTime || '',
            packedWeight: data.meta?.packedWeight || '',
            ingredients: data.content?.left?.ingredients || [],
            steps: data.content?.right?.steps || [],
            note: data.content?.right?.note || '',
            fullData: data
          });
          
          // Index for search
          const searchTerms = [
            data.hero?.title || '',
            ...(data.hero?.tags || []),
            ...(data.content?.left?.ingredients?.map(i => i.item) || [])
          ];
          searchTerms.forEach(term => {
            const normalized = term.toLowerCase();
            if (!contentIndex.searchIndex[normalized]) {
              contentIndex.searchIndex[normalized] = [];
            }
            contentIndex.searchIndex[normalized].push({
              type: 'recipe',
              id: file.replace('.json', ''),
              term: term
            });
          });
        }
      } catch (e) {
        console.error(`Error loading recipe ${file}:`, e.message);
      }
    });

    // Load content pages
    const contentDir = path.join(__dirname, '../../data/content');
    const loadContentRecursive = (dir, prefix = '') => {
      const items = fs.readdirSync(dir);
      items.forEach(item => {
        const fullPath = path.join(dir, item);
        const stat = fs.statSync(fullPath);
        
        if (stat.isDirectory()) {
          loadContentRecursive(fullPath, prefix ? `${prefix}/${item}` : item);
        } else if (item.endsWith('.json')) {
          try {
            const data = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
            const relativePath = prefix ? `${prefix}/${item}` : item;
            
            contentIndex.content.push({
              id: relativePath.replace('.json', ''),
              file: `data/content/${relativePath}`,
              title: data.title || item.replace('.json', '').replace(/-/g, ' '),
              type: data.type || 'content',
              fullData: data
            });

            // Index content title
            const searchTerms = [data.title || item.replace('.json', '')];
            searchTerms.forEach(term => {
              const normalized = term.toLowerCase();
              if (!contentIndex.searchIndex[normalized]) {
                contentIndex.searchIndex[normalized] = [];
              }
              contentIndex.searchIndex[normalized].push({
                type: 'content',
                id: relativePath.replace('.json', ''),
                term: term
              });
            });
          } catch (e) {
            console.error(`Error loading content ${relativePath}:`, e.message);
          }
        }
      });
    };
    
    loadContentRecursive(contentDir);

    console.log(`✅ Indexed ${contentIndex.recipes.length} recipes`);
    console.log(`✅ Indexed ${contentIndex.content.length} content pages`);
  } catch (e) {
    console.error('Error initializing content index:', e);
  }
}

/**
 * Search across recipes and content
 */
function searchContent(query, options = {}) {
  if (!query || query.trim().length === 0) {
    return { results: [], query };
  }

  const normalized = query.toLowerCase();
  const limit = options.limit || 20;
  const results = [];
  const seen = new Set();

  // Direct index lookups
  const directMatches = contentIndex.searchIndex[normalized] || [];
  directMatches.forEach(match => {
    const key = `${match.type}-${match.id}`;
    if (!seen.has(key)) {
      if (match.type === 'recipe') {
        const recipe = contentIndex.recipes.find(r => r.id === match.id);
        if (recipe) {
          results.push({
            type: 'recipe',
            id: recipe.id,
            title: recipe.title,
            tags: recipe.tags,
            calories: recipe.calories,
            cookingTime: recipe.cookingTime,
            matchType: 'exact'
          });
          seen.add(key);
        }
      } else {
        const content = contentIndex.content.find(c => c.id === match.id);
        if (content) {
          results.push({
            type: 'content',
            id: content.id,
            title: content.title,
            matchType: 'exact'
          });
          seen.add(key);
        }
      }
    }
  });

  // Substring matches
  contentIndex.recipes.forEach(recipe => {
    const key = `recipe-${recipe.id}`;
    if (!seen.has(key)) {
      if (recipe.title.toLowerCase().includes(normalized) ||
          recipe.ingredients.some(ing => ing.item.toLowerCase().includes(normalized)) ||
          recipe.tags.some(tag => tag.toLowerCase().includes(normalized))) {
        results.push({
          type: 'recipe',
          id: recipe.id,
          title: recipe.title,
          tags: recipe.tags,
          calories: recipe.calories,
          cookingTime: recipe.cookingTime,
          matchType: 'partial'
        });
        seen.add(key);
      }
    }
  });

  contentIndex.content.forEach(content => {
    const key = `content-${content.id}`;
    if (!seen.has(key)) {
      if (content.title.toLowerCase().includes(normalized)) {
        results.push({
          type: 'content',
          id: content.id,
          title: content.title,
          matchType: 'partial'
        });
        seen.add(key);
      }
    }
  });

  // Sort by match type (exact first) and then by title
  results.sort((a, b) => {
    if (a.matchType !== b.matchType) {
      return a.matchType === 'exact' ? -1 : 1;
    }
    return a.title.localeCompare(b.title);
  });

  return {
    query,
    count: results.length,
    results: results.slice(0, limit)
  };
}

/**
 * Get a recipe by ID
 */
function getRecipe(id) {
  return contentIndex.recipes.find(r => r.id === id);
}

/**
 * Get content page by ID
 */
function getContent(id) {
  return contentIndex.content.find(c => c.id === id);
}

/**
 * Get all recipes with optional filtering
 */
function getRecipes(options = {}) {
  let recipes = contentIndex.recipes;

  if (options.tag) {
    recipes = recipes.filter(r => r.tags.includes(options.tag));
  }

  if (options.sortBy === 'title') {
    recipes.sort((a, b) => a.title.localeCompare(b.title));
  } else if (options.sortBy === 'calories') {
    recipes.sort((a, b) => a.calories - b.calories);
  }

  return recipes;
}

/**
 * Get all unique tags
 */
function getAllTags() {
  const tags = new Set();
  contentIndex.recipes.forEach(recipe => {
    recipe.tags.forEach(tag => tags.add(tag));
  });
  return Array.from(tags).sort();
}

module.exports = {
  initializeContentIndex,
  searchContent,
  getRecipe,
  getContent,
  getRecipes,
  getAllTags
};
