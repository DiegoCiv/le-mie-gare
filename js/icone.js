// Icone SVG disegnate a mano (nessuna libreria esterna).
// Usano "currentColor", quindi prendono il colore del testo che le contiene.

const svg = (contenuto) => `<svg viewBox="0 0 24 24" aria-hidden="true">${contenuto}</svg>`;

export const icone = {
  calendario: svg('<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  cuore: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>'),
  medaglia: svg('<path d="M7 2.5L10.2 9M17 2.5L13.8 9"/><circle cx="12" cy="15" r="6"/><path d="M12 12.5v5"/>'),
  pettorale: svg('<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="7" cy="8.5" r=".6"/><circle cx="17" cy="8.5" r=".6"/><path d="M8.5 12.5h7M10 15.5h4"/>'),
  grafico: svg('<path d="M4 20.5h16M7 17v-5M12 17V6M17 17V9"/>'),
  ingranaggio: svg('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
  calendarioPiu: svg('<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>'),
  posizione: svg('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
  chiudi: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  piu: svg('<path d="M12 5v14M5 12h14"/>'),
  freccia: svg('<path d="M9 5l7 7-7 7"/>'),
  cerca: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5"/>'),
  matita: svg('<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/>'),
  fotocamera: svg('<path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h2.5l1.5-2.5h6L16.5 7H19a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/><circle cx="12" cy="12.5" r="3.5"/>'),
  cestino: svg('<path d="M4.5 7h15M10 7V4.5h4V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>'),
  esterno: svg('<path d="M14 4.5h5.5V10M19.5 4.5L11 13M17 14v5.5H4.5V7H10"/>'),
  spunta: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  cronometro: svg('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M10 3h4M18.5 6.5l1.5-1.5"/>'),
  euro: svg('<path d="M17.5 6.2A7 7 0 1 0 17.5 17.8"/><path d="M4 10h9M4 14h9"/>'),
  bandiera: svg('<path d="M5.5 21V4M5.5 4.5h12l-2.5 4 2.5 4h-12"/>'),
  attenzione: svg('<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.3v.2"/>'),
  sole: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  luna: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  automatico: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>'),
};

/** Riquadro "stato vuoto" a pagina intera, usato quando una scheda non ha ancora niente. */
export function statoVuoto(icona, titolo, testo) {
  return `
    <section class="vuoto">
      ${icona}
      <h2>${titolo}</h2>
      <p>${testo}</p>
    </section>`;
}

/** Piccolo riquadro vuoto dentro una sezione (più compatto dello stato vuoto a pagina intera). */
export function vuotoSezione(icona, testo) {
  return `<div class="vuoto-sezione">${icona}<p>${testo}</p></div>`;
}

/** Titolo di sezione con il contatore, es. "In calendario (2)". */
export function titoloSezione(id, testo, numero) {
  return `<h2 class="sezione-titolo" id="${id}">${testo} <span class="contatore" aria-label="${numero} gare">(${numero})</span></h2>`;
}
