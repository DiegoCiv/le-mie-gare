// Regole e testi sulle gare: stati, distanze standard, tipi, gara vuota per il modulo,
// distanza arrotondata per gli elenchi e precisa per il dettaglio (SPECIFICHE §3.1).
import { formattaKm, formattaKmPrecisi } from './date.js';

/** Stati di una gara, nell'ordine in cui si mostrano. */
export const STATI = {
  mi_piace: { etichetta: 'Mi piace', plurale: 'Mi piace' },
  in_programma: { etichetta: 'In calendario', plurale: 'In calendario' },
  disputata: { etichetta: 'Disputata', plurale: 'Disputate' },
  non_partecipato: { etichetta: 'Non partecipato', plurale: 'Non partecipate' },
};

/** Distanze standard con l'intervallo di km che le fa proporre in automatico. */
export const DISTANZE_STANDARD = [
  { valore: '5k', etichetta: '5 km', min: 4.8, max: 5.3 },
  { valore: '10k', etichetta: '10 km', min: 9.5, max: 10.5 },
  { valore: '15k', etichetta: '15 km', min: 14.5, max: 15.5 },
  { valore: 'mezza', etichetta: 'Mezza', min: 20.8, max: 21.5 },
  { valore: '30k', etichetta: '30 km', min: 29.5, max: 30.5 },
  { valore: 'maratona', etichetta: 'Maratona', min: 41.8, max: 42.6 },
  { valore: 'altra', etichetta: 'Altra distanza' },
];

export const TIPI = {
  strada: 'Strada',
  trail: 'Trail',
  pista: 'Pista',
  cross: 'Cross',
  montagna: 'Montagna',
  altro: 'Altro',
};

export const STATI_ISCRIZIONE = {
  non_iscritto: 'Non iscritto',
  prenotato: 'Prenotato',
  iscritto: 'Iscritto',
};

export const MODALITA_ISCRIZIONE = {
  societa: 'Con la società',
  singolo: 'Da singolo',
};

/** Distanza standard proposta per i km ufficiali (es. 9,9 → "10k", 11 → "altra"). */
export function propostaDistanzaStandard(km) {
  if (!km) return 'altra';
  const trovata = DISTANZE_STANDARD.find((d) => d.min !== undefined && km >= d.min && km <= d.max);
  return trovata ? trovata.valore : 'altra';
}

/** Distanza arrotondata per elenchi e schede: "10 km", "Mezza", "11 km". */
export function etichettaDistanza(gara) {
  const standard = DISTANZE_STANDARD.find((d) => d.valore === gara.distanzaStandard && d.valore !== 'altra');
  if (standard) return standard.etichetta;
  return gara.distanzaKm ? `${Math.round(gara.distanzaKm)} km` : '';
}

/** Distanza precisa per il dettaglio: "10 km · ufficiale 10 km, misurata 9,90 km". */
export function dettaglioDistanza(gara) {
  // es. gare del calendario per cui il sito non dice la distanza
  if (!gara.distanzaKm && !gara.distanzaMisurata) return 'da inserire';
  const arrotondata = etichettaDistanza(gara);
  const ufficiale = `${formattaKm(gara.distanzaKm)} km`;
  const parti = [];
  if (gara.distanzaMisurata) {
    parti.push(`ufficiale ${ufficiale}`, `misurata ${formattaKmPrecisi(gara.distanzaMisurata)} km`);
  } else if (arrotondata !== ufficiale) {
    parti.push(`ufficiale ${ufficiale}`);
  }
  return parti.length ? `${arrotondata} · ${parti.join(', ')}` : arrotondata;
}

/** Distanza su cui calcolare il passo: quella misurata se c'è, altrimenti l'ufficiale. */
export function distanzaPerPasso(gara) {
  return gara.distanzaMisurata || gara.distanzaKm || null;
}

/**
 * Gruppo per i record personali: la distanza standard ("10k"), oppure per le gare
 * "altra" i km ufficiali arrotondati ("11km"). Con l'etichetta da mostrare.
 */
export function gruppoRecord(gara) {
  if (gara.distanzaStandard && gara.distanzaStandard !== 'altra') {
    return { chiave: gara.distanzaStandard, etichetta: etichettaDistanza(gara) };
  }
  const km = Math.round(gara.distanzaKm || 0);
  return { chiave: `${km}km`, etichetta: `${km} km` };
}

/** Una gara vuota, con tutti i campi previsti dal modello dati. */
export function garaVuota(stato = 'mi_piace') {
  return {
    id: '',
    nome: '',
    data: '',
    ora: '',
    citta: '',
    provincia: '',
    luogoRitrovo: '',
    distanzaKm: null,
    distanzaMisurata: null,
    distanzaStandard: 'altra',
    tipo: 'strada',
    competitiva: true,
    link: '',
    organizzatore: '',
    stato,
    iscrizione: {
      stato: 'non_iscritto',
      pagato: false,
      modalita: 'societa',
      scadenza: '',
      prezzo: null,
      notaPrezzo: '',
      limiteIscritti: null,
      pettorale: '',
      dataPagamento: null,
    },
    risultato: null,
    allegati: [],
    fotoMedagliaId: null,
    rinviata: false, // gara in calendario rinviata, nuova data ancora da definire
    note: '',
    daCompletare: false,
    creatoIl: '',
    aggiornatoIl: '',
  };
}

/** Completa una gara letta dal database con i campi eventualmente mancanti. */
export function completaGara(gara) {
  const vuota = garaVuota(gara.stato);
  return { ...vuota, ...gara, iscrizione: { ...vuota.iscrizione, ...(gara.iscrizione ?? {}) } };
}

/** Ordina dalla più futura alla più vecchia (scheda Gare). */
export const piuRecentiPrima = (a, b) => (b.data || '').localeCompare(a.data || '') || (b.ora || '').localeCompare(a.ora || '');

/** Ordina dalla più vicina alla più lontana (In calendario, Mi piace). */
export const piuVicinePrima = (a, b) => (a.data || '').localeCompare(b.data || '') || (a.ora || '').localeCompare(b.ora || '');
