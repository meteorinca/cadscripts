import { renderPreview } from './preview-engine.js';
import { highlightFeatureScript, patchScriptDefaults } from './highlighter.js';

const state = {
  scripts: [],
  sources: new Map(), // id -> raw FeatureScript string
  activeCategory: 'All',
  searchQuery: '',
  activeScriptId: null,
  activeParams: {},
  wrapLines: false
};

// DOM references
const els = {
  scriptGrid: document.getElementById('scriptGrid'),
  categoryPills: document.getElementById('categoryPills'),
  searchInput: document.getElementById('searchInput'),
  resultsMeta: document.getElementById('resultsMeta'),
  emptyState: document.getElementById('emptyState'),
  clearFiltersBtn: document.getElementById('clearFiltersBtn'),
  errorBanner: document.getElementById('errorBanner'),
  statScripts: document.getElementById('statScripts'),
  statParams: document.getElementById('statParams'),
  themeToggle: document.getElementById('themeToggle'),
  brandHome: document.getElementById('brandHome'),

  // Inspector
  inspectorBackdrop: document.getElementById('inspectorBackdrop'),
  inspectorCategory: document.getElementById('inspectorCategory'),
  inspectorTitle: document.getElementById('inspectorTitle'),
  inspectorFeatureName: document.getElementById('inspectorFeatureName'),
  inspectorPreview: document.getElementById('inspectorPreview'),
  previewViewLabel: document.getElementById('previewViewLabel'),
  previewDims: document.getElementById('previewDims'),
  regenErrorBox: document.getElementById('regenErrorBox'),
  inspectorTip: document.getElementById('inspectorTip'),
  paramsList: document.getElementById('paramsList'),
  resetParamsBtn: document.getElementById('resetParamsBtn'),
  applyCustomDefaults: document.getElementById('applyCustomDefaults'),
  codeFilePath: document.getElementById('codeFilePath'),
  codeStats: document.getElementById('codeStats'),
  patchedBadge: document.getElementById('patchedBadge'),
  codeContent: document.getElementById('codeContent'),
  codePre: document.querySelector('.code-pre'),
  wrapToggleBtn: document.getElementById('wrapToggleBtn'),
  rawLinkBtn: document.getElementById('rawLinkBtn'),
  downloadBtn: document.getElementById('downloadBtn'),
  copyCodeBtn: document.getElementById('copyCodeBtn'),
  prevScriptBtn: document.getElementById('prevScriptBtn'),
  nextScriptBtn: document.getElementById('nextScriptBtn'),
  closeInspectorBtn: document.getElementById('closeInspectorBtn'),

  // Guide
  guideBtn: document.getElementById('guideBtn'),
  guideBackdrop: document.getElementById('guideBackdrop'),
  closeGuideBtn: document.getElementById('closeGuideBtn'),
  guideDoneBtn: document.getElementById('guideDoneBtn'),

  toastContainer: document.getElementById('toastContainer')
};

/* ---------- Theme ---------- */
function initTheme() {
  const saved = localStorage.getItem('cadscripts-theme');
  const preferred = saved || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.setAttribute('data-theme', preferred);
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('cadscripts-theme', next);
}

/* ---------- Toast ---------- */
function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span class="toast-dot"></span><span>${message}</span>`;
  els.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 200ms ease';
    setTimeout(() => toast.remove(), 220);
  }, 2300);
}

/* ---------- Clipboard ---------- */
async function copyText(text, label = 'Script') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied ${label} to clipboard`);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(`Copied ${label} to clipboard`);
    return true;
  }
}

/* ---------- Data Loading ---------- */
function getDefaultParams(script) {
  const obj = {};
  for (const p of script.params) {
    obj[p.key] = p.default;
  }
  return obj;
}

async function fetchScriptSource(script) {
  if (state.sources.has(script.id)) {
    return state.sources.get(script.id);
  }
  const res = await fetch(script.file);
  if (!res.ok) throw new Error(`Failed to fetch ${script.file} (${res.status})`);
  const text = await res.text();
  state.sources.set(script.id, text);
  return text;
}

async function loadManifest() {
  try {
    const res = await fetch('scripts/manifest.json');
    if (!res.ok) throw new Error(`Could not load scripts/manifest.json (${res.status})`);
    const data = await res.json();
    state.scripts = data.scripts || [];

    // Update hero stats
    els.statScripts.textContent = String(state.scripts.length);
    const totalParams = state.scripts.reduce((acc, s) => acc + s.params.length, 0);
    els.statParams.textContent = String(totalParams);

    buildCategoryPills();
    renderGallery();

    // Prefetch all script sources in background for instant search & one-click copy
    await Promise.allSettled(state.scripts.map((s) => fetchScriptSource(s)));

    // Open deep-linked script if hash is present
    handleHashRoute();
  } catch (err) {
    els.errorBanner.classList.remove('hidden');
    const isFileProto = location.protocol === 'file:';
    els.errorBanner.innerHTML = isFileProto
      ? `<strong>Local file mode detected:</strong> Browsers block <code>fetch()</code> on <code>file://</code> URLs. Start a quick local server (e.g. <code>python -m http.server 8000</code> or <code>npx serve</code>) or open via GitHub Pages to load <code>scripts/manifest.json</code>.`
      : `<strong>Failed to load script library:</strong> ${err.message}`;
    els.resultsMeta.textContent = '0 scripts loaded';
  }
}

/* ---------- Filtering & Gallery ---------- */
function buildCategoryPills() {
  const categories = ['All', ...new Set(state.scripts.map((s) => s.category))];
  els.categoryPills.innerHTML = categories
    .map((cat) => {
      const count = cat === 'All'
        ? state.scripts.length
        : state.scripts.filter((s) => s.category === cat).length;
      const active = cat === state.activeCategory ? 'active' : '';
      return `<button type="button" class="pill ${active}" data-category="${cat}" role="tab" aria-selected="${cat === state.activeCategory}">${cat} (${count})</button>`;
    })
    .join('');

  els.categoryPills.querySelectorAll('.pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.category;
      buildCategoryPills();
      renderGallery();
    });
  });
}

function getFilteredScripts() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.scripts.filter((s) => {
    if (state.activeCategory !== 'All' && s.category !== state.activeCategory) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      s.title,
      s.featureName,
      s.filename,
      s.category,
      s.summary,
      s.tip,
      ...s.tags,
      ...s.operations,
      ...s.params.map((p) => p.label)
    ].join(' ').toLowerCase();
    return haystack.includes(q);
  });
}

function renderGallery() {
  const list = getFilteredScripts();
  els.resultsMeta.textContent = `Showing ${list.length} of ${state.scripts.length} scripts`;

  if (list.length === 0) {
    els.scriptGrid.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    return;
  }

  els.emptyState.classList.add('hidden');
  els.scriptGrid.innerHTML = list
    .map((script) => {
      const preview = renderPreview(script.id, getDefaultParams(script), false);
      const opsHtml = script.operations
        .slice(0, 4)
        .map((op) => `<span class="op-chip">${op}</span>`)
        .join('');

      return `
        <article class="script-card" data-id="${script.id}" tabindex="0" role="button" aria-label="Inspect ${script.title}">
          <div class="card-viewport">
            <div class="card-viewport-badges">
              <span class="cat-badge">${script.category}</span>
              <span class="dim-badge">${preview.dimensions}</span>
            </div>
            ${preview.svg}
          </div>
          <div class="card-body">
            <div class="card-title-row">
              <h3 class="card-title">${script.title}</h3>
              <span class="card-filename">${script.filename}</span>
            </div>
            <p class="card-desc">${script.summary}</p>
            <div class="card-ops">${opsHtml}</div>
          </div>
          <div class="card-footer">
            <span class="card-param-count">${script.params.length} params</span>
            <div class="card-actions">
              <button type="button" class="btn btn-xs btn-ghost quick-copy-btn" data-id="${script.id}" title="Copy FeatureScript to clipboard">
                Copy
              </button>
              <button type="button" class="btn btn-xs btn-primary inspect-btn" data-id="${script.id}">
                Inspect
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  // Bind card clicks
  els.scriptGrid.querySelectorAll('.script-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.quick-copy-btn')) return;
      openInspector(card.dataset.id);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openInspector(card.dataset.id);
      }
    });
  });

  // Bind quick copy buttons
  els.scriptGrid.querySelectorAll('.quick-copy-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const script = state.scripts.find((s) => s.id === btn.dataset.id);
      if (!script) return;
      try {
        const src = await fetchScriptSource(script);
        await copyText(src, script.filename);
        const orig = btn.textContent;
        btn.textContent = 'Copied ✓';
        setTimeout(() => (btn.textContent = orig), 1500);
      } catch (err) {
        showToast(`Error: ${err.message}`);
      }
    });
  });
}

/* ---------- Inspector Modal ---------- */
function getActiveScript() {
  return state.scripts.find((s) => s.id === state.activeScriptId) || null;
}

function isModified(script) {
  return script.params.some((p) => state.activeParams[p.key] !== p.default);
}

function getEffectiveCode(script) {
  const raw = state.sources.get(script.id) || '';
  if (els.applyCustomDefaults.checked && isModified(script)) {
    return patchScriptDefaults(raw, script, state.activeParams);
  }
  return raw;
}

function updateInspectorPreviewAndCode() {
  const script = getActiveScript();
  if (!script) return;

  const preview = renderPreview(script.id, state.activeParams, true);
  els.inspectorPreview.innerHTML = preview.svg;
  els.previewViewLabel.textContent = preview.viewLabel;
  els.previewDims.textContent = preview.dimensions;

  if (preview.error) {
    els.regenErrorBox.textContent = `regenError: ${preview.error}`;
    els.regenErrorBox.classList.remove('hidden');
  } else {
    els.regenErrorBox.classList.add('hidden');
  }

  const code = getEffectiveCode(script);
  const patched = els.applyCustomDefaults.checked && isModified(script);
  els.patchedBadge.classList.toggle('hidden', !patched);

  if (code) {
    const lines = code.split(/\r?\n/).length;
    const kb = (new Blob([code]).size / 1024).toFixed(1);
    els.codeStats.textContent = `${lines} lines · ${kb} KB`;
    els.codeContent.innerHTML = highlightFeatureScript(code);
  }
}

function renderParamControls(script) {
  els.paramsList.innerHTML = script.params
    .map((p) => {
      const val = state.activeParams[p.key];
      if (p.type === 'string') {
        return `
          <div class="param-row">
            <div class="param-label-row">
              <label class="param-label" for="param_${p.key}">${p.label}</label>
            </div>
            <input type="text" id="param_${p.key}" class="param-text" data-key="${p.key}" value="${String(val).replace(/"/g, '&quot;')}" maxlength="24" />
          </div>
        `;
      }
      if (p.type === 'boolean') {
        return `
          <label class="param-bool-row">
            <span>${p.label}</span>
            <input type="checkbox" id="param_${p.key}" data-key="${p.key}" ${val ? 'checked' : ''} />
          </label>
        `;
      }
      const unitStr = p.unit ? ` ${p.unit}` : '';
      return `
        <div class="param-row">
          <div class="param-label-row">
            <label class="param-label" for="param_${p.key}">${p.label}</label>
            <span class="param-value" id="val_${p.key}">${val}${unitStr}</span>
          </div>
          <input
            type="range"
            id="param_${p.key}"
            class="param-range"
            data-key="${p.key}"
            min="${p.min}"
            max="${p.max}"
            step="${p.step || 1}"
            value="${val}"
          />
        </div>
      `;
    })
    .join('');

  // Bind input listeners
  els.paramsList.querySelectorAll('input').forEach((input) => {
    const key = input.dataset.key;
    const param = script.params.find((p) => p.key === key);
    if (!param) return;

    const eventName = input.type === 'checkbox' ? 'change' : 'input';
    input.addEventListener(eventName, () => {
      if (param.type === 'boolean') {
        state.activeParams[key] = input.checked;
      } else if (param.type === 'string') {
        state.activeParams[key] = input.value;
      } else {
        const num = param.type === 'integer' ? parseInt(input.value, 10) : parseFloat(input.value);
        state.activeParams[key] = num;
        const valEl = document.getElementById(`val_${key}`);
        if (valEl) valEl.textContent = `${num}${param.unit ? ` ${param.unit}` : ''}`;
      }
      updateInspectorPreviewAndCode();
    });
  });
}

async function openInspector(scriptId, updateHash = true) {
  const script = state.scripts.find((s) => s.id === scriptId);
  if (!script) return;

  state.activeScriptId = script.id;
  state.activeParams = getDefaultParams(script);

  els.inspectorCategory.textContent = script.category;
  els.inspectorTitle.textContent = script.title;
  els.inspectorFeatureName.textContent = script.featureName;
  els.inspectorTip.innerHTML = `<strong>Settings to try:</strong> ${script.tip}`;
  els.codeFilePath.textContent = script.file;
  els.rawLinkBtn.href = script.file;

  renderParamControls(script);
  els.inspectorBackdrop.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  if (updateHash) {
    history.replaceState(null, '', `#script=${encodeURIComponent(script.id)}`);
  }

  // Show preview immediately while ensuring source is loaded
  els.codeContent.textContent = 'Loading FeatureScript…';
  updateInspectorPreviewAndCode();

  try {
    await fetchScriptSource(script);
    updateInspectorPreviewAndCode();
  } catch (err) {
    els.codeContent.textContent = `// Error loading ${script.file}: ${err.message}`;
  }
}

function closeInspector() {
  state.activeScriptId = null;
  els.inspectorBackdrop.classList.add('hidden');
  document.body.style.overflow = '';
  if (location.hash.startsWith('#script=')) {
    history.replaceState(null, '', location.pathname + location.search);
  }
}

function stepInspector(delta) {
  const list = getFilteredScripts();
  if (!list.length || !state.activeScriptId) return;
  const idx = list.findIndex((s) => s.id === state.activeScriptId);
  const nextIdx = (idx + delta + list.length) % list.length;
  openInspector(list[nextIdx].id);
}

function handleHashRoute() {
  const match = location.hash.match(/^#script=(.+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (state.scripts.some((s) => s.id === id)) {
      openInspector(id, false);
    }
  }
}

/* ---------- Guide Modal ---------- */
function openGuide() {
  els.guideBackdrop.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeGuide() {
  els.guideBackdrop.classList.add('hidden');
  if (!state.activeScriptId) {
    document.body.style.overflow = '';
  }
}

/* ---------- Events ---------- */
function bindEvents() {
  els.themeToggle.addEventListener('click', toggleTheme);

  els.brandHome.addEventListener('click', (e) => {
    e.preventDefault();
    state.activeCategory = 'All';
    state.searchQuery = '';
    els.searchInput.value = '';
    closeInspector();
    buildCategoryPills();
    renderGallery();
  });

  els.searchInput.addEventListener('input', () => {
    state.searchQuery = els.searchInput.value;
    renderGallery();
  });

  els.clearFiltersBtn.addEventListener('click', () => {
    state.activeCategory = 'All';
    state.searchQuery = '';
    els.searchInput.value = '';
    buildCategoryPills();
    renderGallery();
  });

  // Inspector controls
  els.closeInspectorBtn.addEventListener('click', closeInspector);
  els.inspectorBackdrop.addEventListener('click', (e) => {
    if (e.target === els.inspectorBackdrop) closeInspector();
  });

  els.prevScriptBtn.addEventListener('click', () => stepInspector(-1));
  els.nextScriptBtn.addEventListener('click', () => stepInspector(1));

  els.resetParamsBtn.addEventListener('click', () => {
    const script = getActiveScript();
    if (!script) return;
    state.activeParams = getDefaultParams(script);
    renderParamControls(script);
    updateInspectorPreviewAndCode();
    showToast('Reset parameters to defaults');
  });

  els.applyCustomDefaults.addEventListener('change', updateInspectorPreviewAndCode);

  els.wrapToggleBtn.addEventListener('click', () => {
    state.wrapLines = !state.wrapLines;
    els.codePre.classList.toggle('wrap', state.wrapLines);
    els.wrapToggleBtn.classList.toggle('btn-secondary', state.wrapLines);
    els.wrapToggleBtn.classList.toggle('btn-ghost', !state.wrapLines);
  });

  els.copyCodeBtn.addEventListener('click', async () => {
    const script = getActiveScript();
    if (!script) return;
    const code = getEffectiveCode(script);
    const patched = els.applyCustomDefaults.checked && isModified(script);
    await copyText(code, patched ? `${script.filename} (custom defaults)` : script.filename);
    const span = els.copyCodeBtn.querySelector('span');
    if (span) {
      span.textContent = 'Copied ✓';
      setTimeout(() => (span.textContent = 'Copy Script'), 1600);
    }
  });

  els.downloadBtn.addEventListener('click', () => {
    const script = getActiveScript();
    if (!script) return;
    const code = getEffectiveCode(script);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = script.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${script.filename}`);
  });

  // Guide modal
  els.guideBtn.addEventListener('click', openGuide);
  els.closeGuideBtn.addEventListener('click', closeGuide);
  els.guideDoneBtn.addEventListener('click', closeGuide);
  els.guideBackdrop.addEventListener('click', (e) => {
    if (e.target === els.guideBackdrop) closeGuide();
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== els.searchInput && !state.activeScriptId) {
      e.preventDefault();
      els.searchInput.focus();
      return;
    }
    if (e.key === 'Escape') {
      if (!els.guideBackdrop.classList.contains('hidden')) {
        closeGuide();
      } else if (state.activeScriptId) {
        closeInspector();
      }
      return;
    }
    if (state.activeScriptId && document.activeElement.tagName !== 'INPUT') {
      if (e.key === 'ArrowLeft') stepInspector(-1);
      if (e.key === 'ArrowRight') stepInspector(1);
    }
  });

  window.addEventListener('hashchange', handleHashRoute);
}

initTheme();
bindEvents();
loadManifest();
