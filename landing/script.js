// 1. Jam.dev-inspired Animated Hero Pill-Word Switcher
const HERO_WORDS = [
  { word: 'notes', icon: '✦', bg: '#cee3ff', badge: '#2f7cf6', ink: '#163a70' },
  { word: 'curation', icon: '✿', bg: '#ebd5ff', badge: '#9333ea', ink: '#4c1d95' },
  { word: 'vault AI', icon: '⚡', bg: '#d2ffb2', badge: '#16a34a', ink: '#14532d' },
  { word: 'canvas', icon: '❖', bg: '#cafffc', badge: '#0891b2', ink: '#164e63' },
];

const pillEl = document.getElementById('heroWordPill');
const textEl = document.getElementById('heroWordText');
const iconEl = document.getElementById('heroWordIcon');

if (pillEl && textEl && iconEl) {
  let idx = 0;
  window.setInterval(() => {
    idx = (idx + 1) % HERO_WORDS.length;
    const item = HERO_WORDS[idx];
    pillEl.classList.add('is-swapping');
    window.setTimeout(() => {
      textEl.textContent = item.word;
      iconEl.textContent = item.icon;
      pillEl.style.background = item.bg;
      pillEl.style.color = item.ink;
      iconEl.style.background = item.badge;
      pillEl.classList.remove('is-swapping');
    }, 180);
  }, 2400);
}

// 2. Interactive Dock-Mode Screenshot Switcher in Hero Window
const tabs = document.querySelectorAll('.window-tab');
const shotImg = document.getElementById('heroShotImg');
const shotCaption = document.getElementById('heroShotCaption');

tabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    const src = btn.getAttribute('data-shot');
    const caption = btn.getAttribute('data-caption');
    if (!src || !shotImg) return;
    tabs.forEach((t) => t.classList.remove('is-active'));
    btn.classList.add('is-active');
    shotImg.style.opacity = '0.35';
    window.setTimeout(() => {
      shotImg.setAttribute('src', src);
      if (shotCaption && caption) shotCaption.textContent = caption;
      shotImg.style.opacity = '1';
    }, 120);
  });
});

// 3. Interactive Potion Icon Picker in Personalization Card
const potionBtns = document.querySelectorAll('.potion-pick');
const potionLabel = document.getElementById('selectedPotionLabel');

potionBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    potionBtns.forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    const name = btn.getAttribute('data-potion');
    if (potionLabel && name) potionLabel.textContent = name;
  });
});
