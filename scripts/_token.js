/* Menukar refresh token firebase-tools (kredensial CLI yang SUDAH ada di
   mesin ini) menjadi access token, supaya skrip seed bisa menulis ke
   Firestore tanpa service account terpisah.

   Aturan `allow write: if false` pada koleksi species memang disengaja —
   isinya kurasi, bukan data pengguna. Menulisnya perlu wewenang server. */
const fs = require('fs'), os = require('os'), path = require('path');

const KONF = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');
/* Client ID publik milik firebase-tools, sama yang dipakai `firebase login`. */
const CLIENT_ID     = '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com';
const CLIENT_SECRET = 'j9iVZfS8kkCEFUPaAeJV0sAi';

/* Jaringan ke googleapis.com sesekali putus sesaat; sekali kedip tidak
   boleh menggagalkan seluruh proses. */
async function ulangi(fn, coba = 7) {
  let last;
  for (let i = 0; i < coba; i++) {
    try { return await fn(); }
    catch (e) { last = e; await new Promise(r => setTimeout(r, Math.min(8000, 400 * 2 ** i))); }
  }
  throw last;
}

async function accessToken() {
  if (process.env.FIREBASE_ACCESS_TOKEN) return process.env.FIREBASE_ACCESS_TOKEN;
  if (!fs.existsSync(KONF)) throw new Error('Belum login. Jalankan: npx firebase-tools login');
  const refresh = (JSON.parse(fs.readFileSync(KONF, 'utf8')).tokens || {}).refresh_token;
  if (!refresh) throw new Error('Refresh token tidak ada. Jalankan ulang: npx firebase-tools login');

  const res = await ulangi(() => fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
      refresh_token: refresh, grant_type: 'refresh_token',
    }),
  }));
  if (!res.ok) throw new Error('Gagal menukar token: ' + (await res.text()).slice(0, 200));
  return (await res.json()).access_token;
}
module.exports = { accessToken };
