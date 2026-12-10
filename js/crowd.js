/* Hangry RVCE - Crowd Board & Real-Time Tracking */
/* ---------- crowd board ---------- */
function usual(id, m){
  if(id === 'mess'){
    const meal = MEALS.find(x => m >= x[1] && m < x[2]); if(!meal) return null;
    const mid = meal[1] + (meal[2]-meal[1])*.4, sd = (meal[2]-meal[1])/3.2, pk = meal[0] === 'Lunch' ? 92 : meal[0] === 'Dinner' ? 80 : meal[0] === 'Breakfast' ? 64 : 40;
    return Math.round(12 + (pk-12)*Math.exp(-((m-mid)**2)/(2*sd*sd)));
  }
  const p = PLACES[id]; if(m < p.open[0] || m >= p.open[1]) return null;
  const g = (mu,sd,a) => a*Math.exp(-((m-mu)**2)/(2*sd*sd));
  return Math.min(100, Math.round((10+g(525,25,25)+g(640,14,55)+g(795,35,80)+g(945,20,40))*p.peak));
}
const reportsFor = id => LS.get('reps', []).filter(r => r.p === id && Date.now() - r.at < 20*60000);
function crowdAt(id, m, live){
  const base = usual(id, m); if(base == null) return null;
  const reps = live ? reportsFor(id) : [], val = {quiet:20, busy:60, packed:92};
  return reps.length ? Math.round(.4*base + .6*reps.reduce((s,r) => s + val[r.v], 0)/reps.length) : base;
}
const level = p => p == null ? 's' : p < 40 ? 'q' : p < 70 ? 'b' : 'p';
const LEVEL = {q:'Quiet', b:'Busy', p:'Packed', s:'Shut'};
const waitMin = (id, p) => Math.max(1, Math.round(p/100*WAIT[id]));
let sel = null;
function anyOpen(m){ return ROWS.some(([id]) => usual(id, m) != null); }
function viewTime(){
  const m = mod();
  if(sel != null) return {m:sel, live:false, tomorrow: sel < m};
  if(m >= 420 && m < 1320 && anyOpen(m)) return {m, live:true, tomorrow:false};
  return {m:450, live:false, tomorrow: m >= 450, auto:true};
}
const PRESETS = [['Breakfast',450],['Short break',630],['Lunch',780],['Snacks',1000],['Dinner',1200]];
function renderWhen(v){
  $('#when-chips').innerHTML = `<button type="button" class="chipbtn" data-when="now" aria-pressed="${sel == null}">Now</button>` + PRESETS.map(([l,t]) => `<button type="button" class="chipbtn" data-when="${t}" aria-pressed="${sel === t}">${l}</button>`).join('');
  $('#when-range').value = v.m;
  $('#when-out').textContent = (v.live ? 'Now, ' : v.tomorrow ? 'Tomorrow ' : 'Today ') + hm(v.m);
}
function renderCrowds(){
  const v = viewTime(), S0 = 420, S1 = 1320, pos = t => ((t - S0)/(S1 - S0)*100).toFixed(2) + '%';
  renderWhen(v);
  $('#cboard').innerHTML = ROWS.map(([id,name,sub]) => {
    const p = crowdAt(id, v.m, v.live), lv = level(p), nxt = usual(id, v.m + 15);
    let cells = ''; for(let t = S0; t < S1; t += 15) cells += `<i class="${level(usual(id, t))}"></i>`;
    const trend = p == null ? '' : nxt == null ? 'closing soon' : nxt - p > 6 ? 'filling up' : p - nxt > 6 ? 'emptying' : 'steady';
    let detail;
    if(p == null){ const nextT = (() => { for(let t = v.m; t < S1; t += 5) if(usual(id, t) != null) return t; for(let t = S0; t < S1; t += 5) if(usual(id, t) != null) return t; })(); detail = `Opens ${hm(nextT)}`; }
    else detail = id === 'mess' ? `About ${SEATS_FREE(p)} seats free` : `About ${waitMin(id, p)} min wait`;
    const reps = v.live ? reportsFor(id).length : 0;
    return `<div class="cr"><div><b>${esc(name)}</b><small>${esc(sub)}</small>${reps ? `<small>${reps} student report${reps > 1 ? 's' : ''} in 20 min</small>` : ''}</div>
      <div class="stripbox"><button type="button" class="strip" data-strip aria-label="${esc(name)}: usual crowd from 7 am to 10 pm. Click to see a time.">${cells}<span class="cur" style="left:${pos(v.m)}"></span></button><div class="hours" aria-hidden="true"><span>7 am</span><span>10 am</span><span>1 pm</span><span>4 pm</span><span>7 pm</span><span>10 pm</span></div></div>
      <div class="cr__now"><span class="pill ${lv}">${LEVEL[lv]}${p == null ? '' : ' · ' + p + '%'}</span><strong>${esc(detail)}${trend ? ` <span>${esc(trend)}</span>` : ''}</strong></div></div>`;
  }).join('');
  const open = ROWS.map(([id,name]) => ({id, name, p:crowdAt(id, v.m, v.live)})).filter(x => x.p != null);
  const when = v.live ? 'Right now' : `${v.tomorrow ? 'Tomorrow' : 'Today'} at ${hm(v.m)}`;
  let sum;
  if(!open.length) sum = `${when}, everything is shut. Pick another time above.`;
  else {
    const counters = open.filter(x => x.id !== 'mess').sort((a,b) => waitMin(a.id, a.p) - waitMin(b.id, b.p));
    const best = counters[0], worst = counters[counters.length - 1], mess = open.find(x => x.id === 'mess');
    sum = (v.auto ? 'Everything is shut now, so this shows tomorrow\'s breakfast. ' : '') + `${when}, ` + (best ? `the shortest line is at ${best.name}, about ${waitMin(best.id, best.p)} min.` : 'only the mess is open.') +
      (worst && worst !== best && level(worst.p) !== 'q' ? ` ${worst.name} is ${LEVEL[level(worst.p)].toLowerCase()}, about ${waitMin(worst.id, worst.p)} min.` : '') +
      (mess ? ` The mess has about ${SEATS_FREE(mess.p)} seats free.` : '');
  }
  $('#summary').textContent = sum;
}
const SEATS_FREE = p => Math.max(0, 240 - Math.round(240*p/100));
$('#when-chips').addEventListener('click', e => { const b = e.target.closest('[data-when]'); if(!b) return; sel = b.dataset.when === 'now' ? null : Number(b.dataset.when); renderCrowds(); });
$('#when-range').addEventListener('input', e => { sel = Number(e.target.value); renderCrowds(); });
$('#cboard').addEventListener('click', e => {
  const st = e.target.closest('[data-strip]'); if(!st) return;
  const rect = st.getBoundingClientRect(), x = e.clientX ? (e.clientX - rect.left)/rect.width : 0.5;
  sel = Math.min(1305, Math.max(420, Math.round((420 + x*900)/15)*15)); renderCrowds();
});
$('#rp-place').innerHTML = ROWS.map(([id,name]) => `<option value="${id}">${esc(name)}</option>`).join('');
document.querySelector('.report').addEventListener('click', e => {
  const b = e.target.closest('[data-rep]'); if(!b) return; const id = $('#rp-place').value;
  if(usual(id, mod()) == null){ $('#rp-l').textContent = 'That place is shut right now. Report again when it opens.'; return; }
  const r = LS.get('reps', []).filter(x => Date.now() - x.at < 6*3600000); r.push({p:id, v:b.dataset.rep, at:Date.now()}); LS.set('reps', r);
  sel = null; $('#rp-l').textContent = 'Thanks. Your report counts for the next 20 minutes.'; renderCrowds();
});

