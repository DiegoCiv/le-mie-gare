// Record personali e numeri per la scheda Statistiche (SPECIFICHE §4.5).
// Qui solo calcoli, niente HTML: i grafici sono in grafici.js, la pagina in views/statistiche.js.
import { gruppoRecord, distanzaPerPasso } from './gara.js';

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

// ---------- Numeri per la scheda Statistiche ----------
// Ricevono solo le gare che contano (disputate con tempo e distanza, vedi statistiche.js).

/** Secondi al km di una gara. */
export const passoDi = (gara) => gara.risultato.tempoSecondi / distanzaPerPasso(gara);

/** "AAAA-MM-GG" → giorno della settimana (0 = domenica), senza fuso orario. */
function giornoSettimana(iso) {
  const [a, m, g] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, g)).getUTCDay();
}

/** Giorni tra due date "AAAA-MM-GG". */
export function giorniTra(da, a) {
  const giorno = (iso) => { const [x, y, z] = iso.split('-').map(Number); return Date.UTC(x, y - 1, z) / 86400000; };
  return Math.round(giorno(a) - giorno(da));
}

/** Km e numero di gare per ognuno dei 12 mesi (somma di tutti gli anni ricevuti). */
export function perMese(gare) {
  const mesi = Array.from({ length: 12 }, () => ({ km: 0, gare: 0 }));
  for (const g of gare) {
    const m = Number(g.data.slice(5, 7)) - 1;
    mesi[m].km += distanzaPerPasso(g);
    mesi[m].gare += 1;
  }
  return mesi;
}

/** Piazzamento assoluto, se inserito: posizione, arrivati e "meglio del N%" degli arrivati. */
export function piazzamento(gara) {
  const posizione = gara.risultato?.posizioneAssoluta;
  const totale = gara.risultato?.totaleArrivati;
  if (!posizione || !totale || posizione > totale) return null;
  // Primo su 100 → meglio del 99% (davanti a 99 persone su 100)
  return { posizione, totale, davanti: totale > 1 ? ((totale - posizione) / (totale - 1)) * 100 : 100 };
}

/** Piazzamento in categoria, se inserito. */
export function piazzamentoCategoria(gara) {
  const posizione = gara.risultato?.posizioneCategoria;
  const totale = gara.risultato?.totaleCategoria;
  if (!posizione) return null;
  return { posizione, totale: totale && totale >= posizione ? totale : null, categoria: gara.risultato.categoria || '' };
}

/** Nome di una gara senza anno, numeri d'edizione e parole vuote: per trovare le gare ripetute. */
function nomeBase(nome) {
  return nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(\d+[°ªa^]?|[ivxlc]+\^?|edizione|ed\.)\b/g, ' ')
    .replace(/[^a-z]+/g, ' ').trim();
}

/** La gara corsa più volte (stesso nome negli anni), se ce n'è una ripetuta. */
export function garaPiuRipetuta(gare) {
  const conteggi = new Map();
  for (const g of gare) {
    const chiave = nomeBase(g.nome);
    if (!chiave) continue;
    if (!conteggi.has(chiave)) conteggi.set(chiave, []);
    conteggi.get(chiave).push(g);
  }
  let migliore = null;
  for (const lista of conteggi.values()) {
    if (lista.length > 1 && (!migliore || lista.length > migliore.length)) migliore = lista;
  }
  return migliore;
}

/** Mesi di fila con almeno una gara (la serie più lunga). */
export function mesiDiFila(gare) {
  const mesi = [...new Set(gare.map((g) => g.data.slice(0, 7)))].sort();
  const numero = (am) => Number(am.slice(0, 4)) * 12 + Number(am.slice(5, 7));
  let migliore = 0;
  let corrente = 0;
  let inizio = null;
  let serie = null;
  mesi.forEach((am, i) => {
    corrente = i > 0 && numero(am) === numero(mesi[i - 1]) + 1 ? corrente + 1 : 1;
    if (corrente === 1) inizio = am;
    if (corrente > migliore) { migliore = corrente; serie = { da: inizio, a: am }; }
  });
  return { mesi: migliore, ...serie };
}

/** La pausa più lunga tra due gare consecutive. */
export function pausaPiuLunga(gare) {
  const ordinate = [...gare].sort((a, b) => a.data.localeCompare(b.data));
  let migliore = null;
  for (let i = 1; i < ordinate.length; i++) {
    const giorni = giorniTra(ordinate[i - 1].data, ordinate[i].data);
    if (!migliore || giorni > migliore.giorni) migliore = { giorni, prima: ordinate[i - 1], dopo: ordinate[i] };
  }
  return migliore;
}

/** Il giorno della settimana con più gare. */
export function giornoPreferito(gare) {
  const conteggi = new Array(7).fill(0);
  for (const g of gare) conteggi[giornoSettimana(g.data)] += 1;
  const giorno = conteggi.indexOf(Math.max(...conteggi));
  return { giorno, gare: conteggi[giorno] };
}

// Mete per dare un'idea dei km: distanze stradali indicative da Napoli.
const METE = [
  { km: 25, nome: 'Napoli → Pompei' },
  { km: 55, nome: 'Napoli → Salerno' },
  { km: 115, nome: 'Napoli → Potenza' },
  { km: 225, nome: 'Napoli → Roma' },
  { km: 265, nome: 'Napoli → Bari' },
  { km: 470, nome: 'Napoli → Firenze' },
  { km: 570, nome: 'Napoli → Bologna' },
  { km: 770, nome: 'Napoli → Milano' },
  { km: 1500, nome: 'Napoli → Monaco di Baviera' },
  { km: 1900, nome: 'Napoli → Parigi' },
  { km: 3500, nome: 'il giro d\'Italia (circa)' },
  { km: 40075, nome: 'il giro della Terra' },
];

/** Ultima meta superata e prossima da raggiungere, con i km che mancano. */
export function viaggio(km) {
  const superata = [...METE].reverse().find((m) => km >= m.km) ?? null;
  const prossima = METE.find((m) => km < m.km) ?? null;
  return { superata, prossima, mancano: prossima ? prossima.km - km : 0 };
}
