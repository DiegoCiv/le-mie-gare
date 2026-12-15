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
  piu: svg('<path d="M12 5v14M5 12h14"/>'),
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
