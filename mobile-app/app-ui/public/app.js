/**
 * Backcountry Cookbook Mobile App
 * Hybrid interface: Book reader view + traditional tabbed browsing
 */

const App = {
  state: {
    manifest: [],
    recipes: [],
    currentPage: 0,
    isMenuOpen: false,
  },

  async init() {
    try {
      // Load manifest
      const res = await fetch('/api/manifest');
      if (!res.ok) throw new Error('Failed to load manifest');
      
      this.state.manifest = await res.json();
      if (!Array.isArray(this.state.manifest)) throw new Error('Invalid manifest');
      
      this.state.recipes = this.state.manifest.filter(e => e.type === 'recipe');
      
      this.setupListeners();
      this.buildTOC();
      this.showView('read');
      
    } catch (e) {
      console.error('App init failed:', e);
      this.showError('Failed to load cookbook: ' + e.message);
    }
  },

  setupListeners() {
    // TOC sidebar toggle
    document.getElementById('toggle-toc')?.addEventListener('click', () => this.toggleTOC());
    document.getElementById('close-toc')?.addEventListener('click', () => this.closeTOC());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeTOC();
    });
    
    // Bottom nav tabs
    document.querySelectorAll('.nav-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        this.showView(view);
      });
    });
  },

  buildTOC() {
    const nav = document.getElementById('toc-nav');
    if (!nav) return;
    
    nav.innerHTML = '';
    this.state.manifest.forEach((entry, index) => {
      const item = document.createElement('a');
      item.className = 'toc-item';
      item.dataset.index = index;
      item.href = '#';
      item.textContent = entry.title || `Page ${index}`;
      
      if (entry.type === 'section') {
        item.classList.add('toc-section');
      }
      
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.loadPage(index);
        this.closeTOC();
      });
      
      nav.appendChild(item);
    });
  },

  toggleTOC() {
    if (this.state.isMenuOpen) {
      this.closeTOC();
    } else {
      this.openTOC();
    }
  },

  openTOC() {
    document.getElementById('toc-sidebar')?.classList.add('open');
    this.state.isMenuOpen = true;
  },

  closeTOC() {
    document.getElementById('toc-sidebar')?.classList.remove('open');
    this.state.isMenuOpen = false;
  },

  showView(view) {
    // Update nav tabs
    document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
    document.querySelector(`[data-view="${view}"]`)?.classList.add('active');
    
    const content = document.getElementById('main-content');
    
    switch(view) {
      case 'read':
        this.renderRead(content);
        break;
      case 'browse':
        this.renderBrowse(content);
        break;
      case 'recipes':
        this.renderRecipes(content);
        break;
      case 'search':
        this.renderSearch(content);
        break;
      case 'planner':
        this.renderPlanner(content);
        break;
    }
  },

  // ============================================================
  // READ VIEW (Main book reader)
  // ============================================================
  renderRead(container) {
    container.innerHTML = `
      <div id="pages-container" class="pages-container"></div>
    `;
    
    // Close TOC when clicking pages
    document.getElementById('pages-container').addEventListener('click', () => {
      this.closeTOC();
    });
    
    this.loadPage(0);
  },

  async loadPage(index) {
    if (index < 0 || index >= this.state.manifest.length) return;
    
    this.state.currentPage = index;
    const entry = this.state.manifest[index];
    
    // Update header
    const header = document.getElementById('current-page-title');
    if (header) header.textContent = entry.title || 'Page';
    
    // Highlight TOC
    document.querySelectorAll('.toc-item').forEach((item, i) => {
      item.classList.toggle('active', i === index);
    });
    
    const container = document.getElementById('pages-container');
    if (!container) return;
    
    try {
      if (entry.type === 'recipe') {
        await this.loadRecipe(container, entry);
      } else if (entry.type === 'content') {
        await this.loadContent(container, entry);
      } else if (entry.type === 'chapter-cover' || entry.type === 'cover' || entry.type === 'chapter-divider') {
        await this.loadCover(container, entry);
      } else if (entry.type === 'toc') {
        this.loadTableOfContents(container, entry);
      } else {
        container.innerHTML = '<div class="placeholder">No content for this page</div>';
      }
    } catch (e) {
      console.error('Load failed:', e);
      container.innerHTML = `<div class="error-message">Failed to load: ${this.escapeHtml(entry.title)}</div>`;
    }
  },

  async loadCover(container, entry) {
    const filePath = entry.file || entry.path;
    if (!filePath) {
      // Chapter dividers without files just show title
      container.innerHTML = '';
      const page = document.createElement('section');
      page.className = 'page cover-page';
      const h1 = document.createElement('h1');
      h1.className = 'cover-title';
      h1.textContent = entry.title || '';
      page.appendChild(h1);
      container.appendChild(page);
      return;
    }
    
    const res = await fetch(`/api/content/${encodeURIComponent(filePath)}`);
    if (!res.ok) throw new Error('Cover not found');
    
    const data = await res.json();
    container.innerHTML = '';
    
    const page = document.createElement('section');
    page.className = 'page cover-page';
    
    // Add title if available
    if (entry.title) {
      const h1 = document.createElement('h1');
      h1.className = 'cover-title';
      h1.textContent = entry.title;
      page.appendChild(h1);
    }
    
    // Add image if available
    if (data.image?.src) {
      const img = document.createElement('img');
      img.src = data.image.src;
      img.alt = data.image.alt || entry.title || '';
      img.className = 'cover-image';
      page.appendChild(img);
    }
    
    container.appendChild(page);
  },

  loadTableOfContents(container, entry) {
    container.innerHTML = '';
    
    const page = document.createElement('section');
    page.className = 'page toc-page';
    
    const h1 = document.createElement('h1');
    h1.className = 'page-title';
    h1.textContent = 'Table of Contents';
    page.appendChild(h1);
    
    const sections = {};
    this.state.manifest.forEach((e, idx) => {
      if (e.type === 'recipe' || e.type === 'content') {
        const sec = e.section || 'Content';
        if (!sections[sec]) sections[sec] = [];
        sections[sec].push({ entry: e, index: idx });
      }
    });
    
    Object.entries(sections).forEach(([name, items]) => {
      const section = document.createElement('div');
      section.className = 'toc-section-block';
      
      const h2 = document.createElement('h2');
      h2.textContent = name;
      section.appendChild(h2);
      
      const ul = document.createElement('ul');
      items.forEach(({ entry: e, index: idx }) => {
        const li = document.createElement('li');
        li.textContent = e.title || `Page ${idx}`;
        ul.appendChild(li);
      });
      section.appendChild(ul);
      page.appendChild(section);
    });
    
    container.appendChild(page);
  },

  async loadRecipe(container, entry) {
    const filePath = entry.file || entry.path;
    if (!filePath) throw new Error('No recipe file');
    
    const res = await fetch(`/api/recipe/${encodeURIComponent(filePath)}`);
    if (!res.ok) throw new Error('Recipe not found');
    
    const recipe = await res.json();
    container.innerHTML = '';
    
    const page = document.createElement('section');
    page.className = 'page recipe-page';
    
    // Hero section
    if (recipe.hero) {
      const hero = document.createElement('div');
      hero.className = 'hero';
      
      if (recipe.hero.image?.src) {
        const img = document.createElement('img');
        img.src = recipe.hero.image.src;
        img.alt = recipe.hero.image.alt || recipe.hero.title || '';
        hero.appendChild(img);
      }
      
      if (recipe.hero.title) {
        const title = document.createElement('h1');
        title.className = 'title';
        title.textContent = recipe.hero.title;
        hero.appendChild(title);
      }
      
      page.appendChild(hero);
    }
    
    // Content
    if (recipe.content) {
      const contentDiv = document.createElement('div');
      contentDiv.className = 'content';
      
      if (recipe.content.left) {
        const left = document.createElement('div');
        left.className = 'left';
        
        if (recipe.content.left.cookingImplements?.length) {
          const p = document.createElement('p');
          p.textContent = recipe.content.left.cookingImplements.join(', ');
          left.appendChild(p);
        }
        
        if (recipe.content.left.ingredients?.length) {
          const ul = document.createElement('ul');
          recipe.content.left.ingredients.forEach(ing => {
            const li = document.createElement('li');
            li.textContent = `${ing.quantity || ''} ${ing.unit || ''} ${ing.item || ''}`.trim();
            ul.appendChild(li);
          });
          left.appendChild(ul);
        }
        
        contentDiv.appendChild(left);
      }
      
      if (recipe.content.right) {
        const right = document.createElement('div');
        right.className = 'right';
        
        if (recipe.content.right.steps?.length) {
          const ol = document.createElement('ol');
          recipe.content.right.steps.forEach(step => {
            const li = document.createElement('li');
            if (typeof step === 'string') {
              li.textContent = step;
            } else if (step.description) {
              li.textContent = step.description;
            }
            ol.appendChild(li);
          });
          right.appendChild(ol);
        }
        
        if (recipe.content.right.note) {
          const note = document.createElement('div');
          note.className = 'note';
          note.textContent = recipe.content.right.note;
          right.appendChild(note);
        }
        
        contentDiv.appendChild(right);
      }
      
      page.appendChild(contentDiv);
    }
    
    // Quote
    if (recipe.quote) {
      const quote = document.createElement('div');
      quote.className = 'quote';
      quote.textContent = recipe.quote;
      page.appendChild(quote);
    }
    
    container.appendChild(page);
  },

  async loadContent(container, entry) {
    const filePath = entry.file || entry.path;
    if (!filePath) throw new Error('No content file');
    
    const res = await fetch(`/api/content/${encodeURIComponent(filePath)}`);
    if (!res.ok) throw new Error('Content not found');
    
    const data = await res.json();
    container.innerHTML = '';
    
    const page = document.createElement('section');
    page.className = 'page';
    
    if (data.title) {
      const h1 = document.createElement('h1');
      h1.className = 'page-title';
      h1.textContent = data.title;
      page.appendChild(h1);
    }
    
    if (Array.isArray(data.blocks)) {
      const wrapper = document.createElement('div');
      wrapper.className = 'page-content-wrapper';
      
      data.blocks.forEach(block => {
        const el = this.renderBlock(block);
        if (el) wrapper.appendChild(el);
      });
      
      page.appendChild(wrapper);
    }
    
    container.appendChild(page);
  },

  renderBlock(block) {
    if (!block || !block.type) return null;
    
    switch (block.type) {
      case 'intro':
      case 'paragraph':
        const p = document.createElement('p');
        p.className = 'block block-paragraph';
        p.textContent = block.text || block.content || '';
        return p;
      
      case 'section':
        const section = document.createElement('section');
        section.className = 'block block-section';
        
        if (block.heading) {
          const h2 = document.createElement('h2');
          h2.className = 'section-heading';
          h2.textContent = block.heading;
          section.appendChild(h2);
        }
        
        if (block.content) {
          const pc = document.createElement('p');
          pc.textContent = block.content;
          section.appendChild(pc);
        }
        
        if (Array.isArray(block.blocks)) {
          block.blocks.forEach(b => {
            const el = this.renderBlock(b);
            if (el) section.appendChild(el);
          });
        }
        
        return section;
      
      case 'callout':
        const callout = document.createElement('div');
        callout.className = `block block-callout callout-${block.variant || 'note'}`;
        
        if (block.title) {
          const strong = document.createElement('strong');
          strong.textContent = block.title;
          callout.appendChild(strong);
        }
        
        if (block.content) {
          const pc = document.createElement('p');
          pc.textContent = block.content;
          callout.appendChild(pc);
        }
        
        return callout;
      
      case 'list':
        const ul = document.createElement('ul');
        ul.className = 'block block-list';
        
        if (Array.isArray(block.items)) {
          block.items.forEach(item => {
            const li = document.createElement('li');
            li.textContent = typeof item === 'string' ? item : (item.text || '');
            ul.appendChild(li);
          });
        }
        
        return ul;
      
      case 'checklist':
        const cl = document.createElement('ul');
        cl.className = 'block block-list';
        
        if (Array.isArray(block.items)) {
          block.items.forEach(item => {
            const li = document.createElement('li');
            li.innerHTML = `<input type="checkbox" disabled> ${typeof item === 'string' ? item : (item.text || '')}`;
            cl.appendChild(li);
          });
        }
        
        return cl;
      
      case 'quote':
        const quote = document.createElement('blockquote');
        quote.className = 'block block-quote';
        
        if (block.text) {
          const pq = document.createElement('p');
          pq.textContent = block.text;
          quote.appendChild(pq);
        }
        
        if (block.attribution) {
          const footer = document.createElement('footer');
          footer.textContent = `— ${block.attribution}`;
          quote.appendChild(footer);
        }
        
        return quote;
      
      case 'table':
        const table = document.createElement('table');
        table.className = 'block block-table';
        
        if (Array.isArray(block.rows)) {
          block.rows.forEach((row, idx) => {
            const tr = document.createElement('tr');
            const cells = Array.isArray(row) ? row : (row.cells || []);
            cells.forEach(cell => {
              const td = document.createElement(idx === 0 && block.header ? 'th' : 'td');
              td.textContent = typeof cell === 'string' ? cell : (cell.text || '');
              tr.appendChild(td);
            });
            table.appendChild(tr);
          });
        }
        
        return table;
      
      case 'image':
        const img = document.createElement('img');
        img.className = 'block block-image';
        img.src = block.src || block.image?.src || '';
        img.alt = block.alt || block.image?.alt || '';
        return img;
      
      case 'grid':
        const grid = document.createElement('div');
        grid.className = 'block block-grid';
        grid.style.display = 'grid';
        grid.style.gridTemplateColumns = `repeat(${block.columns || 2}, 1fr)`;
        grid.style.gap = '1rem';
        
        if (Array.isArray(block.items)) {
          block.items.forEach(item => {
            const cell = document.createElement('div');
            cell.className = 'grid-cell';
            
            if (item.type === 'subsection') {
              // Handle subsection in grid
              if (item.title) {
                const h3 = document.createElement('h3');
                h3.className = 'subsection-heading';
                h3.textContent = item.title;
                cell.appendChild(h3);
              }
              if (Array.isArray(item.content)) {
                item.content.forEach(block => {
                  const el = this.renderBlock(block);
                  if (el) cell.appendChild(el);
                });
              }
            } else if (item.type === 'image') {
              // Handle image in grid
              const imgEl = document.createElement('img');
              imgEl.src = item.src || '';
              imgEl.alt = item.alt || '';
              imgEl.style.width = '100%';
              imgEl.style.height = 'auto';
              cell.appendChild(imgEl);
            } else if (typeof item === 'string') {
              cell.textContent = item;
            } else {
              // Try to render as block
              const el = this.renderBlock(item);
              if (el) cell.appendChild(el);
            }
            
            grid.appendChild(cell);
          });
        }
        
        return grid;
      
      case 'subsection':
        const subsec = document.createElement('div');
        subsec.className = 'block block-subsection';
        
        if (block.title) {
          const h3 = document.createElement('h3');
          h3.className = 'subsection-heading';
          h3.textContent = block.title;
          subsec.appendChild(h3);
        }
        
        if (Array.isArray(block.content)) {
          block.content.forEach(b => {
            const el = this.renderBlock(b);
            if (el) subsec.appendChild(el);
          });
        }
        
        return subsec;
      
      case 'spacer':
        const spacer = document.createElement('div');
        spacer.className = 'block block-spacer';
        spacer.style.height = `${block.height || 1}rem`;
        return spacer;
      
      default:
        return null;
    }
  },

  // ============================================================
  // OTHER VIEWS (kept from before)
  // ============================================================
  renderBrowse(container) {
    container.innerHTML = `<div class="view-header"><h1>📖 Browse</h1></div><div id="toc" class="toc"></div>`;
    
    const sections = {};
    this.state.manifest.forEach(entry => {
      if (entry.type === 'content') {
        const sec = entry.section || 'Content';
        if (!sections[sec]) sections[sec] = [];
        sections[sec].push(entry);
      }
    });
    
    const toc = document.getElementById('toc');
    Object.entries(sections).forEach(([name, entries]) => {
      const div = document.createElement('div');
      div.className = 'toc-section';
      
      const h2 = document.createElement('h2');
      h2.textContent = name;
      div.appendChild(h2);
      
      entries.forEach(entry => {
        const btn = document.createElement('button');
        btn.className = 'toc-item';
        btn.textContent = entry.title;
        btn.onclick = () => {
          const idx = this.state.manifest.indexOf(entry);
          if (idx >= 0) {
            this.showView('read');
            this.loadPage(idx);
          }
        };
        div.appendChild(btn);
      });
      
      toc.appendChild(div);
    });
  },

  renderRecipes(container) {
    container.innerHTML = `
      <div class="view-header">
        <h1>🍳 Recipes</h1>
        <input type="text" id="recipe-filter" class="filter-input" placeholder="Filter...">
      </div>
      <div id="recipes-list" class="recipes-list"></div>
    `;
    
    const input = document.getElementById('recipe-filter');
    const list = document.getElementById('recipes-list');
    
    const render = () => {
      const q = input.value.toLowerCase();
      const filtered = this.state.recipes.filter(r => 
        r.title.toLowerCase().includes(q) ||
        (r.category || '').toLowerCase().includes(q) ||
        (r.tags || []).some(t => t.toLowerCase().includes(q))
      );
      
      list.innerHTML = '';
      filtered.forEach(recipe => {
        const btn = document.createElement('button');
        btn.className = 'recipe-item';
        btn.innerHTML = `
          <div class="recipe-title">${recipe.title}</div>
          <div class="recipe-category">${recipe.category || ''}</div>
          ${recipe.tags ? `<div class="recipe-tags">${recipe.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>` : ''}
        `;
        btn.onclick = () => {
          const idx = this.state.manifest.indexOf(recipe);
          if (idx >= 0) {
            this.showView('read');
            this.loadPage(idx);
          }
        };
        list.appendChild(btn);
      });
    };
    
    input.addEventListener('input', render);
    render();
  },

  renderSearch(container) {
    container.innerHTML = `
      <div class="view-header">
        <h1>🔍 Search</h1>
        <input type="text" id="search-input" class="filter-input" placeholder="Search...">
      </div>
      <div id="search-results" class="search-results"></div>
    `;
    
    const input = document.getElementById('search-input');
    const results = document.getElementById('search-results');
    
    let timeout;
    input.addEventListener('input', (e) => {
      clearTimeout(timeout);
      const q = e.target.value;
      if (q.length < 2) {
        results.innerHTML = '';
        return;
      }
      
      timeout = setTimeout(async () => {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const items = await res.json();
        
        results.innerHTML = '';
        if (items.length === 0) {
          results.innerHTML = '<p class="placeholder">No results</p>';
          return;
        }
        
        items.forEach(item => {
          const btn = document.createElement('button');
          btn.className = 'search-result';
          btn.innerHTML = `
            <div class="result-title">${item.title}</div>
            <div class="result-meta">${item.type === 'recipe' ? item.category : item.section}</div>
          `;
          btn.onclick = () => {
            const idx = this.state.manifest.findIndex(m => m.file === item.file);
            if (idx >= 0) {
              this.showView('read');
              this.loadPage(idx);
            }
          };
          results.appendChild(btn);
        });
      }, 300);
    });
  },

  renderPlanner(container) {
    container.innerHTML = `
      <div class="view-header">
        <h1>📋 Meal Planner</h1>
      </div>
      <div class="planner-form">
        <label>Days: <input type="number" id="days" value="3" min="1" max="30"></label>
        <label>People: <input type="number" id="people" value="2" min="1" max="20"></label>
        <button id="generate-btn" class="btn">Generate</button>
      </div>
      <div id="planner-result"></div>
    `;
    
    document.getElementById('generate-btn').onclick = () => {
      const days = parseInt(document.getElementById('days').value);
      const people = parseInt(document.getElementById('people').value);
      
      let html = `<div class="meal-plan"><h3>Meal Plan (${days} days, ${people} people)</h3>`;
      for (let i = 1; i <= days; i++) {
        html += `
          <div class="day-plan">
            <strong>Day ${i}</strong>
            <p>Breakfast • Lunch • Dinner</p>
          </div>
        `;
      }
      html += '</div>';
      document.getElementById('planner-result').innerHTML = html;
    };
  },

  showError(message) {
    document.getElementById('main-content').innerHTML = `<div class="error-message">${this.escapeHtml(message)}</div>`;
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
};

// Initialize
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => App.init());
} else {
  App.init();
}
