// Piccole utilità per scrivere HTML in sicurezza.
// Tutto ciò che scrive l'utente (nome gara, città, note...) passa da esc() prima di finire
// nella pagina: così un carattere come "<" non può rompere o alterare la schermata.

const SOSTITUZIONI = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Rende sicuro un testo da inserire nell'HTML. */
export function esc(testo) {
  return String(testo ?? '').replace(/[&<>"']/g, (c) => SOSTITUZIONI[c]);
}

/** Un link è accettato solo se è un vero indirizzo web (http o https). */
export function linkSicuro(indirizzo) {
  try {
    const url = new URL(String(indirizzo ?? '').trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Testo senza accenti e in minuscolo, per la ricerca ("Forlì" ~ "forli"). */
export function perRicerca(testo) {
  return String(testo ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
