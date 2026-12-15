// Avvio dell'app, router (navigazione con l'hash, es. #/in-programma), schede,
// animazioni di passaggio tra le schede e swipe a destra/sinistra.
import { registraServiceWorker, richiediMemoriaPersistente } from './pwa.js';
import { applicaTema } from './tema.js';
import inProgramma from './views/in-programma.js';
import medagliere from './views/medagliere.js';
import gare from './views/gare.js';
import statistiche from './views/statistiche.js';
import impostazioni from './views/impostazioni.js';
import dettaglioGara from './views/dettaglio-gara.js';
import { nuovaGara, modificaGara } from './views/modulo-gara.js';
import { aggiornaDalCalendario } from './calendario.js';
import { mostraToast } from './toast.js';

const ROTTA_INIZIALE = '/in-programma';

// Ordine delle schede nella barra in basso: serve a capire la direzione dell'animazione
// (verso destra o verso sinistra) e a sapere quale scheda viene "dopo" con lo swipe.
const ORDINE_SCHEDE = ['in-programma', 'medagliere', 'gare', 'statistiche'];

// Elenco delle rotte: "schema" è un'espressione regolare sul percorso dopo il "#".
// I gruppi tra parentesi diventano i parametri passati alla vista (es. l'id della gara).
const rotte = [
  { schema: /^\/in-programma$/, vista: inProgramma },
  { schema: /^\/medagliere$/, vista: medagliere },
  { schema: /^\/gare(?:\/(proposte|mie))?$/, vista: gare }, // #/gare/proposte, #/gare/mie
  { schema: /^\/statistiche$/, vista: statistiche },
  { schema: /^\/impostazioni$/, vista: impostazioni }, // dall'ingranaggio in alto a destra
  { schema: /^\/gara\/nuova$/, vista: nuovaGara },
  // es. #/gara/g_123/modifica oppure #/gara/g_123/modifica/disputata ("Sposta in → Disputata")
  { schema: /^\/gara\/([\w-]+)\/modifica(?:\/([a-z_]+))?$/, vista: modificaGara },
  { schema: /^\/gara\/([\w-]+)$/, vista: dettaglioGara },
];

const el = {
  contenuto: document.getElementById('contenuto'),
  testata: document.querySelector('.testata'),
  marchio: document.getElementById('marchio'),
  titolo: document.getElementById('titolo'),
  indietro: document.getElementById('indietro'),
  impostazioni: document.getElementById('link-impostazioni'),
  schede: document.querySelectorAll('.schede a'),
};

const movimentoRidotto = window.matchMedia('(prefers-reduced-motion: reduce)');

let vistaCorrente = null;
let passiNellApp = 0; // quante volte abbiamo navigato dentro l'app (serve a "Indietro")

/** Legge il percorso dall'hash: "#/gara/123" → "/gara/123". */
function percorsoAttuale() {
  const hash = location.hash.replace(/^#/, '');
  return hash || ROTTA_INIZIALE;
}

/** Quanto è "in profondità" una schermata: 0 = scheda, 1 = dettaglio/impostazioni, 2 = modulo. */
const livello = (vista) => vista.livello ?? (vista.indietro ? 1 : 0);

/**
 * Da che parte deve scorrere la nuova pagina:
 *  - "avanti"   = entra da destra (scheda più a destra, oppure si va più in profondità)
 *  - "indietro" = entra da sinistra (scheda più a sinistra, oppure si torna su)
 *  - null       = nessuna animazione (stessa pagina, primo avvio)
 */
function direzioneVerso(nuovaVista) {
  const vecchia = vistaCorrente;
  if (!vecchia || vecchia === nuovaVista) return null;
  if (livello(nuovaVista) !== livello(vecchia)) {
    return livello(nuovaVista) > livello(vecchia) ? 'avanti' : 'indietro';
  }
  const da = ORDINE_SCHEDE.indexOf(vecchia.scheda);
  const a = ORDINE_SCHEDE.indexOf(nuovaVista.scheda);
  return a >= da ? 'avanti' : 'indietro';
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

  // Indirizzo sconosciuto (o vecchio, es. #/disputate): torniamo alla scheda iniziale
  // senza aggiungere un passo alla cronologia.
  if (!trovata) {
    location.replace(`#${ROTTA_INIZIALE}`);
    return;
  }

  const vista = trovata.vista;
  const direzione = direzioneVerso(vista);
  vistaCorrente = vista;

  // Tutto ciò che cambia sullo schermo sta in questa funzione,
  // così l'animazione può "fotografare" il prima e il dopo.
  const aggiorna = async () => {
    aggiornaTestataESchede(vista);
    if (direzione) window.scrollTo(0, 0);
    try {
      await vista.mostra(el.contenuto, parametri);
    } catch (errore) {
      console.error('[App] Errore nella vista', vista.titolo, errore);
      el.contenuto.innerHTML = '<p class="nota">Si è verificato un errore. Riprova.</p>';
    }
  };

  await conAnimazione(direzione, aggiorna);
}

function aggiornaTestataESchede(vista) {
  // Nelle schede principali: al centro il logo "Pettorali" e a destra l'ingranaggio;
  // il nome della scheda resta solo per i lettori di schermo (VoiceOver).
  // Nelle schermate interne (Impostazioni, dettaglio gara, modulo): "Indietro" a
  // sinistra e il titolo della schermata al centro, al posto del logo.
  const interna = Boolean(vista.indietro);
  el.marchio.hidden = interna;
  el.titolo.textContent = interna ? vista.titolo : ` – ${vista.titolo}`;
  el.titolo.classList.toggle('solo-lettori', !interna);
  el.indietro.hidden = !interna;
  el.impostazioni.hidden = interna;
  document.title = vista.scheda === ORDINE_SCHEDE[0] ? 'Pettorali' : `${vista.titolo} · Pettorali`;

  // Scheda evidenziata in basso
  for (const link of el.schede) {
    if (link.dataset.scheda === vista.scheda) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }
}

/**
 * Esegue "aggiorna" con un'animazione di scorrimento laterale.
 * 1. Se il browser supporta le View Transitions (Safari 18+, Chrome): la pagina vecchia
 *    esce tutta da un lato mentre la nuova entra di corsa dall'altro e frena (vedi style.css).
 * 2. Altrimenti: solo la pagina nuova entra di corsa, con la stessa frenata.
 * Con "Riduci movimento" attivo nelle impostazioni dell'iPhone: nessuna animazione.
 */
async function conAnimazione(direzione, aggiorna) {
  if (!direzione || movimentoRidotto.matches) {
    await aggiorna();
    return;
  }

  document.documentElement.dataset.direzione = direzione;

  if (document.startViewTransition) {
    const transizione = document.startViewTransition(aggiorna);
    try {
      await transizione.updateCallbackDone;
    } catch {
      // se l'animazione fallisce la pagina è comunque aggiornata
    }
    return;
  }

  // Browser senza View Transitions: solo la pagina nuova "corre" dentro
  // (stessi tempi e stessa frenata del CSS, ma senza la pagina vecchia che esce).
  await aggiorna();
  const segno = direzione === 'avanti' ? 1 : -1;
  el.contenuto.animate(
    [
      { transform: `translateX(${100 * segno}%) skewX(${3 * segno}deg)`, easing: 'cubic-bezier(0.3, 0, 0.25, 1)' },
      { transform: `translateX(${-3 * segno}%) skewX(${-0.6 * segno}deg)`, offset: 0.62, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' },
      { transform: 'translateX(0) skewX(0)' },
    ],
    { duration: 560 }
  );
}

// ---------- Swipe a destra / sinistra per cambiare scheda ----------
// Un trascinamento orizzontale deciso (non uno scorrimento verticale) porta alla scheda
// accanto, come sfogliare le pagine. Funziona in tutto lo schermo tranne la barra in basso.
// Nelle schermate interne (es. Impostazioni) lo swipe verso destra fa "Indietro", come su iOS.

function attivaSwipe() {
  let inizio = null;

  document.addEventListener(
    'touchstart',
    (evento) => {
      const tocco = evento.touches[0];
      const dentroUnCampo = evento.target.closest('input, textarea, select, .schede, [data-no-swipe]');
      inizio = evento.touches.length === 1 && !dentroUnCampo
        ? { x: tocco.clientX, y: tocco.clientY, tempo: Date.now() }
        : null;
    },
    { passive: true }
  );

  document.addEventListener(
    'touchend',
    (evento) => {
      if (!inizio || !vistaCorrente) return;
      const tocco = evento.changedTouches[0];
      const dx = tocco.clientX - inizio.x;
      const dy = tocco.clientY - inizio.y;
      const durata = Date.now() - inizio.tempo;
      inizio = null;

      // Deve essere: abbastanza lungo, soprattutto orizzontale, e abbastanza veloce
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6 || durata > 700) return;

      if (vistaCorrente.indietro) {
        // nel modulo gara niente swipe: si perderebbe quello che hai scritto
        if (dx > 0 && !vistaCorrente.senzaSwipe) el.indietro.click();
        return;
      }

      const posizione = ORDINE_SCHEDE.indexOf(vistaCorrente.scheda);
      const prossima = ORDINE_SCHEDE[posizione + (dx < 0 ? 1 : -1)];
      if (prossima) location.hash = `#/${prossima}`;
    },
    { passive: true }
  );
}

// ---------- Eventi ----------

window.addEventListener('hashchange', () => {
  passiNellApp++;
  mostraRotta();
});

// "Indietro": se siamo arrivati da un'altra schermata dell'app torniamo lì,
// altrimenti andiamo alla scheda iniziale. Il modulo gara può chiedere conferma prima.
el.indietro.addEventListener('click', async () => {
  if (vistaCorrente?.puoUscire && !(await vistaCorrente.puoUscire())) return;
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
      window.scrollTo({ top: 0, behavior: movimentoRidotto.matches ? 'auto' : 'smooth' });
    }
  });
}

// ---------- Calendario delle gare ----------
// All'apertura (e quando torni nell'app dopo almeno un'ora) si scarica il calendario
// e le tue gare collegate si aggiornano da sole (data, ora, luogo cambiati dall'organizzatore).
const OGNI_QUANTO_MS = 60 * 60 * 1000;
let ultimoControllo = 0;

async function controllaCalendario() {
  ultimoControllo = Date.now();
  const { aggiornate } = await aggiornaDalCalendario({ forza: true });
  if (!aggiornate) return;
  mostraToast(aggiornate === 1 ? '1 tua gara aggiornata dal calendario' : `${aggiornate} tue gare aggiornate dal calendario`);
  // ridisegna la schermata con i dati nuovi, ma mai un modulo che stai compilando
  if (vistaCorrente && livello(vistaCorrente) < 2) mostraRotta();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - ultimoControllo > OGNI_QUANTO_MS) {
    controllaCalendario();
  }
});

// ---------- Avvio ----------

if (!location.hash) {
  // Prima apertura (o dalla Home): scheda iniziale, senza voce in più nella cronologia
  history.replaceState(null, '', `#${ROTTA_INIZIALE}`);
}
applicaTema();
mostraRotta();
attivaSwipe();
registraServiceWorker();
richiediMemoriaPersistente();
controllaCalendario();
