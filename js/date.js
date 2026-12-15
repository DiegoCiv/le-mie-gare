// Utilità per date, numeri, tempi e passo, sempre in ora locale e in italiano.
// Le date si salvano come testo "YYYY-MM-DD": qui non si usa mai new Date("YYYY-MM-DD"),
// che JavaScript interpreta come mezzanotte UTC e in Italia può far "scivolare" il giorno.

const fmtGiorno = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtGiornoAnno = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fmtSettimana = new Intl.DateTimeFormat('it-IT', { weekday: 'short' });
const fmtMese = new Intl.DateTimeFormat('it-IT', { month: 'short' });
const fmtKm = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const fmtKmPrecisi = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const fmtEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const fmtEuroCentesimi = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

const due = (n) => String(n).padStart(2, '0');

/** Oggi come "YYYY-MM-DD" (ora locale del telefono). */
export function oggiISO() {
  const d = new Date();
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
}

/** "YYYY-MM-DD" → Date a mezzogiorno locale (mezzogiorno: al riparo dai cambi d'ora). */
export function daISO(iso) {
  const [a, m, g] = String(iso).split('-').map(Number);
  if (!a || !m || !g) return null;
  return new Date(a, m - 1, g, 12);
}

/** true se il testo è una data valida "YYYY-MM-DD". */
export function isoValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '')) return false;
  const d = daISO(iso);
  return d.getFullYear() === Number(iso.slice(0, 4)) && d.getMonth() + 1 === Number(iso.slice(5, 7));
}

/** Giorni da oggi alla data: 0 = oggi, 1 = domani, -1 = ieri. */
export function giorniDaOggi(iso) {
  const [a, m, g] = String(iso).split('-').map(Number);
  const oggi = new Date();
  const utcData = Date.UTC(a, m - 1, g);
  const utcOggi = Date.UTC(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  return Math.round((utcData - utcOggi) / 86400000);
}

/** "dom 15 mar" (aggiunge l'anno se non è quello corrente, o se richiesto). */
export function formattaData(iso, { conAnno = false } = {}) {
  const d = daISO(iso);
  if (!d) return '';
  const anno = conAnno || d.getFullYear() !== new Date().getFullYear();
  return (anno ? fmtGiornoAnno : fmtGiorno).format(d);
}

/** Pezzi per il "calendarietto" delle schede: { settimana: "dom", giorno: "15", mese: "mar", anno: 2027 }. */
export function pezziData(iso) {
  const d = daISO(iso);
  if (!d) return { settimana: '', giorno: '?', mese: '', anno: '' };
  return {
    settimana: fmtSettimana.format(d).replace('.', ''),
    giorno: String(d.getDate()),
    mese: fmtMese.format(d).replace('.', ''),
    anno: d.getFullYear(),
  };
}

/** "oggi", "domani", "tra 5 giorni", "ieri", "3 giorni fa". */
export function quandoRelativo(iso) {
  const n = giorniDaOggi(iso);
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  if (n === -1) return 'ieri';
  return n > 0 ? `tra ${n} giorni` : `${-n} giorni fa`;
}

/** Legge un numero scritto all'italiana ("9,9" o "9.9"). Vuoto o non valido → null. */
export function leggiNumero(testo) {
  const pulito = String(testo ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (pulito === '') return null;
  const n = Number(pulito);
  return Number.isFinite(n) ? n : null;
}

/** Numero intero positivo da un campo ("412"). Vuoto o non valido → null. */
export function leggiIntero(testo) {
  const n = leggiNumero(testo);
  return n !== null && Number.isInteger(n) && n >= 0 ? n : null;
}

/** 21.097 → "21,1" · 10 → "10" (per i campi del modulo e i testi). */
export function formattaKm(km) {
  return km == null ? '' : fmtKm.format(km);
}

/** 9.9 → "9,90" (dati precisi, nel dettaglio gara). */
export function formattaKmPrecisi(km) {
  return km == null ? '' : fmtKmPrecisi.format(km);
}

/** 20 → "20 €" · 12.5 → "12,50 €" (i centesimi, se ci sono, sempre a due cifre). */
export function formattaEuro(euro) {
  if (euro == null) return '';
  return (Number.isInteger(euro) ? fmtEuro : fmtEuroCentesimi).format(euro);
}

/** 5730 → "1:35:30" · 2535 → "42:15". */
export function formattaTempo(secondi) {
  if (secondi == null) return '';
  const h = Math.floor(secondi / 3600);
  const m = Math.floor((secondi % 3600) / 60);
  const s = Math.round(secondi % 60);
  return h > 0 ? `${h}:${due(m)}:${due(s)}` : `${m}:${due(s)}`;
}

/** Passo al km: tempo 2535 s su 10 km → "4'14\"/km". */
export function formattaPasso(secondi, km) {
  if (!secondi || !km) return '';
  const alKm = Math.round(secondi / km);
  return `${Math.floor(alKm / 60)}'${due(alKm % 60)}"/km`;
}

/** Differenza di tempo in forma breve: 42 → "0'42\"" · 75 → "1'15\"". */
export function formattaDifferenza(secondi) {
  const s = Math.abs(Math.round(secondi));
  return `${Math.floor(s / 60)}'${due(s % 60)}"`;
}
