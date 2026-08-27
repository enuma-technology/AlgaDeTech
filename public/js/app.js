/* ================================================================
   AlgaDeTech — Shared App Utilities
   Include on every page. No Firebase dependency required.
   ================================================================ */

/* ── Theme management ────────────────────────────── */
const THEMES = ['light-neuro', 'dark-neuro', 'glass'];

const THEME_COLORS = {
  'light-neuro': { accent: '#339966', accent2: '#66cc99', muted: '#5b8c72' },
  'dark-neuro':  { accent: '#66cc99', accent2: '#99ddbb', muted: '#6dc494' },
  'glass':       { accent: '#66cc99', accent2: '#d3feea', muted: '#6db890' }
};

function getTheme() {
  return localStorage.getItem('algadetech_theme') || 'light-neuro';
}

function setTheme(t) {
  if (!THEMES.includes(t)) return;
  localStorage.setItem('algadetech_theme', t);
  document.documentElement.setAttribute('data-theme', t);

  /* Update theme buttons */
  const map = { 'light-neuro': 'btn-ln', 'dark-neuro': 'btn-dn', 'glass': 'btn-gl' };
  Object.values(map).forEach(id => document.getElementById(id)?.classList.remove('on'));
  document.getElementById(map[t])?.classList.add('on');

  updateLordicons(t);
}

function initTheme() {
  const t = getTheme();
  document.documentElement.setAttribute('data-theme', t);
  const map = { 'light-neuro': 'btn-ln', 'dark-neuro': 'btn-dn', 'glass': 'btn-gl' };
  Object.values(map).forEach(id => document.getElementById(id)?.classList.remove('on'));
  document.getElementById(map[t])?.classList.add('on');
}

/* ── Sinkronisasi warna ikon ──────────────────────
   Ikon kini berupa SVG inline (<app-icon>, lihat js/icons.js) yang
   memakai `currentColor`, sehingga pewarnaan sepenuhnya ditangani CSS
   di components.css. Kedua fungsi ini dipertahankan karena dipanggil
   dari banyak halaman setelah render dinamis — cukup sebagai kait
   kompatibilitas yang tidak melakukan pekerjaan tambahan. */
function updateLordicons(_theme) { /* ditangani CSS */ }
function updateNavIcons(_theme)  { /* ditangani CSS */ }

/* ── Navigation ──────────────────────────────────── */
function initNav() {
  /* Mark active nav item based on current page filename */
  const page = location.pathname.split('/').pop() || 'index.html';
  const navMap = {
    'home.html':     '[data-nav="home"]',
    'map.html':      '[data-nav="map"]',
    'detect.html':   '[data-nav="detect"]',
    'literacy.html': '[data-nav="lit"]',
    'article.html':  '[data-nav="lit"]',
    'profile.html':  '[data-nav="profile"]'
  };
  const selector = navMap[page];
  if (selector) {
    document.querySelector(selector)?.classList.add('on');
  }
  updateNavIcons();
}

function navSet(el) {
  document.querySelectorAll('.nav-i').forEach(n => n.classList.remove('on'));
  el.classList.add('on');
  updateNavIcons();
}

/* ── Page transition ──────────────────────────────── */
function _wadahKonten() {
  return document.getElementById('cnt') || document.querySelector('.content');
}

/* Membatalkan pudar-keluar. Dipanggil setiap kali halaman ditampilkan,
   BUKAN hanya saat dimuat pertama kali. */
function resetTransition() {
  const cnt = _wadahKonten();
  if (!cnt) return;
  cnt.style.transition = '';
  cnt.style.opacity    = '';
  cnt.style.transform  = '';
}

function pageTransition(href) {
  const cnt = _wadahKonten();
  if (!cnt) { if (href) window.location.href = href; return; }
  cnt.style.transition = 'opacity .22s ease, transform .22s ease';
  cnt.style.opacity    = '0';
  cnt.style.transform  = 'scale(.97) translateY(10px)';
  setTimeout(() => { if (href) window.location.href = href; }, 240);

  /* Jaring pengaman: bila perpindahan tidak jadi terjadi (tautan yang
     sama, unduhan, atau pengguna membatalkan), halaman tidak boleh
     ditinggalkan dalam keadaan tak terlihat selamanya. */
  setTimeout(() => { if (document.visibilityState === 'visible') resetTransition(); }, 2000);
}

/* ── Kembali lewat tombol Back ─────────────────────────
   Peramban mengembalikan halaman dari bfcache BESERTA gaya inline-nya —
   termasuk `opacity: 0` dari animasi pudar-keluar tadi. Halamannya utuh,
   hanya tidak terlihat, sehingga tampak KOSONG. Ini terjadi persis saat
   membuka artikel dari Literasi lalu menekan Back.

   `pageshow` dipakai, bukan `DOMContentLoaded`: pemulihan dari bfcache
   TIDAK memicu DOMContentLoaded sama sekali. */
window.addEventListener('pageshow', resetTransition);
/* Sebagian peramban seluler memulihkan tab tanpa memicu pageshow. */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') resetTransition();
});

function navigate(href) {
  pageTransition(href);
}

/* ── Ripple ───────────────────────────────────────── */
function ripple(el, e) {
  const span   = document.createElement('span');
  const theme  = getTheme();
  const color  = theme === 'glass' ? 'rgba(255,255,255,.18)' : 'rgba(51,153,102,.14)';
  const rect   = el.getBoundingClientRect();
  const x      = e ? e.clientX - rect.left : rect.width  / 2;
  const y      = e ? e.clientY - rect.top  : rect.height / 2;
  span.style.cssText = `
    position:absolute;width:10px;height:10px;border-radius:50%;
    background:${color};left:${x}px;top:${y}px;
    transform:translate(-50%,-50%) scale(0);
    animation:rip .6s ease-out forwards;pointer-events:none;z-index:99`;
  if (!document.getElementById('rip-sty')) {
    const s = document.createElement('style');
    s.id = 'rip-sty';
    s.textContent = '@keyframes rip{to{transform:translate(-50%,-50%) scale(22);opacity:0}}';
    document.head.appendChild(s);
  }
  el.style.overflow = 'hidden';
  el.appendChild(span);
  setTimeout(() => span.remove(), 650);
}

/* Bind ripple to all .rip elements */
function bindRipples() {
  document.querySelectorAll('.rip').forEach(el =>
    el.addEventListener('click', e => ripple(el, e))
  );
}

/* ── Progress bar animation on load ──────────────── */
function animateBars() {
  document.querySelectorAll('.bar-fill').forEach(b => {
    const target = b.style.width || b.dataset.width;
    if (!target) return;
    b.style.width = '0';
    requestAnimationFrame(() => requestAnimationFrame(() => { b.style.width = target; }));
  });
}

/* ── Toast ────────────────────────────────────────── */
function showToast(msg, duration = 2800) {
  let t = document.querySelector('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), duration);
}

/* ── Format helpers ───────────────────────────────── */
function fmtDate(ts) {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function healthColor(score) {
  if (score >= 80) return '#1a8a55';
  if (score >= 60) return '#cc9900';
  if (score >= 40) return '#e07020';
  return '#cc3300';
}

function healthBadgeClass(label) {
  const map = { 'Baik': 'mb-good', 'Sedang': 'mb-warn', 'Kurang Baik': 'mb-bad', 'Perlu Perhatian': 'mb-bad' };
  return map[label] || 'mb-warn';
}

/* ── Avatar ────────────────────────────────────────
   Google login → tampilkan photoURL. Login email → huruf awal nama. */
function renderAvatar(el, user) {
  if (!el || !user) return;
  const name    = (user.displayName || 'Pengguna').trim();
  const initial = name.charAt(0).toUpperCase() || 'U';
  if (user.photoURL) {
    const img = document.createElement('img');
    img.src = user.photoURL;
    img.alt = name;
    img.referrerPolicy = 'no-referrer';
    img.style.cssText = 'width:100%;height:100%;border-radius:50%;object-fit:cover';
    img.onerror = () => { el.textContent = initial; };
    el.textContent = '';
    el.appendChild(img);
  } else {
    el.textContent = initial;
  }
}

/* ── Algie SVG (shared mascot) ─────────────────────
   Returns an SVG string. Call with size 'large'|'small'.
─────────────────────────────────────────────────── */
function algieSVG(size = 'large') {
  const [w, h, vb, suffix] = size === 'large'
    ? ['88', '88', '0 0 100 110', 'L']
    : ['46', '46', '0 0 50 55',   'S'];
  if (size === 'large') {
    return `<svg class="algie" width="${w}" height="${h}" viewBox="${vb}" fill="none">
  <defs><radialGradient id="bg${suffix}" cx="40%" cy="35%" r="65%">
    <stop offset="0%" stop-color="#99ddbb"/><stop offset="100%" stop-color="#2d8a5e"/>
  </radialGradient></defs>
  <ellipse cx="50" cy="60" rx="33" ry="38" fill="url(#bg${suffix})"/>
  <ellipse cx="43" cy="50" rx="10" ry="12" fill="rgba(255,255,255,.10)"/>
  <ellipse cx="41" cy="54" rx="8" ry="9" fill="white"/>
  <ellipse cx="59" cy="54" rx="8" ry="9" fill="white"/>
  <circle cx="42.5" cy="55.5" r="5" fill="#07301a"/>
  <circle cx="60.5" cy="55.5" r="5" fill="#07301a"/>
  <circle cx="44" cy="53.5" r="2" fill="white"/>
  <circle cx="62" cy="53.5" r="2" fill="white"/>
  <ellipse cx="34" cy="64" rx="5" ry="3" fill="rgba(255,160,160,.28)"/>
  <ellipse cx="66" cy="64" rx="5" ry="3" fill="rgba(255,160,160,.28)"/>
  <path d="M41 67 Q50 74 59 67" stroke="white" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  <line x1="50" y1="22" x2="50" y2="35" stroke="#2d8a5e" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M50 24 Q44 14 37 11 Q42 19 50 24" fill="#66cc99"/>
  <path d="M50 24 Q56 14 63 11 Q58 19 50 24" fill="#99ddbb"/>
  <path d="M17 57 Q10 48 13 38 Q18 48 23 54" fill="#66cc99" opacity=".85"/>
  <path d="M83 57 Q90 48 87 38 Q82 48 77 54" fill="#66cc99" opacity=".85"/>
</svg>`;
  } else {
    return `<svg class="algie-sm" width="${w}" height="${h}" viewBox="${vb}" fill="none">
  <defs><radialGradient id="mg${suffix}" cx="40%" cy="35%" r="65%">
    <stop offset="0%" stop-color="#99ddbb"/><stop offset="100%" stop-color="#2d8a5e"/>
  </radialGradient></defs>
  <ellipse cx="25" cy="31" rx="18" ry="22" fill="url(#mg${suffix})"/>
  <ellipse cx="20" cy="28" rx="5.5" ry="6" fill="white"/>
  <ellipse cx="30" cy="28" rx="5.5" ry="6" fill="white"/>
  <circle cx="21" cy="29" r="3.5" fill="#07301a"/>
  <circle cx="31" cy="29" r="3.5" fill="#07301a"/>
  <circle cx="22.5" cy="27.5" r="1.3" fill="white"/>
  <circle cx="32.5" cy="27.5" r="1.3" fill="white"/>
  <path d="M20 38 Q25 43 30 38" stroke="white" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  <line x1="25" y1="10" x2="25" y2="17" stroke="#2d8a5e" stroke-width="1.8"/>
  <path d="M25 11 Q21 5 17 3 Q21 8 25 11" fill="#66cc99"/>
  <path d="M25 11 Q29 5 33 3 Q29 8 25 11" fill="#99ddbb"/>
</svg>`;
  }
}

/* ── Keadaan kosong lawan keadaan gagal ───────────────
   Dulu keduanya sama-sama tampil sebagai "Belum ada data", sehingga
   kegagalan memuat dari server terlihat persis seperti keadaan normal
   dan tidak ada yang tahu ada yang rusak. Sekarang dibedakan. */
function stateEmpty(icon, title, sub = '') {
  return `<div class="empty"><div class="empty-icon">${icon}</div>
    <div class="empty-title">${title}</div>
    ${sub ? `<div class="empty-sub">${sub}</div>` : ''}</div>`;
}

function stateError(pesan, onRetry = '') {
  return `<div class="empty"><div class="empty-icon">⚠️</div>
    <div class="empty-title">Gagal memuat data</div>
    <div class="empty-sub">${pesan}</div>
    ${onRetry ? `<button class="btn btn-ghost rip" onclick="${onRetry}">Coba lagi</button>` : ''}</div>`;
}

/* ── Boot ─────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNav();
  bindRipples();
  setTimeout(() => {
    updateLordicons(getTheme());
    animateBars();
  }, 300);
});
