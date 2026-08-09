/* ================================================================
   AlgaDeTech — Ikon Inline (<app-icon name="…">)

   Menggantikan <lord-icon> yang bergantung pada cdn.lordicon.com.
   Alasan penggantian:
     • sebagian besar berkas ikon di CDN tersebut sudah 404 sehingga
       ikon navigasi hilang dan setiap halaman melempar galat JSON;
     • aplikasi ini PWA — ikon harus tetap tampil saat offline;
     • pewarnaan cukup lewat CSS `currentColor`, tanpa sinkronisasi JS.

   Pemakaian:
     <app-icon name="home" class="ldi-nav" style="width:24px;height:24px"></app-icon>

   Warna diatur melalui CSS (lihat styles/components.css):
     .ldi-acc → var(--accent) · .ldi-sec / .ldi-nav → var(--muted)
   ================================================================ */

(() => {
  const S = (body, opts = {}) =>
    `<svg viewBox="0 0 24 24" fill="${opts.fill || 'none'}" stroke="currentColor" ` +
    `stroke-width="${opts.w || 2}" stroke-linecap="round" stroke-linejoin="round" ` +
    `aria-hidden="true" focusable="false">${body}</svg>`;

  const ICONS = {
    /* Navigasi */
    home:  S('<path d="M3 10.2 12 3l9 7.2"/><path d="M5 9.6V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.6"/>'),
    map:   S('<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>'),
    book:  S('<path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H10a2 2 0 0 1 2 2v15a1.6 1.6 0 0 0-1.6-1.6H5.5A2.5 2.5 0 0 1 3 16.9z"/><path d="M21 5.5A2.5 2.5 0 0 0 18.5 3H14a2 2 0 0 0-2 2v15a1.6 1.6 0 0 1 1.6-1.6h4.9A2.5 2.5 0 0 0 21 16.9z"/>'),
    user:  S('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c0-3.9 3.4-6.2 7.5-6.2s7.5 2.3 7.5 6.2"/>'),

    /* Aksi & label */
    scan:  S('<path d="M3 8V5.6A2.6 2.6 0 0 1 5.6 3H8"/><path d="M16 3h2.4A2.6 2.6 0 0 1 21 5.6V8"/><path d="M21 16v2.4a2.6 2.6 0 0 1-2.6 2.6H16"/><path d="M8 21H5.6A2.6 2.6 0 0 1 3 18.4V16"/><circle cx="12" cy="12" r="3.4"/><path d="M12 8.6V7"/>'),
    droplet: S('<path d="M12 3.2s5.6 5.9 5.6 9.6a5.6 5.6 0 1 1-11.2 0C6.4 9.1 12 3.2 12 3.2z"/><path d="M9.4 13.6a2.6 2.6 0 0 0 2.6 2.6"/>'),
    activity: S('<path d="M3 12h3.4l2.3-6.4 4.2 12.8 2.4-6.4H21"/>'),
    sparkle: S('<path d="M12 3.2 13.7 8 18.5 9.7 13.7 11.4 12 16.2 10.3 11.4 5.5 9.7 10.3 8z"/><path d="M18.4 15.2l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>'),
    search: S('<circle cx="10.8" cy="10.8" r="6.4"/><path d="M20 20l-4.6-4.6"/>'),
    send:  S('<path d="M21 3 10.5 13.5"/><path d="M21 3l-6.8 18-3.7-7.5L3 9.8z"/>'),
  };

  class AppIcon extends HTMLElement {
    static get observedAttributes() { return ['name']; }
    connectedCallback()   { this._render(); }
    attributeChangedCallback() { this._render(); }
    _render() {
      const name = this.getAttribute('name');
      const svg  = ICONS[name] || ICONS.sparkle;
      if (this._last === name) return;
      this._last = name;
      this.innerHTML = svg;
    }
  }

  if (!customElements.get('app-icon')) customElements.define('app-icon', AppIcon);

  /* Dipublikasikan agar UI yang dirender dinamis bisa memakai SVG-nya langsung */
  window.AppIcons = ICONS;
})();
