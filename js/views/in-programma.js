// Scheda "In programma", divisa in due parti:
//  - sopra, "In calendario": le gare che correrò davvero (iscrizione, pagamento, scadenze);
//  - sotto, "Mi piacciono": le gare che mi interessano e che potrei fare.
// Per ora solo gli stati vuoti. Nei prossimi passi: riquadro avvisi, elenchi, colori scadenza.
import { icone } from '../icone.js';

/** Piccolo riquadro vuoto dentro una sezione (più compatto dello stato vuoto a pagina intera). */
function vuotoSezione(icona, testo) {
  return `<div class="vuoto-sezione">${icona}<p>${testo}</p></div>`;
}

export default {
  titolo: 'In programma',
  scheda: 'in-programma',
  pulsanteAggiungi: true,

  mostra(contenitore) {
    contenitore.innerHTML = `
      <section class="sezione" aria-labelledby="titolo-calendario">
        <h2 class="sezione-titolo" id="titolo-calendario">In calendario</h2>
        ${vuotoSezione(
          icone.calendario,
          'Nessuna gara in calendario. Quando decidi di correrne una, la trovi qui con iscrizione, pagamento e scadenze sempre in vista.'
        )}
      </section>

      <hr class="separatore">

      <section class="sezione" aria-labelledby="titolo-mi-piacciono">
        <h2 class="sezione-titolo" id="titolo-mi-piacciono">Mi piacciono</h2>
        ${vuotoSezione(
          icone.cuore,
          'Segna qui le gare che ti piacciono. Con un tocco le porti in calendario.'
        )}
      </section>`;
  },
};
