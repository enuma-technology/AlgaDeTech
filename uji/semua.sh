#!/usr/bin/env bash
# Menjalankan SEMUA uji dan menilai dari KODE KELUAR, bukan dari teksnya.
#
# Ini bukan kerapian belaka. Pernah terjadi: harness kalibrasi mati karena
# galat sintaks, dan pemeriksaan `grep -c GAGAL` melaporkannya sebagai
# "0 gagal" — suite yang tidak jalan sama sekali terlihat seperti lulus.
set -u
cd "$(dirname "$0")/.."
gagal=0
jalankan() {
  printf '  %-26s ' "$1"
  if out=$(eval "$2" 2>&1); then
    echo "LULUS"
  else
    echo "GAGAL"
    echo "$out" | tail -12 | sed 's/^/      /'
    gagal=$((gagal + 1))
  fi
}

echo "── Uji AlgaDeTech ─────────────────────────────────"
jalankan "sintaks HTML"            'for f in public/*.html; do python3 -c "
import re,sys
s=open(\"$f\").read()
b=[m.group(2) for m in re.finditer(r\"<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>\", s, re.S)
   if \"type=\" not in m.group(1) or \"javascript\" in m.group(1)]
open(\"/tmp/_cek.js\",\"w\").write(\"\n\".join(b))
" && node --check /tmp/_cek.js || exit 1; done'
jalankan "modul JS"                'node -e "
const f=require(\"fs\");
for (const p of [\"public/js/vision.js\",\"public/js/db.js\",\"public/js/supabase.js\",\"public/js/app.js\"])
  new Function(f.readFileSync(p,\"utf8\"));
new Function(f.readFileSync(\"public/sw.js\",\"utf8\"));"'
jalankan "navigasi & transisi"     'node uji/navigasi.js'
jalankan "skor kesehatan"          'node uji/skor.js'
jalankan "datasheet"               'node uji/datasheet.js'
jalankan "tampilan"                'node uji/tampilan.js'
jalankan "riwayat"                 'node uji/riwayat.js'
jalankan "unggah foto"             'node uji/unggah.js'
jalankan "kalibrasi analisis air"  'python3 ml/kalibrasi/kalibrasi.py'

echo
if [ "$gagal" -eq 0 ]; then echo "  SEMUA LULUS"; else echo "  $gagal SUITE GAGAL"; fi
exit "$gagal"
