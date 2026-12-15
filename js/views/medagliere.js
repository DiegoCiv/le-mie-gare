// Scheda "Medagliere": le gare disputate.
// Per ora un elenco semplice, dalla più recente, raggruppato per anno.
// Prossimo passo: la vera bacheca di medaglie, che si girano al tocco mostrando
// tempo, passo e posizione (SPECIFICHE §4.3).
import { icone, statoVuoto, titoloSezione } from '../icone.js';
import { tutteLeGare } from '../db.js';
import { completaGara, piuRecentiPrima } from '../gara.js';
import { elencoGare } from './carta-gara.js';

export default {
  titolo: 'Medagliere',
  scheda: 'medagliere',

  async mostra(contenitore) {
    const disputate = (await tutteLeGare()).map(completaGara)
      .filter((g) => g.stato === 'disputata')
      .sort(piuRecentiPrima);

    if (disputate.length === 0) {
      contenitore.innerHTML = statoVuoto(
        icone.medaglia,
        'Il medagliere è ancora vuoto',
        'Qui appariranno le medaglie delle tue gare. Tocca una medaglia per scoprire tempo, passo e posizione della gara.'
      );
      return;
    }

    const perAnno = new Map();
    for (const g of disputate) {
      const anno = g.data.slice(0, 4);
      if (!perAnno.has(anno)) perAnno.set(anno, []);
      perAnno.get(anno).push(g);
    }

    contenitore.innerHTML = [...perAnno].map(([anno, gare], i) => `
      <section class="sezione" aria-labelledby="anno-${anno}">
        ${titoloSezione(`anno-${anno}`, anno, gare.length)}
        ${elencoGare(gare)}
      </section>
      ${i < perAnno.size - 1 ? '<hr class="separatore">' : ''}`).join('');
  },
};
