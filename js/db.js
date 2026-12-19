// Database dell'app in IndexedDB (dentro il telefono, niente server).
// Un solo database "pettorali", versione 1, con tre archivi:
//  - gare:         una riga per gara (chiave "id", indici "data" e "stato")
//  - allegati:     file e foto delle gare (chiave "id", indice "garaId"); per ora la foto della medaglia
//  - impostazioni: coppie nome → valore (es. "societa", "ultimoBackup")
// Tutte le funzioni restituiscono Promise, così le viste possono usare "await".

const NOME_DB = 'pettorali';
const VERSIONE_DB = 1;

let promessaDb = null;

/** Apre il database (una volta sola) e, al primo avvio, crea gli archivi. */
function apriDb() {
  if (promessaDb) return promessaDb;

  promessaDb = new Promise((risolvi, rifiuta) => {
    const richiesta = indexedDB.open(NOME_DB, VERSIONE_DB);

    richiesta.onupgradeneeded = () => {
      const db = richiesta.result;
      if (!db.objectStoreNames.contains('gare')) {
        const gare = db.createObjectStore('gare', { keyPath: 'id' });
        gare.createIndex('data', 'data');
        gare.createIndex('stato', 'stato');
      }
      if (!db.objectStoreNames.contains('allegati')) {
        const allegati = db.createObjectStore('allegati', { keyPath: 'id' });
        allegati.createIndex('garaId', 'garaId');
      }
      if (!db.objectStoreNames.contains('impostazioni')) {
        db.createObjectStore('impostazioni');
      }
    };

    richiesta.onsuccess = () => {
      const db = richiesta.result;
      // Se una versione nuova dell'app aggiorna il database, questa si fa da parte
      db.onversionchange = () => {
        db.close();
        promessaDb = null;
      };
      risolvi(db);
    };

    richiesta.onerror = () => {
      promessaDb = null;
      rifiuta(richiesta.error);
    };
    richiesta.onblocked = () => console.warn('[DB] Apertura bloccata da un\'altra finestra dell\'app');
  });

  return promessaDb;
}

/** Trasforma una richiesta IndexedDB in una Promise. */
function attendi(richiesta) {
  return new Promise((risolvi, rifiuta) => {
    richiesta.onsuccess = () => risolvi(richiesta.result);
    richiesta.onerror = () => rifiuta(richiesta.error);
  });
}

/** Promise che si risolve quando la transazione è davvero salvata. */
function fine(tx) {
  return new Promise((risolvi, rifiuta) => {
    tx.oncomplete = () => risolvi();
    tx.onerror = () => rifiuta(tx.error);
    tx.onabort = () => rifiuta(tx.error ?? new Error('Transazione annullata'));
  });
}

/** Nuovo identificativo univoco, es. "g_1733932800000_ab12". */
export function nuovoId(prefisso) {
  const casuale = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
  return `${prefisso}_${Date.now()}_${casuale}`;
}

// ---------- Gare ----------

/** Tutte le gare (in ordine di id: chi le usa le riordina come serve). */
export async function tutteLeGare() {
  const db = await apriDb();
  return attendi(db.transaction('gare').objectStore('gare').getAll());
}

/** Una gara, oppure undefined se non esiste. */
export async function leggiGara(id) {
  const db = await apriDb();
  return attendi(db.transaction('gare').objectStore('gare').get(id));
}

/** Salva (nuova o modificata) e restituisce la gara salvata, con id e date aggiornate. */
export async function salvaGara(gara) {
  const adesso = new Date().toISOString();
  const daSalvare = {
    ...gara,
    id: gara.id || nuovoId('g'),
    creatoIl: gara.creatoIl || adesso,
    aggiornatoIl: adesso,
  };
  const db = await apriDb();
  const tx = db.transaction('gare', 'readwrite');
  tx.objectStore('gare').put(daSalvare);
  await fine(tx);
  return daSalvare;
}

/** Elimina una gara e tutti i suoi allegati, in un colpo solo (o tutto o niente). */
export async function eliminaGara(id) {
  const db = await apriDb();
  const tx = db.transaction(['gare', 'allegati'], 'readwrite');
  tx.objectStore('gare').delete(id);
  // Gli allegati si cancellano dentro la stessa transazione, appena se ne conoscono le chiavi
  const richiestaChiavi = tx.objectStore('allegati').index('garaId').getAllKeys(id);
  richiestaChiavi.onsuccess = () => {
    for (const chiave of richiestaChiavi.result) tx.objectStore('allegati').delete(chiave);
  };
  await fine(tx);
}

// ---------- Allegati ----------

/** Un allegato (con il file e la miniatura), oppure undefined. */
export async function leggiAllegato(id) {
  const db = await apriDb();
  return attendi(db.transaction('allegati').objectStore('allegati').get(id));
}

/**
 * Mette la foto della medaglia a una gara, sostituendo quella vecchia se c'era.
 * Gara e allegati si aggiornano insieme (o tutto o niente). Restituisce la gara salvata.
 */
export async function salvaFotoMedaglia(gara, { blob, miniatura, nome, mime }) {
  const adesso = new Date().toISOString();
  const allegato = {
    id: nuovoId('a'),
    garaId: gara.id,
    tipo: 'medaglia',
    nome,
    mime,
    blob,
    miniatura,
    dimensione: blob.size,
    creatoIl: adesso,
  };
  const vecchia = gara.fotoMedagliaId;
  const aggiornata = {
    ...gara,
    fotoMedagliaId: allegato.id,
    allegati: [...(gara.allegati ?? []).filter((id) => id !== vecchia), allegato.id],
    aggiornatoIl: adesso,
  };
  const db = await apriDb();
  const tx = db.transaction(['gare', 'allegati'], 'readwrite');
  if (vecchia) tx.objectStore('allegati').delete(vecchia);
  tx.objectStore('allegati').put(allegato);
  tx.objectStore('gare').put(aggiornata);
  await fine(tx);
  return aggiornata;
}

/** Toglie la foto della medaglia (e il suo file) da una gara. Restituisce la gara salvata. */
export async function togliFotoMedaglia(gara) {
  const vecchia = gara.fotoMedagliaId;
  const aggiornata = {
    ...gara,
    fotoMedagliaId: null,
    allegati: (gara.allegati ?? []).filter((id) => id !== vecchia),
    aggiornatoIl: new Date().toISOString(),
  };
  const db = await apriDb();
  const tx = db.transaction(['gare', 'allegati'], 'readwrite');
  if (vecchia) tx.objectStore('allegati').delete(vecchia);
  tx.objectStore('gare').put(aggiornata);
  await fine(tx);
  return aggiornata;
}

// ---------- Impostazioni ----------

export async function leggiImpostazione(nome) {
  const db = await apriDb();
  return attendi(db.transaction('impostazioni').objectStore('impostazioni').get(nome));
}

export async function salvaImpostazione(nome, valore) {
  const db = await apriDb();
  const tx = db.transaction('impostazioni', 'readwrite');
  tx.objectStore('impostazioni').put(valore, nome);
  await fine(tx);
}
