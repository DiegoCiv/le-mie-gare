// Scheda "Medagliere": la bacheca delle medaglie delle gare disputate.
// Per ora solo lo stato vuoto. Quando ci saranno i dati (prossimi passi):
// una griglia di medaglie per anno; toccando una medaglia si "gira" e mostra
// tempo, passo e posizione, con il link al dettaglio della gara.
import { icone, statoVuoto } from '../icone.js';

export default {
  titolo: 'Medagliere',
  scheda: 'medagliere',
  pulsanteAggiungi: true,

  mostra(contenitore) {
    contenitore.innerHTML = statoVuoto(
      icone.medaglia,
      'Il medagliere è ancora vuoto',
      'Qui appariranno le medaglie delle tue gare. Tocca una medaglia per scoprire tempo, passo e posizione della gara.'
    );
  },
};
