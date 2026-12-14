// Avvio dell'app, router (navigazione con l'hash, es. #/in-programma) e schede.
import { registraServiceWorker, richiediMemoriaPersistente } from './pwa.js';
import inProgramma from './views/in-programma.js';
import medagliere from './views/medagliere.js';
import statistiche from './views/statistiche.js';
import impostazioni from './views/impostazioni.js';

const ROTTA_INIZIALE = '/in-programma';

// Elenco delle rotte: "schema" è un'espressione regolare sul percorso dopo il "#".
// I gruppi tra parentesi diventano i parametri passati alla vista (es. l'id della gara).
const rotte = [
  { schema: /^\/in-programma$/, vista: inProgramma },
  { schema: /^\/medagliere$/, vista: medagliere },
  { schema: /^\/statistiche$/, vista: statistiche },
  { schema: /^\/impostazioni$/, vista: impostazioni },
  // Prossimi passi: { schema: /^\/gara\/([\w-]+)$/, vista: dettaglioGara }, ...
];

const el = {
  contenuto: document.getElementById('contenuto'),
  titolo: document.getElementById('titolo'),
  indietro: document.getElementById('indietro'),
  impostazioni: document.getElementById('link-impostazioni'),
  aggiungi: document.getElementById('aggiungi'),
  schede: document.querySelectorAll('.schede a'),
  toast: document.getElementById('toast'),
};

let vistaCorrente = null;
let passiNellApp = 0; // quante volte abbiamo navigato dentro l'app (serve a "Indietro")

/** Legge il percorso dall'hash: "#/gara/123" → "/gara/123". */
function percorsoAttuale() {
  const hash = location.hash.replace(/^#/, '');
  return hash || ROTTA_INIZIALE;
}

/** Trova la rotta giusta e mostra la vista corrispondente. */
async function mostraRotta() {
  const percorso = percorsoAttuale();
  let trovata = null;
  let parametri = [];

  for (const rotta of rotte) {
    const corrispondenza = percorso.match(rotta.schema);
    if (corrispondenza) {
      trovata = rotta;
      parametri = corrispondenza.slice(1).map(decodeURIComponent);
      break;
    }
  }

  // Indirizzo sconosciuto (o vuoto): torniamo alla scheda iniziale senza
  // aggiungere un passo alla cronologia.
  if (!trovata) {
    location.replace(`#${ROTTA_INIZIALE}`);
    return;
  }

  const vista = trovata.vista;
  const stessaVista = vista === vistaCorrente;
  vistaCorrente = vista;

  // Testata: nelle schede principali niente titolo visibile (resta solo per i lettori
  // di schermo); nelle schermate con "Indietro" (impostazioni, dettaglio) il titolo si vede.
  el.titolo.textContent = vista.titolo;
  el.titolo.classList.toggle('solo-lettori', !vista.indietro);
  document.body.classList.toggle('in-scheda', !vista.indietro);
  document.title = `${vista.titolo} · Le mie gare`;
  el.indietro.hidden = !vista.indietro;
  el.impostazioni.hidden = Boolean(vista.indietro);

  // Pulsante "+": visibile solo dove ha senso
  el.aggiungi.hidden = !vista.pulsanteAggiungi;

  // Scheda evidenziata in basso
  for (const link of el.schede) {
    if (link.dataset.scheda === vista.scheda) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }

  if (!stessaVista) window.scrollTo(0, 0);

  try {
    await vista.mostra(el.contenuto, parametri);
  } catch (errore) {
    console.error('[App] Errore nella vista', vista.titolo, errore);
    el.contenuto.innerHTML = '<p class="nota">Si è verificato un errore. Riprova.</p>';
  }
}

/** Mostra un messaggio breve in basso che sparisce da solo. */
let timerToast = null;
export function mostraToast(testo, durataMs = 2500) {
  el.toast.textContent = testo;
  el.toast.classList.add('visibile');
  clearTimeout(timerToast);
  timerToast = setTimeout(() => el.toast.classList.remove('visibile'), durataMs);
}

// ---------- Eventi ----------

window.addEventListener('hashchange', () => {
  passiNellApp++;
  mostraRotta();
});

// "Indietro": se siamo arrivati da un'altra schermata dell'app torniamo lì,
// altrimenti (es. app aperta direttamente sulle impostazioni) andiamo alla scheda iniziale.
el.indietro.addEventListener('click', () => {
  if (passiNellApp > 0) {
    history.back();
  } else {
    location.replace(`#${ROTTA_INIZIALE}`);
  }
});

// Toccare la scheda già attiva riporta in cima, come nelle app iOS.
for (const link of el.schede) {
  link.addEventListener('click', (evento) => {
    if (link.getAttribute('aria-current') === 'page') {
      evento.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
}

// Pulsante "+": il modulo gara arriverà nel prossimo passo.
el.aggiungi.addEventListener('click', () => {
  mostraToast('Il modulo per aggiungere una gara arriva nel prossimo passo.');
});

// ---------- Avvio ----------

if (!location.hash) {
  // Prima apertura (o dalla Home): scheda iniziale, senza voce in più nella cronologia
  history.replaceState(null, '', `#${ROTTA_INIZIALE}`);
}
mostraRotta();
registraServiceWorker();
richiediMemoriaPersistente();
