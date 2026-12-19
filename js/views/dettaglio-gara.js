// Dettaglio di una gara (SPECIFICHE §4.4): tutti i dati raggruppati, con le azioni
// "Modifica", "Sposta in…" ed "Elimina" (con conferma).
// Per le gare disputate c'è anche la foto della medaglia (gli altri allegati arriveranno dopo).
import { icone } from '../icone.js';
import { esc, linkSicuro } from '../html.js';
import { leggiGara, salvaGara, eliminaGara, salvaFotoMedaglia, togliFotoMedaglia } from '../db.js';
import { preparaFotoMedaglia, caricaFoto, liberaFoto } from '../allegati.js';
import { mostraToast } from '../toast.js';
import { chiediConferma } from '../conferma.js';
import {
  STATI, TIPI, STATI_ISCRIZIONE, MODALITA_ISCRIZIONE,
  completaGara, dettaglioDistanza, distanzaPerPasso,
} from '../gara.js';
import {
  formattaData, quandoRelativo, giorniDaOggi, formattaEuro, formattaTempo, formattaPasso,
} from '../date.js';

/** Una riga "etichetta → valore"; se il valore è vuoto la riga non c'è. Il valore è già HTML sicuro. */
function riga(etichetta, valoreHtml) {
  if (valoreHtml === '' || valoreHtml == null) return '';
  return `<div class="riga"><span>${esc(etichetta)}</span><span class="riga-valore">${valoreHtml}</span></div>`;
}

function gruppo(titolo, righe) {
  const contenuto = righe.filter(Boolean).join('');
  if (!contenuto) return '';
  return `<h2 class="gruppo-titolo">${esc(titolo)}</h2><div class="gruppo">${contenuto}</div>`;
}

const posizione = (pos, totale, prima = '') =>
  pos ? `${pos}°${prima ? ` ${esc(prima)}` : ''}${totale ? ` su ${totale}` : ''}` : '';

/**
 * Ricerca di immagini già pronta per trovare la medaglia sul web: "medaglia <nome> <anno>"
 * (l'anno solo se non è già nel nome). La apre Safari: l'app non può leggere altri siti.
 */
function ricercaMedaglia(gara) {
  const anno = (gara.data || '').slice(0, 4);
  const testo = ['medaglia', gara.nome, anno && !gara.nome.includes(anno) ? anno : ''].filter(Boolean).join(' ');
  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(testo)}`;
}

/** Sezione "Medaglia" delle gare disputate: la foto intera, oppure il pulsante per aggiungerla. */
function htmlMedaglia(gara) {
  if (gara.stato !== 'disputata') return '';
  // L'<input type="file"> sta dentro l'etichetta: sull'iPhone il tocco apre la scelta
  // "Scatta foto / Libreria foto / Scegli file".
  const sceltaFoto = (testo) => `
    <label class="pulsante-secondario scegli-foto">
      ${icone.fotocamera}<span>${testo}</span>
      <input type="file" accept="image/*" class="solo-lettori" id="foto-medaglia">
    </label>`;
  if (!gara.fotoMedagliaId) {
    return `
      <h2 class="gruppo-titolo">Medaglia</h2>
      <div class="sposta">
        ${sceltaFoto('Aggiungi foto')}
        <a class="pulsante-secondario" href="${esc(ricercaMedaglia(gara))}" target="_blank" rel="noopener noreferrer">
          ${icone.cerca}<span>Cerca sul web</span>
        </a>
      </div>
      <p class="nota nota-gruppo">Trovata la foto? Tienila premuta, scegli «Salva in Foto», poi torna qui e tocca «Aggiungi foto».</p>`;
  }
  return `
    <h2 class="gruppo-titolo">Medaglia</h2>
    <div class="gruppo medaglia-foto-gruppo">
      <img class="medaglia-foto-grande" data-allegato="${esc(gara.fotoMedagliaId)}" alt="Foto della medaglia">
    </div>
    <div class="sposta">
      ${sceltaFoto('Cambia foto')}
      <button type="button" class="pulsante-secondario pericolo" id="togli-foto">${icone.cestino}<span>Togli foto</span></button>
    </div>`;
}

function htmlDettaglio(gara) {
  const isc = gara.iscrizione;
  const ris = gara.risultato ?? {};
  const link = linkSicuro(gara.link);
  const futura = giorniDaOggi(gara.data) >= 0;
  // Gara in calendario rinviata, nuova data ancora da definire (SPECIFICHE §4.2)
  const rinviata = gara.stato === 'in_programma' && gara.rinviata;
  const luogo = [gara.citta && `${gara.citta}${gara.provincia ? ` (${gara.provincia})` : ''}`, gara.luogoRitrovo]
    .filter(Boolean).map(esc).join(' · ');

  // Iscrizione: sempre per le gare in calendario; per le altre solo se c'è qualcosa da mostrare
  const mostraIscrizione = gara.stato === 'in_programma' || isc.scadenza || isc.prezzo != null || isc.pettorale;
  const iscrizione = mostraIscrizione ? gruppo('Iscrizione', [
    gara.stato === 'in_programma' && riga('Stato', esc(STATI_ISCRIZIONE[isc.stato] ?? '')),
    gara.stato === 'in_programma' && riga('Pagato', isc.pagato
      ? `Sì${isc.dataPagamento ? `, ${esc(formattaData(isc.dataPagamento))}` : ''}`
      : 'Non ancora'),
    gara.stato === 'in_programma' && riga('Modalità', esc(MODALITA_ISCRIZIONE[isc.modalita] ?? '')),
    isc.scadenza && riga('Scadenza', `${esc(formattaData(isc.scadenza))}${giorniDaOggi(isc.scadenza) >= 0 ? ` · ${esc(quandoRelativo(isc.scadenza))}` : ''}`),
    isc.prezzo != null && riga('Prezzo', esc(formattaEuro(isc.prezzo))),
    isc.notaPrezzo && riga('Nota prezzo', esc(isc.notaPrezzo)),
    isc.limiteIscritti && riga('Limite iscritti', esc(String(isc.limiteIscritti))),
    isc.pettorale && riga('Pettorale', esc(isc.pettorale)),
  ]) : '';

  const risultato = gara.stato === 'disputata' ? gruppo('Risultato', [
    riga('Tempo', ris.tempoSecondi ? `<strong>${esc(formattaTempo(ris.tempoSecondi))}</strong>` : 'da inserire'),
    ris.tempoSecondi && riga('Passo', esc(formattaPasso(ris.tempoSecondi, distanzaPerPasso(gara)))),
    riga('Posizione', posizione(ris.posizioneAssoluta, ris.totaleArrivati)),
    riga('Categoria', ris.posizioneCategoria ? posizione(ris.posizioneCategoria, ris.totaleCategoria, ris.categoria) : esc(ris.categoria ?? '')),
    ris.note && riga('Com\'è andata', esc(ris.note)),
  ]) : '';

  // Da "In calendario" non si torna in "Mi piace": se non ti interessa più, elimini la gara.
  // "Non partecipato" non si sceglie più: una gara che non hai corso la elimini (o la segni "Rinviata").
  // Una gara disputata è nel passato: non si sposta più (al massimo la elimini e la reinserisci).
  const altriStati = gara.stato === 'disputata' ? [] : Object.entries(STATI)
    .filter(([v]) => v !== gara.stato && v !== 'non_partecipato')
    .filter(([v]) => !(gara.stato === 'in_programma' && v === 'mi_piace'));

  return `
    <header class="dettaglio-testa">
      <span class="pillola pillola-${gara.stato}">${esc(STATI[gara.stato]?.etichetta ?? '')}</span>
      ${rinviata ? '<span class="pillola pillola-rinviata">Rinviata</span>' : ''}
      <h2 class="dettaglio-nome">${esc(gara.nome)}</h2>
      ${rinviata ? `
      <p class="dettaglio-quando">
        Nuova data da definire
        <span class="dettaglio-rinvio">Era ${esc(formattaData(gara.data, { conAnno: true }))}. Quando esce la nuova data: «Modifica» e cambia la data.</span>
      </p>` : `
      <p class="dettaglio-quando">
        ${esc(formattaData(gara.data, { conAnno: true }))}${gara.ora ? ` · ore ${esc(gara.ora)}` : ''}
        ${futura ? `<span class="dettaglio-relativo">${esc(quandoRelativo(gara.data))}</span>` : ''}
      </p>`}
    </header>

    ${gruppo('Gara', [
      riga('Luogo', luogo),
      riga('Distanza', esc(dettaglioDistanza(gara))),
      riga('Tipo', esc(TIPI[gara.tipo] ?? '')),
      riga('Competitiva', gara.competitiva ? 'Sì' : 'No'),
      gara.organizzatore && riga('Organizzatore', esc(gara.organizzatore)),
    ])}
    ${link ? `<a class="pulsante-secondario" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${icone.esterno}<span>Apri pagina gara</span></a>` : ''}

    ${risultato}
    ${htmlMedaglia(gara)}
    ${iscrizione}
    ${gara.note ? gruppo('Note', [`<p class="riga riga-testo">${esc(gara.note)}</p>`]) : ''}

    <div class="azioni-dettaglio">
      <a class="pulsante-principale" href="#/gara/${encodeURIComponent(gara.id)}/modifica">${icone.matita}<span>Modifica</span></a>

      ${altriStati.length ? `
      <h2 class="gruppo-titolo">Sposta in…</h2>
      <div class="sposta">
        ${altriStati.map(([v, s]) => `<button type="button" class="pulsante-secondario" data-sposta="${v}">${esc(s.etichetta)}</button>`).join('')}
      </div>` : ''}

      <button type="button" class="pulsante-secondario pericolo" id="elimina-gara">${icone.cestino}<span>Elimina gara</span></button>
    </div>`;
}

export default {
  titolo: 'Gara',
  indietro: true,
  livello: 1,

  async mostra(contenitore, [id]) {
    const trovata = await leggiGara(id);
    if (!trovata) {
      contenitore.innerHTML = `
        <section class="vuoto">${icone.pettorale}<h2>Gara non trovata</h2><p>Forse è stata eliminata.</p>
        <a class="pulsante-secondario" href="#/gare">Vai alle gare</a></section>`;
      return;
    }
    const gara = completaGara(trovata);
    liberaFoto();
    contenitore.innerHTML = htmlDettaglio(gara);
    caricaFoto(contenitore, { grande: true });

    // Foto della medaglia: scelta, rimpicciolita e salvata insieme alla gara
    contenitore.querySelector('#foto-medaglia')?.addEventListener('change', async (evento) => {
      const file = evento.target.files?.[0];
      if (!file) return;
      mostraToast('Salvo la foto…');
      try {
        const foto = await preparaFotoMedaglia(file);
        await salvaFotoMedaglia(gara, foto);
        mostraToast('Foto della medaglia salvata');
      } catch (errore) {
        console.error('[Medaglia] Foto non salvata', errore);
        mostraToast('Non riesco a leggere questa foto: prova con un\'altra.');
        return;
      }
      await this.mostra(contenitore, [id]);
    });

    contenitore.querySelector('#togli-foto')?.addEventListener('click', async () => {
      const ok = await chiediConferma({
        titolo: 'Togliere la foto della medaglia?',
        testo: 'La foto verrà cancellata dall\'app. Nella bacheca tornerà la medaglia disegnata.',
        conferma: 'Togli foto',
        pericolosa: true,
      });
      if (!ok) return;
      await togliFotoMedaglia(gara);
      mostraToast('Foto tolta');
      await this.mostra(contenitore, [id]);
    });

    // Sposta in… (Disputata apre il modulo, per inserire subito tempo e posizione)
    for (const pulsante of contenitore.querySelectorAll('[data-sposta]')) {
      pulsante.addEventListener('click', async () => {
        const nuovoStato = pulsante.dataset.sposta;
        if (nuovoStato === 'disputata') {
          location.hash = `#/gara/${encodeURIComponent(gara.id)}/modifica/disputata`;
          return;
        }
        await salvaGara({ ...gara, stato: nuovoStato });
        mostraToast(`Spostata in "${STATI[nuovoStato].etichetta}"`);
        await this.mostra(contenitore, [id]);
      });
    }

    contenitore.querySelector('#elimina-gara').addEventListener('click', async () => {
      const ok = await chiediConferma({
        titolo: 'Eliminare la gara?',
        testo: `"${gara.nome}" verrà cancellata definitivamente, con tutti i suoi dati.`,
        conferma: 'Elimina',
        pericolosa: true,
      });
      if (!ok) return;
      await eliminaGara(gara.id);
      mostraToast('Gara eliminata');
      if (history.length > 1) history.back();
      else location.replace('#/gare');
    });
  },
};
