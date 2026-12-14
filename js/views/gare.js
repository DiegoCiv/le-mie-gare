// Scheda "Gare": l'elenco di TUTTE le gare (in calendario, che mi piacciono, disputate)
// e il pulsante per aggiungerne una nuova.
// Per ora solo il pulsante e lo stato vuoto. Nel prossimo passo: database, modulo gara,
// ricerca e filtri per stato.
import { icone, vuotoSezione, titoloSezione } from '../icone.js';
import { mostraToast } from '../toast.js';

export default {
  titolo: 'Gare',
  scheda: 'gare',

  mostra(contenitore) {
    const totale = 0; // arriverà dal database

    contenitore.innerHTML = `
      <button type="button" class="pulsante-principale" id="nuova-gara">
        ${icone.piu}<span>Nuova gara</span>
      </button>

      <section class="sezione" aria-labelledby="titolo-tutte">
        ${titoloSezione('titolo-tutte', 'Tutte le gare', totale)}
        ${vuotoSezione(
          icone.pettorale,
          'Ancora nessuna gara. Aggiungine una: poi decidi se ti piace, se è in calendario o se l\'hai già corsa.'
        )}
      </section>`;

    contenitore.querySelector('#nuova-gara').addEventListener('click', () => {
      mostraToast('Il modulo per aggiungere una gara arriva nel prossimo passo.');
    });
  },
};
