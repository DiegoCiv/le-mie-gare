// Scheda "Medagliere": le gare disputate, dalla più recente, raggruppate per anno.
// Due viste, scelte in cima: "Elenco" (le carte delle gare) e "Medaglie" (la bacheca,
// SPECIFICHE §4.3). L'ultima vista scelta si ricorda anche riaprendo l'app.
import { icone, statoVuoto, titoloSezione } from '../icone.js';
import { tutteLeGare, leggiImpostazione, salvaImpostazione } from '../db.js';
import { completaGara, piuRecentiPrima } from '../gara.js';
import { elencoGare } from './carta-gara.js';
import { htmlBacheca, attivaBacheca } from './bacheca-medaglie.js';

const VISTE = ['elenco', 'medaglie'];

function htmlElenco(perAnno) {
  return [...perAnno].map(([anno, gare], i) => `
    <section class="sezione" aria-labelledby="anno-${anno}">
      ${titoloSezione(`anno-${anno}`, anno, gare.length)}
      ${elencoGare(gare)}
    </section>
    ${i < perAnno.size - 1 ? '<hr class="separatore">' : ''}`).join('');
}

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

    let vista = await leggiImpostazione('vistaMedagliere');
    if (!VISTE.includes(vista)) vista = 'elenco';

    contenitore.innerHTML = `
      <div class="segmenti selettore-vista" role="radiogroup" aria-label="Come mostrare le gare">
        <label><input type="radio" name="vista-medagliere" value="elenco" ${vista === 'elenco' ? 'checked' : ''}><span>Elenco</span></label>
        <label><input type="radio" name="vista-medagliere" value="medaglie" ${vista === 'medaglie' ? 'checked' : ''}><span>Medaglie</span></label>
      </div>
      <div id="zona-medagliere"></div>`;

    const zona = contenitore.querySelector('#zona-medagliere');
    const mostraVista = () => {
      if (vista === 'medaglie') {
        zona.innerHTML = htmlBacheca(perAnno, disputate);
        attivaBacheca(zona);
      } else {
        zona.innerHTML = htmlElenco(perAnno);
      }
    };

    for (const scelta of contenitore.querySelectorAll('input[name="vista-medagliere"]')) {
      scelta.addEventListener('change', () => {
        vista = scelta.value;
        mostraVista();
        salvaImpostazione('vistaMedagliere', vista);
      });
    }
    mostraVista();
  },
};
