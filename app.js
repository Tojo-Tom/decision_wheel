/* =========================================================
   Decision Fatigue Wheel – app.js (Backend Edition)
   ========================================================= */

(() => {
  'use strict';

  // ── Segment colour palettes ─────────────────────────────
  const SEGMENT_COLORS = [
    '#f59e0b', '#06b6d4', '#a855f7', '#ec4899', '#10b981',
    '#f97316', '#3b82f6', '#ef4444', '#8b5cf6', '#14b8a6',
    '#e879f9', '#facc15', '#22d3ee', '#fb923c', '#4ade80',
    '#f472b6', '#818cf8', '#34d399', '#fbbf24', '#2dd4bf',
  ];

  // ── State ───────────────────────────────────────────────
  let categories = []; // Fetched from backend
  let currentCategory = null; // Object ref
  let spinning = false;
  let currentAngle = 0;

  // ── DOM refs ────────────────────────────────────────────
  const canvas = document.getElementById('wheelCanvas');
  const ctx = canvas.getContext('2d');
  const spinBtn = document.getElementById('spinBtn');
  const pointer = document.getElementById('pointer');
  const tabsContainer = document.getElementById('categoryTabs');
  const itemList = document.getElementById('itemList');
  const itemCount = document.getElementById('itemCount');
  const catTitle = document.getElementById('categoryTitle');
  const newInput = document.getElementById('newItemInput');
  const btnAdd = document.getElementById('btnAdd');
  const btnReset = document.getElementById('btnReset');
  const modal = document.getElementById('resultModal');
  const modalResult = document.getElementById('modalResult');
  const modalSub = document.getElementById('modalSub');
  const btnAccept = document.getElementById('btnAccept');
  const btnRespin = document.getElementById('btnRespin');
  const confettiC = document.getElementById('confettiContainer');

  // New Category Logic
  const btnNewCat = document.createElement('button');
  btnNewCat.className = 'tab new-cat-btn';
  btnNewCat.innerHTML = '<span class="tab-icon">+</span><span class="tab-label">New</span>';

  // Custom Category Modal
  const catModal = document.createElement('div');
  catModal.className = 'modal-overlay';
  catModal.id = 'catModal';
  catModal.innerHTML = `
    <div class="modal glass-panel">
      <h2 style="margin-bottom: 20px;">Create Category</h2>
      <input type="text" id="catName" placeholder="Category Name (e.g. Board Games)" style="width: 100%; padding: 12px; margin-bottom: 16px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); color: #fff; border-radius: 8px;">
      
      <div style="display: flex; gap: 10px; margin-bottom: 24px; justify-content: center;">
        <button class="color-btn selected" data-color="amber" style="background: #f59e0b; width: 32px; height: 32px; border-radius: 50%; border: 2px solid #fff;"></button>
        <button class="color-btn" data-color="cyan" style="background: #06b6d4; width: 32px; height: 32px; border-radius: 50%; border: 2px solid transparent; opacity: 0.6;"></button>
        <button class="color-btn" data-color="violet" style="background: #a855f7; width: 32px; height: 32px; border-radius: 50%; border: 2px solid transparent; opacity: 0.6;"></button>
        <button class="color-btn" data-color="pink" style="background: #ec4899; width: 32px; height: 32px; border-radius: 50%; border: 2px solid transparent; opacity: 0.6;"></button>
        <button class="color-btn" data-color="emerald" style="background: #10b981; width: 32px; height: 32px; border-radius: 50%; border: 2px solid transparent; opacity: 0.6;"></button>
      </div>

      <div class="modal-actions">
        <button id="btnCreateCat" class="btn-accept">Create</button>
        <button id="btnCancelCat" class="btn-respin">Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(catModal);

  // ── Audio context (lazy init) ───────────────────────────
  let audioCtx = null;
  function getAudioCtx() { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); return audioCtx; }
  function playTick() { /* ... kept simple for brevity ... */ try { const c = getAudioCtx(); const o = c.createOscillator(); const g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(1800 + Math.random() * 600, c.currentTime); g.gain.setValueAtTime(0.06, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.04); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.04); } catch (_) { } }
  function playWinSound() { /* ... kept simple ... */ try { const c = getAudioCtx();[523.25, 659.25, 783.99, 1046.50].forEach((f, i) => { const o = c.createOscillator(); const g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, c.currentTime + i * 0.12); g.gain.setValueAtTime(0.1, c.currentTime + i * 0.12); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + i * 0.12 + 0.3); o.connect(g).connect(c.destination); o.start(c.currentTime + i * 0.12); o.stop(c.currentTime + i * 0.12 + 0.3); }); } catch (_) { } }

  // ── Backend API ─────────────────────────────────────────
  async function fetchData() {
    try {
      const res = await fetch('/api/data');
      if (!res.ok) throw new Error('API Error');
      categories = await res.json();

      if (!currentCategory && categories.length > 0) {
        switchCategory(categories[0].id);
      } else if (currentCategory) {
        // preserve selection if exists
        const visible = categories.find(c => c.id === currentCategory.id);
        if (visible) switchCategory(visible.id);
        else switchCategory(categories[0].id);
      }
      renderTabs();
    } catch (e) {
      console.error(e);
      // Fallback if server offline
      alert("Could not connect to backend. Is server.js running?");
    }
  }

  async function createCategory(name, theme) {
    const icon = '✨';
    const res = await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, icon, color_theme: theme })
    });
    if (res.ok) {
      closeCatModal();
      fetchData();
    }
  }

  async function deleteCategory(id) {
    if (!confirm('Are you sure you want to delete this category?')) return;
    const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' });
    if (res.ok) {
      if (currentCategory.id === id) currentCategory = null;
      fetchData();
    }
  }

  async function addItem() {
    const val = newInput.value.trim();
    if (!val) return;
    if (!currentCategory) {
      alert('Please select a category first.');
      return;
    }
    if (currentCategory.items.length >= 30) {
      alert('Too many items (max 30)!');
      return;
    }

    // Optimistic UI update
    const tempId = 'temp-' + Date.now();
    currentCategory.items.push({ id: tempId, name: val });
    renderItems();
    drawWheel(currentAngle);
    newInput.value = '';

    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category_id: currentCategory.id, name: val })
      });

      if (!res.ok) throw new Error(`Server error: ${res.status}`);

      // Refresh ID
      const newItem = await res.json();
      const idx = currentCategory.items.findIndex(x => x.id === tempId);
      if (idx !== -1) {
        currentCategory.items[idx].id = newItem.id;
        // Re-render so the "remove" button gets the real ID
        renderItems();
      }
    } catch (e) {
      console.error(e);
      // Revert if failed
      const idx = currentCategory.items.findIndex(x => x.id === tempId);
      if (idx !== -1) currentCategory.items.splice(idx, 1);
      renderItems();
      drawWheel(currentAngle);
      alert('Failed: ' + e.message + ' [ID: ' + (currentCategory ? currentCategory.id : 'null') + ']');
    }
  }

  async function removeItem(itemId) {
    const idx = currentCategory.items.findIndex(x => x.id === itemId);
    if (idx === -1) return;
    if (currentCategory.items.length <= 2) {
      alert('Need at least 2 items to spin!');
      return;
    }

    const removed = currentCategory.items.splice(idx, 1)[0];
    renderItems();
    drawWheel(currentAngle);

    const res = await fetch(`/api/items/${itemId}`, { method: 'DELETE' });
    if (!res.ok) {
      currentCategory.items.splice(idx, 0, removed); // revert
      renderItems();
      drawWheel(currentAngle);
    }
  }

  // ── Render ──────────────────────────────────────────────
  function renderTabs() {
    tabsContainer.innerHTML = '';
    categories.forEach(cat => {
      const btn = document.createElement('button');
      btn.className = `tab ${currentCategory && currentCategory.id === cat.id ? 'active' : ''}`;
      btn.innerHTML = `<span class="tab-icon">${cat.icon}</span><span class="tab-label">${cat.name}</span>`;
      btn.onclick = () => switchCategory(cat.id);
      tabsContainer.appendChild(btn);
    });

    // New Category Button
    btnNewCat.onclick = openCatModal;
    tabsContainer.appendChild(btnNewCat);
  }

  function switchCategory(id) {
    currentCategory = categories.find(c => c.id === id);
    if (!currentCategory) return;

    // Update Theme
    document.body.className = 'cat-' + (currentCategory.color || 'amber');
    document.documentElement.style.setProperty('--accent', getThemeColor(currentCategory.color));

    // Update UI
    catTitle.textContent = currentCategory.name;
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach((t, i) => {
      if (i < categories.length) {
        t.classList.toggle('active', categories[i].id === id);
      }
    });

    // Show delete button for custom categories (id > 3 assuming 1-3 are defaults, or just allow all)
    // Actually simplicity: let's allow deleting any category except if it's the last one maybe?
    // Start with Reset button being replaced by Delete for now, or add next to it.
    btnReset.textContent = '🗑️ Delete Category';
    btnReset.onclick = () => deleteCategory(currentCategory.id);

    renderItems();
    drawWheel(currentAngle);
  }

  function getThemeColor(name) {
    const map = { amber: '#f59e0b', cyan: '#06b6d4', violet: '#a855f7', pink: '#ec4899', emerald: '#10b981' };
    return map[name] || '#f59e0b';
  }

  function renderItems() {
    const items = currentCategory.items;
    itemList.innerHTML = '';
    items.forEach((item, idx) => {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'item-color';
      dot.style.background = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];

      const span = document.createElement('span');
      span.className = 'item-name';
      span.textContent = item.name;

      const btn = document.createElement('button');
      btn.className = 'btn-remove';
      btn.innerHTML = '×';
      btn.onclick = () => removeItem(item.id);

      li.appendChild(dot);
      li.appendChild(span);
      li.appendChild(btn);
      itemList.appendChild(li);
    });
    itemCount.textContent = items.length + ' item' + (items.length !== 1 ? 's' : '');
  }

  // ── Modal Logic ─────────────────────────────────────────
  function openCatModal() {
    catModal.classList.add('active');
    document.getElementById('catName').value = '';
    document.querySelector('.color-btn[data-color="amber"]').click(); // Reset selection
  }

  function closeCatModal() {
    catModal.classList.remove('active');
  }

  // Color picker logic inside modal
  let selectedTheme = 'amber';
  document.addEventListener('click', e => {
    if (e.target.classList.contains('color-btn')) {
      document.querySelectorAll('.color-btn').forEach(b => {
        b.style.border = '2px solid transparent';
        b.style.opacity = '0.6';
        b.classList.remove('selected');
      });
      e.target.style.border = '2px solid #fff';
      e.target.style.opacity = '1';
      e.target.classList.add('selected');
      selectedTheme = e.target.dataset.color;
    }
  });

  document.getElementById('btnCreateCat').onclick = () => {
    const name = document.getElementById('catName').value.trim();
    if (name) createCategory(name, selectedTheme);
  };
  document.getElementById('btnCancelCat').onclick = closeCatModal;

  // ── Wheel Logic (Same as before, adapted for object structure) ──
  function drawWheel(rotation = 0) {
    if (!currentCategory) return;
    const items = currentCategory.items;
    const n = items.length;
    const w = 500; const h = 500; const cx = w / 2; const cy = h / 2; const r = Math.min(cx, cy) - 6; const arc = (2 * Math.PI) / n;

    ctx.clearRect(0, 0, w, h);

    // Outer ring
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, 2 * Math.PI); ctx.strokeStyle = 'rgba(255,255,255,0.04)'; ctx.lineWidth = 8; ctx.stroke(); ctx.restore();

    if (n === 0) return;

    items.forEach((item, i) => {
      const start = rotation + i * arc;
      const end = start + arc;
      ctx.save(); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, start, end); ctx.closePath();
      const color = SEGMENT_COLORS[i % SEGMENT_COLORS.length];
      const grad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
      grad.addColorStop(0, lighten(color, 25)); grad.addColorStop(1, color);
      ctx.fillStyle = grad; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();

      ctx.save();
      const mid = start + arc / 2;
      ctx.translate(cx, cy); ctx.rotate(mid); ctx.textAlign = 'right';
      ctx.fillStyle = isLight(color) ? '#000' : '#fff';
      const fontSize = Math.max(14, Math.min(24, 250 / n));
      ctx.font = `600 ${fontSize}px 'Outfit', sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 3;
      const label = item.name.length > 14 ? item.name.slice(0, 12) + '…' : item.name;
      ctx.fillText(label, r - 20, 6);
      ctx.restore();
    });

    // Center
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 42, 0, 2 * Math.PI);
    const cGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 42); cGrad.addColorStop(0, '#1e1e34'); cGrad.addColorStop(1, '#0d0d1a');
    ctx.fillStyle = cGrad; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }

  function spin() {
    if (spinning || !currentCategory || currentCategory.items.length < 2) return;
    spinning = true; spinBtn.classList.add('spinning');
    const totalSpins = 5 + Math.random() * 5;
    const target = currentAngle + totalSpins * 2 * Math.PI + Math.random() * 2 * Math.PI;
    const duration = 4000 + Math.random() * 2000;
    const startTime = performance.now();
    const startAngle = currentAngle;
    let lastSegIdx = -1;

    function animate(now) {
      const t = Math.min((now - startTime) / duration, 1);
      const ease = 1 - Math.pow(1 - t, 4);
      currentAngle = startAngle + (target - startAngle) * ease;
      drawWheel(currentAngle);

      const n = currentCategory.items.length;
      const arc = (2 * Math.PI) / n;
      const pAngle = (1.5 * Math.PI - (currentAngle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const segIdx = Math.floor(pAngle / arc) % n;

      if (segIdx !== lastSegIdx) {
        if (lastSegIdx !== -1) {
          playTick();
          pointer.style.transform = 'translateX(-50%) scale(1.25)';
          setTimeout(() => pointer.style.transform = 'translateX(-50%) scale(1)', 80);
        }
        lastSegIdx = segIdx;
      }

      if (t < 1) requestAnimationFrame(animate);
      else {
        spinning = false; spinBtn.classList.remove('spinning');
        const finalP = (1.5 * Math.PI - (currentAngle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        const winIdx = Math.floor(finalP / arc) % n;
        showResult(currentCategory.items[winIdx].name);
      }
    }
    requestAnimationFrame(animate);
  }

  function showResult(name) {
    playWinSound();
    modalResult.textContent = name;
    modalSub.textContent = `from ${currentCategory.name}`;
    modal.classList.add('active');
    spawnConfetti();
  }

  function hideModal() { modal.classList.remove('active'); confettiC.innerHTML = ''; }
  function spawnConfetti() {
    confettiC.innerHTML = ''; const colors = ['#f59e0b', '#06b6d4', '#a855f7', '#ec4899', '#10b981'];
    for (let i = 0; i < 60; i++) {
      const c = document.createElement('div'); c.className = 'confetti-piece';
      c.style.left = Math.random() * 100 + '%'; c.style.background = colors[Math.floor(Math.random() * colors.length)];
      c.style.animationDuration = 1 + Math.random() * 1.5 + 's'; c.style.animationDelay = Math.random() * 0.5 + 's';
      c.style.width = 6 + Math.random() * 6 + 'px'; c.style.height = 10 + Math.random() * 12 + 'px';
      confettiC.appendChild(c);
    }
  }

  // ── Utils ───────────────────────────────────────────────
  function hexToRgb(h) { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function lighten(h, p) { const [r, g, b] = hexToRgb(h); const a = Math.round(2.55 * p); return `rgb(${Math.min(255, r + a)},${Math.min(255, g + a)},${Math.min(255, b + a)})`; }
  function isLight(h) { const [r, g, b] = hexToRgb(h); return (r * 0.299 + g * 0.587 + b * 0.114) > 160; }
  function resizeCanvas() {
    const c = document.getElementById('wheelContainer'); const s = Math.min(c.clientWidth, 500);
    canvas.style.width = s + 'px'; canvas.style.height = s + 'px';
    const dpr = window.devicePixelRatio || 1;
    canvas.width = 500 * dpr; canvas.height = 500 * dpr;
    ctx.scale(dpr, dpr); drawWheel(currentAngle);
  }

  // ── Listeners & Init ────────────────────────────────────
  spinBtn.addEventListener('click', spin);
  btnAdd.addEventListener('click', addItem);
  newInput.addEventListener('keydown', e => { if (e.key === 'Enter') addItem(); });
  btnAccept.addEventListener('click', hideModal);
  btnRespin.addEventListener('click', () => { hideModal(); setTimeout(spin, 300); });
  modal.addEventListener('click', e => { if (e.target === modal) hideModal(); });
  window.addEventListener('resize', resizeCanvas);

  // Start
  spawnParticles();
  resizeCanvas();
  fetchData();

  function spawnParticles() {
    const con = document.getElementById('bgParticles');
    for (let i = 0; i < 30; i++) {
      const p = document.createElement('div'); p.className = 'particle';
      const s = 3 + Math.random() * 6; p.style.width = s + 'px'; p.style.height = s + 'px';
      p.style.left = Math.random() * 100 + '%'; p.style.bottom = -(Math.random() * 30) + '%';
      p.style.animationDuration = 8 + Math.random() * 16 + 's'; p.style.animationDelay = Math.random() * 12 + 's';
      con.appendChild(p);
    }
  }
})();
