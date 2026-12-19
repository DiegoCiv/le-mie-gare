// Scadenze e promemoria, senza notifiche (SPECIFICHE §7):
//  - statoScadenza: il colore e il testo dell'indicatore sulle carte "In calendario" (§7.1);
//  - avvisiDaFare:  le righe del riquadro avvisi in cima a "In programma" (§7.2);
//  - aggiornaBadge: il numero sull'icona dell'app, dove l'iPhone lo permette (§7.3).
import { oggiISO, giorniDaOggi, daISO, formattaEuro } from './date.js';

const fmtSettimanaLunga = new Intl.DateTimeFormat('it-IT', { weekday: 'long' });
const fmtGiornoMese = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });

/** true se la gara in calendario è già passata (va in "Da archiviare"). Una rinviata no: aspetta la nuova data. */
export function daArchiviare(gara) {
  return gara.stato === 'in_programma' && !gara.rinviata && Boolean(gara.data) && gara.data < oggiISO();
}

/** true se mancano ancora l'iscrizione o il pagamento. */
export function iscrizioneDaSistemare(gara) {
  const isc = gara.iscrizione ?? {};
  return !isc.pagato || isc.stato !== 'iscritto';
}

/**
 * La scadenza è solo il termine ultimo per iscriversi ('' se non lo hai indicato).
 * Il giorno della gara NON è una scadenza (deciso con l'utente, dic 2026).
 */
export function dataScadenza(gara) {
  return gara.iscrizione?.scadenza || '';
}

/** "oggi", "domani", "venerdì 20" (entro una settimana), altrimenti "il 20 feb". */
function quando(iso) {
  const giorni = giorniDaOggi(iso);
  if (giorni === 0) return 'oggi';
  if (giorni === 1) return 'domani';
  const d = daISO(iso);
  if (giorni > 1 && giorni < 7) return `${fmtSettimanaLunga.format(d)} ${d.getDate()}`;
  return `il ${fmtGiornoMese.format(d).replace('.', '')}`;
}

/**
 * Indicatore di scadenza per una gara in calendario (§7.1).
 * Restituisce { livello, testo } dove livello è:
 * "neutro" (> 14 giorni), "verde" (8–14), "giallo" (4–7), "rosso" (0–3), "scaduta".
 * Null se non c'è niente da mostrare: anche quando sei iscritto e hai pagato
 * (bastano le pillole verdi "Iscritto" e "Pagato", deciso con l'utente).
 */
export function statoScadenza(gara) {
  if (gara.stato !== 'in_programma' || gara.rinviata) return null;
  if (!iscrizioneDaSistemare(gara)) return null;

  const data = dataScadenza(gara);
  if (!data) return null;
  const giorni = giorniDaOggi(data);

  if (giorni < 0) return { livello: 'scaduta', testo: 'Scadenza passata' };
  if (giorni === 0) return { livello: 'rosso', testo: 'Scade oggi!' };
  if (giorni === 1) return { livello: 'rosso', testo: 'Scade domani!' };
  if (giorni <= 3) return { livello: 'rosso', testo: `Scade tra ${giorni} giorni` };
  if (giorni <= 7) return { livello: 'giallo', testo: `Scade tra ${giorni} giorni` };
  if (giorni <= 14) return { livello: 'verde', testo: `Scade tra ${giorni} giorni` };
  return { livello: 'neutro', testo: `Scade ${quando(data)}` };
}

/** Per le gare che mi piacciono: "Iscrizioni entro il 20 feb" (solo testo, senza colori). */
export function testoScadenzaMiPiace(gara) {
  const scadenza = gara.iscrizione?.scadenza;
  if (!scadenza) return '';
  return giorniDaOggi(scadenza) < 0
    ? 'Iscrizioni chiuse'
    : `Iscrizioni entro ${quando(scadenza)}`;
}

/**
 * Righe del riquadro avvisi (§7.2): solo ciò che chiede di fare qualcosa,
 * al massimo `massimo` righe, dalla più urgente. Una riga per gara al massimo.
 * Ogni riga: { tipo, garaId?, href, nome?, testo, urgenza } – il nome va in grassetto.
 *
 * @param gare          tutte le gare (già completate)
 * @param ultimoBackup  "YYYY-MM-DD" o null; undefined = non controllare il backup
 */
export function avvisiDaFare(gare, { ultimoBackup, massimo = 4 } = {}) {
  const righe = [];

  for (const gara of gare) {
    // Una gara rinviata non chiede niente finché non esce la nuova data
    if (gara.stato !== 'in_programma' || !gara.data || gara.rinviata) continue;
    const href = `#/gara/${encodeURIComponent(gara.id)}`;
    const giorniGara = giorniDaOggi(gara.data);

    // 1. Gara passata: com'è andata?
    if (giorniGara < 0) {
      righe.push({
        tipo: 'risultato', garaId: gara.id, href, nome: gara.nome,
        testo: 'com\'è andata? Inserisci il risultato',
        urgenza: 3.5,
      });
      continue;
    }

    // 2. Iscrizione o pagamento da sistemare, con scadenza entro 14 giorni (o già passata)
    const isc = gara.iscrizione ?? {};
    const scadenza = dataScadenza(gara);
    const giorniScadenza = scadenza ? giorniDaOggi(scadenza) : null;
    if (iscrizioneDaSistemare(gara) && scadenza && giorniScadenza <= 14) {
      const traQuanto = giorniScadenza === 0 ? 'scade oggi' : giorniScadenza === 1 ? 'scade domani' : `scade tra ${giorniScadenza} giorni`;
      let testo;
      if (giorniScadenza < 0) testo = 'la scadenza è passata, controlla l\'iscrizione';
      else if (isc.stato === 'non_iscritto' && !isc.pagato) testo = `iscriviti, ${traQuanto}`;
      else if (!isc.pagato) testo = `paga entro ${quando(scadenza)}${isc.prezzo != null ? ` (${formattaEuro(isc.prezzo)})` : ''}`;
      else testo = `completa l'iscrizione, ${traQuanto}`;
      righe.push({
        tipo: 'scadenza', garaId: gara.id, href, nome: gara.nome, testo,
        urgenza: Math.max(giorniScadenza, -1),
      });
      continue;
    }

    // 3. Si corre entro una settimana
    if (giorniGara < 7) {
      const giorno = quando(gara.data).replace(/^il /, '');
      const alle = gara.ora ? ` alle ${gara.ora}` : '';
      const pettorale = isc.pettorale ? `, pettorale ${isc.pettorale}` : '';
      // senza scadenza indicata, ricorda comunque cosa manca
      const manca = isc.stato === 'non_iscritto' ? ' e non sei ancora iscritto'
        : !isc.pagato ? ' e non hai ancora pagato'
        : isc.stato !== 'iscritto' ? ' e devi completare l\'iscrizione' : '';
      righe.push({
        tipo: 'gara', garaId: gara.id, href, nome: gara.nome,
        testo: `si corre ${giorno}${alle}${pettorale}${manca}`,
        urgenza: giorniGara + 0.5,
      });
    }
  }

  // 4. Backup (solo se richiesto e se c'è qualcosa da salvare)
  if (ultimoBackup !== undefined && gare.length > 0) {
    const giorni = ultimoBackup ? -giorniDaOggi(ultimoBackup) : null;
    if (giorni === null || giorni > 30) {
      righe.push({
        tipo: 'backup', href: '#/impostazioni',
        testo: giorni === null ? 'Non hai ancora fatto un backup' : `Non fai un backup da ${giorni} giorni`,
        urgenza: 1000,
      });
    }
  }

  return righe.sort((a, b) => a.urgenza - b.urgenza).slice(0, massimo);
}

/** Gare da pagare con scadenza entro 7 giorni: il numero da mostrare sull'icona (§7.3). */
export function numeroPerBadge(gare) {
  return gare.filter((g) => {
    if (g.stato !== 'in_programma' || g.rinviata || g.iscrizione?.pagato || daArchiviare(g) || !dataScadenza(g)) return false;
    const giorni = giorniDaOggi(dataScadenza(g));
    return giorni >= 0 && giorni <= 7;
  }).length;
}

/**
 * Numero sull'icona dell'app. Solo dove il sistema lo permette
 * (su iPhone: app aggiunta alla Home, iOS 16.4+, e permesso notifiche): altrimenti non fa niente.
 * Da provare sull'iPhone.
 */
export async function aggiornaBadge(gare) {
  try {
    const numero = numeroPerBadge(gare);
    if (numero > 0 && 'setAppBadge' in navigator) await navigator.setAppBadge(numero);
    else if (numero === 0 && 'clearAppBadge' in navigator) await navigator.clearAppBadge();
  } catch {
    // Il badge è un di più: se il sistema non lo concede, si ignora
  }
}
