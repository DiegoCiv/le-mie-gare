// Record personali (per ora: il controllo "nuovo record?" quando si salva un risultato).
// Le statistiche complete arriveranno nella scheda Statistiche.
import { gruppoRecord } from './gara.js';

/** Miglior tempo tra le gare disputate dello stesso gruppo di distanza, esclusa una gara. */
export function miglioreTempo(gare, chiaveGruppo, escludiId) {
  let migliore = null;
  for (const g of gare) {
    if (g.id === escludiId || g.stato !== 'disputata') continue;
    const tempo = g.risultato?.tempoSecondi;
    if (!tempo || gruppoRecord(g).chiave !== chiaveGruppo) continue;
    if (migliore === null || tempo < migliore) migliore = tempo;
  }
  return migliore;
}

/**
 * Confronta il tempo di una gara con quelli già salvati.
 * Restituisce null se non è un record, altrimenti { etichetta, primo, migliorati }:
 *  - primo: true se è la prima gara con un tempo su quella distanza
 *  - migliorati: secondi guadagnati rispetto al record precedente
 */
export function controllaRecord(gara, tutte) {
  const tempo = gara.risultato?.tempoSecondi;
  if (gara.stato !== 'disputata' || !tempo) return null;
  const gruppo = gruppoRecord(gara);
  const precedente = miglioreTempo(tutte, gruppo.chiave, gara.id);
  if (precedente === null) return { etichetta: gruppo.etichetta, primo: true, migliorati: 0 };
  if (tempo < precedente) return { etichetta: gruppo.etichetta, primo: false, migliorati: precedente - tempo };
  return null;
}
