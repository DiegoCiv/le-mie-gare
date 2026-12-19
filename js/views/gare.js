// Scheda "Gare" (SPECIFICHE §4.7), con due viste scelte dal selettore in alto
// (sullo schermo "Prossime" e "Inserimento manuale"; nel codice restano "proposte" e "mie"):
//  - "Proposte" (si apre questa): le prossime gare in Campania da podistiche.it e CorriCorri,
//    con ricerca, filtro zona (Napoli e provincia / tutta la Campania) e distanza.
//    Il cuore ♥ mette la gara in "Mi piace" (scheda In programma); toglierlo la toglie.
//  - "Le mie gare": solo le gare che hai aggiunto a mano (senza `fonte`), con ricerca e filtro per stato.
//    Quelle prese dalle Proposte si vedono già in In programma e nel Medagliere.
// "Aggiungi a mano" (il modulo gara) sta in fondo alle Proposte e in cima a Le mie gare.
import { icone, vuotoSezione, titoloSezione } from '../icone.js';
import { tutteLeGare, salvaGara, eliminaGara, leggiGara } from '../db.js';
import { STATI, TIPI, DISTANZE_STANDARD, completaGara, piuRecentiPrima, propostaDistanzaStandard, etichettaDistanza } from '../gara.js';
import { pezziData, quandoRelativo, daISO, formattaData, formattaKm } from '../date.js';
import { esc, perRicerca, linkSicuro } from '../html.js';
import { mostraToast } from '../toast.js';
import { chiediConferma, chiediScelta } from '../conferma.js';
import { aggiornaDalCalendario, garaDaProposta, modificataDaTe, raggruppaPercorsi } from '../calendario.js';
import { elencoGare } from './carta-gara.js';

const FILTRI_MIE = [
  { valore: 'tutte', etichetta: 'Tutte' },
  { valore: 'in_programma', etichetta: STATI.in_programma.plurale },
  { valore: 'mi_piace', etichetta: STATI.mi_piace.plurale },
  { valore: 'disputata', etichetta: STATI.disputata.plurale },
  { valore: 'non_partecipato', etichetta: STATI.non_partecipato.plurale },
];

const ZONE = [
  { valore: 'napoli', etichetta: 'Napoli e provincia', vale: (p) => p.provincia === 'NA' },
  { valore: 'campania', etichetta: 'Tutta la Campania', vale: () => true },
];

// Le scelte restano come le hai lasciate quando torni da una gara
const scelte = {
  vista: 'proposte',
  // Proposte
  cercaProposte: '',
  zona: 'napoli',
  distanza: null,
  // Le mie gare
  testo: '',
  filtro: 'tutte',
};

const fmtMese = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
const fmtAggiornato = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Distanza standard di una proposta (calcolata dai km, come nel modulo). */
const standardDi = (p) => propostaDistanzaStandard(p.distanzaKm);

/** Il filtro distanza che la proposta soddisfa: "altra" raccoglie anche i km sconosciuti. */
const distanzaFiltro = (p) => (p.distanzaKm ? standardDi(p) : 'altra');

// ---------- Carta di una gara proposta ----------

const elencoDistanze = new Intl.ListFormat('it-IT', { type: 'conjunction' });

/** "Mezza", "10 km", "11 km"; '' se il sito non dice la distanza. */
const distanzaDi = (p) => (p.distanzaKm ? etichettaDistanza({ distanzaStandard: standardDi(p), distanzaKm: p.distanzaKm }) : '');

/** Tutte le distanze di una gara: "Mezza e 10 km". */
function distanzeGruppo(gruppo) {
  const etichette = [...new Set(gruppo.percorsi.map(distanzaDi).filter(Boolean))];
  return etichette.length ? elencoDistanze.format(etichette) : '';
}

/** La tua gara collegata a uno dei percorsi del gruppo (se ce n'è una). */
function miaDelGruppo(gruppo, mie) {
  for (const p of gruppo.percorsi) if (mie.has(p.id)) return { mia: mie.get(p.id), percorso: p };
  return { mia: null, percorso: null };
}

/** Una carta per gara, anche se ha più percorsi (es. mezza e 10 km). */
function cartaProposta(gruppo, mie) {
  const p = gruppo.principale;
  const { mia, percorso } = miaDelGruppo(gruppo, mie);
  const data = pezziData(p.data);
  const annoDiverso = data.anno !== new Date().getFullYear();
  const luogo = p.citta ? `${p.citta}${p.provincia ? ` (${p.provincia})` : ''}` : '';
  const info = [luogo, distanzeGruppo(gruppo), quandoRelativo(p.data)].filter(Boolean);

  const pillole = [];
  if (gruppo.percorsi.some((x) => x.annullata)) pillole.push('<span class="pillola pillola-da-pagare">Annullata o rinviata</span>');
  if (mia && mia.stato !== 'mi_piace') {
    pillole.push(`<span class="pillola pillola-${mia.stato}">${esc(STATI[mia.stato]?.etichetta ?? '')}</span>`);
  }
  // Con più percorsi si vede quale hai scelto
  if (mia && gruppo.percorsi.length > 1 && distanzaDi(percorso)) {
    pillole.push(`<span class="pillola pillola-neutra">La tua: ${esc(distanzaDi(percorso))}</span>`);
  }
  if (p.tipo && p.tipo !== 'strada' && TIPI[p.tipo]) pillole.push(`<span class="pillola pillola-neutra">${esc(TIPI[p.tipo])}</span>`);
  if (p.ora) pillole.push(`<span class="pillola pillola-neutra">ore ${esc(p.ora)}</span>`);

  // Se è già tua, il tocco apre la tua gara; altrimenti la scheda sul sito da cui arriva
  const link = mia ? `#/gara/${encodeURIComponent(mia.id)}` : linkSicuro(p.link);
  const esterno = !mia && link;
  const piace = mia?.stato === 'mi_piace';

  return `
    <article class="carta-gara carta-proposta">
      <a class="carta-link" href="${esc(link || '#/gare')}"${esterno ? ' target="_blank" rel="noopener noreferrer"' : ''}>
        <span class="carta-data" aria-hidden="true">
          <span class="carta-settimana">${esc(data.settimana)}</span>
          <span class="carta-giorno">${esc(data.giorno)}</span>
          <span class="carta-mese">${esc(data.mese)}${annoDiverso ? ` '${String(data.anno).slice(2)}` : ''}</span>
        </span>
        <span class="carta-corpo">
          <span class="solo-lettori">${esc(formattaData(p.data, { conAnno: true }))}:</span>
          <span class="carta-nome">${esc(p.nome)}${esterno ? `<span class="carta-esterno"><span class="solo-lettori">, apre ${esc(p.sito ?? 'podistiche.it')}</span>${icone.esterno}</span>` : ''}</span>
          <span class="carta-info">${info.map(esc).join(' · ')}</span>
          ${pillole.length ? `<span class="carta-pillole">${pillole.join('')}</span>` : ''}
        </span>
      </a>
      ${!mia || piace ? `
        <span class="azioni-proposta">
          <button type="button" class="cuore" data-gruppo="${esc(gruppo.id)}" aria-pressed="${piace}"
            aria-label="${piace ? 'Togli da Mi piace' : 'Metti in Mi piace'}: ${esc(p.nome)}">${icone.cuore}</button>
          <button type="button" class="metti-in-calendario" data-gruppo="${esc(gruppo.id)}"
            aria-label="Metti in calendario: ${esc(p.nome)}">${icone.calendarioPiu}</button>
        </span>` : ''}
    </article>`;
}

// ---------- Vista "Proposte" ----------

async function mostraProposte(zona) {
  zona.innerHTML = '<p class="nota caricamento">Carico il calendario…</p>';
  const { calendario, aggiornate } = await aggiornaDalCalendario();
  if (aggiornate) mostraToast(aggiornate === 1 ? '1 tua gara aggiornata dal calendario' : `${aggiornate} tue gare aggiornate dal calendario`);

  if (!calendario) {
    zona.innerHTML = `
      ${vuotoSezione(icone.calendario, 'Calendario non disponibile: la prima volta serve la connessione. Riprova tra poco.')}
      <button type="button" class="pulsante-secondario riprova" id="riprova-calendario">Riprova</button>
      ${pulsanteAMano()}`;
    zona.querySelector('#riprova-calendario').addEventListener('click', () => mostraProposte(zona));
    return;
  }

  // Le tue gare collegate al calendario (per il cuore pieno e le pillole)
  const mie = new Map();
  for (const g of await tutteLeGare()) if (g.fonte?.id) mie.set(g.fonte.id, g);

  const proposte = calendario.gare;
  // I percorsi della stessa gara (es. mezza e 10 km) stanno in una carta sola
  const gruppi = raggruppaPercorsi(proposte);
  const distanze = DISTANZE_STANDARD.filter((d) => proposte.some((p) => distanzaFiltro(p) === d.valore));
  const quando = calendario.aggiornatoIl ? fmtAggiornato.format(new Date(calendario.aggiornatoIl)) : '';
  // Siti da cui arriva il calendario (i file vecchi hanno solo fonte e fonteLink)
  const fonti = Array.isArray(calendario.fonti) && calendario.fonti.length
    ? calendario.fonti
    : [{ nome: calendario.fonte ?? 'podistiche.it', link: calendario.fonteLink }];
  const linkFonti = fonti.map((f) =>
    `<a href="${esc(linkSicuro(f.link) || 'https://podistiche.it')}" target="_blank" rel="noopener noreferrer">${esc(f.nome)}</a>`)
    .join(' e ');

  zona.innerHTML = `
    <label class="ricerca">
      ${icone.cerca}
      <span class="solo-lettori">Cerca una gara o una città</span>
      <input type="search" id="cerca-proposte" placeholder="Cerca una gara o una città" autocomplete="off" enterkeyhint="search" value="${esc(scelte.cercaProposte)}">
    </label>
    <div class="segmenti selettore-zona" role="radiogroup" aria-label="Zona">
      ${ZONE.map((z) => `
        <label><input type="radio" name="zona-proposte" value="${z.valore}" ${z.valore === scelte.zona ? 'checked' : ''}>${icone.posizione}<span>${esc(z.etichetta)}</span></label>`).join('')}
    </div>
    <div class="filtri filtri-distanza" role="group" aria-label="Distanza (una sola, o nessuna per vederle tutte)" data-no-swipe>
      <span class="filtri-etichetta" aria-hidden="true">Distanza</span>
      ${distanze.map((d) => `
        <button type="button" class="filtro" data-distanza="${d.valore}" aria-pressed="${d.valore === scelte.distanza}">${esc(d.valore === 'altra' ? 'Altre' : d.etichetta)}<span class="filtro-togli">${icone.chiudi}</span></button>`).join('')}
    </div>
    <p class="nota risultati-ricerca" id="risultati-proposte" aria-live="polite"></p>
    <div id="elenco-proposte"></div>
    <p class="nota fonte-calendario">
      Prossime gare in ${esc(calendario.regione ?? 'Campania')} da ${linkFonti}${quando ? `, aggiornate il ${esc(quando)}` : ''}.
      Controlla sempre data e regolamento sulla pagina della gara.
    </p>
    ${pulsanteAMano()}`;

  const zonaElenco = zona.querySelector('#elenco-proposte');
  const zonaRisultati = zona.querySelector('#risultati-proposte');
  const campo = zona.querySelector('#cerca-proposte');

  const aggiornaElenco = () => {
    const cercato = perRicerca(scelte.cercaProposte.trim());
    const filtroZona = ZONE.find((z) => z.valore === scelte.zona) ?? ZONE[0];
    const trovate = gruppi.filter((g) =>
      // cercando per nome si guarda in tutta la regione, così trovi anche le gare fuori provincia
      (cercato || filtroZona.vale(g.principale)) &&
      (!scelte.distanza || g.percorsi.some((p) => distanzaFiltro(p) === scelte.distanza)) &&
      (!cercato || g.percorsi.some((p) => perRicerca(`${p.nome} ${p.citta} ${p.provincia} ${p.organizzatore}`).includes(cercato)))
    );

    zonaRisultati.textContent = cercato
      ? `${trovate.length === 1 ? '1 gara trovata' : `${trovate.length} gare trovate`} in tutta la regione`
      : (trovate.length === 1 ? '1 gara' : `${trovate.length} gare`);

    if (!trovate.length) {
      zonaElenco.innerHTML = vuotoSezione(icone.cerca, cercato
        ? 'Nessuna gara trovata. Se la conosci, puoi aggiungerla a mano qui sotto.'
        : 'Nessuna gara con questi filtri. Prova "Tutta la Campania" o un\'altra distanza.');
      return;
    }

    // Raggruppate per mese: "dicembre 2026"
    let html = '';
    let meseCorrente = '';
    for (const g of trovate) {
      const mese = fmtMese.format(daISO(g.principale.data));
      if (mese !== meseCorrente) {
        if (meseCorrente) html += '</div>';
        html += `<h3 class="mese-titolo">${esc(mese)}</h3><div class="elenco-gare">`;
        meseCorrente = mese;
      }
      html += cartaProposta(g, mie);
    }
    zonaElenco.innerHTML = `${html}</div>`;
  };

  campo.addEventListener('input', () => {
    scelte.cercaProposte = campo.value;
    aggiornaElenco();
  });

  // Zona: una delle due, sempre (selettore a segmenti)
  for (const scelta of zona.querySelectorAll('input[name="zona-proposte"]')) {
    scelta.addEventListener('change', () => {
      scelte.zona = scelta.value;
      aggiornaElenco();
    });
  }

  // Distanza: al massimo una; toccare di nuovo quella scelta la toglie
  for (const pulsante of zona.querySelectorAll('.filtro[data-distanza]')) {
    pulsante.addEventListener('click', () => {
      scelte.distanza = scelte.distanza === pulsante.dataset.distanza ? null : pulsante.dataset.distanza;
      for (const altro of zona.querySelectorAll('.filtro[data-distanza]')) {
        altro.setAttribute('aria-pressed', String(altro.dataset.distanza === scelte.distanza));
      }
      aggiornaElenco();
    });
  }

  /**
   * Il percorso su cui agire: quello che hai già scelto, l'unico che c'è, oppure lo chiedi
   * ("Quale distanza?") se la gara ne ha più d'uno. null se annulli.
   */
  const percorsoScelto = async (gruppo) => {
    const { mia, percorso } = miaDelGruppo(gruppo, mie);
    if (mia) return { proposta: percorso, mia };
    if (gruppo.percorsi.length === 1) return { proposta: gruppo.principale, mia: null };
    const id = await chiediScelta({
      titolo: 'Quale distanza?',
      testo: gruppo.principale.nome,
      scelte: gruppo.percorsi.map((p) => ({
        valore: p.id,
        etichetta: p.distanzaKm ? `${distanzaDi(p)}${distanzaDi(p).endsWith('km') ? '' : ` · ${formattaKm(p.distanzaKm)} km`}` : 'Distanza da definire',
      })),
    });
    return id ? { proposta: gruppo.percorsi.find((p) => p.id === id), mia: null } : null;
  };

  // Calendario: mette la gara direttamente "In calendario" (anche se era già in Mi piace)
  zonaElenco.addEventListener('click', async (evento) => {
    const pulsante = evento.target.closest('.metti-in-calendario');
    if (!pulsante || pulsante.disabled) return;
    pulsante.disabled = true;
    try {
      const gruppo = gruppi.find((g) => g.id === pulsante.dataset.gruppo);
      const scelto = gruppo && await percorsoScelto(gruppo);
      if (!scelto) return;
      const { proposta, mia } = scelto;
      const attuale = mia ? await leggiGara(mia.id) : null;
      const gara = attuale ? completaGara(attuale) : garaDaProposta(proposta, calendario);
      const salvata = await salvaGara({
        ...gara,
        stato: 'in_programma',
        iscrizione: { ...gara.iscrizione, stato: 'non_iscritto' },
      });
      mie.set(proposta.id, salvata);
      mostraToast(`"${proposta.nome}" è in calendario`);
      aggiornaElenco();
    } finally {
      pulsante.disabled = false;
    }
  });

  // Cuore: mette o toglie la gara da "Mi piace"
  zonaElenco.addEventListener('click', async (evento) => {
    const cuore = evento.target.closest('.cuore');
    if (!cuore || cuore.disabled) return;
    cuore.disabled = true;
    try {
      const gruppo = gruppi.find((g) => g.id === cuore.dataset.gruppo);
      const scelto = gruppo && await percorsoScelto(gruppo);
      if (!scelto) return;
      const { proposta, mia } = scelto;
      if (!mia) {
        const salvata = await salvaGara(garaDaProposta(proposta, calendario));
        mie.set(proposta.id, salvata);
        mostraToast(`Aggiunta a Mi piace: ${proposta.nome}`);
      } else {
        const attuale = await leggiGara(mia.id);
        if (attuale && modificataDaTe(completaGara(attuale))) {
          const ok = await chiediConferma({
            titolo: 'Togliere da Mi piace?',
            testo: `In "${attuale.nome}" hai aggiunto dati tuoi (note, scadenza o modifiche): verranno cancellati.`,
            conferma: 'Togli',
            pericolosa: true,
          });
          if (!ok) return;
        }
        if (attuale) await eliminaGara(mia.id);
        mie.delete(proposta.id);
        mostraToast(`Tolta da Mi piace: ${proposta.nome}`);
      }
      aggiornaElenco();
    } finally {
      cuore.disabled = false;
    }
  });

  aggiornaElenco();
  const attivo = zona.querySelector('.filtro[data-distanza][aria-pressed="true"]');
  const riga = zona.querySelector('.filtri');
  if (attivo && attivo.offsetLeft + attivo.offsetWidth > riga.clientWidth) riga.scrollLeft = attivo.offsetLeft - 16;
}

function pulsanteAMano() {
  return `
    <a class="pulsante-secondario a-mano" href="#/gara/nuova">
      ${icone.piu}<span>Aggiungi una gara a mano</span>
    </a>`;
}

// ---------- Vista "Le mie gare" ----------

async function mostraMie(zona) {
  // Solo le gare aggiunte a mano: quelle prese dalle Proposte sono collegate al calendario (fonte.id)
  const gare = (await tutteLeGare()).filter((g) => !g.fonte?.id).map(completaGara).sort(piuRecentiPrima);

  zona.innerHTML = `
    <a class="pulsante-principale" href="#/gara/nuova">
      ${icone.piu}<span>Aggiungi una gara a mano</span>
    </a>

    <section class="sezione" aria-labelledby="titolo-tutte">
      ${titoloSezione('titolo-tutte', 'Inserite a mano', gare.length)}
      ${gare.length === 0
        ? vuotoSezione(
          icone.pettorale,
          'Qui trovi le gare che aggiungi a mano. Quelle prese da Prossime le vedi in In programma e nel Medagliere.'
        )
        : `
          <label class="ricerca">
            ${icone.cerca}
            <span class="solo-lettori">Cerca per nome o città</span>
            <input type="search" id="cerca-gare" placeholder="Cerca per nome o città" autocomplete="off" enterkeyhint="search" value="${esc(scelte.testo)}">
          </label>
          <div class="filtri" role="group" aria-label="Filtra per stato" data-no-swipe>
            ${FILTRI_MIE.filter((f) => f.valore !== 'non_partecipato' || gare.some((g) => g.stato === f.valore)).map((f) => `
              <button type="button" class="filtro" data-filtro="${f.valore}" aria-pressed="${f.valore === scelte.filtro}">
                ${esc(f.etichetta)} <span class="filtro-numero">${f.valore === 'tutte' ? gare.length : gare.filter((g) => g.stato === f.valore).length}</span>
              </button>`).join('')}
          </div>
          <p class="nota risultati-ricerca" id="risultati-ricerca" aria-live="polite"></p>
          <div id="elenco-gare"></div>`}
    </section>`;

  if (gare.length === 0) return;

  const campoRicerca = zona.querySelector('#cerca-gare');
  const zonaElenco = zona.querySelector('#elenco-gare');
  const zonaRisultati = zona.querySelector('#risultati-ricerca');

  const aggiornaElenco = () => {
    const cercato = perRicerca(scelte.testo.trim());
    const trovate = gare.filter((g) =>
      (scelte.filtro === 'tutte' || g.stato === scelte.filtro) &&
      (!cercato || perRicerca(`${g.nome} ${g.citta} ${g.provincia}`).includes(cercato))
    );
    const filtrando = cercato || scelte.filtro !== 'tutte';
    zonaRisultati.textContent = filtrando
      ? (trovate.length === 1 ? '1 gara trovata' : `${trovate.length} gare trovate`)
      : '';
    zonaElenco.innerHTML = trovate.length
      ? elencoGare(trovate, { mostraStato: true })
      : vuotoSezione(icone.cerca, 'Nessuna gara corrisponde alla ricerca.');
  };

  campoRicerca.addEventListener('input', () => {
    scelte.testo = campoRicerca.value;
    aggiornaElenco();
  });

  for (const pulsante of zona.querySelectorAll('.filtro')) {
    pulsante.addEventListener('click', () => {
      scelte.filtro = pulsante.dataset.filtro;
      for (const altro of zona.querySelectorAll('.filtro')) {
        altro.setAttribute('aria-pressed', String(altro === pulsante));
      }
      pulsante.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
      aggiornaElenco();
    });
  }

  aggiornaElenco();
  // il filtro scelto l'ultima volta deve essere visibile nella riga che scorre
  const filtroAttivo = zona.querySelector('.filtro[aria-pressed="true"]');
  const riga = zona.querySelector('.filtri');
  if (filtroAttivo && filtroAttivo.offsetLeft + filtroAttivo.offsetWidth > riga.clientWidth) {
    riga.scrollLeft = filtroAttivo.offsetLeft - 16;
  }
}

// ---------- La scheda ----------

export default {
  titolo: 'Gare',
  scheda: 'gare',

  // parametro facoltativo: "proposte" o "mie" (es. #/gare/proposte da "Scopri le prossime gare")
  async mostra(contenitore, [vista] = []) {
    if (vista === 'proposte' || vista === 'mie') scelte.vista = vista;

    contenitore.innerHTML = `
      <div class="segmenti selettore-vista" role="radiogroup" aria-label="Cosa mostrare">
        <label><input type="radio" name="vista-gare" value="proposte" ${scelte.vista === 'proposte' ? 'checked' : ''}><span>Prossime</span></label>
        <label><input type="radio" name="vista-gare" value="mie" ${scelte.vista === 'mie' ? 'checked' : ''}><span>Inserimento manuale</span></label>
      </div>
      <div id="zona-gare"></div>`;

    const zona = contenitore.querySelector('#zona-gare');
    const mostraVista = () => (scelte.vista === 'mie' ? mostraMie(zona) : mostraProposte(zona));

    for (const scelta of contenitore.querySelectorAll('input[name="vista-gare"]')) {
      scelta.addEventListener('change', () => {
        scelte.vista = scelta.value;
        mostraVista();
      });
    }
    await mostraVista();
  },
};
