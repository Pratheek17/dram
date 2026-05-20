/**
 * Dram — Main application logic
 */
(async () => {
  'use strict';

  // Register service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js');
  }

  await DramDB.open();

  // === State ===
  let currentFilter = 'all';
  let currentSort = 'date-desc';
  let searchQuery = '';
  let editingId = null;
  let currentTags = [];
  let currentPhoto = null;
  let currentDetailId = null;

  // === DOM refs ===
  const viewJournal = document.getElementById('view-journal');
  const viewLog = document.getElementById('view-log');
  const viewDetail = document.getElementById('view-detail');
  const journalFeed = document.getElementById('journal-feed');
  const emptyState = document.getElementById('empty-state');
  const fab = document.getElementById('fab');
  const form = document.getElementById('tasting-form');
  const searchInput = document.getElementById('search-input');
  const sortSelect = document.getElementById('sort-select');
  const logTitle = document.getElementById('log-title');
  const btnBack = document.getElementById('btn-back');
  const btnBackDetail = document.getElementById('btn-back-detail');
  const btnDelete = document.getElementById('btn-delete');
  const btnEdit = document.getElementById('btn-edit');
  const btnExport = document.getElementById('btn-export');
  const btnImport = document.getElementById('btn-import');
  const importFile = document.getElementById('import-file');
  const photoPreview = document.getElementById('photo-preview');
  const photoInput = document.getElementById('photo-input');
  const starRating = document.getElementById('star-rating');
  const ratingInput = document.getElementById('f-rating');
  const tagsContainer = document.getElementById('tags-container');
  const tagsInput = document.getElementById('f-tags');
  const suggestedTagsEl = document.getElementById('suggested-tags');
  const detailContent = document.getElementById('detail-content');

  // === Common flavor tags ===
  const COMMON_TAGS = {
    beer: ['hoppy','malty','citrus','tropical','piney','roasty','chocolatey','coffee','caramel','biscuity','fruity','spicy','sour','funky','crisp','dry','bitter','smooth'],
    wine: ['oaky','tannic','fruity','floral','earthy','mineral','buttery','crisp','dry','sweet','spicy','herbal','cherry','berry','citrus','vanilla','smoky','velvety'],
    spirit: ['smoky','peaty','vanilla','caramel','honey','spicy','oaky','fruity','floral','nutty','chocolatey','leather','tobacco','citrus','herbal','grain','sweet','dry']
  };

  // === Navigation ===
  function showView(view) {
    [viewJournal, viewLog, viewDetail].forEach(v => v.classList.remove('active'));
    view.classList.add('active');
    fab.classList.toggle('hidden', view !== viewJournal);
  }

  // === Render Journal ===
  async function renderJournal() {
    let tastings = await DramDB.getAll();

    // Filter
    if (currentFilter !== 'all') {
      tastings = tastings.filter(t => t.category === currentFilter);
    }

    // Search
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      tastings = tastings.filter(t =>
        t.name.toLowerCase().includes(q) ||
        (t.producer || '').toLowerCase().includes(q) ||
        (t.subcategory || '').toLowerCase().includes(q) ||
        (t.region || '').toLowerCase().includes(q) ||
        (t.flavorTags || []).some(tag => tag.toLowerCase().includes(q))
      );
    }

    // Sort
    tastings.sort((a, b) => {
      switch (currentSort) {
        case 'date-desc': return new Date(b.date) - new Date(a.date);
        case 'date-asc': return new Date(a.date) - new Date(b.date);
        case 'rating-desc': return (b.rating || 0) - (a.rating || 0);
        case 'rating-asc': return (a.rating || 0) - (b.rating || 0);
        case 'name-asc': return a.name.localeCompare(b.name);
        default: return 0;
      }
    });

    emptyState.classList.toggle('hidden', tastings.length > 0);
    journalFeed.innerHTML = tastings.map(t => cardHTML(t)).join('');
  }

  function cardHTML(t) {
    const stars = '★'.repeat(Math.floor(t.rating)) + (t.rating % 1 >= 0.5 ? '½' : '');
    const categoryEmoji = { beer: '🍺', wine: '🍷', spirit: '🥃' }[t.category] || '🍸';
    const dateStr = new Date(t.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
    const tags = (t.flavorTags || []).slice(0, 3).map(tag => `<span class="card-tag">${tag}</span>`).join('');

    const thumb = t.photo
      ? `<img class="card-thumb" src="${t.photo}" alt="">`
      : `<div class="card-thumb-placeholder">${categoryEmoji}</div>`;

    return `
      <div class="tasting-card" data-id="${t.id}">
        ${thumb}
        <div class="card-body">
          <div class="card-name">${esc(t.name)}</div>
          <div class="card-meta">${esc(t.subcategory || t.category)} &middot; ${dateStr}</div>
          <div class="card-stars">${stars}</div>
          ${tags ? `<div class="card-tags">${tags}</div>` : ''}
        </div>
      </div>
    `;
  }

  // === Detail View ===
  async function showDetail(id) {
    const t = await DramDB.get(id);
    if (!t) return;
    currentDetailId = id;

    const stars = '★'.repeat(Math.floor(t.rating)) + (t.rating % 1 >= 0.5 ? '½' : '');
    const dateStr = new Date(t.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });

    let html = '';
    if (t.photo) {
      html += `<img class="detail-photo" src="${t.photo}" alt="${esc(t.name)}">`;
    }
    html += `<div class="detail-name">${esc(t.name)}</div>`;
    html += `<div class="detail-subtitle">${esc(t.subcategory || '')} ${t.producer ? '&middot; ' + esc(t.producer) : ''}</div>`;
    html += `<div class="detail-stars">${stars}</div>`;

    // Tags
    if (t.flavorTags && t.flavorTags.length) {
      html += `<div class="detail-tags">${t.flavorTags.map(tag => `<span class="card-tag">${esc(tag)}</span>`).join('')}</div>`;
    }

    // Meta grid
    html += '<div class="detail-meta-grid">';
    if (t.category) html += metaItem('Category', t.category);
    if (t.region) html += metaItem('Region', t.region);
    if (t.vintage) html += metaItem('Vintage', t.vintage);
    if (t.abv) html += metaItem('ABV', t.abv + '%');
    if (t.price) html += metaItem('Price', `${t.currency || 'INR'} ${t.price}`);
    if (t.location) html += metaItem('Location', t.location);
    html += metaItem('Date', dateStr);
    html += '</div>';

    // Notes
    if (t.nose) html += noteSection('Nose', t.nose);
    if (t.palate) html += noteSection('Palate', t.palate);
    if (t.finish) html += noteSection('Finish', t.finish);
    if (t.notes) html += noteSection('Notes', t.notes);

    if (t.wouldBuyAgain) {
      html += `<div class="detail-buyagain">✓ Would buy again</div>`;
    }

    detailContent.innerHTML = html;
    showView(viewDetail);
  }

  function metaItem(label, value) {
    return `<div class="detail-meta-item"><label>${label}</label><span>${esc(String(value))}</span></div>`;
  }
  function noteSection(title, text) {
    return `<div class="detail-section"><h3>${title}</h3><p>${esc(text)}</p></div>`;
  }

  // === Log Form ===
  function openLogForm(id) {
    editingId = id || null;
    currentTags = [];
    currentPhoto = null;
    form.reset();
    ratingInput.value = '0';
    updateStars(0);
    tagsContainer.innerHTML = '';
    resetPhotoPreview();
    btnDelete.classList.toggle('hidden', !editingId);
    logTitle.textContent = editingId ? 'Edit Tasting' : 'New Tasting';

    if (editingId) {
      DramDB.get(editingId).then(t => {
        if (!t) return;
        document.getElementById('f-name').value = t.name;
        document.getElementById('f-category').value = t.category;
        document.getElementById('f-subcategory').value = t.subcategory || '';
        document.getElementById('f-producer').value = t.producer || '';
        document.getElementById('f-region').value = t.region || '';
        document.getElementById('f-vintage').value = t.vintage || '';
        document.getElementById('f-abv').value = t.abv || '';
        document.getElementById('f-price').value = t.price || '';
        document.getElementById('f-currency').value = t.currency || 'INR';
        document.getElementById('f-nose').value = t.nose || '';
        document.getElementById('f-palate').value = t.palate || '';
        document.getElementById('f-finish').value = t.finish || '';
        document.getElementById('f-notes').value = t.notes || '';
        document.getElementById('f-location').value = t.location || '';
        document.getElementById('f-buyagain').checked = !!t.wouldBuyAgain;
        ratingInput.value = t.rating || 0;
        updateStars(t.rating || 0);
        currentTags = [...(t.flavorTags || [])];
        renderTags();
        if (t.photo) {
          currentPhoto = t.photo;
          photoPreview.innerHTML = `<img src="${t.photo}" alt="">`;
        }
        updateSuggestedTags();
      });
    }

    showView(viewLog);
    updateSuggestedTags();
  }

  // === Star Rating ===
  function updateStars(val) {
    starRating.querySelectorAll('.star').forEach(s => {
      s.classList.toggle('active', parseInt(s.dataset.value) <= val);
    });
  }

  starRating.addEventListener('click', e => {
    const star = e.target.closest('.star');
    if (!star) return;
    const val = parseInt(star.dataset.value);
    ratingInput.value = val;
    updateStars(val);
  });

  // === Photo ===
  photoPreview.addEventListener('click', () => photoInput.click());

  photoInput.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    compressImage(file).then(dataUrl => {
      currentPhoto = dataUrl;
      photoPreview.innerHTML = `<img src="${dataUrl}" alt="">`;
    });
  });

  function resetPhotoPreview() {
    photoPreview.innerHTML = `
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
      <span>Add photo</span>`;
  }

  function compressImage(file) {
    return new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = e => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX = 800;
          let w = img.width, h = img.height;
          if (w > h) { if (w > MAX) { h = h * MAX / w; w = MAX; } }
          else { if (h > MAX) { w = w * MAX / h; h = MAX; } }
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.7));
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // === Tags ===
  tagsInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagsInput.value.trim());
      tagsInput.value = '';
    }
  });

  function addTag(tag) {
    if (!tag || currentTags.includes(tag.toLowerCase())) return;
    currentTags.push(tag.toLowerCase());
    renderTags();
    updateSuggestedTags();
  }

  function removeTag(tag) {
    currentTags = currentTags.filter(t => t !== tag);
    renderTags();
    updateSuggestedTags();
  }

  function renderTags() {
    tagsContainer.innerHTML = currentTags.map(t =>
      `<span class="tag">${esc(t)}<span class="tag-remove" data-tag="${esc(t)}">&times;</span></span>`
    ).join('');
  }

  tagsContainer.addEventListener('click', e => {
    const rm = e.target.closest('.tag-remove');
    if (rm) removeTag(rm.dataset.tag);
  });

  function updateSuggestedTags() {
    const cat = document.getElementById('f-category').value || 'spirit';
    const pool = COMMON_TAGS[cat] || COMMON_TAGS.spirit;
    const suggestions = pool.filter(t => !currentTags.includes(t)).slice(0, 8);
    suggestedTagsEl.innerHTML = suggestions.map(t =>
      `<button type="button" class="suggested-tag">${t}</button>`
    ).join('');
  }

  suggestedTagsEl.addEventListener('click', e => {
    const btn = e.target.closest('.suggested-tag');
    if (btn) addTag(btn.textContent);
  });

  document.getElementById('f-category').addEventListener('change', updateSuggestedTags);

  // === Save ===
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const rating = parseInt(ratingInput.value);
    if (!rating) { toast('Please add a rating'); return; }

    const tasting = {
      id: editingId || crypto.randomUUID(),
      date: editingId ? (await DramDB.get(editingId)).date : new Date().toISOString(),
      name: document.getElementById('f-name').value.trim(),
      category: document.getElementById('f-category').value,
      subcategory: document.getElementById('f-subcategory').value.trim(),
      producer: document.getElementById('f-producer').value.trim(),
      region: document.getElementById('f-region').value.trim(),
      vintage: parseInt(document.getElementById('f-vintage').value) || null,
      abv: parseFloat(document.getElementById('f-abv').value) || null,
      price: parseFloat(document.getElementById('f-price').value) || null,
      currency: document.getElementById('f-currency').value,
      rating,
      flavorTags: [...currentTags],
      nose: document.getElementById('f-nose').value.trim(),
      palate: document.getElementById('f-palate').value.trim(),
      finish: document.getElementById('f-finish').value.trim(),
      notes: document.getElementById('f-notes').value.trim(),
      photo: currentPhoto,
      location: document.getElementById('f-location').value.trim(),
      wouldBuyAgain: document.getElementById('f-buyagain').checked,
      createdAt: editingId ? (await DramDB.get(editingId)).createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await DramDB.put(tasting);
    toast(editingId ? 'Tasting updated' : 'Tasting saved');
    showView(viewJournal);
    renderJournal();
  });

  // === Delete ===
  btnDelete.addEventListener('click', async () => {
    if (!editingId) return;
    if (!confirm('Delete this tasting?')) return;
    await DramDB.remove(editingId);
    toast('Deleted');
    showView(viewJournal);
    renderJournal();
  });

  // === Export / Import ===
  btnExport.addEventListener('click', async () => {
    const json = await DramDB.exportAll();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dram-export-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Exported');
  });

  btnImport.addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await DramDB.importAll(text);
      toast(`Imported ${count} tastings`);
      renderJournal();
    } catch (err) {
      toast('Import failed: ' + err.message);
    }
    importFile.value = '';
  });

  // === Event Listeners ===
  fab.addEventListener('click', () => openLogForm(null));
  btnBack.addEventListener('click', () => { showView(viewJournal); renderJournal(); });
  btnBackDetail.addEventListener('click', () => { showView(viewJournal); });
  btnEdit.addEventListener('click', () => { if (currentDetailId) openLogForm(currentDetailId); });

  journalFeed.addEventListener('click', e => {
    const card = e.target.closest('.tasting-card');
    if (card) showDetail(card.dataset.id);
  });

  // Filters
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      currentFilter = chip.dataset.filter;
      renderJournal();
    });
  });

  sortSelect.addEventListener('change', () => {
    currentSort = sortSelect.value;
    renderJournal();
  });

  let searchDebounce;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      searchQuery = searchInput.value.trim();
      renderJournal();
    }, 200);
  });

  // === Toast ===
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2500);
  }

  // === Utility ===
  function esc(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  // === Init ===
  renderJournal();
})();
