// Funzioni "da app installata": service worker, avviso di aggiornamento,
// versione dell'app e richiesta di memoria persistente.

let aggiornamentoRichiesto = false;

/**
 * Registra il service worker e mostra l'avviso "Nuova versione disponibile"
 * quando ne arriva uno nuovo (cioè quando è cambiata VERSIONE in sw.js).
 */
export function registraServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    console.info('[PWA] Service worker non supportato da questo browser.');
    return;
  }

  // Quando il nuovo service worker prende il controllo, ricarichiamo la pagina
  // (solo se l'ha chiesto l'utente toccando l'avviso, non al primo avvio).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (aggiornamentoRichiesto) {
      aggiornamentoRichiesto = false;
      location.reload();
    }
  });

  navigator.serviceWorker
    .register('./sw.js')
    .then((registrazione) => {
      // Un aggiornamento era già stato scaricato in una visita precedente
      if (registrazione.waiting && navigator.serviceWorker.controller) {
        mostraAvvisoAggiornamento(registrazione.waiting);
      }

      registrazione.addEventListener('updatefound', () => {
        const nuovo = registrazione.installing;
        if (!nuovo) return;
        nuovo.addEventListener('statechange', () => {
          // "installed" + un controller già attivo = è un aggiornamento, non il primo avvio
          if (nuovo.state === 'installed' && navigator.serviceWorker.controller) {
            mostraAvvisoAggiornamento(nuovo);
          }
        });
      });

      // Sull'iPhone l'app installata resta aperta a lungo: quando torna in primo
      // piano controlliamo se su GitHub Pages c'è una versione nuova.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          registrazione.update().catch(() => {});
        }
      });
    })
    .catch((errore) => console.warn('[PWA] Registrazione service worker non riuscita:', errore));
}

function mostraAvvisoAggiornamento(workerInAttesa) {
  const avviso = document.getElementById('avviso-aggiornamento');
  if (!avviso) return;
  avviso.hidden = false;
  avviso.onclick = () => {
    aggiornamentoRichiesto = true;
    avviso.disabled = true;
    avviso.textContent = 'Aggiornamento in corso…';
    workerInAttesa.postMessage({ tipo: 'AGGIORNA' });
  };
}

/**
 * Chiede al service worker attivo la sua VERSIONE (es. "gare-v1").
 * Restituisce null se non c'è un service worker (es. primo avvio o browser senza supporto).
 */
export function chiediVersioneApp() {
  const controller = navigator.serviceWorker?.controller;
  if (!controller) return Promise.resolve(null);

  return new Promise((risolvi) => {
    const canale = new MessageChannel();
    const timer = setTimeout(() => risolvi(null), 1500);
    canale.port1.onmessage = (evento) => {
      clearTimeout(timer);
      risolvi(evento.data ?? null);
    };
    controller.postMessage({ tipo: 'VERSIONE' }, [canale.port2]);
  });
}

/**
 * Chiede al browser di non cancellare i dati dell'app quando manca spazio.
 * Su iPhone riduce (non elimina) il rischio di perdere i dati: il backup resta essenziale.
 */
export async function richiediMemoriaPersistente() {
  try {
    if (navigator.storage?.persist) {
      const giaPersistente = await navigator.storage.persisted?.();
      if (giaPersistente) return true;
      const concessa = await navigator.storage.persist();
      console.info('[PWA] Memoria persistente:', concessa ? 'concessa' : 'non concessa');
      return concessa;
    }
  } catch (errore) {
    console.warn('[PWA] Richiesta memoria persistente non riuscita:', errore);
  }
  return false;
}
