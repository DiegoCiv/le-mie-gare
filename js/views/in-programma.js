// Scheda "In programma", divisa in due parti:
//  - sopra, "In calendario": le gare che correrò davvero, dalla più vicina, con iscrizione e pagamento;
//  - sotto, "Mi piacciono": le gare che mi interessano (solo quelle future), con il pulsante
//    rapido "In calendario" per spostarle sopra.
// Prossimi passi: riquadro avvisi, colori delle scadenze, "Da archiviare" per le gare passate.
import { icone, vuotoSezione, titoloSezione } from '../icone.js';
import { tutteLeGare, leggiGara, salvaGara } from '../db.js';
import { completaGara, piuVicinePrima } from '../gara.js';
import { oggiISO } from '../date.js';
import { mostraToast } from '../toast.js';
import { elencoGare } from './carta-gara.js';

export default {
  titolo: 'In programma',
  scheda: 'in-programma',

  async mostra(contenitore) {
    const gare = (await tutteLeGare()).map(completaGara);
    const oggi = oggiISO();
    const inCalendario = gare.filter((g) => g.stato === 'in_programma').sort(piuVicinePrima);
    const miPiacciono = gare.filter((g) => g.stato === 'mi_piace' && g.data >= oggi).sort(piuVicinePrima);

    contenitore.innerHTML = `
      <section class="sezione" aria-labelledby="titolo-calendario">
        ${titoloSezione('titolo-calendario', 'In calendario', inCalendario.length)}
        ${inCalendario.length
          ? elencoGare(inCalendario)
          : vuotoSezione(
            icone.calendario,
            'Nessuna gara in calendario. Quando decidi di correrne una, la trovi qui con iscrizione, pagamento e scadenze sempre in vista.'
          )}
      </section>

      <hr class="separatore">

      <section class="sezione" aria-labelledby="titolo-mi-piacciono">
        ${titoloSezione('titolo-mi-piacciono', 'Mi piacciono', miPiacciono.length)}
        ${miPiacciono.length
          ? elencoGare(miPiacciono, { azione: { nome: 'in-calendario', testo: 'Metti in calendario', icona: icone.calendario } })
          : vuotoSezione(
            icone.cuore,
            'Segna qui le gare che ti piacciono (dalla scheda Gare → Nuova gara). Con un tocco le porti in calendario.'
          )}
      </section>`;

    // Pulsante rapido: "Mi piace" → "In calendario", senza aprire il dettaglio
    for (const pulsante of contenitore.querySelectorAll('[data-azione="in-calendario"]')) {
      pulsante.addEventListener('click', async () => {
        pulsante.disabled = true;
        const gara = await leggiGara(pulsante.dataset.id);
        if (gara) {
          const completa = completaGara(gara);
          await salvaGara({ ...completa, stato: 'in_programma' });
          mostraToast(`"${completa.nome}" è in calendario`);
        }
        await this.mostra(contenitore);
      });
    }
  },
};
