// Scheda "In programma" (SPECIFICHE §4.1, §4.2, §7), dall'alto in basso:
//  1. riquadro "Da fare": pagamenti e iscrizioni in scadenza, gare della settimana, risultati da inserire;
//  2. "In calendario": le gare che correrò davvero, dalla più vicina, con l'indicatore di scadenza
//     e i pulsanti rapidi "Segna iscritto" / "Segna pagato"; in fondo le rinviate senza nuova data;
//  3. "Mi piace": le gare a cui hai messo il cuore (nelle Proposte della scheda Gare), con filtri,
//     l'interruttore "Mostra passate" e i pulsanti "In calendario" / "Non mi interessa";
//  4. "Da archiviare": le gare in calendario ormai passate → "Com'è andata?", "Rinviata" (nuova data)
//     o "Elimina" (se non l'hai corsa).
import { icone, vuotoSezione, titoloSezione } from '../icone.js';
import { tutteLeGare, leggiGara, salvaGara, eliminaGara } from '../db.js';
import { DISTANZE_STANDARD, completaGara, piuVicinePrima, piuRecentiPrima } from '../gara.js';
import { oggiISO, daISO, formattaData } from '../date.js';
import { esc } from '../html.js';
import { mostraToast } from '../toast.js';
import { chiediConferma, chiediData, chiediScelta } from '../conferma.js';
import { avvisiDaFare, daArchiviare, aggiornaBadge } from '../scadenze.js';
import { cartaGara, elencoGare } from './carta-gara.js';

// Filtri di "Mi piace": restano come li hai lasciati quando torni da una gara
const scelte = { periodo: 'tutte', distanza: null, mostraPassate: false };

const PERIODI = [
  { valore: 'tutte', etichetta: 'Tutte' },
  { valore: 'mese', etichetta: 'Questo mese' },
  { valore: 'tre-mesi', etichetta: 'Prossimi 3 mesi' },
];

// I filtri compaiono solo quando le gare sono abbastanza da servire
const SOGLIA_FILTRI = 4;

/** "YYYY-MM-DD" tra tre mesi (ora locale). */
function traTreMesi() {
  const d = new Date();
  d.setMonth(d.getMonth() + 3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------- Riquadro "Da fare" ----------

function coloreAvviso(riga) {
  if (riga.tipo === 'scadenza') return riga.urgenza <= 3 ? 'rosso' : riga.urgenza <= 7 ? 'giallo' : 'verde';
  if (riga.tipo === 'gara') return 'accento';
  if (riga.tipo === 'risultato') return 'blu';
  return 'neutro';
}

function iconaAvviso(riga) {
  if (riga.tipo === 'scadenza') return riga.urgenza < 0 ? icone.attenzione : icone.euro;
  if (riga.tipo === 'gara') return icone.bandiera;
  if (riga.tipo === 'risultato') return icone.cronometro;
  return icone.attenzione;
}

function riquadroAvvisi(righe) {
  if (!righe.length) {
    return `<p class="avvisi-vuoto">${icone.spunta}<span>Niente da fare, buone corse!</span></p>`;
  }
  return `
    <section class="avvisi" aria-labelledby="titolo-avvisi">
      <h2 class="avvisi-titolo" id="titolo-avvisi">Da fare</h2>
      <ul class="avvisi-elenco">
        ${righe.map((r) => `
          <li>
            <a class="avviso avviso-${coloreAvviso(r)}" href="${esc(r.href)}">
              <span class="avviso-icona">${iconaAvviso(r)}</span>
              <span class="avviso-testo">${r.nome ? `<strong>${esc(r.nome)}</strong>: ` : ''}${esc(r.testo)}</span>
              <span class="carta-freccia">${icone.freccia}</span>
            </a>
          </li>`).join('')}
      </ul>
    </section>`;
}

// ---------- Pulsanti rapidi sotto le carte ----------

function azioniCalendario(gara) {
  const azioni = [];
  if (gara.iscrizione.stato !== 'iscritto') azioni.push({ nome: 'iscritto', testo: 'Segna iscritto', icona: icone.pettorale });
  if (!gara.iscrizione.pagato) azioni.push({ nome: 'pagato', testo: 'Segna pagato', icona: icone.euro });
  return azioni;
}

const AZIONI_MI_PIACE = [
  { nome: 'in-calendario', testo: 'In calendario', icona: icone.calendario },
  { nome: 'non-interessa', testo: 'Non mi interessa', icona: icone.cestino, stile: 'pericolo' },
];

const AZIONI_ARCHIVIO = [
  { nome: 'com-e-andata', testo: 'Com\'è andata?', icona: icone.cronometro },
  { nome: 'rinviata', testo: 'Rinviata', stile: 'tenue' },
  { nome: 'elimina', testo: 'Elimina', stile: 'pericolo' },
];

/** Il giorno dopo una data "YYYY-MM-DD" (ora locale). */
function giornoDopo(iso) {
  const d = daISO(iso);
  if (!d) return '';
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default {
  titolo: 'In programma',
  scheda: 'in-programma',

  async mostra(contenitore) {
    const gare = (await tutteLeGare()).map(completaGara);
    const oggi = oggiISO();

    const archiviare = gare.filter(daArchiviare).sort(piuVicinePrima);
    // Le rinviate (nuova data da definire) in fondo: la loro data è quella vecchia
    const inCalendario = gare.filter((g) => g.stato === 'in_programma' && !daArchiviare(g))
      .sort((a, b) => Number(Boolean(a.rinviata)) - Number(Boolean(b.rinviata)) || piuVicinePrima(a, b));
    const tutteMiPiacciono = gare.filter((g) => g.stato === 'mi_piace');
    const miPiaccionoFuture = tutteMiPiacciono.filter((g) => !g.data || g.data >= oggi).sort(piuVicinePrima);
    const miPiaccionoPassate = tutteMiPiacciono.filter((g) => g.data && g.data < oggi).sort(piuRecentiPrima);

    aggiornaBadge(gare);

    contenitore.innerHTML = `
      <div class="in-programma">
        ${gare.length ? riquadroAvvisi(avvisiDaFare(gare)) : ''}

        <section class="sezione" aria-labelledby="titolo-calendario">
          ${titoloSezione('titolo-calendario', 'In calendario', inCalendario.length)}
          ${inCalendario.length
            ? `<div class="elenco-gare">${inCalendario.map((g) => cartaGara(g, { azioni: azioniCalendario(g) })).join('')}</div>`
            : vuotoSezione(
              icone.calendario,
              'Nessuna gara in calendario. Quando decidi di correrne una, la trovi qui con iscrizione, pagamento e scadenze sempre in vista.'
            )}
        </section>

        <hr class="separatore">

        <section class="sezione" aria-labelledby="titolo-mi-piacciono">
          ${titoloSezione('titolo-mi-piacciono', 'Mi piace', miPiaccionoFuture.length)}
          <div id="filtri-mi-piacciono"></div>
          <p class="nota risultati-ricerca" id="risultati-mi-piacciono" aria-live="polite"></p>
          <div id="elenco-mi-piacciono"></div>
          ${miPiaccionoPassate.length ? `
            <div class="gruppo gruppo-passate">
              <label class="campo campo-interruttore" for="mostra-passate">
                <span>Mostra passate <span class="contatore">(${miPiaccionoPassate.length})</span></span>
                <input type="checkbox" class="interruttore" id="mostra-passate" ${scelte.mostraPassate ? 'checked' : ''}>
              </label>
            </div>` : ''}
          <a class="pulsante-secondario scopri-gare" href="#/gare/proposte">
            ${icone.cerca}<span>Scopri le prossime gare</span>
          </a>
        </section>

        ${archiviare.length ? `
          <hr class="separatore">
          <section class="sezione" aria-labelledby="titolo-archiviare">
            ${titoloSezione('titolo-archiviare', 'Da archiviare', archiviare.length)}
            <p class="nota sezione-nota">Gare in calendario già passate: inserisci il risultato, così finiscono nel medagliere. Se la gara è stata rinviata, segnalo (anche senza la nuova data); se non l'hai corsa, eliminala.</p>
            ${elencoGare(archiviare, { azioni: AZIONI_ARCHIVIO })}
          </section>` : ''}
      </div>`;

    const radice = contenitore.querySelector('.in-programma');
    this.mostraMiPiacciono(radice, miPiaccionoFuture, miPiaccionoPassate);

    radice.querySelector('#mostra-passate')?.addEventListener('change', (evento) => {
      scelte.mostraPassate = evento.target.checked;
      this.mostraMiPiacciono(radice, miPiaccionoFuture, miPiaccionoPassate);
    });

    // Un solo ascoltatore per tutti i pulsanti rapidi (anche quelli ridisegnati dai filtri)
    radice.addEventListener('click', async (evento) => {
      const pulsante = evento.target.closest('button[data-azione]');
      if (!pulsante || pulsante.disabled) return;
      pulsante.disabled = true;
      const cambiato = await this.esegui(pulsante.dataset.azione, pulsante.dataset.id);
      if (cambiato) await this.mostra(contenitore);
      else pulsante.disabled = false;
    });
  },

  /** Filtri ed elenco di "Mi piace" (si ridisegnano da soli quando cambi filtro). */
  mostraMiPiacciono(radice, future, passate) {
    const zonaFiltri = radice.querySelector('#filtri-mi-piacciono');
    const zonaElenco = radice.querySelector('#elenco-mi-piacciono');
    const zonaRisultati = radice.querySelector('#risultati-mi-piacciono');
    const oggi = oggiISO();
    const limite = traTreMesi();

    const insieme = scelte.mostraPassate ? [...future, ...passate] : future;

    // Filtri: periodo + distanze standard presenti tra le gare
    const distanze = DISTANZE_STANDARD.filter((d) => insieme.some((g) => g.distanzaStandard === d.valore));
    if (scelte.distanza && !distanze.some((d) => d.valore === scelte.distanza)) scelte.distanza = null;
    const conFiltri = insieme.length >= SOGLIA_FILTRI;
    if (!conFiltri) {
      scelte.periodo = 'tutte';
      scelte.distanza = null;
    }

    zonaFiltri.innerHTML = conFiltri ? `
      <div class="filtri" role="group" aria-label="Filtra le gare che ti piacciono" data-no-swipe>
        ${PERIODI.map((p) => `
          <button type="button" class="filtro" data-periodo="${p.valore}" aria-pressed="${p.valore === scelte.periodo}">${esc(p.etichetta)}</button>`).join('')}
        ${distanze.length > 1 ? `<span class="filtri-divisore" aria-hidden="true"></span>
          ${distanze.map((d) => `
            <button type="button" class="filtro" data-distanza="${d.valore}" aria-pressed="${d.valore === scelte.distanza}">${esc(d.valore === 'altra' ? 'Altre distanze' : d.etichetta)}</button>`).join('')}` : ''}
      </div>` : '';

    const trovate = insieme.filter((g) => {
      if (scelte.distanza && g.distanzaStandard !== scelte.distanza) return false;
      if (scelte.periodo === 'mese') return (g.data || '').slice(0, 7) === oggi.slice(0, 7);
      if (scelte.periodo === 'tre-mesi') return g.data >= oggi && g.data <= limite;
      return true;
    });

    const filtrando = scelte.periodo !== 'tutte' || Boolean(scelte.distanza);
    zonaRisultati.textContent = filtrando ? (trovate.length === 1 ? '1 gara trovata' : `${trovate.length} gare trovate`) : '';

    if (trovate.length) {
      zonaElenco.innerHTML = elencoGare(trovate, { azioni: AZIONI_MI_PIACE });
    } else if (filtrando) {
      zonaElenco.innerHTML = vuotoSezione(icone.cerca, 'Nessuna gara in questo periodo o su questa distanza.');
    } else {
      zonaElenco.innerHTML = vuotoSezione(
        icone.cuore,
        passate.length
          ? 'Nessuna gara in arrivo tra quelle che ti piacciono. Scopri le prossime gare qui sotto e metti il cuore a quelle che ti interessano.'
          : 'Qui finiscono le gare a cui metti il cuore ♥ in Prossime (scheda Gare). Con un tocco le porti in calendario.'
      );
    }

    for (const pulsante of zonaFiltri.querySelectorAll('.filtro')) {
      pulsante.addEventListener('click', () => {
        if (pulsante.dataset.periodo) scelte.periodo = pulsante.dataset.periodo;
        if (pulsante.dataset.distanza) {
          // toccare di nuovo la distanza scelta la toglie
          scelte.distanza = scelte.distanza === pulsante.dataset.distanza ? null : pulsante.dataset.distanza;
        }
        const scorrimento = zonaFiltri.querySelector('.filtri')?.scrollLeft ?? 0;
        this.mostraMiPiacciono(radice, future, passate);
        const riga = zonaFiltri.querySelector('.filtri');
        if (riga) riga.scrollLeft = scorrimento;
      });
    }
  },

  /** Esegue un pulsante rapido. Restituisce true se i dati sono cambiati (serve ridisegnare). */
  async esegui(azione, id) {
    if (azione === 'com-e-andata') {
      location.hash = `#/gara/${encodeURIComponent(id)}/modifica/disputata`;
      return false;
    }

    const letta = await leggiGara(id);
    if (!letta) return true;
    const gara = completaGara(letta);
    const isc = gara.iscrizione;

    switch (azione) {
      case 'pagato':
        await salvaGara({
          ...gara,
          iscrizione: {
            ...isc,
            pagato: true,
            dataPagamento: oggiISO(),
            // pagare una prenotazione completa l'iscrizione (SPECIFICHE §4.1)
            stato: isc.stato === 'prenotato' ? 'iscritto' : isc.stato,
          },
        });
        mostraToast(`Pagata: ${gara.nome}`);
        return true;

      case 'iscritto':
        await salvaGara({ ...gara, iscrizione: { ...isc, stato: 'iscritto' } });
        mostraToast(`Iscritto: ${gara.nome}`);
        return true;

      case 'in-calendario':
        await salvaGara({ ...gara, stato: 'in_programma', iscrizione: { ...isc, stato: 'non_iscritto' } });
        mostraToast(`"${gara.nome}" è in calendario`);
        return true;

      case 'non-interessa': {
        const ok = await chiediConferma({
          titolo: 'Non ti interessa più?',
          testo: `"${gara.nome}" verrà cancellata definitivamente, con tutti i suoi dati.`,
          conferma: 'Elimina',
          pericolosa: true,
        });
        if (!ok) return false;
        await eliminaGara(gara.id);
        mostraToast('Gara eliminata');
        return true;
      }

      case 'rinviata': {
        // Resta in calendario (iscrizione e pagamento di solito valgono ancora):
        // con la nuova data, se si sa già; altrimenti "in attesa" finché non la comunicano.
        const quando = await chiediScelta({
          titolo: 'Gara rinviata',
          testo: `Si sa già quando si corre "${gara.nome}"?`,
          scelte: [
            { valore: 'attesa', etichetta: 'Non ancora, resto in attesa' },
            { valore: 'data', etichetta: 'Sì, scelgo la nuova data' },
          ],
        });
        if (quando === 'attesa') {
          await salvaGara({ ...gara, rinviata: true });
          mostraToast(`"${gara.nome}" resta in calendario in attesa della nuova data`);
          return true;
        }
        if (quando !== 'data') return false;
        const nuova = await chiediData({
          titolo: 'Nuova data',
          testo: `Quando si corre "${gara.nome}"?`,
          etichetta: 'Nuova data',
          minimo: giornoDopo(gara.data),
        });
        if (!nuova) return false;
        await salvaGara({ ...gara, data: nuova, rinviata: false });
        mostraToast(`"${gara.nome}" rinviata a ${formattaData(nuova)}`);
        return true;
      }

      case 'elimina': {
        const ok = await chiediConferma({
          titolo: 'Eliminare la gara?',
          testo: `"${gara.nome}" verrà cancellata definitivamente, con tutti i suoi dati.`,
          conferma: 'Elimina',
          pericolosa: true,
        });
        if (!ok) return false;
        await eliminaGara(gara.id);
        mostraToast('Gara eliminata');
        return true;
      }

      default:
        return false;
    }
  },
};
