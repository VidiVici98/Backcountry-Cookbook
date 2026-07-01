/**
 * Backcountry Cookbook App - Main Frontend
 */

const APP = {
  currentView: 'home',
  currentRecipe: null,
  recipes: [],
  allTags: [],
  
  async init() {
    this.setupEventListeners();
    await this.loadInitialData();
    console.log('✅ Backcountry Cookbook App initialized');
  },

  setupEventListeners() {
    // Navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const viewName = e.target.dataset.view;
        this.switchView(viewName);
      });
    });

    // View switchers
    document.querySelectorAll('[data-view]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const viewName = e.target.dataset.view;
        this.switchView(viewName);
      });
    });

    // Recipes view
    document.getElementById('tag-filter')?.addEventListener('change', () => this.loadRecipes());
    document.getElementById('sort-control')?.addEventListener('change', () => this.loadRecipes());

    // Search
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
      let searchTimeout;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => this.performSearch(e.target.value), 300);
      });
    }

    // Meal planner
    document.getElementById('generate-plan-btn')?.addEventListener('click', () => this.generateMealPlan());

    // Back buttons
    document.querySelectorAll('.btn-back').forEach(btn => {
      btn.addEventListener('click', () => this.switchView('recipes'));
    });
  },

  async loadInitialData() {
    try {
      // Check if API is reachable
      const healthRes = await fetch('/api/health');
      if (!healthRes.ok) throw new Error('API not responding');
      
      // Load tags for filter
      const tagsRes = await fetch('/api/recipes/tags');
      const tagsData = await tagsRes.json();
      this.allTags = tagsData.tags || [];
      this.populateTagFilter();
      
      // Load initial recipes
      await this.loadRecipes();
    } catch (error) {
      console.error('Error loading initial data:', error);
      this.showError('Could not connect to the server. Make sure the app server is running on port 3001.');
    }
  },

  populateTagFilter() {
    const tagFilter = document.getElementById('tag-filter');
    if (!tagFilter) return;
    
    this.allTags.forEach(tag => {
      const option = document.createElement('option');
      option.value = tag;
      option.textContent = tag;
      tagFilter.appendChild(option);
    });
  },

  async loadRecipes() {
    const container = document.getElementById('recipes-list');
    const tagFilter = document.getElementById('tag-filter')?.value || '';
    const sortBy = document.getElementById('sort-control')?.value || 'title';
    
    container.innerHTML = '<div class="loading">Loading recipes...</div>';
    
    try {
      const params = new URLSearchParams();
      if (tagFilter) params.append('tag', tagFilter);
      params.append('sortBy', sortBy);
      
      const res = await fetch(`/api/recipes?${params}`);
      const data = await res.json();
      
      this.recipes = data.recipes || [];
      this.renderRecipesList(data.recipes || []);
    } catch (error) {
      console.error('Error loading recipes:', error);
      container.innerHTML = `<div class="error">Error loading recipes: ${error.message}</div>`;
    }
  },

  renderRecipesList(recipes) {
    const container = document.getElementById('recipes-list');
    
    if (!recipes || recipes.length === 0) {
      container.innerHTML = '<div class="placeholder">No recipes found</div>';
      return;
    }
    
    container.innerHTML = recipes.map(recipe => `
      <div class="recipe-card" data-recipe-id="${recipe.id}">
        <div class="recipe-card-image">🍳</div>
        <div class="recipe-card-content">
          <div class="recipe-card-title">${this.escapeHtml(recipe.title)}</div>
          <div class="recipe-card-meta">
            <span>⏱️ ${recipe.cookingTime || 'N/A'}</span>
            <span>🔥 ${recipe.calories || 'N/A'} cal</span>
          </div>
          <div class="recipe-card-tags">
            ${recipe.tags?.map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('') || ''}
          </div>
        </div>
      </div>
    `).join('');
    
    // Add click handlers
    document.querySelectorAll('.recipe-card').forEach(card => {
      card.addEventListener('click', () => {
        const recipeId = card.dataset.recipeId;
        this.showRecipeDetail(recipeId);
      });
    });
  },

  async showRecipeDetail(recipeId) {
    const container = document.getElementById('recipe-detail-content');
    container.innerHTML = '<div class="loading">Loading recipe...</div>';
    
    try {
      const res = await fetch(`/api/recipes/${recipeId}`);
      if (!res.ok) throw new Error('Recipe not found');
      
      const recipe = await res.json();
      this.currentRecipe = recipe;
      this.renderRecipeDetail(recipe);
      this.switchView('recipe-detail');
    } catch (error) {
      console.error('Error loading recipe:', error);
      container.innerHTML = `<div class="error">Error loading recipe: ${error.message}</div>`;
    }
  },

  renderRecipeDetail(recipe) {
    const container = document.getElementById('recipe-detail-content');
    
    const ingredientsList = (recipe.ingredients || [])
      .map(ing => `
        <li>
          <span>${this.escapeHtml(ing.item)}</span>
          <span class="ingredient-quantity">
            ${ing.quantity} ${ing.unit || ''}
          </span>
        </li>
      `)
      .join('');

    const implementsList = (recipe.cookingImplements || [])
      .map(impl => `<li>${this.escapeHtml(impl)}</li>`)
      .join('');

    const stepsList = (recipe.steps || [])
      .map(step => `<li>${this.escapeHtml(step)}</li>`)
      .join('');

    const tagsHtml = (recipe.tags || [])
      .map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`)
      .join('');

    const noteHtml = recipe.note 
      ? `<div class="recipe-note">📝 ${this.escapeHtml(recipe.note)}</div>` 
      : '';

    container.innerHTML = `
      <div class="recipe-detail">
        <div class="recipe-detail-hero">
          <h1 class="recipe-detail-title">${this.escapeHtml(recipe.title)}</h1>
          <div class="recipe-detail-tags">${tagsHtml}</div>
        </div>

        <div class="recipe-detail-meta">
          <div class="meta-item">
            <div class="meta-label">Calories</div>
            <div class="meta-value">${recipe.calories || 'N/A'}</div>
          </div>
          <div class="meta-item">
            <div class="meta-label">Cooking Time</div>
            <div class="meta-value">${recipe.cookingTime || 'N/A'}</div>
          </div>
          <div class="meta-item">
            <div class="meta-label">Packed Weight</div>
            <div class="meta-value">${recipe.packedWeight || 'N/A'}</div>
          </div>
        </div>

        <div class="recipe-content">
          <div class="recipe-section">
            <h3>Cooking Implements</h3>
            <ul class="implements-list">
              ${implementsList || '<li>None specified</li>'}
            </ul>
            
            <h3 style="margin-top: 2rem;">Ingredients</h3>
            <ul class="ingredients-list">
              ${ingredientsList || '<li>No ingredients specified</li>'}
            </ul>
          </div>

          <div class="recipe-section">
            <h3>Instructions</h3>
            <ol class="steps-list">
              ${stepsList || '<li>No steps specified</li>'}
            </ol>
            ${noteHtml}
          </div>
        </div>
      </div>
    `;
  },

  async performSearch(query) {
    const resultsContainer = document.getElementById('search-results');
    
    if (!query.trim()) {
      resultsContainer.innerHTML = '<p class="placeholder">Start typing to search...</p>';
      return;
    }
    
    resultsContainer.innerHTML = '<div class="loading">Searching...</div>';
    
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      
      if (!data.results || data.results.length === 0) {
        resultsContainer.innerHTML = '<p class="placeholder">No results found for your search</p>';
        return;
      }
      
      resultsContainer.innerHTML = data.results.map(result => `
        <div class="search-result-item" data-type="${result.type}" data-id="${result.id}">
          <div class="search-result-type">${result.type}</div>
          <div class="search-result-title">${this.escapeHtml(result.title)}</div>
          ${result.tags ? `<div class="search-result-meta">Tags: ${result.tags.join(', ')}</div>` : ''}
          ${result.calories ? `<div class="search-result-meta">🔥 ${result.calories} cal</div>` : ''}
          ${result.cookingTime ? `<div class="search-result-meta">⏱️ ${result.cookingTime}</div>` : ''}
        </div>
      `).join('');
      
      // Add click handlers
      document.querySelectorAll('.search-result-item').forEach(item => {
        item.addEventListener('click', () => {
          if (item.dataset.type === 'recipe') {
            this.showRecipeDetail(item.dataset.id);
          }
        });
      });
    } catch (error) {
      console.error('Error searching:', error);
      resultsContainer.innerHTML = `<div class="error">Error during search: ${error.message}</div>`;
    }
  },

  async generateMealPlan() {
    const days = document.getElementById('trip-days').value;
    const peopleCount = document.getElementById('people-count').value;
    const resultsContainer = document.getElementById('meal-plan-results');
    
    resultsContainer.innerHTML = '<div class="loading">Generating meal plan...</div>';
    
    try {
      const res = await fetch('/api/meal-planner/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days, peopleCount })
      });
      
      const plan = await res.json();
      
      resultsContainer.innerHTML = `
        <div class="stat-card">
          <h3>Meal Plan Generated</h3>
          <p style="margin: 1rem 0; text-align: left;">
            <strong>Duration:</strong> ${plan.days} days<br>
            <strong>People:</strong> ${plan.peopleCount}<br>
            <strong>Created:</strong> ${new Date(plan.createdAt).toLocaleDateString()}<br>
            <strong>Status:</strong> ${plan.status}
          </p>
          <p style="text-align: left; color: #999; font-size: 0.9rem;">
            This is a proof of concept. In the full version, you'll be able to:
          </p>
          <ul style="text-align: left; padding-left: 1rem; color: #666;">
            <li>Auto-generate optimized meal plans</li>
            <li>Calculate nutritional information</li>
            <li>Estimate total pack weight</li>
            <li>Save and share meal plans</li>
            <li>Get shopping lists with quantities</li>
          </ul>
        </div>
      `;
    } catch (error) {
      console.error('Error generating meal plan:', error);
      resultsContainer.innerHTML = `<div class="error">Error: ${error.message}</div>`;
    }
  },

  async loadStats() {
    const container = document.getElementById('stats-content');
    container.innerHTML = '<div class="loading">Loading statistics...</div>';
    
    try {
      const res = await fetch('/api/content/stats');
      const stats = await res.json();
      
      let tagsHtml = '';
      for (const [tag, count] of Object.entries(stats.tags)) {
        tagsHtml += `
          <div class="stat-card">
            <div class="stat-label">${tag}</div>
            <div class="stat-value">${count}</div>
          </div>
        `;
      }
      
      container.innerHTML = `
        <div class="stat-card">
          <div class="stat-value">${stats.totalRecipes}</div>
          <div class="stat-label">Total Recipes</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${stats.avgCalories}</div>
          <div class="stat-label">Average Calories</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${stats.vegetarianCount}</div>
          <div class="stat-label">Vegetarian Recipes</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${stats.quickRecipes}</div>
          <div class="stat-label">Quick Recipes (&lt;5 min)</div>
        </div>
        ${tagsHtml}
      `;
    } catch (error) {
      console.error('Error loading stats:', error);
      container.innerHTML = `<div class="error">Error loading statistics: ${error.message}</div>`;
    }
  },

  switchView(viewName) {
    // Update active view
    document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));
    document.getElementById(`${viewName}-view`)?.classList.add('active');
    
    // Update active nav button
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`.nav-btn[data-view="${viewName}"]`)?.classList.add('active');
    
    this.currentView = viewName;
    
    // Scroll to top
    window.scrollTo(0, 0);
    
    // Load view-specific data
    if (viewName === 'recipes' && this.recipes.length === 0) {
      this.loadRecipes();
    } else if (viewName === 'stats') {
      this.loadStats();
    }
  },

  showError(message) {
    const main = document.querySelector('.app-main');
    if (main) {
      main.innerHTML = `<div class="error" style="margin: 2rem;">${message}</div>`;
    }
  },

  escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
};

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => APP.init());
} else {
  APP.init();
}
