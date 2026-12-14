// Schermata "Impostazioni e backup": per ora mostra solo la versione dell'app.
// Nei prossimi passi: nome società, backup, spazio usato, elimina dati.
import { chiediVersioneApp } from '../pwa.js';

export default {
  titolo: 'Impostazioni',
  scheda: null,          // nessuna scheda in basso evidenziata
  pulsanteAggiungi: false,
  indietro: true,        // mostra "Indietro" al posto dell'ingranaggio

  async mostra(contenitore) {
    contenitore.innerHTML = `
      <h2 class="gruppo-titolo">App</h2>
      <div class="gruppo">
        <div class="riga"><span>Versione</span><span class="riga-valore" id="versione-app">…</span></div>
      </div>
      <p class="nota">Backup, nome della società e gestione dei dati arriveranno nei prossimi passi.</p>`;

    const versione = await chiediVersioneApp();
    const campo = contenitore.querySelector('#versione-app');
    if (campo) campo.textContent = versione ?? 'non disponibile';
  },
};
