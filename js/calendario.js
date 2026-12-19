// Calendario delle prossime gare (le "Proposte" della scheda Gare).
// Il file dati/calendario.json lo prepara due volte al giorno un programma su GitHub
// (strumenti/aggiorna_calendario.py), leggendo podistiche.it e CorriCorri: l'app lo scarica e basta.
//
// Una gara proposta diventa "tua" quando le metti il cuore: si crea una gara "Mi piace"
// collegata alla proposta (campo `fonte`). Quando il calendario cambia (data, ora, luogo...)
// la tua gara si aggiorna da sola, ma solo nei campi che non hai modificato tu.
import { tutteLeGare, salvaGara } from './db.js';
import { garaVuota, completaGara, propostaDistanzaStandard } from './gara.js';

const INDIRIZZO = './dati/calendario.json';
const VALIDITA_MS = 30 * 60 * 1000; // per mezz'ora si riusa la copia già scaricata

let ultimo = null; // { dati, scaricatoIl }

/**
 * Scarica il calendario. Restituisce { fonte, aggiornatoIl, gare: [...] }.
 * Senza rete usa la copia salvata dal service worker; se non c'è neanche quella, errore.
 */
export async function caricaCalendario({ forza = false } = {}) {
  if (ultimo && !forza && Date.now() - ultimo.scaricatoIl < VALIDITA_MS) return ultimo.dati;
  try {
    const risposta = await fetch(INDIRIZZO, { cache: 'no-cache' });
    if (!risposta.ok) throw new Error(`HTTP ${risposta.status}`);
    const dati = await risposta.json();
    if (!Array.isArray(dati?.gare)) throw new Error('File del calendario non valido');
    ultimo = { dati, scaricatoIl: Date.now() };
    return dati;
  } catch (errore) {
    if (ultimo) return ultimo.dati;
    throw errore;
  }
}

// ---------- Percorsi della stessa gara ----------
// Molte gare hanno più percorsi lo stesso giorno (es. mezza maratona e 10 km), e i siti li
// pubblicano come gare separate: nel file restano separati (ognuno ha il suo id, a cui si
// collega la tua gara), ma nell'elenco si mostrano in una carta sola.
// Stessa gara = stesso giorno, stessa città e stesso nome (a parte numeri, anno ed edizione).
// Nomi diversi restano carte diverse, anche se si somigliano: "Neapolis Marathon",
// "Neapolis Half Marathon" e "Neapolis Sea Run" sono tre gare (deciso con l'utente, dic 2026).

const PAROLE_VUOTE = new Set(['del', 'della', 'delle', 'dei', 'di', 'da', 'la', 'il', 'lo', 'le', 'gli', 'per', 'con',
  'in', 'a', 'e', 'citta', 'edizione']);

const senzaAccenti = (testo) => String(testo ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const chiaveCitta = (citta) => senzaAccenti(citta).replace(/[^a-z0-9]/g, '');

/** Le parole che contano nel nome: senza numeri, edizioni romane, anni e parole vuote. */
function paroleNome(nome) {
  const parole = senzaAccenti(nome).match(/[a-z]{3,}/g) ?? [];
  return new Set(parole.filter((p) => !PAROLE_VUOTE.has(p) && !/^[ivxlc]+$/.test(p)));
}

/** "Aequastabia" e "Aequastabia 2027", "XXVI^ Agropoli Half Marathon" e "Agropoli Half Marathon": stesso nome. */
function stessoNome(a, b) {
  const pa = paroleNome(a);
  const pb = paroleNome(b);
  if (!pa.size || !pb.size) return senzaAccenti(a).trim() === senzaAccenti(b).trim();
  return pa.size === pb.size && [...pa].every((p) => pb.has(p));
}

const stessoEvento = (a, b) => a.data === b.data && chiaveCitta(a.citta) === chiaveCitta(b.citta) && stessoNome(a.nome, b.nome);

/**
 * Raggruppa le proposte per gara: [{ id, principale, percorsi: [...] }], nell'ordine dell'elenco.
 * `percorsi` va dal più lungo al più corto; `principale` è il più lungo (nome e link della carta).
 */
export function raggruppaPercorsi(proposte) {
  const gruppi = [];
  for (const p of proposte) {
    const gruppo = gruppi.find((g) => g.percorsi.some((altro) => stessoEvento(altro, p)));
    if (gruppo) gruppo.percorsi.push(p);
    else gruppi.push({ percorsi: [p] });
  }
  for (const g of gruppi) {
    g.percorsi.sort((a, b) => (b.distanzaKm || 0) - (a.distanzaKm || 0));
    g.principale = g.percorsi[0];
    g.id = g.principale.id;
  }
  return gruppi;
}

// Campi che arrivano dal calendario: [percorso nella gara, chiave nella proposta]
const CAMPI_FONTE = [
  ['nome', 'nome'],
  ['data', 'data'],
  ['ora', 'ora'],
  ['citta', 'citta'],
  ['provincia', 'provincia'],
  ['luogoRitrovo', 'luogo'],
  ['distanzaKm', 'distanzaKm'],
  ['link', 'link'],
  ['organizzatore', 'organizzatore'],
  ['iscrizione.prezzo', 'prezzo'],
];

const leggi = (gara, percorso) => percorso.split('.').reduce((o, k) => o?.[k], gara);
function scrivi(gara, percorso, valore) {
  const chiavi = percorso.split('.');
  const ultima = chiavi.pop();
  chiavi.reduce((o, k) => o[k], gara)[ultima] = valore;
}
// null, undefined e "" valgono tutti "vuoto"
const uguali = (a, b) => (a ?? '') === (b ?? '');

/** I valori della proposta così come li abbiamo visti (servono a capire cosa è cambiato). */
function istantanea(proposta) {
  return Object.fromEntries(CAMPI_FONTE.map(([, chiave]) => [chiave, proposta[chiave] ?? null]));
}

/** Nuova gara "Mi piace" a partire da una proposta del calendario. */
export function garaDaProposta(proposta, calendario) {
  const gara = garaVuota('mi_piace');
  for (const [percorso, chiave] of CAMPI_FONTE) {
    if (proposta[chiave] != null) scrivi(gara, percorso, proposta[chiave]);
  }
  gara.distanzaStandard = propostaDistanzaStandard(gara.distanzaKm);
  gara.tipo = proposta.tipo || 'strada';
  if (proposta.competitiva != null) gara.competitiva = proposta.competitiva;
  gara.fonte = {
    id: proposta.id,
    sito: proposta.sito ?? calendario?.fonte ?? 'podistiche.it',
    valori: istantanea(proposta),
  };
  return gara;
}

/** true se hai scritto qualcosa di tuo nella gara (note, scadenza, allegati, campi cambiati). */
export function modificataDaTe(gara) {
  if (gara.note || gara.allegati?.length || gara.iscrizione?.scadenza || gara.iscrizione?.notaPrezzo) return true;
  const valori = gara.fonte?.valori ?? {};
  return CAMPI_FONTE.some(([percorso, chiave]) => !uguali(leggi(gara, percorso), valori[chiave]));
}

/**
 * Aggiorna le tue gare collegate al calendario (solo quelle ancora "Mi piace" o "In calendario").
 * Per ogni campo: se il calendario è cambiato e tu non l'avevi toccato, prende il valore nuovo.
 * Restituisce il numero di gare aggiornate.
 */
export async function allineaGareAlCalendario(calendario) {
  const proposte = new Map(calendario.gare.map((p) => [p.id, p]));
  let aggiornate = 0;

  for (const letta of await tutteLeGare()) {
    const proposta = letta.fonte && proposte.get(letta.fonte.id);
    if (!proposta || !['mi_piace', 'in_programma'].includes(letta.stato)) continue;

    const gara = completaGara(letta);
    gara.iscrizione = { ...gara.iscrizione };
    const visti = gara.fonte.valori ?? {};
    let cambiata = false;

    for (const [percorso, chiave] of CAMPI_FONTE) {
      const nuovo = proposta[chiave] ?? null;
      if (uguali(nuovo, visti[chiave])) continue;             // il calendario non è cambiato
      if (uguali(leggi(gara, percorso), visti[chiave])) {      // e tu non l'avevi modificato
        scrivi(gara, percorso, nuovo);
        if (percorso === 'distanzaKm') gara.distanzaStandard = propostaDistanzaStandard(nuovo);
        // Rinviata e il sito pubblica la nuova data: non è più in attesa
        if (percorso === 'data' && nuovo) gara.rinviata = false;
        cambiata = true;
      }
    }

    const nuoviValori = istantanea(proposta);
    const valoriCambiati = CAMPI_FONTE.some(([, chiave]) => !uguali(nuoviValori[chiave], visti[chiave]));
    if (cambiata || valoriCambiati) {
      gara.fonte = { ...gara.fonte, valori: nuoviValori };
      await salvaGara(gara);
      if (cambiata) aggiornate++;
    }
  }
  return aggiornate;
}

let inCorso = null; // un solo aggiornamento alla volta (avvio e scheda Gare possono chiederlo insieme)

/** Scarica il calendario e aggiorna le gare collegate. Non lancia errori (senza rete non fa niente). */
export async function aggiornaDalCalendario({ forza = false } = {}) {
  if (inCorso) {
    // c'è già un aggiornamento: si aspetta quello (le gare aggiornate le annuncia chi l'ha avviato)
    const { calendario } = await inCorso;
    return { calendario, aggiornate: 0 };
  }
  inCorso = (async () => {
    try {
      const calendario = await caricaCalendario({ forza });
      return { calendario, aggiornate: await allineaGareAlCalendario(calendario) };
    } catch (errore) {
      console.info('[Calendario] Non disponibile:', errore.message);
      return { calendario: null, aggiornate: 0 };
    }
  })();
  try {
    return await inCorso;
  } finally {
    inCorso = null;
  }
}
