// Bacheca delle medaglie (SPECIFICHE §4.3): una medaglia per ogni gara disputata,
// raggruppate per anno. Al tocco la medaglia si gira e sul retro mostra tempo,
// passo, posizione e il collegamento al dettaglio della gara.
// Se c'è la foto della medaglia si vede intera (scontornata quando è stata salvata), con
// i km in un'etichetta; altrimenti la medaglia è disegnata, con i km scritti sopra.
import { esc } from '../html.js';
import { caricaFoto, liberaFoto } from '../allegati.js';
import { distanzaPerPasso, gruppoRecord } from '../gara.js';
import { pezziData, formattaTempo, formattaPasso, formattaKm } from '../date.js';

// Colore del nastro per distanza: così la bacheca non è tutta uguale
const NASTRI = {
  '5k': ['#2f80ed', '#1c5fb8'],
  '10k': ['#d1281d', '#9e1b13'],
  '15k': ['#16a085', '#0e7461'],
  mezza: ['#1d8a3a', '#13652a'],
  '30k': ['#0891b2', '#066b85'],
  maratona: ['#7c3aed', '#5b21b6'],
};
const NASTRO_ALTRO = ['#c2410c', '#93300a'];

/** Chilometri da scrivere sulla medaglia: "10", "21", "42", "11"; '' se manca la distanza. */
function chilometri(gara) {
  const fisse = { '5k': '5', '10k': '10', '15k': '15', mezza: '21', '30k': '30', maratona: '42' };
  if (fisse[gara.distanzaStandard]) return fisse[gara.distanzaStandard];
  return gara.distanzaKm ? String(Math.round(gara.distanzaKm)) : '';
}

/** Sfumature dell'oro, definite una volta sola per tutta la bacheca. */
const DEFINIZIONI = `
  <svg class="medaglie-definizioni" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="oro-medaglia" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fbe38e"/>
        <stop offset="0.45" stop-color="#e2b23c"/>
        <stop offset="1" stop-color="#b5850f"/>
      </linearGradient>
      <linearGradient id="oro-bordo" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#c9971c"/>
        <stop offset="1" stop-color="#8a6208"/>
      </linearGradient>
    </defs>
  </svg>`;

function disegnoMedaglia(gara) {
  const [chiaro, scuro] = NASTRI[gara.distanzaStandard] ?? NASTRO_ALTRO;
  const km = chilometri(gara);

  // Con la foto: la medaglia vera, intera e centrata; i km in un'etichetta del colore del nastro
  if (gara.fotoMedagliaId) {
    return `
    <span class="medaglia-foto-cornice">
      <img class="medaglia-foto" data-allegato="${esc(gara.fotoMedagliaId)}" alt="">
    </span>
    ${km ? `<span class="medaglia-km" style="--nastro:${scuro}">${esc(km)} km</span>` : ''}`;
  }

  const font = 'font-weight="800" fill="#6b4a07" font-family="-apple-system, system-ui, sans-serif"';
  // Numero e "km" sulla stessa riga, grandi (chiesto dall'utente, dic 2026). Questa è solo la
  // grandezza di partenza: adattaScritte() la porta alla più grande che sta dentro il cerchio.
  const grandezza = [19, 19, 16, 13][Math.min(km.length, 3)];
  const scritta = km
    ? `<text class="medaglia-scritta" x="50" y="${90 + Math.round(grandezza * 0.36)}" text-anchor="middle" font-size="${grandezza}" letter-spacing="-0.3" ${font}>${esc(km)} km</text>`
    : `<text x="50" y="99" text-anchor="middle" font-size="24" ${font}>?</text>`;
  return `
    <svg class="medaglia-disegno" viewBox="0 0 100 130" aria-hidden="true" focusable="false">
      <polygon points="18,0 44,0 60,50 40,56" fill="${chiaro}"/>
      <polygon points="56,0 82,0 60,56 40,50" fill="${scuro}"/>
      <rect x="43" y="44" width="14" height="9" rx="2" fill="url(#oro-bordo)"/>
      <circle cx="50" cy="90" r="38" fill="url(#oro-medaglia)" stroke="url(#oro-bordo)" stroke-width="4"/>
      <circle cx="50" cy="90" r="29" fill="none" stroke="#fff6d5" stroke-opacity="0.6" stroke-width="1.5"/>
      ${scritta}
    </svg>`;
}

function posizione(ris) {
  if (!ris.posizioneAssoluta) return '';
  return `${ris.posizioneAssoluta}°${ris.totaleArrivati ? ` su ${ris.totaleArrivati}` : ''}`;
}

/** Id delle gare che sono il record personale attuale della loro distanza. */
function recordAttuali(gare) {
  const migliori = new Map();
  for (const g of gare) {
    const tempo = g.risultato?.tempoSecondi;
    if (!tempo || !distanzaPerPasso(g)) continue;
    const chiave = gruppoRecord(g).chiave;
    const attuale = migliori.get(chiave);
    if (!attuale || tempo < attuale.risultato.tempoSecondi) migliori.set(chiave, g);
  }
  return new Set([...migliori.values()].map((g) => g.id));
}

function htmlMedaglia(gara, pb) {
  const ris = gara.risultato ?? {};
  const tempo = ris.tempoSecondi;
  const km = distanzaPerPasso(gara);
  const { giorno, mese } = pezziData(gara.data);
  const daCompletare = gara.daCompletare || !tempo;
  const pos = posizione(ris);

  return `
    <li class="medaglia">
      <div class="medaglia-interno">
        <button type="button" class="medaglia-faccia medaglia-fronte"
          aria-label="${esc(`${gara.nome}, ${chilometri(gara) ? `${chilometri(gara)} km, ` : ''}${giorno} ${mese}${pb ? ', record personale' : ''}. Mostra il risultato`)}">
          <span class="medaglia-immagine">
            ${disegnoMedaglia(gara)}
            ${pb ? '<span class="medaglia-pb">PB</span>' : ''}
            ${daCompletare ? '<span class="medaglia-completare" title="Dati da completare">!</span>' : ''}
          </span>
          <span class="medaglia-nome">${esc(gara.nome)}</span>
          <span class="medaglia-data">${esc(`${giorno} ${mese}`)}</span>
        </button>
        <div class="medaglia-faccia medaglia-retro" inert>
          <span class="medaglia-retro-nome">${esc(gara.nome)}</span>
          ${tempo
            ? `<strong class="medaglia-tempo">${esc(formattaTempo(tempo))}${pb ? '<span class="medaglia-pb" title="Record personale">PB</span>' : ''}</strong>
               ${km ? `<span>${esc(formattaPasso(tempo, km))}</span>` : ''}`
            : '<span class="medaglia-manca">Tempo da inserire</span>'}
          ${pos ? `<span>${esc(pos)}</span>` : ''}
          <a class="medaglia-dettaglio" href="#/gara/${encodeURIComponent(gara.id)}">Dettaglio gara</a>
        </div>
      </div>
    </li>`;
}

/** HTML della bacheca. `perAnno`: Map anno → gare (già in ordine, dalla più recente). */
export function htmlBacheca(perAnno, tutte) {
  liberaFoto();
  const pb = recordAttuali(tutte);
  return DEFINIZIONI + [...perAnno].map(([anno, gare]) => {
    const km = Math.round(gare.reduce((somma, g) => somma + (distanzaPerPasso(g) || 0), 0));
    const riepilogo = `${gare.length} ${gare.length === 1 ? 'gara' : 'gare'}${km ? ` · ${formattaKm(km)} km` : ''}`;
    return `
      <section class="sezione" aria-labelledby="bacheca-${anno}">
        <h2 class="sezione-titolo" id="bacheca-${anno}">${anno} <span class="contatore">· ${esc(riepilogo)}</span></h2>
        <ul class="bacheca">${gare.map((g) => htmlMedaglia(g, pb.has(g.id))).join('')}</ul>
      </section>`;
  }).join('');
}

// Cerchio interno della medaglia disegnata: centro (50, 90), filo chiaro di raggio 29 (spesso 1,5).
// La scritta deve stare tutta dentro un cerchio appena più piccolo, per non toccare il filo.
const RAGGIO_LIBERO = 26.5;
const ALTEZZA_CIFRE = 0.72;   // altezza visibile di cifre e "k" rispetto alla grandezza del carattere

/**
 * Porta "10 km" al carattere più grande che sta nel cerchio, misurando le scritte vere
 * (il carattere di sistema cambia da un telefono all'altro). Per restare coerenti, tutte le
 * medaglie con 1 o 2 cifre hanno la stessa grandezza, decisa dalla scritta più larga:
 * "5 km" non diventa più grande di "10 km". Con 3 cifre ("100 km") il carattere è più piccolo.
 */
function adattaScritte(contenitore) {
  const scritte = [...contenitore.querySelectorAll('.medaglia-scritta')];
  const gruppo = (scritta) => Math.max(2, scritta.textContent.length - 3);   // cifre, tolto " km"
  const larghe = new Map();   // gruppo → larghezza della scritta più larga, a grandezza 1

  const misura = (scritta) => {
    try { return scritta.getBBox().width / Number(scritta.getAttribute('font-size')); }
    catch { return 0; }   // non ancora disegnata
  };
  for (const scritta of scritte) {
    const g = gruppo(scritta);
    let larghezza = misura(scritta);
    if (!larghe.has(g)) {   // una volta per gruppo: anche la scritta di prova con tutte le cifre
      const testo = scritta.textContent;
      scritta.textContent = `${'8'.repeat(g)} km`;
      larghezza = Math.max(larghezza, misura(scritta));
      scritta.textContent = testo;
    }
    if (!larghezza) return;   // niente misura: restano le grandezze di partenza
    larghe.set(g, Math.max(larghe.get(g) ?? 0, larghezza));
  }

  for (const scritta of scritte) {
    // Il rettangolo della scritta (larghezza × altezza) deve avere gli angoli dentro il cerchio
    const grandezza = Math.floor(RAGGIO_LIBERO / Math.hypot(larghe.get(gruppo(scritta)) / 2, ALTEZZA_CIFRE / 2) * 10) / 10;
    scritta.setAttribute('font-size', grandezza);
    scritta.setAttribute('y', (90 + grandezza * ALTEZZA_CIFRE / 2).toFixed(1));   // centrata in verticale
  }
}

/** Foto e tocchi: la medaglia si gira; ne resta girata una sola alla volta. */
export function attivaBacheca(contenitore) {
  caricaFoto(contenitore);   // le miniature delle foto, lette dal database solo adesso
  adattaScritte(contenitore);

  const gira = (medaglia, girata) => {
    medaglia.classList.toggle('girata', girata);
    medaglia.querySelector('.medaglia-fronte').inert = girata;
    medaglia.querySelector('.medaglia-retro').inert = !girata;
  };

  for (const medaglia of contenitore.querySelectorAll('.medaglia')) {
    // Lo stato attivo (focus) si sposta solo se usi la tastiera (evento.detail === 0):
    // col dito non serve, e sull'iPhone lascerebbe una cornice sul pulsante.
    medaglia.querySelector('.medaglia-fronte').addEventListener('click', (evento) => {
      for (const altra of contenitore.querySelectorAll('.medaglia.girata')) gira(altra, false);
      gira(medaglia, true);
      if (evento.detail === 0) medaglia.querySelector('.medaglia-dettaglio').focus({ preventScroll: true });
    });
    // Un tocco sul retro (fuori dal collegamento) la rigira
    medaglia.querySelector('.medaglia-retro').addEventListener('click', (evento) => {
      if (evento.target.closest('a')) return;
      gira(medaglia, false);
      if (evento.detail === 0) medaglia.querySelector('.medaglia-fronte').focus({ preventScroll: true });
    });
  }
}
