// Schermata "Impostazioni e backup", aperta dall'ingranaggio in alto a destra.
// Per ora: scelta del tema (automatico / chiaro / scuro) e versione dell'app.
// Nei prossimi passi: nome società, backup, spazio usato, elimina dati.
import { chiediVersioneApp } from '../pwa.js';
import { icone } from '../icone.js';
import { leggiTema, salvaTema } from '../tema.js';

const SCELTE_TEMA = [
  { valore: 'scuro', etichetta: 'Scuro', icona: icone.luna }, // quello di partenza
  { valore: 'chiaro', etichetta: 'Chiaro', icona: icone.sole },
  { valore: 'automatico', etichetta: 'Automatico', icona: icone.automatico },
];

export default {
  titolo: 'Impostazioni',
  indietro: true, // schermata interna: "Indietro" a sinistra, nessuna scheda evidenziata in basso

  async mostra(contenitore) {
    const temaAttuale = leggiTema();

    contenitore.innerHTML = `
      <h2 class="gruppo-titolo" id="titolo-aspetto">Aspetto</h2>
      <div class="gruppo">
        <div class="riga">
          <fieldset class="segmenti" aria-labelledby="titolo-aspetto">
            ${SCELTE_TEMA.map(({ valore, etichetta, icona }) => `
              <label>
                <input type="radio" name="tema" value="${valore}" ${valore === temaAttuale ? 'checked' : ''}>
                ${icona}<span>${etichetta}</span>
              </label>`).join('')}
          </fieldset>
        </div>
      </div>
      <p class="nota nota-gruppo">Lo scuro, nero e blu notte con il giallo, è il tema di partenza. "Automatico" segue l'iPhone.</p>

      <h2 class="gruppo-titolo">App</h2>
      <div class="gruppo">
        <div class="riga"><span>Versione</span><span class="riga-valore" id="versione-app">…</span></div>
      </div>
      <p class="nota">Backup, nome della società e gestione dei dati arriveranno nei prossimi passi.</p>`;

    // Il tema cambia subito, appena tocchi una delle tre scelte
    contenitore.querySelector('.segmenti').addEventListener('change', (evento) => {
      salvaTema(evento.target.value);
    });

    const versione = await chiediVersioneApp();
    const campo = contenitore.querySelector('#versione-app');
    if (campo) campo.textContent = versione ?? 'non disponibile';
  },
};
