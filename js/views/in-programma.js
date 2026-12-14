// Scheda "In programma", divisa in due parti:
//  - sopra, "In calendario": le gare che correrò davvero (iscrizione, pagamento, scadenze);
//  - sotto, "Mi piacciono": le gare che mi interessano e che potrei fare.
// Per ora solo gli stati vuoti. Nei prossimi passi: riquadro avvisi, elenchi, colori scadenza.
import { icone, vuotoSezione, titoloSezione } from '../icone.js';

export default {
  titolo: 'In programma',
  scheda: 'in-programma',

  mostra(contenitore) {
    // I numeri arriveranno dal database nel prossimo passo
    const inCalendario = 0;
    const miPiacciono = 0;

    contenitore.innerHTML = `
      <section class="sezione" aria-labelledby="titolo-calendario">
        ${titoloSezione('titolo-calendario', 'In calendario', inCalendario)}
        ${vuotoSezione(
          icone.calendario,
          'Nessuna gara in calendario. Quando decidi di correrne una, la trovi qui con iscrizione, pagamento e scadenze sempre in vista.'
        )}
      </section>

      <hr class="separatore">

      <section class="sezione" aria-labelledby="titolo-mi-piacciono">
        ${titoloSezione('titolo-mi-piacciono', 'Mi piacciono', miPiacciono)}
        ${vuotoSezione(
          icone.cuore,
          'Segna qui le gare che ti piacciono. Con un tocco le porti in calendario.'
        )}
      </section>`;
  },
};
