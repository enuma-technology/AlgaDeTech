/* Menguji lapisan tampilan tanpa peramban.

   1. renderDatasheet() dan renderSpecies() dijalankan dari berkas HTML
      YANG ASLI dengan data sungguhan dari Firestore.
   2. Setiap kelas CSS yang dipakai halaman diperiksa apakah benar-benar
      terdefinisi di stylesheet yang halaman itu muat.

   Pemeriksaan (2) lahir dari bug nyata: .water-warn hanya ada di CSS
   inline detect.html, tetapi dipakai juga di article.html — sehingga
   peringatan racun tampil sebagai teks polos tanpa kotak merah, persis
   di tempat ia paling perlu terlihat.                                   */

const fs = require('fs'), path = require('path');
const AKAR = path.join(__dirname, '..');
const PUB  = path.join(AKAR, 'public');
const KEY  = 'AIzaSyBNz6UUZwyNSCpTenSe73vX8B5aTx4hMqc';

let gagal = 0;
const cek = (t, ok, d = '') => { console.log(`  ${ok ? 'OK  ' : 'GAGAL'} ${t}${d ? '  ' + d : ''}`); if (!ok) gagal++; };

/* ── 1. Render dengan DOM tiruan ──────────────────────────────── */
function muatHalaman(file, ekspor) {
  const html = fs.readFileSync(path.join(PUB, file), 'utf8');
  const js = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(m => !/type=/.test(m[1]) || /javascript/.test(m[1])).map(m => m[2]).join('\n');
  const DOM = {};
  const stub = `
    const DOM = arguments[0], _DB = arguments[1];
    const _el = id => ({ set textContent(v){DOM[id]=v}, get textContent(){return DOM[id]},
      set innerHTML(v){DOM[id]=v}, get innerHTML(){return DOM[id]},
      style:{}, classList:{add(){},remove(){},toggle(){}}, value:'' });
    const document = { getElementById:_el, title:'', querySelector:()=>null,
      querySelectorAll:()=>[], addEventListener:()=>{}, createElement:()=>({getContext:()=>({})}) };
    const window={}; const location={search:'',hostname:'x'}; const navigator={onLine:true};
    const bindRipples=()=>{}, updateLordicons=()=>{}, getTheme=()=>'x', animateBars=()=>{};
    const navigate=()=>{}, showToast=()=>{};
    const AuthService={requireAuth:()=>Promise.reject(new Error('n/a'))};
    const stateEmpty=(i,t)=>'<div class="empty">'+t+'</div>';
    const stateError=(m)=>'<div class="empty">'+m+'</div>';
    const DB=_DB; const fetch=()=>Promise.reject(new Error('luring'));
  `;
  return { DOM, buat: db => new Function(stub + js + `; return {${ekspor}};`)(DOM, db) };
}

async function ambilSpecies() {
  const url = `https://firestore.googleapis.com/v1/projects/algadetech/databases/(default)/documents/species?pageSize=200&key=${KEY}`;
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      const docs = (await r.json()).documents || [];
      return docs.map(d => {
        const f = { id: d.name.split('/').pop() };
        for (const [k, v] of Object.entries(d.fields || {})) {
          f[k] = v.booleanValue !== undefined ? v.booleanValue
               : v.integerValue !== undefined ? Number(v.integerValue) : Object.values(v)[0];
        }
        return f;
      }).filter(s => s.relevan !== false);
    } catch (e) {
      if (i >= 4) throw e;
      await new Promise(r => setTimeout(r, 600 * 2 ** i));
    }
  }
}

/* ── 2. Kelas CSS terpakai vs terdefinisi ─────────────────────── */
function kelasTerdefinisi(file) {
  const html = fs.readFileSync(path.join(PUB, file), 'utf8');
  let css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  for (const m of html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)) {
    const p = path.join(PUB, m[1]);
    if (fs.existsSync(p)) css += '\n' + fs.readFileSync(p, 'utf8');
  }
  return new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]));
}

function kelasTerpakai(file) {
  const html = fs.readFileSync(path.join(PUB, file), 'utf8');
  const out = new Set();
  for (const m of html.matchAll(/class="([^"$]*)"/g))
    m[1].split(/\s+/).filter(Boolean).forEach(c => out.add(c));
  /* class di dalam template literal: ambil bagian statisnya saja */
  for (const m of html.matchAll(/class="([^"]*)"/g))
    m[1].split('${')[0].split(/\s+/).filter(Boolean).forEach(c => out.add(c));
  return out;
}

(async () => {
  const db = await ambilSpecies();

  console.log('── Render datasheet (article.html) ────────────────');
  const A = muatHalaman('article.html', 'renderDatasheet');
  for (const [id, harusPeringatan] of [['g_microcystis', true], ['g_oscillatoria', true],
                                       ['g_navicula', false], ['g_spirogyra', false],
                                       ['g_cyclotella', false]]) {
    const sp = db.find(x => x.id === id);
    if (!sp) { cek(id, false, 'datasheet tidak ada'); continue; }
    Object.keys(A.DOM).forEach(k => delete A.DOM[k]);
    A.buat({}).renderDatasheet(sp);
    const body = A.DOM['art-body'] || '';
    const ada = /class="water-warn"/.test(body);
    cek(`${id.padEnd(16)} peringatan ${harusPeringatan ? 'ADA' : 'tidak ada'}`,
        ada === harusPeringatan);
    if (!harusPeringatan) {
      /* Kotak peringatan yang isinya "tidak ada racun" adalah bug. */
      cek(`${id.padEnd(16)} tidak memperingatkan kabar baik`,
          !/water-warn[\s\S]{0,120}Tidak diketahui/.test(body));
    }
    cek(`${id.padEnd(16)} judul & ciri terisi`,
        !!A.DOM['art-title'] && /Ciri di mikroskop/.test(body));
    /* Foto tanpa atribusi = melanggar syarat CC BY / CC BY-SA. */
    cek(`${id.padEnd(16)} foto tampil dengan atribusi`,
        /<img[^>]+img\/species\//.test(body) &&
        new RegExp(sp.fotoPembuat.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(body) &&
        body.includes(sp.fotoLisensi) &&
        body.includes('commons.wikimedia.org'));
  }

  console.log('\n── Render daftar (literacy.html) ──────────────────');
  const L = muatHalaman('literacy.html', 'renderSpecies,muatSpecies');
  const l = L.buat({ getSpeciesList: async () => db });
  await l.muatSpecies();
  const daftar = L.DOM['species-list'] || '';
  const nBaris = (daftar.match(/class="sp-item/g) || []).length;
  cek('30 baris dirender (20 mikro + 10 makro)', nBaris === 30, `${nBaris}`);
  cek('skala dibedakan di daftar',
      /butuh mikroskop/.test(daftar) && /terlihat mata telanjang/.test(daftar));
  cek('menuju halaman datasheet, bukan pencarian teks',
      daftar.includes('article.html?species=g_'));
  cek('menampilkan kelompok & ukuran', /Diatom/.test(daftar) && /µm/.test(daftar));
  cek('30 foto kecil dipakai, bukan emoji',
      (daftar.match(/<img class="sp-avatar"/g) || []).length === 30);

  console.log('\n── Kelas CSS dipakai tapi tidak terdefinisi ───────');
  /* Kelas yang memang diberikan lewat JS di luar atribut class, atau
     milik pustaka pihak ketiga, dikecualikan agar tidak jadi derau. */
  const ABAIKAN = new Set(['leaflet', 'ldi-acc', 'fire', 'show', 'active', 'earned', 'locked']);
  /* sample-ui.html adalah halaman pratinjau yang berdiri sendiri: ia
     sengaja hanya memakai <style> inline, tidak memuat stylesheet
     bersama, dan tidak ditaut dari halaman mana pun. */
  const LEWATI = new Set(['sample-ui.html']);
  for (const file of fs.readdirSync(PUB).filter(f => f.endsWith('.html') && !LEWATI.has(f))) {
    const def = kelasTerdefinisi(file), pakai = kelasTerpakai(file);
    const hilang = [...pakai].filter(c => !def.has(c) && !ABAIKAN.has(c) && !c.startsWith('leaflet'));
    cek(file.padEnd(16), hilang.length === 0, hilang.length ? hilang.join(', ') : '');
  }

  console.log(gagal ? `\n  ${gagal} GAGAL` : '\n  SEMUA LULUS');
  process.exit(gagal ? 1 : 0);
})();
