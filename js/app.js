/* Hangry RVCE - Menu Board, Ratings, Order Tracking & App Init */
/* ---------- ratings ---------- */
const reviews = () => LS.get('reviews', {});
const avg = id => { const r = reviews()[id] || []; return r.length ? r.reduce((s,x) => s + x.stars, 0)/r.length : 0; };

/* ---------- interactive 4-canteen menu board ---------- */
let selectedCanteen = LS.get('selectedCanteen', 'canteen_1');
let selectedCategory = 'all';
let filter = 'all';
const IMG = id => {
  if (!id) return 'assets/img/photo-fries-500.webp';
  if (id.startsWith('assets/') || id.startsWith('http')) return id;
  return `assets/dishes/${id}.webp`;
};

function renderCanteenTabs(){
  const tabsEl = $('#canteen-tabs');
  if(!tabsEl) return;
  const m = mod();
  
  tabsEl.innerHTML = Object.entries(PLACES).map(([cId, p]) => {
    const isOpen = m >= p.open[0] && m < p.open[1];
    const isSelected = cId === selectedCanteen;
    const dishCount = DISHES.filter(d => d.at === cId).length;
    return `
      <button type="button" class="canteen-tab ${isSelected ? 'active' : ''}" data-canteen="${cId}" role="tab" aria-selected="${isSelected}" aria-pressed="${isSelected}">
        <img class="canteen-tab__logo" src="${p.logo}" alt="${esc(p.name)} logo" loading="lazy">
        <div class="canteen-tab__meta">
          <div class="canteen-tab__badge">Canteen ${p.num}</div>
          <h3 class="canteen-tab__title">${esc(p.name)}</h3>
          <p class="canteen-tab__sub">${esc(p.sub)}</p>
          <span class="canteen-tab__status ${isOpen ? 'open' : 'shut'}">${isOpen ? 'Open now' : 'Closed'} · ${dishCount} items</span>
        </div>
      </button>
    `;
  }).join('');
}

function renderCanteenHero(){
  const heroEl = $('#canteen-hero');
  if(!heroEl) return;
  const p = PLACES[selectedCanteen] || Object.values(PLACES)[0];
  const m = mod();
  const isOpen = m >= p.open[0] && m < p.open[1];
  const healthyCount = DISHES.filter(d => d.at === selectedCanteen && d.healthy).length;

  heroEl.innerHTML = `
    <div class="canteen-hero__main">
      <img class="canteen-hero__logo" src="${p.logo}" alt="${esc(p.name)} logo">
      <div class="canteen-hero__info">
        <h3>${esc(p.name)} <small style="font-size:15px;color:#e9c46a;font-weight:400;">(${esc(p.sub)})</small></h3>
        <p>${esc(p.desc)}</p>
        <div class="canteen-hero__tags">
          <span class="canteen-hero__pill">🕒 Hours: ${hm(p.open[0])} – ${hm(p.open[1])}</span>
          <span class="canteen-hero__pill">⏱️ ${p.prep} min kitchen prep buffer</span>
          <span class="canteen-hero__pill">🥗 ${healthyCount} healthy stamp dishes</span>
          <span class="canteen-hero__pill" style="color:${isOpen ? '#74c66e' : '#ff9b8e'};">${isOpen ? '● Live taking orders' : '○ Closed right now'}</span>
        </div>
      </div>
    </div>
  `;
}

function renderCategories(){
  const catBar = $('#category-bar');
  if(!catBar) return;
  const dishesInCanteen = DISHES.filter(d => d.at === selectedCanteen);
  const categories = Array.from(new Set(dishesInCanteen.map(d => d.cat))).filter(Boolean);
  
  catBar.innerHTML = `
    <button type="button" class="cat-btn" data-cat="all" aria-pressed="${selectedCategory === 'all'}">
      All Items (${dishesInCanteen.length})
    </button>
    ${categories.map(cat => {
      const count = dishesInCanteen.filter(d => d.cat === cat).length;
      return `<button type="button" class="cat-btn" data-cat="${esc(cat)}" aria-pressed="${selectedCategory === cat}">
        ${esc(cat)} (${count})
      </button>`;
    }).join('')}
  `;
}

function renderBoard(){
  renderCanteenTabs();
  renderCanteenHero();
  renderCategories();

  const qInput = $('#q');
  const q = qInput ? qInput.value.trim().toLowerCase() : '';
  
  let list = DISHES.filter(d => d.at === selectedCanteen);
  
  // Category filter
  if(selectedCategory !== 'all'){
    list = list.filter(d => d.cat === selectedCategory);
  }
  
  // Attribute filter
  if(filter === 'healthy'){
    list = list.filter(d => d.healthy);
  } else if(filter === 'top'){
    list = list.slice().sort((a,b) => avg(b.id) - avg(a.id));
  }
  
  // Text search
  if(q){
    list = list.filter(d => d.name.toLowerCase().includes(q) || (d.ing && d.ing.toLowerCase().includes(q)) || (d.cat && d.cat.toLowerCase().includes(q)));
  }

  const gridEl = $('#menu-grid');
  if(gridEl){
    if(!list.length){
      gridEl.innerHTML = `<div style="grid-column: 1 / -1; text-align:center; padding: 40px 20px; color:#a89882;">
        <p style="font-size:18px; margin-bottom:8px;">No food items match your filter.</p>
        <button type="button" class="btn btn--secondary" onclick="selectedCategory='all';filter='all';$('#q').value='';renderBoard();">Clear filters</button>
      </div>`;
    } else {
      gridEl.innerHTML = list.map(d => {
        const a = avg(d.id);
        const rList = reviews()[d.id] || [];
        const n = rList.length;
        const inCart = (cart.at === d.at) ? (cart.items[d.id] || 0) : 0;
        const isSpecial = d.id === specialId;

        return `
          <div class="dish-card" data-dish="${d.id}">
            <img class="dish-card__photo" src="${IMG(d.img)}" alt="${esc(d.alt)}" loading="lazy" data-open="${d.id}" title="Click to view details & reviews" onerror="this.onerror=null; this.src='assets/img/photo-fries-500.webp'">
            <div class="dish-card__body">
              <div class="dish-card__top">
                <button type="button" class="dish-card__title" data-open="${d.id}">
                  ${esc(d.name)}
                </button>
                <div style="display:flex;align-items:center;gap:4px;">
                  ${d.healthy ? '<span class="leaf" title="Earns a loyalty stamp">+1 stamp</span>' : ''}
                  ${n ? `<span style="font-size:12px;color:#e9c46a;font-weight:600;" title="${n} student reviews">★ ${a.toFixed(1)}</span>` : ''}
                </div>
              </div>
              <p class="dish-card__ing">${esc(d.ing)}</p>
              <div class="dish-card__footer">
                <div>
                  <div class="dish-card__price">
                    ${isSpecial ? `<s>₹${d.price}</s>` : ''}₹${priceOf(d.id)}
                  </div>
                  <div class="dish-card__macros">
                    <span>${d.kcal} kcal</span><span>·</span><span>${d.protein}g protein</span>
                  </div>
                </div>
                <div class="dish-card__actions">
                  ${inCart > 0 ? `
                    <div class="dish-stepper">
                      <button type="button" data-dec="${d.id}" aria-label="Decrease quantity">−</button>
                      <span>${inCart}</span>
                      <button type="button" data-inc="${d.id}" aria-label="Increase quantity">+</button>
                    </div>
                  ` : `
                    <button type="button" class="chipbtn" data-add="${d.id}" aria-label="Add ${esc(d.name)}">Add +</button>
                  `}
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // Today's special
  const sp = dish(specialId);
  const specialEl = $('#special');
  if(specialEl && sp){
    specialEl.innerHTML = `<span>Today's special, ₹5 off</span><b>${esc(sp.name)} at ${esc(PLACES[sp.at].name)}, ₹${priceOf(sp.id)}</b>`;
  }

  // Combos for current canteen
  const currentCombos = COMBOS.filter(c => c.at === selectedCanteen);
  const combosBox = $('#combos-section');
  const combosEl = $('#combos');
  if(combosBox && combosEl){
    if(currentCombos.length){
      if(combosBox.style) combosBox.style.display = 'block';
      combosBox.hidden = false;
      combosEl.innerHTML = currentCombos.map(c => {
        const full = c.items.reduce((s,i) => { const it = dish(i); return s + (it ? it.price : 0); }, 0);
        return `
          <div class="combo">
            <div>
              <b>${esc(c.name)}</b>
              <small>Combo at ${esc(PLACES[c.at].name)}, save ₹${full - c.price}</small>
            </div>
            <span class="mrow__p">₹${c.price}</span>
            <button type="button" class="chipbtn" data-addc="${c.id}" aria-label="Add ${esc(c.name)} combo">Add</button>
          </div>
        `;
      }).join('');
    } else {
      if(combosBox.style) combosBox.style.display = 'none';
      combosBox.hidden = true;
    }
  }
}

// Canteen Switcher
$('#canteen-tabs').addEventListener('click', e => {
  const btn = e.target.closest('[data-canteen]');
  if(!btn) return;
  selectedCanteen = btn.dataset.canteen;
  selectedCategory = 'all';
  LS.set('selectedCanteen', selectedCanteen);
  renderBoard();
});

// Category Switcher
$('#category-bar').addEventListener('click', e => {
  const btn = e.target.closest('[data-cat]');
  if(!btn) return;
  selectedCategory = btn.dataset.cat;
  renderBoard();
});

// Attribute Filters (All, Healthy, Top)
$('#filters').addEventListener('click', e => {
  const b = e.target.closest('[data-f]');
  if(!b) return;
  filter = b.dataset.f;
  document.querySelectorAll('#filters [data-f]').forEach(x => x.setAttribute('aria-pressed', x === b));
  renderBoard();
});

// Search input
$('#q').addEventListener('input', renderBoard);

// Global click delegation for menu actions
document.addEventListener('click', e => {
  const add = e.target.closest('[data-add]');
  if(add){
    addToCart(add.dataset.add);
    return;
  }
  const inc = e.target.closest('[data-inc]');
  if(inc){
    addToCart(inc.dataset.inc);
    return;
  }
  const dec = e.target.closest('[data-dec]');
  if(dec){
    decrementCart(dec.dataset.dec);
    return;
  }
  const addc = e.target.closest('[data-addc]');
  if(addc){
    addToCart('c:' + addc.dataset.addc);
    openCart();
    return;
  }
  const op = e.target.closest('[data-open]');
  if(op){
    openDish(op.dataset.open);
    return;
  }
  if(e.target.closest('[data-open-cart]')){
    openCart();
    return;
  }
});

/* ---------- dish card with ratings ---------- */
let pickStars = 0;
function openDish(id){
  const d = dish(id);
  if(!d) return;
  const r = reviews()[id] || [];
  const a = avg(id);
  pickStars = 0;
  const dlg = $('#dish-dlg');
  dlg.innerHTML = `
    <button type="button" class="dlg-x" data-close aria-label="Close">×</button>
    <img class="dish-dlg__img" src="${IMG(d.img)}" alt="${esc(d.alt)}" data-source="authentic" data-subject="${esc(d.name)}" onerror="this.onerror=null; this.src='assets/img/photo-fries-960.webp'">
    <div class="dish-dlg__body">
      <h2 id="dd-name">${esc(d.name)}</h2>
      <p style="margin:2px 0 10px 0; color:var(--muted);">${esc(PLACES[d.at].name)} · ${esc(PLACES[d.at].sub)}${d.healthy ? ' · <span class="leaf">+1 stamp</span>' : ''}${id === specialId ? ' · today\'s special' : ''}</p>
      <div class="facts">
        <div><b>₹${priceOf(id)}</b><span>price</span></div>
        <div><b>${d.kcal}</b><span>kcal</span></div>
        <div><b>${d.protein} g</b><span>protein</span></div>
        <div><b>${r.length ? '★ ' + a.toFixed(1) : 'New'}</b><span>${r.length} rating${r.length === 1 ? '' : 's'}</span></div>
      </div>
      <p style="margin:12px 0;"><strong>Ingredients & Recipe:</strong> ${esc(d.ing)}</p>
      <div class="btn-row" style="margin-bottom:18px;">
        <button type="button" class="btn btn--primary" data-add="${id}" data-closeafter>Add to cart & Checkout</button>
      </div>
      <h3 style="font-size:18px;margin-bottom:6px;">Rate this dish</h3>
      <div class="stars" role="group" aria-label="Your rating">
        ${[1,2,3,4,5].map(n => `<button type="button" data-star="${n}" aria-label="${n} star${n > 1 ? 's' : ''}" aria-pressed="false">★</button>`).join('')}
      </div>
      <label for="rv-text" style="display:block;margin:6px 0 4px 0;font-size:13px;">Share student feedback (taste, portion, speed):</label>
      <textarea id="rv-text" rows="2" maxlength="140" placeholder="e.g. Crispy, fast service during lunch break..."></textarea>
      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn btn--secondary" id="rv-post">Post student review</button>
      </div>
      <p class="field__error" id="rv-err" hidden>Pick from one to five stars first.</p>
      ${r.slice(-3).reverse().map(x => `
        <div class="rev">
          <b>${esc(x.name || 'RVCE Student')}</b>
          <span>${'★'.repeat(x.stars)}</span>
          ${x.text ? `<p>${esc(x.text)}</p>` : ''}
        </div>
      `).join('')}
    </div>
  `;
  dlg.showModal();
}

$('#dish-dlg').addEventListener('click', e => {
  const dlg = $('#dish-dlg');
  if(e.target === dlg || e.target.closest('[data-close]')){ dlg.close(); return; }
  if(e.target.closest('[data-closeafter]')){ dlg.close(); openCart(); return; }
  const st = e.target.closest('[data-star]');
  if(st){
    pickStars = Number(st.dataset.star);
    dlg.querySelectorAll('[data-star]').forEach(b => {
      const on = Number(b.dataset.star) <= pickStars;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    $('#rv-err').hidden = true;
    return;
  }
  if(e.target.id === 'rv-post'){
    if(!pickStars){ $('#rv-err').hidden = false; return; }
    const id = dlg.querySelector('[data-add]').dataset.add;
    const all = reviews();
    (all[id] = all[id] || []).push({
      stars: pickStars,
      text: $('#rv-text').value.trim().slice(0,140),
      name: LS.get('name',''),
      at: Date.now()
    });
    LS.set('reviews', all);
    openDish(id);
    renderBoard();
  }
});

/* ---------- tracking and stamps ---------- */
function stage(o){
  if(o.status === 'cancelled') return -1;
  if(o.status === 'collected' || o.done) return 4;
  if(o.status === 'ready') return 3;
  if(o.status === 'preparing') return 2;
  if(o.status === 'placed') return 1;
  const now = new Date(), isToday = o.day === now.toDateString();
  if(!isToday && new Date(o.day) > now) return 0;
  const m = isToday ? mod() : 2000, p = PLACES[o.at] || Object.values(PLACES)[0];
  if(m < o.slot - p.prep) return 1;
  if(m < o.slot) return 2;
  if(m < o.slot + 15) return 3;
  return 5;
}

function renderTrack(){
  const o = LS.get('order', null);
  if(!o){
    $('#track').innerHTML = `<p class="track__big">No token yet</p><p>Pre-order from any campus canteen and your token appears here. It moves from placed to preparing to on the shelf as your pickup time comes.</p>`;
    return;
  }
  const s = stage(o), p = PLACES[o.at] || Object.values(PLACES)[0], labels = ['Placed','Preparing','On the shelf','Collected'];
  const big = s === -1 ? 'Order cancelled by canteen'
    : s === 0 ? `Booked for tomorrow at ${hm(o.slot)}`
    : s === 1 ? `Placed. Sent to ${p.name} kitchen`
    : s === 2 ? `Being prepared in kitchen! Ready by ${hm(o.slot)}`
    : s === 3 ? `Ready on the shelf now! Collect by ${hm(o.slot + 15)}`
    : s === 4 ? 'Collected. Enjoy your food!'
    : 'Back at the counter after 15 minutes on the shelf';
  const on = s <= 0 ? 1 : Math.min(s, 4);
  $('#track').innerHTML = `
    <div class="track__top">
      <span>${esc(p.name)}, for ${esc(o.name || 'you')}</span>
      <span>${o.pickup_day === 't' || (o.day && o.day !== new Date().toDateString()) ? 'Tomorrow ' : ''}${hm(o.slot)}</span>
    </div>
    <div class="track__no">${esc(o.token)}</div>
    <div class="track__steps">
      ${labels.map((l,i) => `<span class="${i < on - 1 ? 'on' : i === on - 1 ? 'on now' : ''}">${l}</span>`).join('')}
    </div>
    <p class="track__big">${big}</p>
    <p>${o.items.map(esc).join(', ')} · ₹${o.total} at the counter${o.earned ? ` · ${o.earned} stamp${o.earned > 1 ? 's' : ''} earned` : ''}</p>
    ${s === 3 ? `<div class="btn-row"><button type="button" class="btn btn--secondary" id="collected">Mark as collected</button></div>` : ''}
  `;
}

$('#track').addEventListener('click', e => {
  if(e.target.id === 'collected'){
    const o = LS.get('order', null);
    if(o){ o.done = true; o.status = 'collected'; LS.set('order', o); renderTrack(); }
  }
});

function renderStamps(){
  const n = LS.get('stamps', 0), free = LS.get('free', false);
  $('#stamp-row').innerHTML = Array.from({length:5}, (_,i) => `<i class="${i < n ? 'on' : ''}">${i < n ? '✓' : i + 1}</i>`).join('');
  $('#stamp-line').textContent = free ? 'Card full. The cheapest item in your next pre-order is free.' : `${n} of 5 stamps. ${5 - n} more healthy ${5 - n === 1 ? 'dish' : 'dishes'} for a free item.`;
  $('#stamp').setAttribute('aria-label', free ? 'Healthy stamp card full, next item free' : `Healthy stamp card, ${n} of 5 stamps`);
}

/* ---------- customer auth & live order sync ---------- */
function renderNavAuth(user){
  const el = $('#nav-auth');
  if(!el) return;
  if(user){
    el.innerHTML = `<span class="nav__user-pill" title="${esc(user.email)}">@${esc(user.username)}</span><button type="button" class="nav__logout" id="btn-cust-logout">Sign Out</button>`;
    const logoutBtn = $('#btn-cust-logout');
    if(logoutBtn){
      logoutBtn.addEventListener('click', async () => {
        await Auth.logoutCustomer();
        renderNavAuth(null);
      });
    }
  } else {
    el.innerHTML = `<a class="nav__auth-pill" href="login.html">Student Login</a>`;
  }
}

async function syncMyOrders(){
  if(typeof Auth === 'undefined' || !Auth.isServerMode() || !Auth.getCustomerToken()) return;
  try {
    const data = await Auth.apiFetch('/api/orders/my', { method: 'GET' }, 'customer');
    if(data.orders && data.orders.length){
      const latest = data.orders[0];
      const mapped = {
        id: latest.id,
        token: latest.token,
        at: latest.canteen_id,
        slot: latest.pickup_slot,
        day: latest.pickup_date_str || new Date().toDateString(),
        pickup_day: latest.pickup_day,
        total: latest.total,
        earned: latest.earned_stamps,
        name: latest.customer_name,
        items: latest.items.map(it => typeof it === 'string' ? it : `${it.name} ×${it.qty}`),
        status: latest.status,
        done: latest.status === 'collected',
      };
      LS.set('order', mapped);
      renderTrack();
    }
  } catch {}
}

// Initial App Mount
renderMess();
renderCrowds();
renderBoard();
renderCount();
renderTrack();
renderStamps();

if(typeof Auth !== 'undefined'){
  Auth.verifyCustomer().then(user => {
    renderNavAuth(user);
    if(user){
      syncMyOrders();
      setInterval(syncMyOrders, 3000);
    }
  });
}

setInterval(() => {
  renderCrowds();
  renderTrack();
  renderMess();
}, 30000);
