// Tema dell'app: "automatico" (segue l'iPhone), "chiaro" oppure "scuro".
// La scelta è una preferenza di questo telefono e sta nel localStorage, perché va letta
// subito, prima che la pagina venga disegnata (vedi il piccolo script in index.html):
// così non si vede un lampo bianco aprendo l'app in tema scuro.

const CHIAVE = 'pettorali-tema';
export const TEMI = ['automatico', 'chiaro', 'scuro'];

// Colore della barra di stato / del browser per ciascun tema (uguale a --sfondo in style.css)
const COLORE_BARRA = { chiaro: '#f2f2f7', scuro: '#060a14' };

/** Il tema scelto, oppure "automatico" se non è mai stato scelto. */
export function leggiTema() {
  try {
    const tema = localStorage.getItem(CHIAVE);
    return TEMI.includes(tema) ? tema : 'automatico';
  } catch {
    return 'automatico'; // memoria del browser non disponibile: si segue l'iPhone
  }
}

/** Salva il tema scelto e lo applica subito. */
export function salvaTema(tema) {
  if (!TEMI.includes(tema)) return;
  try {
    if (tema === 'automatico') localStorage.removeItem(CHIAVE);
    else localStorage.setItem(CHIAVE, tema);
  } catch {
    // se non si può salvare, il tema vale almeno finché l'app resta aperta
  }
  applicaTema(tema);
}

/** Applica il tema alla pagina: lo stile legge l'attributo data-tema su <html>. */
export function applicaTema(tema = leggiTema()) {
  const radice = document.documentElement;
  if (tema === 'chiaro' || tema === 'scuro') {
    radice.dataset.tema = tema;
  } else {
    delete radice.dataset.tema;
  }

  // Colore della barra in alto: con un tema scelto a mano vale sempre quello,
  // in automatico ognuna delle due righe di index.html vale per il suo tema.
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    const perScuro = meta.media.includes('dark');
    meta.content = tema === 'automatico'
      ? COLORE_BARRA[perScuro ? 'scuro' : 'chiaro']
      : COLORE_BARRA[tema];
  }
}
