/* Hangry RVCE - Cart & Customizable Pre-Order Timing System */
let cart = LS.get('cart', {at:null, items:{}});
let note = '';

function renderCount(){
  const el = $('#cart-count');
  if(el) el.textContent = Object.values(cart.items).reduce((a,b) => a + b, 0);
}

function addToCart(key){
  const at = lineOf(key).at;
  if(cart.at && cart.at !== at && Object.keys(cart.items).length){
    cart = {at, items:{}};
    note = `Your cart now holds ${PLACES[at].name} only. One counter per pre-order.`;
  } else {
    note = '';
  }
  cart.at = at;
  cart.items[key] = Math.min(9, (cart.items[key] || 0) + 1);
  LS.set('cart', cart);
  renderBoard();
  renderCount();
  const dlg = $('#cart-dlg');
  if(dlg && dlg.open) renderCart();
}

function decrementCart(key){
  if(!cart.items[key]) return;
  cart.items[key] -= 1;
  if(cart.items[key] <= 0){
    delete cart.items[key];
    if(!Object.keys(cart.items).length) cart.at = null;
  }
  LS.set('cart', cart);
  renderBoard();
  renderCount();
  const dlg = $('#cart-dlg');
  if(dlg && dlg.open) renderCart();
}

/* ---------- pickup time with custom timing & minimum 10-minute buffer ---------- */
const MIN_PREP_BUFFER = 10; // strict 10-minute delay from live time
let slot = null;
let customTimeInputVal = '';

function getEarliestTodayPickup(p) {
  const m = mod();
  return Math.max(p.open[0] + MIN_PREP_BUFFER, m + MIN_PREP_BUFFER);
}

function slots(p) {
  const out = [], m = mod();
  const earliestToday = getEarliestTodayPickup(p);
  
  if (earliestToday <= p.open[1] - 5) {
    let firstSlot = Math.ceil(earliestToday / 5) * 5;
    if (firstSlot < earliestToday) firstSlot += 5;
    for (let s = firstSlot; out.length < 6 && s <= p.open[1]; s += 10) {
      out.push('d' + s);
    }
  }
  
  let firstSlotTomorrow = Math.ceil((p.open[0] + MIN_PREP_BUFFER) / 5) * 5;
  for (let s = firstSlotTomorrow; out.length < 6 && s <= p.open[1]; s += 10) {
    out.push('t' + s);
  }
  return out;
}

function isSlotValid(s, p) {
  if (!s || !p) return false;
  const dayType = s[0];
  const targetM = Number(s.slice(1));
  if (isNaN(targetM)) return false;

  if (dayType === 'd') {
    const m = mod();
    const minAllowed = m + MIN_PREP_BUFFER;
    return targetM >= minAllowed && targetM >= p.open[0] + MIN_PREP_BUFFER && targetM <= p.open[1];
  } else if (dayType === 't') {
    return targetM >= p.open[0] + MIN_PREP_BUFFER && targetM <= p.open[1];
  }
  return false;
}

function slotTimeStr(k) {
  return hm(Number(k.slice(1)));
}

function slotDiffStr(k, curM) {
  if (k[0] !== 'd') return 'Tomorrow';
  const diff = Number(k.slice(1)) - curM;
  if (diff < 60) return `${diff}m`;
  const hr = Math.floor(diff / 60), rm = diff % 60;
  return rm > 0 ? `${hr}h ${rm}m` : `${hr}h`;
}

const slotLabel = k => (k[0] === 't' ? 'Tomorrow ' : '') + hm(Number(k.slice(1)));

function cartTotals(){
  const keys = Object.keys(cart.items);
  const sum = keys.reduce((a,k) => a + lineOf(k).price*cart.items[k], 0);
  const free = LS.get('free', false) && keys.length ? Math.min(...keys.map(k => lineOf(k).price)) : 0;
  return {keys, sum, free};
}

function renderCart(){
  const {keys, sum, free} = cartTotals(), dlg = $('#cart-dlg');
  if(!keys.length){
    dlg.innerHTML = `<div class="receipt"><button type="button" class="dlg-x" data-close aria-label="Close cart">×</button><h2>Your cart</h2><hr><p>Nothing in your cart yet. Browse the campus canteens and add your favorite dishes.</p></div>`;
    return;
  }
  
  const p = PLACES[cart.at] || Object.values(PLACES)[0];
  const curM = mod();
  const sl = slots(p);
  
  if (slot && !isSlotValid(slot, p)) {
    slot = null;
  }
  if (!slot && sl.length) {
    slot = sl[0];
  }
  
  const earliestToday = getEarliestTodayPickup(p);
  const earliestLabel = earliestToday <= p.open[1] ? hm(earliestToday) : 'Tomorrow ' + hm(p.open[0] + MIN_PREP_BUFFER);
  const currentSlotM = slot ? Number(slot.slice(1)) : earliestToday;
  const currentSlotDay = slot ? slot[0] : (earliestToday <= p.open[1] ? 'd' : 't');
  const initialTimeVal = customTimeInputVal || toHHMM(currentSlotM);
  
  let statusText = '', statusClass = 'valid';
  if (slot) {
    const sMin = Number(slot.slice(1));
    if (slot[0] === 'd') {
      const diff = sMin - curM;
      statusText = `✓ Pickup confirmed for Today at ${hm(sMin)} (in ${diff} minutes).`;
    } else {
      statusText = `✓ Pickup confirmed for Tomorrow at ${hm(sMin)}.`;
    }
  } else {
    statusText = `Please pick a slot or choose a custom time (minimum 10 minutes from now).`;
    statusClass = 'invalid';
  }
  
  dlg.innerHTML = `<div class="receipt"><button type="button" class="dlg-x" data-close aria-label="Close cart">×</button>
    <div class="cart-canteen-head">
      <img src="${p.logo}" alt="${esc(p.name)}">
      <div>
        <h3>${esc(p.name)}</h3>
        <p>${esc(p.sub)} · Pickup order</p>
      </div>
    </div>
    ${note ? `<div class="cart-note" style="background:#fff3cd;color:#856404;padding:8px 12px;border-radius:6px;font-size:13px;margin-bottom:12px;">${esc(note)}</div>` : ''}
    <hr>
    ${keys.map(k => {
      const l = lineOf(k);
      return `<div class="rline"><span>${esc(l.name)}</span><span class="qty"><button type="button" data-cq="${k}" data-d="-1" aria-label="Remove one ${esc(l.name)}">−</button><b>${cart.items[k]}</b><button type="button" data-cq="${k}" data-d="1" aria-label="Add one ${esc(l.name)}">+</button></span><span>₹${l.price*cart.items[k]}</span></div>`;
    }).join('')}
    <hr>${free ? `<div class="rline"><span>Stamp card reward</span><span></span><span>−₹${free}</span></div>` : ''}
    <div class="rtotal"><span>Pay at the counter</span><span>₹${sum - free}</span></div><hr>
    
    <div class="field">
      <span id="slot-l" style="font-weight:600;font-size:15px;display:block;margin-bottom:6px;">Pickup time</span>
      <p style="margin:0 0 10px 0;font-size:12px;color:var(--muted,#6a5640);">
        Preparation buffer: <strong>at least 10 minutes from live order time</strong>.
      </p>

      <!-- Quick Suggested Slots -->
      <div class="chips" role="radiogroup" aria-labelledby="slot-l" style="gap:6px;margin-bottom:12px;">
        ${sl.map(k => `
          <button type="button" class="chipbtn" data-s="${k}" aria-pressed="${k === slot}" style="padding:6px 10px;font-size:13px;">
            ${slotTimeStr(k)}
            <small style="opacity:0.75;margin-left:4px;">(${slotDiffStr(k, curM)})</small>
          </button>
        `).join('')}
      </div>

      <!-- Custom Time & Day Selector -->
      <div class="custom-time-box" style="background:rgba(0,0,0,0.04);padding:12px;border-radius:8px;border:1px solid rgba(0,0,0,0.08);">
        <label style="font-size:12px;font-weight:600;display:block;margin-bottom:6px;text-transform:uppercase;letter-spacing:0.04em;">
          Or choose your custom pickup time:
        </label>
        
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select id="c-day" aria-label="Pickup day" style="padding:7px 10px;border-radius:6px;border:1px solid #c9b99e;background:#fff;font:500 14px var(--font-text);">
            <option value="d" ${currentSlotDay === 'd' ? 'selected' : ''}>Today</option>
            <option value="t" ${currentSlotDay === 't' ? 'selected' : ''}>Tomorrow</option>
          </select>
          
          <input type="time" id="c-time" value="${initialTimeVal}" aria-label="Exact pickup time" 
                 style="padding:6px 10px;border-radius:6px;border:1px solid #c9b99e;background:#fff;font:600 15px var(--font-mono);min-width:130px;">
          
          <button type="button" class="btn btn--secondary" id="c-time-set" style="padding:6px 12px;font-size:13px;">Apply time</button>
        </div>

        <div id="c-time-status" class="custom-time-status ${statusClass}" style="margin-top:8px;font-size:12px;">${statusText}</div>
      </div>

      <p class="field__error" id="slot-err" hidden>Pick a valid pickup time.</p>
    </div>
    
    ${(() => {
      const custUser = (typeof Auth !== 'undefined') ? Auth.getCustomerUser() : null;
      const serverMode = (typeof Auth !== 'undefined') && Auth.isServerMode();
      if (serverMode && !custUser) {
        return `<div style="background:rgba(184,50,31,0.08);border:1px solid rgba(184,50,31,0.28);border-radius:10px;padding:12px 14px;display:grid;gap:8px;">
          <strong style="font-size:13.5px;color:#8f2414;">Student Sign-In Required</strong>
          <p style="margin:0;font-size:12.5px;color:#544332;line-height:1.4;">Sign in with your student account to send this order directly to ${esc(p.name)}'s kitchen.</p>
          <a href="login.html?next=index.html" class="btn btn--primary" style="text-align:center;justify-content:center;min-height:40px;font-size:13.5px;">Sign In / Create Account →</a>
        </div>`;
      }
      const defaultName = custUser ? custUser.full_name : LS.get('name','');
      return `${custUser ? `<div style="font-size:12px;color:#2c5e27;font-weight:600;background:rgba(44,94,39,0.09);padding:6px 10px;border-radius:6px;">✓ Signed in as ${esc(custUser.full_name)} (@${esc(custUser.username)})</div>` : ''}
      <div class="field"><label for="o-name">Name to call out</label><input id="o-name" autocomplete="given-name" maxlength="30" value="${esc(defaultName)}" aria-describedby="name-err"><p class="field__error" id="name-err" hidden>Write the name the counter should call out.</p></div>
      <div class="btn-row"><button type="button" class="btn btn--primary" id="print" ${!slot ? 'disabled' : ''}>Print my token</button></div>`;
    })()}
    <div class="printer" aria-hidden="true"></div><div class="print-out" id="print-out" aria-live="polite"></div></div>`;
}

function handleCustomTimeChange() {
  const p = PLACES[cart.at] || Object.values(PLACES)[0];
  if (!p) return;
  const timeInput = $('#c-time');
  const daySelect = $('#c-day');
  const statusEl = $('#c-time-status');
  const errEl = $('#slot-err');
  const printBtn = $('#print');
  if (!timeInput || !daySelect) return;

  const val = timeInput.value;
  if (!val) {
    slot = null;
    if (statusEl) {
      statusEl.textContent = 'Please enter a valid time (HH:MM).';
      statusEl.className = 'custom-time-status invalid';
    }
    if (printBtn) printBtn.disabled = true;
    return;
  }

  customTimeInputVal = val;
  const parts = val.split(':');
  const targetM = parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  const dayType = daySelect.value;
  const curM = mod();

  if (dayType === 'd') {
    const minRequired = curM + MIN_PREP_BUFFER;
    if (targetM < minRequired) {
      slot = null;
      if (statusEl) {
        statusEl.innerHTML = `⚠️ <strong>Too early!</strong> Kitchen requires at least 10 mins prep. Earliest pickup today: <strong>${hm(minRequired)}</strong>.`;
        statusEl.className = 'custom-time-status invalid';
      }
      if (errEl) { errEl.textContent = `Pickup time cannot be before ${hm(minRequired)} (10-minute prep buffer required).`; errEl.hidden = false; }
      if (printBtn) printBtn.disabled = true;
      document.querySelectorAll('#cart-dlg [data-s]').forEach(b => b.setAttribute('aria-pressed', 'false'));
      return;
    }
    if (targetM < p.open[0] + MIN_PREP_BUFFER) {
      slot = null;
      if (statusEl) {
        statusEl.textContent = `⚠️ ${p.name} opens at ${hm(p.open[0])}. Earliest pickup is ${hm(p.open[0] + MIN_PREP_BUFFER)}.`;
        statusEl.className = 'custom-time-status invalid';
      }
      if (errEl) { errEl.textContent = `${p.name} opens at ${hm(p.open[0])}.`; errEl.hidden = false; }
      if (printBtn) printBtn.disabled = true;
      document.querySelectorAll('#cart-dlg [data-s]').forEach(b => b.setAttribute('aria-pressed', 'false'));
      return;
    }
    if (targetM > p.open[1]) {
      slot = null;
      if (statusEl) {
        statusEl.textContent = `⚠️ ${p.name} closes at ${hm(p.open[1])}. Please pick an earlier time or tomorrow.`;
        statusEl.className = 'custom-time-status invalid';
      }
      if (errEl) { errEl.textContent = `${p.name} closes at ${hm(p.open[1])}.`; errEl.hidden = false; }
      if (printBtn) printBtn.disabled = true;
      document.querySelectorAll('#cart-dlg [data-s]').forEach(b => b.setAttribute('aria-pressed', 'false'));
      return;
    }

    slot = 'd' + targetM;
    const diff = targetM - curM;
    if (statusEl) {
      statusEl.textContent = `✓ Custom time set: Today at ${hm(targetM)} (in ${diff} minutes).`;
      statusEl.className = 'custom-time-status valid';
    }
    if (errEl) errEl.hidden = true;
    if (printBtn) printBtn.disabled = false;
    document.querySelectorAll('#cart-dlg [data-s]').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.s === slot);
    });
  } else {
    const minTom = p.open[0] + MIN_PREP_BUFFER;
    if (targetM < minTom) {
      slot = null;
      if (statusEl) {
        statusEl.textContent = `⚠️ ${p.name} opens at ${hm(p.open[0])}. Earliest pickup tomorrow is ${hm(minTom)}.`;
        statusEl.className = 'custom-time-status invalid';
      }
      if (errEl) { errEl.textContent = `Earliest tomorrow is ${hm(minTom)}.`; errEl.hidden = false; }
      if (printBtn) printBtn.disabled = true;
      document.querySelectorAll('#cart-dlg [data-s]').forEach(b => b.setAttribute('aria-pressed', 'false'));
      return;
    }
    if (targetM > p.open[1]) {
      slot = null;
      if (statusEl) {
        statusEl.textContent = `⚠️ ${p.name} closes at ${hm(p.open[1])}.`;
        statusEl.className = 'custom-time-status invalid';
      }
      if (errEl) { errEl.textContent = `${p.name} closes at ${hm(p.open[1])}.`; errEl.hidden = false; }
      if (printBtn) printBtn.disabled = true;
      document.querySelectorAll('#cart-dlg [data-s]').forEach(b => b.setAttribute('aria-pressed', 'false'));
      return;
    }

    slot = 't' + targetM;
    if (statusEl) {
      statusEl.textContent = `✓ Custom time set: Tomorrow at ${hm(targetM)}.`;
      statusEl.className = 'custom-time-status valid';
    }
    if (errEl) errEl.hidden = true;
    if (printBtn) printBtn.disabled = false;
    document.querySelectorAll('#cart-dlg [data-s]').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.s === slot);
    });
  }
}

function openCart(){ renderCart(); const d = $('#cart-dlg'); if(!d.open) d.showModal(); }

$('#cart-dlg').addEventListener('input', e => {
  if (e.target.id === 'c-time') handleCustomTimeChange();
});

$('#cart-dlg').addEventListener('change', e => {
  if (e.target.id === 'c-time' || e.target.id === 'c-day') handleCustomTimeChange();
});

$('#cart-dlg').addEventListener('click', e => {
  if(e.target === e.currentTarget || e.target.closest('[data-close]')){ $('#cart-dlg').close(); return; }
  const q = e.target.closest('[data-cq]');
  if(q){
    const k = q.dataset.cq;
    cart.items[k] = (cart.items[k] || 0) + Number(q.dataset.d);
    if(cart.items[k] <= 0) delete cart.items[k];
    if(!Object.keys(cart.items).length) cart.at = null;
    LS.set('cart', cart);
    renderCart(); renderBoard(); renderCount();
    return;
  }
  
  if (e.target.id === 'c-time-set') {
    handleCustomTimeChange();
    return;
  }

  const s = e.target.closest('[data-s]');
  if(s){
    slot = s.dataset.s;
    const sMin = Number(slot.slice(1));
    const sDay = slot[0];
    customTimeInputVal = toHHMM(sMin);
    const timeInput = $('#c-time');
    const daySelect = $('#c-day');
    const statusEl = $('#c-time-status');
    const errEl = $('#slot-err');
    const printBtn = $('#print');
    if (timeInput) timeInput.value = customTimeInputVal;
    if (daySelect) daySelect.value = sDay;
    if (errEl) errEl.hidden = true;
    if (printBtn) printBtn.disabled = false;

    const curM = mod();
    if (statusEl) {
      if (sDay === 'd') {
        const diff = sMin - curM;
        statusEl.textContent = `✓ Selected: Today at ${hm(sMin)} (in ${diff} minutes).`;
      } else {
        statusEl.textContent = `✓ Selected: Tomorrow at ${hm(sMin)}.`;
      }
      statusEl.className = 'custom-time-status valid';
    }
    document.querySelectorAll('#cart-dlg [data-s]').forEach(b => b.setAttribute('aria-pressed', b === s));
    return;
  }
  if(e.target.id === 'print') placeOrder();
});

async function placeOrder(){
  const {keys, sum, free} = cartTotals(), nameEl = $('#o-name'), name = nameEl ? nameEl.value.trim() : '';
  const p = PLACES[cart.at] || Object.values(PLACES)[0];
  const curM = mod();
  
  // Guard 1: must have a valid slot
  if(!slot || !isSlotValid(slot, p)){
    $('#slot-err').textContent = 'Please choose a valid pickup time (minimum 10 minutes preparation buffer).';
    $('#slot-err').hidden = false;
    return;
  }
  
  // Guard 2: Live hard-enforcement of 10-minute prep delay
  if(slot[0] === 'd'){
    const slotM = Number(slot.slice(1));
    if(slotM < curM + MIN_PREP_BUFFER){
      $('#slot-err').textContent = `Cannot order for ${hm(slotM)}. At least 10 minutes prep time required from current time (earliest: ${hm(curM + MIN_PREP_BUFFER)}).`;
      $('#slot-err').hidden = false;
      const statusEl = $('#c-time-status');
      if (statusEl) {
        statusEl.textContent = `⚠️ Too early! Kitchen requires 10 mins (earliest: ${hm(curM + MIN_PREP_BUFFER)}).`;
        statusEl.className = 'custom-time-status invalid';
      }
      return;
    }
  }
  
  $('#slot-err').hidden = true;
  if(!nameEl) return;
  $('#name-err').hidden = !!name;
  nameEl.setAttribute('aria-invalid', String(!name));
  if(!name){ nameEl.focus(); return; }

  const printBtn = $('#print');
  const day = new Date();
  if(slot[0] === 't') day.setDate(day.getDate() + 1);
  const earned = keys.reduce((a,k) => a + lineOf(k).healthy*cart.items[k], 0);
  const totalAmount = sum - free;
  const structuredItems = keys.map(k => ({
    id: k,
    name: lineOf(k).name,
    qty: cart.items[k],
    price: lineOf(k).price,
  }));

  let createdToken = String(1000 + Math.floor(Math.random()*9000));
  let serverOrder = null;

  if (typeof Auth !== 'undefined' && Auth.isServerMode()) {
    if (!Auth.getCustomerToken()) {
      window.location.href = 'login.html?next=index.html';
      return;
    }
    printBtn.disabled = true;
    printBtn.textContent = 'Sending to kitchen...';
    try {
      const res = await Auth.apiFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          canteen_id: cart.at,
          customer_name: name,
          items: structuredItems,
          total: totalAmount,
          earned_stamps: earned,
          pickup_slot: Number(slot.slice(1)),
          pickup_day: slot[0],
          pickup_date_str: day.toDateString(),
        }),
      }, 'customer');
      serverOrder = res.order;
      createdToken = serverOrder.token;
    } catch (err) {
      $('#slot-err').textContent = err.message;
      $('#slot-err').hidden = false;
      printBtn.disabled = false;
      printBtn.textContent = 'Print my token';
      return;
    }
  }
  
  LS.set('name', name);
  if(free) LS.set('free', false);
  let n = LS.get('stamps', 0) + earned;
  if(n >= 5){ LS.set('free', true); n = Math.min(n - 5, 4); }
  LS.set('stamps', n);
  
  const o = {
    id: serverOrder ? serverOrder.id : null,
    token: createdToken,
    at: cart.at,
    slot: Number(slot.slice(1)),
    day: day.toDateString(),
    pickup_day: slot[0],
    total: totalAmount,
    earned,
    name,
    items: keys.map(k => lineOf(k).name + ' ×' + cart.items[k]),
    status: serverOrder ? serverOrder.status : 'placed',
    done: false
  };
  LS.set('order', o);
  
  $('#print-out').innerHTML = `<div class="tk"><div>HANGRY · ${esc(PLACES[o.at].name.toUpperCase())}</div><div class="tk__no">${esc(o.token)}</div><div>${esc(o.name)}, pickup ${slot[0] === 't' ? 'tomorrow ' : ''}${hm(o.slot)}</div><hr>${o.items.map(i => `<div>${esc(i)}</div>`).join('')}<hr><div>Total ₹${o.total}${earned ? `, ${earned} stamp${earned > 1 ? 's' : ''}` : ''}</div></div>`;
  printBtn.disabled = true;
  printBtn.textContent = 'Sent to Kitchen ✓';
  cart = {at:null, items:{}};
  LS.set('cart', cart);
  slot = null;
  customTimeInputVal = '';
  renderBoard(); renderCount(); renderStamps(); renderTrack();
}
