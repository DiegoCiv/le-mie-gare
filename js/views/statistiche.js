// Scheda "Statistiche": per ora solo lo stato vuoto.
import { icone, statoVuoto } from '../icone.js';

export default {
  titolo: 'Statistiche',
  scheda: 'statistiche',
  pulsanteAggiungi: false, // qui non ha senso aggiungere una gara

  mostra(contenitore) {
    contenitore.innerHTML = statoVuoto(
      icone.grafico,
      'Ancora nessuna statistica',
      'Record personali per distanza, km totali e gare per anno compariranno dopo le prime gare nel medagliere.'
    );
  },
};
