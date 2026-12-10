/* Hangry RVCE - Hostel Mess Menu & Photo Carousel */
/* ---------- mess menu interactive system ---------- */
let dayPick = today;
let mealPick = 0;
let currentLoadedPhoto = '';

function getServingMealIdx(m) {
  for (let i = 0; i < MEALS.length; i++) {
    if (m >= MEALS[i][1] && m < MEALS[i][2]) return i;
  }
  if (m < 435) return 0;
  if (m < 735) return 1;
  if (m < 990) return 2;
  if (m < 1170) return 3;
  return 0;
}

if (dayPick === today) {
  mealPick = getServingMealIdx(mod());
}

// Preload all mess photos in background for instant smooth hovering
function preloadMessPhotos() {
  const seen = new Set();
  MESS_DATA.forEach(d => {
    d.meals.forEach(m => {
      if (!seen.has(m.img)) {
        seen.add(m.img);
        const img = new Image();
        img.src = `assets/img/photo-${m.img}-960.webp`;
      }
    });
  });
}
setTimeout(preloadMessPhotos, 300);

function updateMessPhoto(dayIdx, mealIdx, isHover = false) {
  const photoEl = $('#mess-photo');
  const tagEl = $('#mess-caption-tag');
  const titleEl = $('#mess-caption-title');
  const descEl = $('#mess-caption-desc');
  if (!photoEl) return;

  const dayData = MESS_DATA[dayIdx];
  const meal = dayData.meals[mealIdx];
  const m = mod();
  const isNow = dayIdx === today && m >= MEALS[mealIdx][1] && m < MEALS[mealIdx][2];

  if (tagEl) {
    tagEl.textContent = isNow ? 'Serving now' : `${dayData.day} · ${meal.name}`;
    tagEl.className = 'mess__caption-tag' + (isNow ? ' is-now' : '');
  }
  if (titleEl) titleEl.textContent = meal.highlight || meal.name;
  if (descEl) descEl.textContent = meal.items;

  const targetSrc = `assets/img/photo-${meal.img}-960.webp`;
  if (currentLoadedPhoto === targetSrc) return;
  currentLoadedPhoto = targetSrc;

  photoEl.classList.add('is-switching');
  const loader = new Image();
  loader.onload = () => {
    photoEl.src = targetSrc;
    photoEl.alt = meal.alt;
    requestAnimationFrame(() => {
      photoEl.classList.remove('is-switching');
    });
  };
  loader.src = targetSrc;
}

function renderMess() {
  $('#days').innerHTML = DAYS.map((d, i) =>
    `<button type="button" class="chipbtn" data-day="${i}" aria-pressed="${i === dayPick}">${i === today ? 'Today' : d}</button>`
  ).join('');

  const m = mod();
  const dayData = MESS_DATA[dayPick];

  $('#meals').innerHTML = dayData.meals.map((meal, i) => {
    const isNow = dayPick === today && m >= MEALS[i][1] && m < MEALS[i][2];
    const isSelected = i === mealPick;
    return `
      <div class="mess__card ${isSelected ? 'active' : ''} ${isNow ? 'now' : ''}" data-meal="${i}" tabindex="0" role="button" aria-label="${meal.name}: ${esc(meal.items)}">
        <div class="mess__card-head">
          <h3>${meal.name} <small>from ${meal.time}</small></h3>
          ${isNow ? '<span class="badge-serving">Serving now</span>' : '<span class="badge-preview">Preview</span>'}
        </div>
        <p>${esc(meal.items)}</p>
      </div>
    `;
  }).join('');

  updateMessPhoto(dayPick, mealPick);
}

// Hover on day buttons to preview or click to select
$('#days').addEventListener('click', e => {
  const b = e.target.closest('[data-day]');
  if (!b) return;
  dayPick = Number(b.dataset.day);
  mealPick = dayPick === today ? getServingMealIdx(mod()) : 0;
  renderMess();
  $('#days [aria-pressed="true"]').focus();
});

$('#days').addEventListener('mouseover', e => {
  const b = e.target.closest('[data-day]');
  if (!b) return;
  const d = Number(b.dataset.day);
  const featuredMealIdx = d === today ? getServingMealIdx(mod()) : 0;
  updateMessPhoto(d, featuredMealIdx, true);
});

$('#days').addEventListener('mouseleave', () => {
  updateMessPhoto(dayPick, mealPick);
});

// Hover on meal cards to instantly view that meal's items and authentic photo
$('#meals').addEventListener('mouseover', e => {
  const card = e.target.closest('[data-meal]');
  if (!card) return;
  const idx = Number(card.dataset.meal);
  document.querySelectorAll('#meals .mess__card').forEach(c => c.classList.remove('active'));
  card.classList.add('active');
  updateMessPhoto(dayPick, idx, true);
});

$('#meals').addEventListener('mouseleave', () => {
  document.querySelectorAll('#meals .mess__card').forEach((c, i) => {
    c.classList.toggle('active', i === mealPick);
  });
  updateMessPhoto(dayPick, mealPick);
});

$('#meals').addEventListener('click', e => {
  const card = e.target.closest('[data-meal]');
  if (!card) return;
  mealPick = Number(card.dataset.meal);
  document.querySelectorAll('#meals .mess__card').forEach((c, i) => {
    c.classList.toggle('active', i === mealPick);
  });
  updateMessPhoto(dayPick, mealPick);
});

