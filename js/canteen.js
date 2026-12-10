/* Hangry RVCE - Canteen Kitchen Order Collection Dashboard */
(() => {
  let currentUser = null;
  let allOrders = [];
  let activeFilter = 'active';
  let knownOrderIds = new Set();
  let initialLoadDone = false;
  let soundEnabled = true;

  const STATUS_LABELS = {
    placed: 'Incoming',
    preparing: 'Preparing',
    ready: 'Ready on Shelf',
    collected: 'Collected',
    cancelled: 'Cancelled',
  };

  function playChime() {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {}
  }

  function formatTimeAgo(ts) {
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  }

  function renderStats() {
    const placed = allOrders.filter(o => o.status === 'placed').length;
    const preparing = allOrders.filter(o => o.status === 'preparing').length;
    const ready = allOrders.filter(o => o.status === 'ready').length;
    const rev = allOrders
      .filter(o => o.status !== 'cancelled')
      .reduce((s, o) => s + Number(o.total || 0), 0);

    document.getElementById('stat-placed').textContent = placed;
    document.getElementById('stat-preparing').textContent = preparing;
    document.getElementById('stat-ready').textContent = ready;
    document.getElementById('stat-rev').textContent = `₹${rev}`;
  }

  function renderOrders() {
    const q = document.getElementById('kds-q').value.trim().toLowerCase();
    let list = allOrders.slice();

    if (activeFilter === 'active') {
      list = list.filter(o => ['placed', 'preparing', 'ready'].includes(o.status));
    } else if (activeFilter !== 'all') {
      list = list.filter(o => o.status === activeFilter);
    }

    if (q) {
      list = list.filter(o =>
        o.token.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_username.toLowerCase().includes(q) ||
        o.customer_email.toLowerCase().includes(q)
      );
    }

    const grid = document.getElementById('kds-grid');
    if (!list.length) {
      grid.innerHTML = `
        <div class="kds-empty">
          <h3 style="font-family:var(--font-display); margin:0 0 6px;">No orders in this view</h3>
          <p style="margin:0; font-size:14px;">New student orders for <strong>${esc(currentUser.canteen_name)}</strong> will appear here automatically.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map(o => {
      const slotStr = (o.pickup_day === 't' ? 'Tomorrow ' : '') + hm(o.pickup_slot);
      const itemsHtml = o.items.map(it => {
        const label = typeof it === 'string' ? it : `${esc(it.name)}`;
        const qty = typeof it === 'string' ? '' : `<span class="qty">×${it.qty}</span>`;
        const price = typeof it === 'string' ? '' : `<span>₹${it.price * it.qty}</span>`;
        return `<li><span>${qty}${label}</span>${price}</li>`;
      }).join('');

      let actionsHtml = '';
      if (o.status === 'placed') {
        actionsHtml = `
          <button type="button" class="kds-btn kds-btn--start" data-act="preparing" data-id="${o.id}">Accept & Start Cooking</button>
          <button type="button" class="kds-btn kds-btn--cancel" data-act="cancelled" data-id="${o.id}" title="Cancel order">✕</button>
        `;
      } else if (o.status === 'preparing') {
        actionsHtml = `
          <button type="button" class="kds-btn kds-btn--ready" data-act="ready" data-id="${o.id}">Mark Ready on Shelf</button>
        `;
      } else if (o.status === 'ready') {
        actionsHtml = `
          <button type="button" class="kds-btn kds-btn--collect" data-act="collected" data-id="${o.id}">Confirm Picked Up</button>
        `;
      }

      return `
        <article class="ticket-card ticket-card--${esc(o.status)}">
          <div class="ticket-head">
            <div>
              <div style="font-size:11px; font-family:var(--font-mono); color:var(--p-muted); text-transform:uppercase;">Token Number</div>
              <div class="ticket-token">#${esc(o.token)}</div>
            </div>
            <div style="text-align:right;">
              <span class="ticket-status status-${esc(o.status)}">${STATUS_LABELS[o.status] || o.status}</span>
              <div style="font-size:11.5px; color:var(--p-muted); margin-top:6px;">${formatTimeAgo(o.created_at)}</div>
            </div>
          </div>

          <div class="ticket-customer">
            <strong>From: ${esc(o.customer_name)}</strong>
            <span>@${esc(o.customer_username)} · ${esc(o.customer_email)}</span>
          </div>

          <ul class="ticket-items">${itemsHtml}</ul>

          <div class="ticket-meta">
            <span class="ticket-slot">⏰ Pickup: ${esc(slotStr)}</span>
            <span class="ticket-total">₹${o.total}</span>
          </div>

          ${actionsHtml ? `<div class="ticket-actions">${actionsHtml}</div>` : ''}
        </article>
      `;
    }).join('');
  }

  async function fetchOrders() {
    try {
      const data = await Auth.apiFetch('/api/canteen/orders', { method: 'GET' }, 'canteen');
      const incoming = data.orders || [];

      if (initialLoadDone) {
        const hasNewPlaced = incoming.some(o => o.status === 'placed' && !knownOrderIds.has(o.id));
        if (hasNewPlaced) playChime();
      }
      incoming.forEach(o => knownOrderIds.add(o.id));
      initialLoadDone = true;

      allOrders = incoming;
      renderStats();
      renderOrders();

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      document.getElementById('kds-sync-time').textContent = `Last synced: ${nowStr}`;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        Auth.clearCanteenSession();
        window.location.replace('canteen-login.html');
      }
    }
  }

  async function updateStatus(orderId, status) {
    try {
      await Auth.apiFetch(`/api/canteen/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }, 'canteen');
      await fetchOrders();
    } catch (err) {
      alert(err.message);
    }
  }

  // Event listeners
  document.getElementById('kds-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-status]');
    if (!btn) return;
    activeFilter = btn.dataset.status;
    document.querySelectorAll('#kds-filters .kds-tab').forEach(b => {
      b.setAttribute('aria-pressed', String(b === btn));
    });
    renderOrders();
  });

  document.getElementById('kds-q').addEventListener('input', renderOrders);

  document.getElementById('kds-grid').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    btn.disabled = true;
    updateStatus(btn.dataset.id, btn.dataset.act);
  });

  document.getElementById('sound-toggle').addEventListener('click', e => {
    soundEnabled = !soundEnabled;
    e.target.textContent = soundEnabled ? '🔔 Sound: ON' : '🔕 Sound: OFF';
  });

  document.getElementById('canteen-logout').addEventListener('click', async () => {
    await Auth.logoutCanteen();
    window.location.href = 'canteen-login.html';
  });

  // Boot & Auth Gate
  async function init() {
    const user = await Auth.verifyCanteen();
    if (!user || user.role !== 'canteen_owner') {
      Auth.clearCanteenSession();
      window.location.replace('canteen-login.html');
      return;
    }
    currentUser = user;
    const place = PLACES[user.canteen_id];
    if (place) {
      document.getElementById('kds-logo').src = place.logo;
      document.getElementById('kds-canteen-name').textContent = `${place.name} — Kitchen Portal`;
      document.getElementById('kds-manager-info').textContent = `Logged in as ${user.full_name} (@${user.username}) · ${place.sub}`;
    } else {
      document.getElementById('kds-canteen-name').textContent = `${user.canteen_name || 'Canteen'} — Kitchen Portal`;
      document.getElementById('kds-manager-info').textContent = `Logged in as ${user.full_name} (@${user.username})`;
    }

    await fetchOrders();
    setInterval(fetchOrders, 2500);
  }

  init();
})();
