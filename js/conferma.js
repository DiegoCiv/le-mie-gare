// Finestra di conferma dentro l'app (es. "Eliminare la gara?"), al posto del confirm()
// del browser: si adatta al tema e non blocca la pagina.
// Uso: if (await chiediConferma({ titolo, testo, conferma: 'Elimina', pericolosa: true })) { ... }
// C'è anche chiediData(), la stessa finestra con un campo data (es. "Rinviata: nuova data?"),
// e chiediScelta(), con più voci una sotto l'altra (es. "Quale distanza?").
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

/**
 * Finestra con una scelta fra più voci, una sotto l'altra (es. "Quale distanza?").
 * `scelte`: [{ valore, etichetta }]. Restituisce il valore scelto, oppure null se annulli.
 */
export function chiediScelta({ titolo, testo = '', scelte, annulla = 'Annulla' }) {
  return new Promise((risolvi) => {
    const dialogo = document.createElement('dialog');
    dialogo.className = 'dialogo';
    dialogo.innerHTML = `
      <form method="dialog" tabindex="-1">
        <h2 class="dialogo-titolo">${esc(titolo)}</h2>
        ${testo ? `<p class="dialogo-testo">${esc(testo)}</p>` : ''}
        <div class="dialogo-pulsanti dialogo-scelte">
          ${scelte.map((s, i) => `
            <button type="submit" value="${i}" class="dialogo-pulsante dialogo-pulsante-forte">${esc(s.etichetta)}</button>`).join('')}
          <button type="submit" value="annulla" class="dialogo-pulsante">${esc(annulla)}</button>
        </div>
      </form>`;

    dialogo.addEventListener('close', () => {
      const scelta = /^\d+$/.test(dialogo.returnValue) ? scelte[Number(dialogo.returnValue)] : null;
      risolvi(scelta ? scelta.valore : null);
      dialogo.remove();
    });
    dialogo.addEventListener('click', (evento) => {
      if (evento.target === dialogo) dialogo.close('annulla');
    });

    document.body.append(dialogo);
    if (typeof dialogo.showModal === 'function') {
      dialogo.showModal();
      dialogo.querySelector('form').focus({ preventScroll: true });
    } else {
      // Browser molto vecchi senza <dialog>: si prende la prima voce se confermi
      dialogo.remove();
      risolvi(window.confirm(`${titolo}\n${scelte[0]?.etichetta ?? ''}`) ? scelte[0]?.valore ?? null : null);
    }
  });
}

/**
 * Finestra che chiede una data. Restituisce "YYYY-MM-DD", oppure null se annulli.
 * `minimo` (facoltativo) è la prima data accettata.
 */
export function chiediData({ titolo, testo = '', etichetta = 'Data', minimo = '', conferma = 'Salva', annulla = 'Annulla' }) {
  return new Promise((risolvi) => {
    const dialogo = document.createElement('dialog');
    dialogo.className = 'dialogo';
    dialogo.innerHTML = `
      <form method="dialog" tabindex="-1">
        <h2 class="dialogo-titolo">${esc(titolo)}</h2>
        ${testo ? `<p class="dialogo-testo">${esc(testo)}</p>` : ''}
        <label class="campo dialogo-campo">
          <span class="campo-etichetta">${esc(etichetta)}</span>
          <input type="date" class="campo-input" name="data" required ${minimo ? `min="${esc(minimo)}"` : ''}>
        </label>
        <p class="dialogo-errore" role="alert" hidden></p>
        <div class="dialogo-pulsanti">
          <button type="submit" value="annulla" class="dialogo-pulsante" formnovalidate>${esc(annulla)}</button>
          <button type="submit" value="ok" class="dialogo-pulsante dialogo-pulsante-forte">${esc(conferma)}</button>
        </div>
      </form>`;

    const campo = dialogo.querySelector('input[name="data"]');
    const errore = dialogo.querySelector('.dialogo-errore');
    const form = dialogo.querySelector('form');

    // Controllo nostro (oltre a quello del browser): data presente e non prima del minimo
    form.addEventListener('submit', (evento) => {
      if (evento.submitter?.value !== 'ok') return;
      const valore = campo.value;
      const messaggio = !valore ? 'Scegli la data.'
        : (minimo && valore < minimo) ? 'La nuova data deve essere dopo quella vecchia.' : '';
      if (messaggio) {
        evento.preventDefault();
        errore.textContent = messaggio;
        errore.hidden = false;
      }
    });

    dialogo.addEventListener('close', () => {
      risolvi(dialogo.returnValue === 'ok' && campo.value ? campo.value : null);
      dialogo.remove();
    });
    dialogo.addEventListener('click', (evento) => {
      if (evento.target === dialogo) dialogo.close('annulla');
    });

    document.body.append(dialogo);
    if (typeof dialogo.showModal === 'function') {
      dialogo.showModal();
      // fuoco sulla finestra, non sul campo: su iPhone aprirebbe subito il calendario
      form.focus({ preventScroll: true });
    } else {
      dialogo.remove();
      const scritta = window.prompt(`${titolo}\n${testo}\n(AAAA-MM-GG)`, '');
      risolvi(/^\d{4}-\d{2}-\d{2}$/.test(scritta ?? '') ? scritta : null);
    }
  });
}
