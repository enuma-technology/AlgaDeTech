/* ================================================================
   AlgaDeTech — Datasheet 20 genus mikroalga

   Cakupannya sengaja dibuat SAMA PERSIS dengan 20 kelas di
   SPECIES_INDICATOR (functions/main.py) dan ml/data.yaml, supaya tidak
   ada kelas yang terdeteksi model tapi tak punya keterangan.

   Tingkat GENUS, bukan spesies. Navicula saja punya ribuan spesies yang
   dibedakan lewat ornamen dinding sel berukuran nanometer — hanya
   terlihat dengan mikroskop elektron. Menuliskan nama spesies seolah-olah
   pasti akan menyesatkan pengguna foldscope.

   `palmer` = Indeks Pencemaran Genus Alga (Palmer 1969), diambil dari
   makalah aslinya. Skala 1–5: makin tinggi makin TAHAN pencemaran
   organik. Genus yang tidak ada di daftar Palmer bernilai null, dan itu
   bukan berarti bersih — hanya berarti tidak dinilai.
   Ambang totalnya: >=20 tercemar berat, 15–19 kemungkinan tercemar.

   Sumber: AlgaeBase · Palmer (1969) · WHO Cyanobacterial toxins ·
           US EPA Health Effects Support Document (microcystins)
   ================================================================ */

const HIJAU = 'Alga Hijau', SIANO = 'Sianobakteri',
      DIATOM = 'Diatom',    EUGLENOID = 'Euglenoid';

/* Racun sianobakteri — dipisah supaya tidak terulang-ulang dan agar
   peringatannya konsisten di semua genus yang menghasilkannya. */
/* Ditandai EKSPLISIT, bukan ditebak dari kata pada teks. Versi pertama
   mencocokkan kata "racun" pada `risiko`, dan kalimat "tidak menghasilkan
   racun" ikut kena — sehingga halaman Navicula menampilkan kotak
   peringatan merah yang isinya justru kabar baik. */
const RISIKO_HEPATO =
  'Dapat menghasilkan mikrosistin, racun perusak hati. WHO menetapkan ' +
  'batas 1 µg/L untuk air minum. Jangan diminum, jangan dipakai mandi, ' +
  'dan jauhkan ternak serta hewan peliharaan saat air tampak seperti ' +
  'cat hijau tumpah.';
const RISIKO_NEURO =
  'Sebagian galur menghasilkan anatoksin (racun saraf) dan/atau ' +
  'mikrosistin. Hindari kontak langsung saat terjadi mekar; anjing yang ' +
  'minum air bermekar sianobakteri dapat mati dalam hitungan jam.';
const TANPA_RISIKO = 'Tidak diketahui menghasilkan racun bagi manusia.';

const DATASHEET = [
  /* ── Alga hijau ──────────────────────────────────────────── */
  {
    id: 'g_chlorella', name: 'Chlorella sp.', namaLokal: 'Klorela',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Trebouxiophyceae',
    emoji: '🟠', status: 'Toleran, kosmopolit', indicator: 'sedang', palmer: 3,
    ukuranUm: '2–10 µm',
    ciri: 'Bola tunggal sangat kecil, hijau rata tanpa ekor atau bulu ' +
          'getar, tidak bergerak. Sering tampak seperti titik-titik hijau ' +
          'seragam. Perlu perbesaran tinggi (400x).',
    habitat: 'Air tawar apa saja — kolam, sungai, bahkan air limbah.',
    arti: 'Sering disalahpahami sebagai penanda air bersih. Indeks Palmer ' +
          'memberinya 3, artinya cukup TAHAN pencemaran organik; ia ' +
          'bahkan dipakai dalam pengolahan air limbah. Kehadirannya saja ' +
          'tidak membuktikan air bersih — yang bermakna adalah bila ia ' +
          'mendominasi bersama Euglena dan Oscillatoria.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Mikroalga hijau bersel tunggal paling umum di dunia, sangat ' +
          'kecil dan sangat tahan banting. Dibudidayakan untuk pangan dan ' +
          'suplemen.',
  },
  {
    id: 'g_scenedesmus', name: 'Scenedesmus sp.', namaLokal: 'Senedesmus',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Chlorophyceae',
    emoji: '🟠', status: 'Toleran pencemaran', indicator: 'sedang', palmer: 4,
    ukuranUm: 'sel 5–20 µm, koloni 20–60 µm',
    ciri: 'Koloni datar berisi 2, 4, atau 8 sel lonjong yang berjajar ' +
          'rapat seperti gerbong kereta. Sel di ujung sering berduri ' +
          'panjang. Bentuk berjajar ini sangat khas dan mudah dikenali.',
    habitat: 'Kolam, danau, sungai; melimpah di air kaya nutrien.',
    arti: 'Skor Palmer 4 — termasuk paling tahan pencemaran organik. ' +
          'Dominasinya menandakan air kaya nitrogen dan fosfor, biasanya ' +
          'dari limbah domestik atau pupuk pertanian.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Alga hijau berkoloni yang jumlah selnya berubah menurut ' +
          'kondisi lingkungan — bisa 1, 2, 4, 8, sampai 16 sel.',
  },
  {
    id: 'g_ankistrodesmus', name: 'Ankistrodesmus sp.', namaLokal: 'Ankistrodesmus',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Chlorophyceae',
    emoji: '🟡', status: 'Toleran ringan', indicator: 'ringan', palmer: 2,
    ukuranUm: '20–100 µm panjang, 1–4 µm lebar',
    ciri: 'Sel sangat ramping seperti jarum atau bulan sabit, kadang ' +
          'melengkung atau terpuntir. Sering berkumpul membentuk berkas ' +
          'menyilang seperti tumpukan lidi.',
    habitat: 'Kolam dan danau yang agak subur.',
    arti: 'Kehadirannya wajar. Jumlah yang meningkat menandakan nutrien ' +
          'mulai naik, tapi belum sampai tingkat mengkhawatirkan.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Alga hijau bersel tunggal berbentuk jarum yang umum di ' +
          'perairan tawar.',
  },
  {
    id: 'g_pediastrum', name: 'Pediastrum sp.', namaLokal: 'Alga Roda',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Chlorophyceae',
    emoji: '🟡', status: 'Umum', indicator: 'ringan', palmer: null,
    ukuranUm: 'koloni 30–200 µm',
    ciri: 'Koloni pipih setebal satu sel, berbentuk cakram atau bintang, ' +
          'berisi 4–128 sel yang tersusun rapi. Sel tepi bertanduk dua ' +
          'seperti gigi gergaji. Salah satu alga paling indah dan paling ' +
          'mudah dikenali di bawah mikroskop.',
    habitat: 'Kolam, danau, dan sungai berarus lambat.',
    arti: 'Alga umum perairan tawar sedang. Melimpah bila nutrien naik, ' +
          'tetapi tidak menandakan pencemaran berat.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Koloni datar berbentuk roda atau bintang yang khas — sering ' +
          'dipakai sebagai contoh klasik di pelajaran biologi.',
  },
  {
    id: 'g_volvox', name: 'Volvox sp.', namaLokal: 'Volvoks',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Chlorophyceae',
    emoji: '🟡', status: 'Umum di air subur', indicator: 'ringan', palmer: null,
    ukuranUm: 'koloni 300–1000 µm (terlihat mata telanjang)',
    ciri: 'Bola berongga besar berisi ratusan hingga ribuan sel berbulu ' +
          'getar di permukaannya, BERGERAK BERPUTAR. Sering terlihat ' +
          'koloni anak di dalam bolanya. Cukup besar untuk terlihat ' +
          'sebagai titik hijau tanpa mikroskop.',
    habitat: 'Kolam dan genangan kaya nutrien, terutama musim hangat.',
    arti: 'Menandakan air tenang yang cukup subur. Bukan tanda bahaya, ' +
          'tetapi mekar Volvox berarti nutrien sedang berlimpah.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Koloni bola berputar yang menjadi ikon pelajaran biologi — ' +
          'salah satu contoh paling awal organisme multiseluler.',
  },
  {
    id: 'g_spirogyra', name: 'Spirogyra sp.', namaLokal: 'Lumut Sutra',
    kelompok: HIJAU, divisi: 'Charophyta', klass: 'Zygnematophyceae',
    emoji: '🟢', status: 'Indikator air bersih', indicator: 'bersih', palmer: null,
    ukuranUm: 'lebar benang 10–100 µm, panjang bisa sentimeter',
    ciri: 'Benang panjang tak bercabang dengan KLOROPLAS BERBENTUK PITA ' +
          'SPIRAL di dalam tiap sel — ciri ini tidak dimiliki alga lain ' +
          'dan langsung memastikan identifikasinya. Terasa licin berlendir ' +
          'bila dipegang.',
    habitat: 'Air tawar jernih yang mengalir pelan, kaya oksigen.',
    arti: 'Umumnya menandakan air yang cukup bersih dan beroksigen baik. ' +
          'Hamparan tebal di permukaan tetap perlu diperhatikan karena ' +
          'dapat menghalangi cahaya dan menurunkan oksigen saat membusuk.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Alga hijau berfilamen dengan kloroplas spiral yang khas — ' +
          'inilah "lumut" hijau licin yang sering terlihat di sungai.',
  },
  {
    id: 'g_closterium', name: 'Closterium sp.', namaLokal: 'Alga Bulan Sabit',
    kelompok: HIJAU, divisi: 'Charophyta', klass: 'Zygnematophyceae',
    emoji: '🟢', status: 'Indikator air bersih', indicator: 'bersih', palmer: 1,
    ukuranUm: '100–800 µm',
    ciri: 'Sel tunggal panjang melengkung seperti bulan sabit atau pisang, ' +
          'meruncing di kedua ujung, dengan garis tengah samar yang ' +
          'membagi dua. Di ujungnya sering terlihat butiran gips yang ' +
          'bergerak-gerak.',
    habitat: 'Rawa, kolam gambut, dan perairan tawar bersih agak asam.',
    arti: 'Skor Palmer 1 — desmid seperti ini PEKA terhadap pencemaran ' +
          'dan cenderung hilang lebih dulu saat air tercemar. ' +
          'Kehadirannya adalah kabar baik.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Desmid berbentuk bulan sabit, kelompok alga yang dikenal peka ' +
          'terhadap penurunan mutu air.',
  },
  {
    id: 'g_cosmarium', name: 'Cosmarium sp.', namaLokal: 'Kosmarium',
    kelompok: HIJAU, divisi: 'Charophyta', klass: 'Zygnematophyceae',
    emoji: '🟢', status: 'Indikator air bersih', indicator: 'bersih', palmer: null,
    ukuranUm: '20–150 µm',
    ciri: 'Sel tunggal yang terbagi jelas menjadi DUA BELAHAN SETANGKUP ' +
          'dengan lekukan sempit di tengah, seperti dua ginjal yang ' +
          'ditempelkan. Dilihat dari samping tampak lonjong.',
    habitat: 'Rawa, kolam gambut, danau bersih miskin nutrien.',
    arti: 'Sama seperti Closterium, desmid ini peka terhadap pencemaran. ' +
          'Keanekaragaman desmid yang tinggi menandakan ekosistem tawar ' +
          'yang masih terjaga.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Desmid setangkup dengan lekukan tengah yang khas; bentuknya ' +
          'sangat beragam antar spesies.',
  },

  /* ── Diatom ──────────────────────────────────────────────── */
  {
    id: 'g_navicula', name: 'Navicula sp.', namaLokal: 'Diatom Perahu',
    kelompok: DIATOM, divisi: 'Bacillariophyta', klass: 'Bacillariophyceae',
    emoji: '🟠', status: 'Indikator pencemaran organik', indicator: 'sedang', palmer: 3,
    ukuranUm: '10–100 µm',
    ciri: 'Bentuk perahu atau lensa yang setangkup, coklat keemasan ' +
          '(bukan hijau), dengan garis tengah lurus (rafe) dan lurik ' +
          'halus melintang. Merayap perlahan di permukaan.',
    habitat: 'Menempel di batu, lumpur, dan tumbuhan; air tawar hingga payau.',
    arti: 'Skor Palmer 3. Navicula banyak dipakai sebagai indikator ' +
          'pencemaran organik dan pengayaan nutrien. Beberapa spesies ' +
          'bertahan di zona paling tercemar tempat alga lain sudah mati.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Diatom berbentuk perahu, salah satu genus paling melimpah dan ' +
          'paling sering dipakai dalam penilaian mutu air.',
  },
  {
    id: 'g_nitzschia', name: 'Nitzschia sp.', namaLokal: 'Nitzschia',
    kelompok: DIATOM, divisi: 'Bacillariophyta', klass: 'Bacillariophyceae',
    emoji: '🟠', status: 'Toleran pencemaran', indicator: 'sedang', palmer: 3,
    ukuranUm: '20–150 µm',
    ciri: 'Sel ramping memanjang, coklat keemasan, dengan deretan titik ' +
          '(fibula) di sepanjang SATU sisi tepi — tidak di tengah seperti ' +
          'Navicula. Sering sedikit melengkung seperti huruf S.',
    habitat: 'Air tawar sampai laut; melimpah di perairan kaya bahan organik.',
    arti: 'Termasuk diatom paling tahan pencemaran. Dominasi Nitzschia ' +
          'bersama Navicula adalah pola khas air yang menerima limbah ' +
          'organik.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Diatom ramping yang sangat toleran, umum di perairan tercemar ' +
          'bahan organik.',
  },
  {
    id: 'g_pinnularia', name: 'Pinnularia sp.', namaLokal: 'Pinnularia',
    kelompok: DIATOM, divisi: 'Bacillariophyta', klass: 'Bacillariophyceae',
    emoji: '🟡', status: 'Umum di air asam', indicator: 'ringan', palmer: null,
    ukuranUm: '50–200 µm',
    ciri: 'Mirip Navicula tapi jauh lebih besar dan lurik melintangnya ' +
          'KASAR seperti tulang rusuk — bukan garis halus. Ujungnya ' +
          'membulat tumpul.',
    habitat: 'Rawa, gambut, dan perairan tawar yang cenderung asam.',
    arti: 'Umum di perairan bersih hingga sedang, terutama yang bersifat ' +
          'asam dan miskin kapur. Bukan penanda pencemaran.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Diatom besar dengan rusuk kasar yang mencolok — mudah dikenali ' +
          'bahkan dengan foldscope.',
  },
  {
    id: 'g_cyclotella', name: 'Cyclotella sp.', namaLokal: 'Diatom Cakram',
    kelompok: DIATOM, divisi: 'Bacillariophyta', klass: 'Mediophyceae',
    emoji: '🟢', status: 'Indikator air bersih', indicator: 'bersih', palmer: 1,
    ukuranUm: '5–50 µm',
    ciri: 'Cakram bundar seperti kancing atau kaleng pendek, coklat ' +
          'keemasan, dengan pola jari-jari di bagian tepi dan tengah yang ' +
          'polos. Dilihat dari samping tampak persegi panjang tipis.',
    habitat: 'Melayang di danau dan sungai jernih.',
    arti: 'Skor Palmer 1 — genus perairan bersih. Umum di danau yang ' +
          'masih jernih dan miskin nutrien.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Diatom bundar melayang yang khas perairan jernih.',
  },
  {
    id: 'g_melosira', name: 'Melosira sp.', namaLokal: 'Diatom Rantai',
    kelompok: DIATOM, divisi: 'Bacillariophyta', klass: 'Coscinodiscophyceae',
    emoji: '🟢', status: 'Umum, air bersih–sedang', indicator: 'bersih', palmer: 1,
    ukuranUm: 'sel 8–60 µm, rantai bisa ratusan µm',
    ciri: 'Sel berbentuk tabung atau tong yang tersambung ujung-ke-ujung ' +
          'membentuk RANTAI LURUS panjang, coklat keemasan. Seperti ' +
          'tumpukan koin yang berdiri.',
    habitat: 'Danau dan sungai; sering melimpah saat air dingin dan ' +
             'teraduk.',
    arti: 'Skor Palmer 1. Kehadirannya lumrah dan bukan tanda pencemaran; ' +
          'sering mekar secara alami saat air teraduk di musim hujan.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Diatom yang membentuk rantai panjang seperti untaian tong.',
  },

  /* ── Euglenoid ───────────────────────────────────────────── */
  {
    id: 'g_euglena', name: 'Euglena sp.', namaLokal: 'Euglena',
    kelompok: EUGLENOID, divisi: 'Euglenozoa', klass: 'Euglenophyceae',
    emoji: '🔴', status: 'Indikator pencemaran berat', indicator: 'eutrofik', palmer: 5,
    ukuranUm: '35–100 µm',
    ciri: 'Sel tunggal berbentuk gelendong yang BERENANG LINCAH dengan ' +
          'satu cambuk panjang, dan dapat memanjang-memendek seperti ' +
          'cacing. Ada BINTIK MATA MERAH di dekat pangkal cambuknya — ' +
          'ciri pemastian yang paling mudah.',
    habitat: 'Kolam, selokan, dan air kaya bahan organik.',
    arti: 'Skor Palmer 5 — TERTINGGI, bersama Oscillatoria. Mekar Euglena ' +
          'yang membuat air tampak hijau pekat hampir selalu berarti ' +
          'pencemaran organik berat, biasanya limbah domestik atau ' +
          'kotoran ternak.',
    toksik: false,
    risiko: 'Tidak menghasilkan racun, tetapi air tempatnya mekar biasanya ' +
            'mengandung bakteri tinja dan tidak layak untuk kontak langsung.',
    desc: 'Organisme peralihan antara tumbuhan dan hewan: berklorofil ' +
          'tetapi berenang aktif dan dapat memakan bahan organik.',
  },
  {
    id: 'g_phacus', name: 'Phacus sp.', namaLokal: 'Fakus',
    kelompok: EUGLENOID, divisi: 'Euglenozoa', klass: 'Euglenophyceae',
    emoji: '🟡', status: 'Kerabat Euglena', indicator: 'ringan', palmer: 2,
    ukuranUm: '20–100 µm',
    ciri: 'Sel PIPIH seperti daun atau sendok dengan ekor lurus kaku di ' +
          'ujung belakang. Bentuknya kaku, tidak berubah-ubah seperti ' +
          'Euglena. Berputar saat berenang.',
    habitat: 'Kolam dan genangan kaya bahan organik.',
    arti: 'Skor Palmer 2, lebih rendah dari Euglena. Kehadirannya ' +
          'menandakan nutrien organik cukup tinggi, tetapi tidak sekuat ' +
          'peringatan Euglena.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Euglenoid pipih berekor, kerabat dekat Euglena yang lebih kaku ' +
          'bentuknya.',
  },

  /* ── Kriptofit ───────────────────────────────────────────── */
  {
    id: 'g_cryptomonas', name: 'Cryptomonas sp.', namaLokal: 'Kriptomonas',
    kelompok: 'Kriptofit', divisi: 'Cryptophyta', klass: 'Cryptophyceae',
    emoji: '🟠', status: 'Umum di air subur', indicator: 'sedang', palmer: null,
    ukuranUm: '10–50 µm',
    ciri: 'Sel lonjong pipih dengan ujung depan miring terpotong, ' +
          'berenang cepat dengan dua cambuk tidak sama panjang. Warnanya ' +
          'sering coklat kemerahan atau zaitun, bukan hijau murni.',
    habitat: 'Danau dan kolam; tahan cahaya redup sehingga sering di lapisan dalam.',
    arti: 'Umum di perairan sedang sampai subur. Melimpah saat nutrien ' +
          'naik, tetapi bukan penanda pencemaran berat.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'Alga bercambuk dua yang berenang cepat, penting sebagai pakan ' +
          'zooplankton.',
  },

  /* ── Sianobakteri ────────────────────────────────────────── */
  {
    id: 'g_microcystis', name: 'Microcystis sp.', namaLokal: 'Mikrosistis',
    kelompok: SIANO, divisi: 'Cyanobacteria', klass: 'Cyanophyceae',
    emoji: '🔴', status: '⚠️ Berpotensi TOKSIK', indicator: 'eutrofik', palmer: null,
    ukuranUm: 'sel 3–7 µm, koloni bisa >1 mm',
    ciri: 'Koloni tak beraturan berisi RATUSAN SEL BULAT KECIL yang ' +
          'berdesakan dalam selubung lendir bening, seperti telur katak ' +
          'atau kerumunan gelembung. Warna hijau kebiruan. Di permukaan ' +
          'air tampak seperti CAT HIJAU TUMPAH atau bubur.',
    habitat: 'Danau, waduk, dan sungai lambat yang kaya fosfor, saat panas.',
    arti: 'Penanda eutrofikasi berat. Mekarnya menghabiskan oksigen saat ' +
          'membusuk sehingga ikan mati massal. Genus sianobakteri paling ' +
          'sering menyebabkan keracunan air di dunia.',
    toksik: true, risiko: RISIKO_HEPATO,
    desc: 'Sianobakteri pembentuk mekar paling terkenal, penghasil utama ' +
          'mikrosistin — racun hati yang menjadi perhatian kesehatan ' +
          'masyarakat di seluruh dunia.',
  },
  {
    id: 'g_anabaena', name: 'Anabaena / Dolichospermum sp.', namaLokal: 'Anabaena',
    kelompok: SIANO, divisi: 'Cyanobacteria', klass: 'Cyanophyceae',
    emoji: '🔴', status: '⚠️ Berpotensi TOKSIK', indicator: 'eutrofik', palmer: null,
    ukuranUm: 'sel 4–10 µm, benang ratusan µm',
    ciri: 'Benang sel bulat berderet seperti KALUNG MANIK-MANIK. Di ' +
          'antaranya ada sel yang lebih besar dan pucat: heterosista ' +
          '(pengikat nitrogen) dan akineta (spora). Kalung manik + ' +
          'heterosista adalah ciri pemastiannya.',
    habitat: 'Danau dan waduk kaya nutrien, terutama saat air tenang dan hangat.',
    arti: 'Mampu mengikat nitrogen dari udara, sehingga tetap mekar walau ' +
          'nitrogen di air rendah — asal fosfornya tinggi. Karena itu ' +
          'pengendalian fosfor lebih menentukan daripada nitrogen.',
    toksik: true, risiko: RISIKO_NEURO,
    desc: 'CATATAN TAKSONOMI: sejak Wacklin dkk. (2009), spesies Anabaena ' +
          'yang MELAYANG dan membentuk mekar dipindahkan ke genus ' +
          'Dolichospermum; nama Anabaena kini hanya untuk jenis yang ' +
          'menempel di dasar. Sebagian besar yang dijumpai saat mekar di ' +
          'danau sebenarnya Dolichospermum.',
  },
  {
    id: 'g_oscillatoria', name: 'Oscillatoria sp.', namaLokal: 'Oskilatoria',
    kelompok: SIANO, divisi: 'Cyanobacteria', klass: 'Cyanophyceae',
    emoji: '🔴', status: '⚠️ Pencemaran berat', indicator: 'berat', palmer: 5,
    ukuranUm: 'lebar benang 5–50 µm',
    ciri: 'Benang lurus tak bercabang tanpa selubung, tersusun dari cakram ' +
          'pipih rapat, hijau kebiruan sampai kecoklatan. TIDAK punya ' +
          'heterosista. Bila diamati sabar, benangnya BERGOYANG ' +
          'perlahan — dari sinilah namanya.',
    habitat: 'Selokan, kolam tercemar, lumpur dasar, air limbah.',
    arti: 'Skor Palmer 5 — TERTINGGI bersama Euglena. Dominasinya adalah ' +
          'bukti kuat pencemaran organik berat dan oksigen rendah.',
    toksik: true, risiko: RISIKO_NEURO,
    desc: 'Sianobakteri berfilamen yang bergoyang, salah satu penanda ' +
          'pencemaran organik paling andal.',
  },
  {
    id: 'g_spirulina', name: 'Spirulina sp.', namaLokal: 'Spirulina',
    kelompok: SIANO, divisi: 'Cyanobacteria', klass: 'Cyanophyceae',
    emoji: '🟠', status: 'Air alkali/asin', indicator: 'sedang', palmer: null,
    ukuranUm: 'lebar benang 1–5 µm, spiral 10–60 µm',
    ciri: 'Benang tunggal yang terpilin rapat menjadi SPIRAL atau per, ' +
          'hijau kebiruan. Spiralnya rapat dan teratur — berbeda dari ' +
          'kloroplas spiral Spirogyra yang berada DI DALAM sel benang ' +
          'lurus.',
    habitat: 'Danau alkali dan payau; tahan pH tinggi.',
    arti: 'Menandakan air cenderung basa atau agak asin. Bukan penanda ' +
          'pencemaran organik.',
    toksik: false, risiko: TANPA_RISIKO,
    desc: 'CATATAN TAKSONOMI: "spirulina" yang dijual sebagai suplemen ' +
          'BUKAN genus Spirulina, melainkan Arthrospira — dan galur ' +
          'komersialnya sejak 2019 dipisahkan lagi ke genus Limnospira. ' +
          'Spirulina sejati adalah genus berbeda yang tidak dibudidayakan ' +
          'untuk pangan.',
  },
];

module.exports = { DATASHEET };
