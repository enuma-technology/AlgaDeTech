/* ================================================================
   AlgaDeTech — Datasheet alga MAKRO (rumput laut) perairan Indonesia

   Terpisah dari datasheet-alga.js karena skalanya berbeda secara
   mendasar, dan itu menentukan alat yang dipakai:

     mikro  5–50 µm   → HANYA terlihat lewat foldscope/mikroskop
     makro  cm–meter  → terlihat mata telanjang, jadi BISA dari foto HP

   Pemisahan ini bukan kerapian belaka: Chlorella (2–10 µm) tidak akan
   pernah bisa dikenali dari foto HP betapa pun bagus kameranya, sedangkan
   Ulva (10–30 cm) justru paling wajar difoto begitu.

   Genus dipilih berdasarkan yang dominan di perairan Indonesia menurut
   KKP dan tinjauan sistematis keanekaragaman rumput laut Indonesia
   (325 spesies: 167 merah, 103 hijau, 55 coklat).
   ================================================================ */

const HIJAU  = 'Alga Hijau', COKLAT = 'Alga Coklat', MERAH = 'Alga Merah';

const DATASHEET_MAKRO = [
  /* ── Chlorophyta — alga hijau ─────────────────────────────── */
  {
    id: 'm_ulva', name: 'Ulva sp.', namaLokal: 'Selada Laut',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Ulvophyceae',
    skala: 'makro', bentuk: 'lembaran',
    emoji: '🥬', status: 'Indikator nutrien tinggi', indicator: 'sedang',
    palmer: null, toksik: false,
    ukuranUm: '10–30 cm',
    ciri: 'LEMBARAN tipis hijau terang seperti daun selada, tepinya ' +
          'bergelombang, tembus cahaya. Hanya setebal dua lapis sel ' +
          'sehingga terasa licin dan mudah sobek.',
    habitat: 'Zona pasang surut berbatu, tambak, dan muara di seluruh Indonesia.',
    arti: 'Tumbuh subur saat air kaya nitrogen. Hamparan Ulva yang meluas ' +
          '("pasang hijau") adalah tanda pencemaran nutrien dari limbah ' +
          'domestik atau pupuk — sama seperti mekar alga di air tawar.',
    risiko: 'Aman dan biasa dimakan. Tapi Ulva dari perairan tercemar ' +
            'dapat menimbun logam berat, jadi jangan dipanen dari muara ' +
            'dekat pembuangan limbah.',
    manfaat: 'Dimakan sebagai sayur dan bahan salad; pakan ternak.',
    desc: 'Rumput laut hijau paling mudah dikenali: lembaran tipis seperti ' +
          'selada yang menempel di batu.',
  },
  {
    id: 'm_caulerpa', name: 'Caulerpa sp.', namaLokal: 'Anggur Laut / Latoh',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Ulvophyceae',
    skala: 'makro', bentuk: 'bercabang',
    emoji: '🍇', status: 'Bernilai pangan', indicator: 'bersih',
    palmer: null, toksik: false,
    ukuranUm: 'rimpang 10–50 cm, bulir 1–3 mm',
    ciri: 'Batang menjalar (stolon) mendatar dengan cabang tegak. Jenis ' +
          'yang terkenal berbulir bulat kecil berderet seperti ANGGUR ' +
          'MINI. Hijau cerah dan terasa kenyal.',
    habitat: 'Dasar berpasir dan berlumpur di perairan dangkal jernih, ' +
             'terutama Sulawesi, NTT, dan Bali.',
    arti: 'Menyukai perairan jernih dan tenang. Kehadirannya umumnya ' +
          'menandakan dasar perairan yang belum banyak terganggu.',
    risiko: 'Jenis pangan aman dimakan mentah. Sebagian jenis lain ' +
            'mengandung caulerpin yang bisa membuat mual bila banyak.',
    manfaat: 'Dimakan segar sebagai lawi-lawi atau latoh, khas Sulawesi ' +
             'Selatan dan NTT.',
    desc: 'CATATAN: seluruh rumpun Caulerpa sebenarnya SATU SEL raksasa ' +
          'tanpa sekat, dengan banyak inti — salah satu sel terbesar yang ' +
          'ada di alam.',
  },
  {
    id: 'm_halimeda', name: 'Halimeda sp.', namaLokal: 'Alga Uang Logam',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Ulvophyceae',
    skala: 'makro', bentuk: 'ruas-berkapur',
    emoji: '🪙', status: 'Pembentuk pasir', indicator: 'bersih',
    palmer: null, toksik: false,
    ukuranUm: 'rumpun 5–25 cm, ruas 0,5–2 cm',
    ciri: 'Rangkaian RUAS PIPIH seperti keping uang logam yang tersambung ' +
          'berantai. Terasa KERAS DAN KAPUR bila diremas — ini pembeda ' +
          'utamanya dari rumput laut hijau lain yang lunak.',
    habitat: 'Rataan terumbu dan padang lamun berpasir di seluruh Indonesia timur.',
    arti: 'Khas perairan jernih ber-terumbu. Kelimpahan yang menurun ' +
          'sering menyertai kerusakan terumbu karang.',
    risiko: 'Tidak beracun, tetapi terlalu berkapur untuk dimakan.',
    manfaat: 'Penghasil pasir putih terumbu — sebagian besar pasir pantai ' +
             'tropis berasal dari ruas Halimeda yang mati dan hancur.',
    desc: 'Alga hijau berkapur yang menjadi salah satu pembentuk pasir ' +
          'pantai tropis terbesar.',
  },
  {
    id: 'm_cladophora', name: 'Cladophora sp.', namaLokal: 'Lumut Benang',
    kelompok: HIJAU, divisi: 'Chlorophyta', klass: 'Ulvophyceae',
    skala: 'makro', bentuk: 'benang',
    emoji: '🧶', status: 'Indikator nutrien tinggi', indicator: 'sedang',
    palmer: null, toksik: false,
    ukuranUm: 'hamparan sampai puluhan cm',
    ciri: 'Hamparan BENANG hijau BERCABANG yang kusut seperti wol. ' +
          'Terasa KASAR dan agak kaku bila dipegang — berbeda dari ' +
          'Spirogyra yang licin berlendir.',
    habitat: 'Sungai, danau, tambak, dan pantai berbatu; tawar sampai asin.',
    arti: 'Hamparan tebal menandakan air kaya nitrogen dan fosfor. ' +
          'Saat membusuk ia menghabiskan oksigen dan dapat mematikan ikan.',
    risiko: 'Tidak beracun. Hamparan lebat berbahaya bagi ikan karena ' +
            'menguras oksigen pada malam hari.',
    manfaat: 'Jarang dimanfaatkan; umumnya dianggap gulma di tambak.',
    desc: 'Alga benang bercabang yang sering disangka Spirogyra — ' +
          'pembedanya cabang dan tekstur kasarnya.',
  },

  /* ── Phaeophyceae — alga coklat ───────────────────────────── */
  {
    id: 'm_sargassum', name: 'Sargassum sp.', namaLokal: 'Sargasum',
    kelompok: COKLAT, divisi: 'Ochrophyta', klass: 'Phaeophyceae',
    skala: 'makro', bentuk: 'bercabang',
    emoji: '🟤', status: 'Paling melimpah di Indonesia', indicator: 'bersih',
    palmer: null, toksik: false,
    ukuranUm: '0,5–3 m',
    ciri: 'Rumpun BERCABANG RIMBUN coklat kekuningan menyerupai semak. ' +
          'Punya bagian mirip daun bergerigi DAN gelembung udara bulat ' +
          'kecil (pneumatosista) yang membuatnya mengapung — gelembung ' +
          'itu ciri pemastiannya.',
    habitat: 'Menempel di batu dan karang mati, dari zona pasang surut ' +
             'sampai tubir berombak. Tersebar luas di seluruh Indonesia.',
    arti: 'Butuh substrat keras dan air jernih beroksigen. Hamparan ' +
          'Sargassum yang sehat menandakan terumbu yang masih baik, ' +
          'sekaligus menjadi tempat berlindung anak ikan.',
    risiko: 'Tidak beracun.',
    manfaat: 'Sumber alginat untuk industri; pupuk cair; pakan; bahan ' +
             'baku obat tradisional.',
    desc: 'Alga coklat paling melimpah di perairan Indonesia dan pembentuk ' +
          'hutan bawah laut yang penting bagi perikanan.',
  },
  {
    id: 'm_padina', name: 'Padina sp.', namaLokal: 'Alga Kipas',
    kelompok: COKLAT, divisi: 'Ochrophyta', klass: 'Phaeophyceae',
    skala: 'makro', bentuk: 'kipas',
    emoji: '🪭', status: 'Umum di rataan terumbu', indicator: 'bersih',
    palmer: null, toksik: false,
    ukuranUm: '5–15 cm',
    ciri: 'Lembaran berbentuk KIPAS atau corong dengan GARIS MELENGKUNG ' +
          'SEJAJAR di permukaannya, dan tepi atas yang menggulung. Sering ' +
          'berselaput kapur putih sehingga tampak keputihan.',
    habitat: 'Rataan terumbu dangkal dan batuan pasang surut.',
    arti: 'Khas perairan terumbu jernih. Bentuk kipasnya membuatnya ' +
          'paling mudah dikenali di antara semua alga coklat.',
    risiko: 'Tidak beracun.',
    manfaat: 'Diteliti sebagai sumber antioksidan dan pupuk hayati.',
    desc: 'Alga coklat berbentuk kipas dengan garis melengkung khas dan ' +
          'lapisan kapur tipis di permukaannya.',
  },
  {
    id: 'm_turbinaria', name: 'Turbinaria sp.', namaLokal: 'Turbinaria',
    kelompok: COKLAT, divisi: 'Ochrophyta', klass: 'Phaeophyceae',
    skala: 'makro', bentuk: 'bercabang',
    emoji: '🟫', status: 'Umum di substrat keras', indicator: 'bersih',
    palmer: null, toksik: false,
    ukuranUm: '10–40 cm',
    ciri: 'Batang tegak KAKU dengan bagian mirip daun berbentuk GASING ' +
          'atau segitiga bertepi bergerigi, tersusun spiral. Jauh lebih ' +
          'kaku dan tebal daripada Sargassum.',
    habitat: 'Karang mati, pecahan karang, dan batuan di daerah berombak.',
    arti: 'Menyukai substrat keras dan arus kuat. Sering tumbuh ' +
          'berdampingan dengan Sargassum.',
    risiko: 'Tidak beracun.',
    manfaat: 'Sumber alginat dan bahan pupuk organik.',
    desc: 'Alga coklat kaku bergasing yang kerap tertukar dengan ' +
          'Sargassum — pembedanya bentuk daun dan kekakuannya.',
  },
  {
    id: 'm_dictyota', name: 'Dictyota sp.', namaLokal: 'Alga Pita Coklat',
    kelompok: COKLAT, divisi: 'Ochrophyta', klass: 'Phaeophyceae',
    skala: 'makro', bentuk: 'pita-bercabang',
    emoji: '🟠', status: 'Umum di terumbu', indicator: 'sedang',
    palmer: null, toksik: false,
    ukuranUm: '5–20 cm',
    ciri: 'PITA PIPIH tipis yang bercabang selalu MENJADI DUA (dikotom) ' +
          'dengan lebar merata. Di dalam air sering memantulkan kilau ' +
          'BIRU-HIJAU IRIDESEN yang mencolok.',
    habitat: 'Terumbu karang dan batuan dangkal.',
    arti: 'Dapat melimpah berlebihan di terumbu yang tertekan dan ' +
          'bersaing dengan karang muda untuk ruang.',
    risiko: 'Tidak beracun, tetapi mengandung senyawa penangkal pemangsa ' +
            'sehingga jarang dimakan ikan.',
    manfaat: 'Diteliti untuk senyawa bioaktif antibakteri.',
    desc: 'Alga coklat berbentuk pita bercabang dua dengan kilau ' +
          'iridesen yang khas saat terendam.',
  },

  /* ── Rhodophyta — alga merah ──────────────────────────────── */
  {
    id: 'm_gracilaria', name: 'Gracilaria sp.', namaLokal: 'Sangu / Agar-agar',
    kelompok: MERAH, divisi: 'Rhodophyta', klass: 'Florideophyceae',
    skala: 'makro', bentuk: 'silindris',
    emoji: '🔴', status: 'Budidaya utama tambak', indicator: 'sedang',
    palmer: null, toksik: false,
    ukuranUm: '10–50 cm',
    ciri: 'Rumpun benang SILINDRIS ramping yang bercabang tidak beraturan, ' +
          'licin dan agak kenyal. Warnanya merah kecoklatan sampai hijau ' +
          'zaitun tergantung cahaya — warna bukan penanda yang andal.',
    habitat: 'Tambak air payau dan perairan pantai dangkal; banyak ' +
             'dibudidayakan di Jawa Timur dan Sulawesi.',
    arti: 'Tahan perubahan salinitas dan nutrien tinggi, sehingga cocok ' +
          'untuk tambak. Kehadirannya bukan penanda air bersih.',
    risiko: 'Aman; bahan pangan sehari-hari.',
    manfaat: 'Sumber utama AGAR-AGAR. Salah satu komoditas rumput laut ' +
             'terpenting Indonesia.',
    desc: 'Rumput laut merah penghasil agar-agar, tulang punggung ' +
          'budidaya tambak rumput laut di Indonesia.',
  },
  {
    id: 'm_kappaphycus', name: 'Kappaphycus sp.', namaLokal: 'Cottonii',
    kelompok: MERAH, divisi: 'Rhodophyta', klass: 'Florideophyceae',
    skala: 'makro', bentuk: 'silindris',
    emoji: '🌸', status: 'Komoditas ekspor utama', indicator: 'bersih',
    palmer: null, toksik: false,
    ukuranUm: '20–60 cm',
    ciri: 'Rumpun cabang SILINDRIS TEBAL DAN GEMUK yang licin, ditumbuhi ' +
          'TONJOLAN RUNCING pendek di sekelilingnya. Warna hijau muda, ' +
          'kuning, sampai merah keunguan.',
    habitat: 'Perairan jernih berarus di Sulawesi, Maluku, NTT, dan Bali; ' +
             'hampir seluruhnya dari budidaya tali.',
    arti: 'Butuh air jernih, berarus, dan bersalinitas stabil. Budidaya ' +
          'gagal bila air keruh atau salinitas turun drastis.',
    risiko: 'Aman dan biasa dimakan.',
    manfaat: 'Sumber KARAGENAN untuk pangan dan kosmetik. Indonesia ' +
             'termasuk pemasok terbesar dunia.',
    desc: 'CATATAN TAKSONOMI: yang di pasar disebut "Eucheuma cottonii" ' +
          'sebenarnya Kappaphycus alvarezii — dipindahkan dari genus ' +
          'Eucheuma, tetapi nama dagang lamanya masih dipakai luas.',
  },
];

module.exports = { DATASHEET_MAKRO };
