// Service worker di "Pettorali".
// Tiene in cache tutti i file dell'app così funziona anche offline (modalità aereo).
//
// IMPORTANTE: a ogni modifica di un file dell'app incrementa VERSIONE
// (pettorali-v5 → pettorali-v6 → ...). È così che l'iPhone capisce che c'è un aggiornamento.

const VERSIONE = 'pettorali-v28';

// Elenco esplicito dei file da precaricare (percorsi relativi a questo file).
const FILE_APP = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/pwa.js',
  './js/icone.js',
  './js/toast.js',
  './js/tema.js',
  './js/db.js',
  './js/date.js',
  './js/html.js',
  './js/gara.js',
  './js/stats.js',
  './js/grafici.js',
  './js/scadenze.js',
  './js/calendario.js',
  './js/conferma.js',
  './js/allegati.js',
  './js/views/in-programma.js',
  './js/views/medagliere.js',
  './js/views/gare.js',
  './js/views/statistiche.js',
  './js/views/impostazioni.js',
  './js/views/carta-gara.js',
  './js/views/bacheca-medaglie.js',
  './js/views/dettaglio-gara.js',
  './js/views/modulo-gara.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

// Sul PC (Live Server, localhost) preferiamo la rete: così vedi subito le modifiche
// senza dover cambiare VERSIONE ogni volta. Se la rete manca, si usa la cache.
const IN_SVILUPPO = ['localhost', '127.0.0.1'].includes(self.location.hostname);

// ---------- Installazione: scarica e salva tutti i file ----------
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSIONE).then((cache) =>
      // cache: 'reload' evita di salvare copie vecchie dalla cache HTTP del browser
      cache.addAll(FILE_APP.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
  // Niente skipWaiting automatico: aspettiamo che l'utente tocchi "aggiorna".
});

// ---------- Attivazione: elimina le cache delle versioni vecchie ----------
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const nomi = await caches.keys();
      await Promise.all(
        nomi
          // 'gare-' è il prefisso delle versioni di prima, quando l'app si chiamava "Le mie gare"
          .filter((nome) => (nome.startsWith('pettorali-') || nome.startsWith('gare-')) && nome !== VERSIONE)
          .map((nome) => caches.delete(nome))
      );
      await self.clients.claim();
    })()
  );
});

// ---------- Messaggi dall'app ----------
self.addEventListener('message', (evento) => {
  const tipo = evento.data?.tipo;
  if (tipo === 'AGGIORNA') {
    // L'utente ha toccato "Nuova versione disponibile"
    self.skipWaiting();
  } else if (tipo === 'VERSIONE') {
    evento.ports[0]?.postMessage(VERSIONE);
  }
});

// ---------- Richieste: prima la cache, poi la rete ----------
self.addEventListener('fetch', (evento) => {
  const richiesta = evento.request;
  if (richiesta.method !== 'GET') return;

  const url = new URL(richiesta.url);
  if (url.origin !== self.location.origin) return; // risorse esterne: non le gestiamo

  // Il calendario delle gare cambia due volte al giorno: prima la rete, e se manca l'ultima copia salvata
  if (url.pathname.includes('/dati/')) {
    evento.respondWith(datiPrimaLaRete(richiesta));
    return;
  }

  evento.respondWith(IN_SVILUPPO ? primaLaRete(richiesta) : primaLaCache(richiesta));
});

// Cache a parte per i dati, che non si cancella quando esce una nuova versione dell'app
const CACHE_DATI = 'calendario-dati';

async function datiPrimaLaRete(richiesta) {
  const cache = await caches.open(CACHE_DATI);
  try {
    const risposta = await fetch(richiesta, { cache: 'no-cache' });
    if (risposta.ok) await cache.put(richiesta.url.split('?')[0], risposta.clone());
    return risposta;
  } catch {
    const salvata = await cache.match(richiesta.url.split('?')[0]);
    if (salvata) return salvata;
    throw new Error('Calendario non disponibile offline');
  }
}

async function primaLaCache(richiesta) {
  const cache = await caches.open(VERSIONE);
  const trovata = await cache.match(richiesta, { ignoreSearch: true });
  if (trovata) return trovata;

  // Apertura dell'app (navigazione) non trovata in cache: restituiamo la pagina principale
  if (richiesta.mode === 'navigate') {
    const pagina = await cache.match('./index.html');
    if (pagina) return pagina;
  }
  return fetch(richiesta);
}

async function primaLaRete(richiesta) {
  try {
    return await fetch(richiesta, { cache: 'no-store' });
  } catch {
    return primaLaCache(richiesta);
  }
}
