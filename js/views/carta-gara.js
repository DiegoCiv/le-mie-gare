// La "carta" di una gara negli elenchi (Gare, In programma, Medagliere):
// a sinistra un calendarietto con la data, al centro nome e informazioni, a destra la freccia.
// Toccandola si apre il dettaglio della gara.
import { esc } from '../html.js';
import { icone } from '../icone.js';
import { STATI, STATI_ISCRIZIONE, etichettaDistanza, distanzaPerPasso } from '../gara.js';
import { pezziData, formattaData, quandoRelativo, giorniDaOggi, formattaTempo, formattaPasso, formattaEuro } from '../date.js';
import { statoScadenza, testoScadenzaMiPiace } from '../scadenze.js';

/**
 * @param gara la gara
 * @param opzioni.mostraStato  aggiunge la pillola con lo stato (scheda Gare)
 * @param opzioni.azioni       pulsanti rapidi sotto la carta: [{ nome, testo, icona?, stile? }]
 *                             (es. "In calendario", "Segna pagato"); stile "pericolo" = rosso
 */
export function cartaGara(gara, { mostraStato = false, azioni = [] } = {}) {
  const data = pezziData(gara.data);
  const annoDiverso = data.anno !== new Date().getFullYear();
  const futura = gara.data && giorniDaOggi(gara.data) >= 0;
  // Rinviata: la data scritta è quella vecchia, la nuova non si sa ancora
  const rinviata = gara.stato === 'in_programma' && gara.rinviata;

  // Riga di informazioni: città · distanza · quando (o il tempo, per le disputate)
  const info = [gara.citta, etichettaDistanza(gara)];
  if (gara.stato === 'disputata' && gara.risultato?.tempoSecondi) {
    info.push(formattaTempo(gara.risultato.tempoSecondi));
  } else if (futura && gara.stato !== 'disputata' && !rinviata) {
    info.push(quandoRelativo(gara.data));
  }

  const pillole = [];
  if (mostraStato) {
    pillole.push(`<span class="pillola pillola-${gara.stato}">${STATI[gara.stato]?.etichetta ?? ''}</span>`);
  }
  if (rinviata) pillole.push('<span class="pillola pillola-rinviata">Rinviata · nuova data da definire</span>');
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

  // Riga della scadenza (§7.1): colore + testo, mai solo il colore. Il prezzo se c'è ancora da pagare.
  let scadenza = '';
  const indicatore = statoScadenza(gara);
  if (indicatore && futura) {
    const prezzo = !gara.iscrizione?.pagato && gara.iscrizione?.prezzo != null
      ? `<span class="carta-prezzo"> · ${esc(formattaEuro(gara.iscrizione.prezzo))}</span>` : '';
    scadenza = `
      <span class="carta-scadenza scadenza-${indicatore.livello}">
        <span class="scadenza-punto" aria-hidden="true"></span>
        <span class="scadenza-testo">${esc(indicatore.testo)}</span>${prezzo}
      </span>`;
  } else if (gara.stato === 'mi_piace' && futura) {
    const testo = testoScadenzaMiPiace(gara);
    if (testo) scadenza = `<span class="carta-scadenza scadenza-neutro"><span class="scadenza-testo">${esc(testo)}</span></span>`;
  }

  return `
    <article class="carta-gara${gara.stato === 'mi_piace' && !futura ? ' carta-passata' : ''}${rinviata ? ' carta-rinviata' : ''}">
      <a class="carta-link" href="#/gara/${encodeURIComponent(gara.id)}">
        <span class="carta-data" aria-hidden="true">
          <span class="carta-settimana">${esc(data.settimana)}</span>
          <span class="carta-giorno">${esc(data.giorno)}</span>
          <span class="carta-mese">${esc(data.mese)}${annoDiverso ? ` '${String(data.anno).slice(2)}` : ''}</span>
        </span>
        <span class="carta-corpo">
          <span class="solo-lettori">${rinviata ? `Rinviata, era il ${esc(formattaData(gara.data, { conAnno: true }))}` : esc(formattaData(gara.data, { conAnno: true }))}:</span>
          <span class="carta-nome">${esc(gara.nome)}</span>
          <span class="carta-info">${info.filter(Boolean).map(esc).join(' · ')}</span>
          ${pillole.length ? `<span class="carta-pillole">${pillole.join('')}</span>` : ''}
          ${scadenza}
        </span>
        <span class="carta-freccia">${icone.freccia}</span>
      </a>
      ${azioni.length ? `
        <div class="carta-azioni">
          ${azioni.map((a) => `
            <button type="button" class="carta-azione${a.stile ? ` ${esc(a.stile)}` : ''}" data-azione="${esc(a.nome)}" data-id="${esc(gara.id)}">
              ${a.icona ?? ''}<span>${esc(a.testo)}</span>
            </button>`).join('')}
        </div>` : ''}
    </article>`;
}

/** Elenco di carte. */
export function elencoGare(gare, opzioni) {
  return `<div class="elenco-gare">${gare.map((g) => cartaGara(g, opzioni)).join('')}</div>`;
}
