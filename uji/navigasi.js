/* Menguji pageTransition() dan pemulihannya dari public/js/app.js YANG ASLI.

   Bug nyata: membuka artikel dari Literasi lalu menekan Back menampilkan
   halaman KOSONG. Halamannya sebenarnya utuh — pudar-keluar menyetel
   `opacity: 0` sebagai gaya inline, dan peramban memulihkan halaman dari
   bfcache BESERTA gaya inline itu.                                      */

const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');

let gagal = 0;
const cek = (t, ok, d = '') => { console.log(`  ${ok ? 'OK  ' : 'GAGAL'} ${t}${d ? '  ' + d : ''}`); if (!ok) gagal++; };

/* DOM tiruan seperlunya: satu wadah konten, pencatat pendengar peristiwa,
   dan location yang bisa diperiksa. */
function halaman({ visible = 'visible' } = {}) {
  const cnt = { style: { transition: '', opacity: '', transform: '' } };
  const pendengar = { window: {}, document: {} };
  const loc = { href: 'literacy.html' };
  const timer = [];
  const stub = `
    const _s = arguments[0];
    const document = {
      getElementById: () => _s.cnt, querySelector: () => _s.cnt,
      querySelectorAll: () => [], createElement: () => ({ style: {}, classList:{add(){},remove(){}} }),
      documentElement: { setAttribute(){}, getAttribute:()=>null, style:{} },
      body: { appendChild(){} },
      get visibilityState() { return _s.visible; },
      addEventListener: (n, f) => { _s.pendengar.document[n] = f; },
    };
    const window = {
      addEventListener: (n, f) => { _s.pendengar.window[n] = f; },
      get location() { return _s.loc; },
      matchMedia: () => ({ matches: false, addEventListener(){} }),
    };
    const location = _s.loc;
    const localStorage = { getItem: () => null, setItem(){} };
    const setTimeout = (f, ms) => { _s.timer.push([ms, f]); return _s.timer.length; };
    const clearTimeout = () => {};
    const requestAnimationFrame = (f) => f();
    const navigator = { onLine: true };
  `;
  /* Sengaja HANYA pageTransition yang diekspor. Pemulihannya diuji lewat
     pendengar peristiwa yang benar-benar terpasang, bukan lewat nama
     fungsi — sehingga uji ini tetap berjalan pada kode yang belum
     diperbaiki dan GAGAL dengan jelas, bukan mati dengan ReferenceError. */
  const M = new Function(stub + SRC + `
    ; return { pageTransition };`)({ cnt, pendengar, loc, timer, visible });
  return { M, cnt, pendengar, loc,
           /* Jalankan timer yang jatuh temponya <= ms */
           majuWaktu: ms => timer.filter(([t]) => t <= ms).forEach(([, f]) => f()) };
}

console.log('── Pudar-keluar memang menyembunyikan halaman ─────');
{
  const h = halaman();
  h.M.pageTransition('article.html?id=a1');
  cek('opacity disetel 0 saat pindah', h.cnt.style.opacity === '0');
  cek('transform disetel', h.cnt.style.transform.includes('scale'));
  h.majuWaktu(240);
  cek('pindah ke halaman tujuan', h.loc.href === 'article.html?id=a1', h.loc.href);
}

console.log('\n── Kembali lewat Back: halaman terlihat lagi ──────');
{
  const h = halaman();
  h.M.pageTransition('article.html?id=a1');       // Literasi memudar
  cek('sebelum kembali: tidak terlihat', h.cnt.style.opacity === '0');

  /* Peramban memulihkan dari bfcache: pageshow terpicu, DOMContentLoaded
     TIDAK. Kalau pemulihannya dipasang di DOMContentLoaded, bug ini tetap. */
  cek('pendengar pageshow terpasang', typeof h.pendengar.window.pageshow === 'function');
  h.pendengar.window.pageshow?.({ persisted: true });
  cek('opacity dikembalikan', h.cnt.style.opacity === '');
  cek('transform dikembalikan', h.cnt.style.transform === '');
  cek('transition dibersihkan', h.cnt.style.transition === '');
}

console.log('\n── Tab dipulihkan tanpa pageshow (seluler) ────────');
{
  const h = halaman();
  h.M.pageTransition('article.html?id=a1');
  cek('pendengar visibilitychange terpasang',
      typeof h.pendengar.document.visibilitychange === 'function');
  h.pendengar.document.visibilitychange?.();
  cek('opacity dikembalikan juga lewat jalur ini', h.cnt.style.opacity === '');
}

console.log('\n── Jaring pengaman: perpindahan tidak jadi ────────');
{
  const h = halaman();
  h.M.pageTransition('article.html?id=a1');
  h.majuWaktu(2000);                              // termasuk timer pengaman
  cek('halaman tidak ditinggalkan tak terlihat', h.cnt.style.opacity === '');
}
{
  const h = halaman({ visible: 'hidden' });
  h.M.pageTransition('article.html?id=a1');
  h.majuWaktu(2000);
  cek('tab tersembunyi tidak dipaksa tampil', h.cnt.style.opacity === '0');
}

console.log(gagal ? `\n  ${gagal} GAGAL` : '\n  SEMUA LULUS');
process.exit(gagal ? 1 : 0);
