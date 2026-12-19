// Finestra di conferma dentro l'app (es. "Eliminare la gara?"), al posto del confirm()
// del browser: si adatta al tema e non blocca la pagina.
// Uso: if (await chiediConferma({ titolo, testo, conferma: 'Elimina', pericolosa: true })) { ... }
import { esc } from './html.js';

export function chiediConferma({ titolo, testo = '', conferma = 'Conferma', annulla = 'Annulla', pericolosa = false }) {
  return new Promise((risolvi) => {
    const dialogo = document.createElement('dialog');
    dialogo.className = 'dialogo';
    dialogo.innerHTML = `
      <form method="dialog" tabindex="-1">
        <h2 class="dialogo-titolo">${esc(titolo)}</h2>
        ${testo ? `<p class="dialogo-testo">${esc(testo)}</p>` : ''}
        <div class="dialogo-pulsanti">
          <button type="submit" value="annulla" class="dialogo-pulsante">${esc(annulla)}</button>
          <button type="submit" value="ok" class="dialogo-pulsante dialogo-pulsante-forte ${pericolosa ? 'pericolo' : ''}">${esc(conferma)}</button>
        </div>
      </form>`;

    dialogo.addEventListener('close', () => {
      risolvi(dialogo.returnValue === 'ok');
      dialogo.remove();
    });
    // Toccare fuori dalla finestra = annulla
    dialogo.addEventListener('click', (evento) => {
      if (evento.target === dialogo) dialogo.close('annulla');
    });

    document.body.append(dialogo);
    if (typeof dialogo.showModal === 'function') {
      dialogo.showModal();
      // showModal() mette il fuoco sul primo pulsante ("Annulla"), che si vedrebbe
      // incorniciato: lo spostiamo sulla finestra. Con la tastiera, Tab porta ai pulsanti.
      dialogo.querySelector('form').focus({ preventScroll: true });
    } else {
      // Browser molto vecchi senza <dialog>: ripiego sul confirm() di sistema
      dialogo.remove();
      risolvi(window.confirm(`${titolo}\n${testo}`));
    }
  });
}
