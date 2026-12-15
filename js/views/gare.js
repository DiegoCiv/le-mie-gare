// Scheda "Gare": l'archivio di TUTTE le gare, in qualunque stato (SPECIFICHE §4.7).
// In cima "Nuova gara", poi ricerca per nome/città, filtro per stato ed elenco
// dalla più futura alla più vecchia. Toccando una gara si apre il dettaglio.
import { icone, vuotoSezione, titoloSezione } from '../icone.js';
import { tutteLeGare } from '../db.js';
import { STATI, completaGara, piuRecentiPrima } from '../gara.js';
import { esc, perRicerca } from '../html.js';
import { elencoGare } from './carta-gara.js';

const FILTRI = [
  { valore: 'tutte', etichetta: 'Tutte' },
  { valore: 'in_programma', etichetta: STATI.in_programma.plurale },
  { valore: 'mi_piace', etichetta: STATI.mi_piace.plurale },
  { valore: 'disputata', etichetta: STATI.disputata.plurale },
  { valore: 'non_partecipato', etichetta: STATI.non_partecipato.plurale },
];

// Ricerca e filtro restano come li hai lasciati quando torni dal dettaglio di una gara
const scelte = { testo: '', filtro: 'tutte' };

export default {
  titolo: 'Gare',
  scheda: 'gare',

  async mostra(contenitore) {
    const gare = (await tutteLeGare()).map(completaGara).sort(piuRecentiPrima);

    contenitore.innerHTML = `
      <a class="pulsante-principale" href="#/gara/nuova">
        ${icone.piu}<span>Nuova gara</span>
      </a>

      <section class="sezione" aria-labelledby="titolo-tutte">
        ${titoloSezione('titolo-tutte', 'Tutte le gare', gare.length)}
        ${gare.length === 0
          ? vuotoSezione(
            icone.pettorale,
            'Ancora nessuna gara. Aggiungine una: poi decidi se ti piace, se è in calendario o se l\'hai già corsa.'
          )
          : `
            <label class="ricerca">
              ${icone.cerca}
              <span class="solo-lettori">Cerca per nome o città</span>
              <input type="search" id="cerca-gare" placeholder="Cerca per nome o città" autocomplete="off" enterkeyhint="search" value="${esc(scelte.testo)}">
            </label>
            <div class="filtri" role="group" aria-label="Filtra per stato" data-no-swipe>
              ${FILTRI.map((f) => `
                <button type="button" class="filtro" data-filtro="${f.valore}" aria-pressed="${f.valore === scelte.filtro}">
                  ${esc(f.etichetta)} <span class="filtro-numero">${f.valore === 'tutte' ? gare.length : gare.filter((g) => g.stato === f.valore).length}</span>
                </button>`).join('')}
            </div>
            <p class="nota risultati-ricerca" id="risultati-ricerca" aria-live="polite"></p>
            <div id="elenco-gare"></div>`}
      </section>`;

    if (gare.length === 0) return;

    const campoRicerca = contenitore.querySelector('#cerca-gare');
    const zonaElenco = contenitore.querySelector('#elenco-gare');
    const zonaRisultati = contenitore.querySelector('#risultati-ricerca');

    const aggiornaElenco = () => {
      const cercato = perRicerca(scelte.testo.trim());
      const trovate = gare.filter((g) =>
        (scelte.filtro === 'tutte' || g.stato === scelte.filtro) &&
        (!cercato || perRicerca(`${g.nome} ${g.citta} ${g.provincia}`).includes(cercato))
      );
      const filtrando = cercato || scelte.filtro !== 'tutte';
      zonaRisultati.textContent = filtrando
        ? (trovate.length === 1 ? '1 gara trovata' : `${trovate.length} gare trovate`)
        : '';
      zonaElenco.innerHTML = trovate.length
        ? elencoGare(trovate, { mostraStato: true })
        : vuotoSezione(icone.cerca, 'Nessuna gara corrisponde alla ricerca.');
    };

    campoRicerca.addEventListener('input', () => {
      scelte.testo = campoRicerca.value;
      aggiornaElenco();
    });

    for (const pulsante of contenitore.querySelectorAll('.filtro')) {
      pulsante.addEventListener('click', () => {
        scelte.filtro = pulsante.dataset.filtro;
        for (const altro of contenitore.querySelectorAll('.filtro')) {
          altro.setAttribute('aria-pressed', String(altro === pulsante));
        }
        pulsante.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
        aggiornaElenco();
      });
    }

    aggiornaElenco();
    // il filtro scelto l'ultima volta deve essere visibile nella riga che scorre
    const filtroAttivo = contenitore.querySelector('.filtro[aria-pressed="true"]');
    const riga = contenitore.querySelector('.filtri');
    if (filtroAttivo && filtroAttivo.offsetLeft + filtroAttivo.offsetWidth > riga.clientWidth) {
      riga.scrollLeft = filtroAttivo.offsetLeft - 16;
    }
  },
};
