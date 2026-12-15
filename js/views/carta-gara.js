// La "carta" di una gara negli elenchi (Gare, In programma, Medagliere):
// a sinistra un calendarietto con la data, al centro nome e informazioni, a destra la freccia.
// Toccandola si apre il dettaglio della gara.
import { esc } from '../html.js';
import { icone } from '../icone.js';
import { STATI, STATI_ISCRIZIONE, etichettaDistanza, distanzaPerPasso } from '../gara.js';
import { pezziData, formattaData, quandoRelativo, giorniDaOggi, formattaTempo, formattaPasso } from '../date.js';

/**
 * @param gara la gara
 * @param opzioni.mostraStato  aggiunge la pillola con lo stato (scheda Gare)
 * @param opzioni.azione       pulsante rapido sotto la carta: { testo, nome } (es. "In calendario")
 */
export function cartaGara(gara, { mostraStato = false, azione = null } = {}) {
  const data = pezziData(gara.data);
  const annoDiverso = data.anno !== new Date().getFullYear();
  const futura = gara.data && giorniDaOggi(gara.data) >= 0;

  // Riga di informazioni: città · distanza · quando (o il tempo, per le disputate)
  const info = [gara.citta, etichettaDistanza(gara)];
  if (gara.stato === 'disputata' && gara.risultato?.tempoSecondi) {
    info.push(formattaTempo(gara.risultato.tempoSecondi));
  } else if (futura && gara.stato !== 'disputata') {
    info.push(quandoRelativo(gara.data));
  }

  const pillole = [];
  if (mostraStato) {
    pillole.push(`<span class="pillola pillola-${gara.stato}">${STATI[gara.stato]?.etichetta ?? ''}</span>`);
  }
  if (gara.stato === 'in_programma') {
    const isc = gara.iscrizione ?? {};
    pillole.push(`<span class="pillola pillola-iscrizione-${isc.stato}">${STATI_ISCRIZIONE[isc.stato] ?? 'Non iscritto'}</span>`);
    pillole.push(isc.pagato
      ? `<span class="pillola pillola-pagato">${icone.spunta}Pagato</span>`
      : '<span class="pillola pillola-da-pagare">Da pagare</span>');
  }
  if (gara.stato === 'disputata' && gara.risultato?.tempoSecondi && !mostraStato) {
    const passo = formattaPasso(gara.risultato.tempoSecondi, distanzaPerPasso(gara));
    if (passo) pillole.push(`<span class="pillola pillola-neutra">${passo}</span>`);
  }

  return `
    <article class="carta-gara">
      <a class="carta-link" href="#/gara/${encodeURIComponent(gara.id)}">
        <span class="carta-data" aria-hidden="true">
          <span class="carta-settimana">${esc(data.settimana)}</span>
          <span class="carta-giorno">${esc(data.giorno)}</span>
          <span class="carta-mese">${esc(data.mese)}${annoDiverso ? ` '${String(data.anno).slice(2)}` : ''}</span>
        </span>
        <span class="carta-corpo">
          <span class="solo-lettori">${esc(formattaData(gara.data, { conAnno: true }))}:</span>
          <span class="carta-nome">${esc(gara.nome)}</span>
          <span class="carta-info">${info.filter(Boolean).map(esc).join(' · ')}</span>
          ${pillole.length ? `<span class="carta-pillole">${pillole.join('')}</span>` : ''}
        </span>
        <span class="carta-freccia">${icone.freccia}</span>
      </a>
      ${azione ? `
        <button type="button" class="carta-azione" data-azione="${esc(azione.nome)}" data-id="${esc(gara.id)}">
          ${azione.icona ?? ''}<span>${esc(azione.testo)}</span>
        </button>` : ''}
    </article>`;
}

/** Elenco di carte. */
export function elencoGare(gare, opzioni) {
  return `<div class="elenco-gare">${gare.map((g) => cartaGara(g, opzioni)).join('')}</div>`;
}
