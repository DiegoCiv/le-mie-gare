// Scheda "Statistiche" (SPECIFICHE §4.5): riepilogo (sempre o per anno) con i tuoi mesi
// (km, gare, forma) e gli anni, record personali, evoluzione dei tempi su una distanza,
// passo per distanza, piazzamenti, che gare corri e qualche curiosità.
// Conta solo le gare disputate con tempo e distanza, cioè quelle di cui si conosce il passo:
// le altre restano nel medagliere, ma qui non entrano finché non le completi.
import { icone, statoVuoto } from '../icone.js';
import { esc } from '../html.js';
import { tutteLeGare } from '../db.js';
import { completaGara, distanzaPerPasso, gruppoRecord, DISTANZE_STANDARD, piuVicinePrima, TIPI } from '../gara.js';
import { formattaData, formattaTempo, formattaPasso, formattaKm, formattaDifferenza, oggiISO } from '../date.js';
import {
  passoDi, perMese, piazzamento, piazzamentoCategoria, garaPiuRipetuta, mesiDiFila,
  pausaPiuLunga, giornoPreferito, equivalente, formaDelleGare, giorniTra,
} from '../stats.js';
import { colonne, lineaNelTempo, puntiSuRighe, puntiPerMese, barreOrizzontali, attivaFumetti } from '../grafici.js';

// Le scelte fatte nella scheda. L'anno riparte sempre da "Sempre" a ogni apertura;
// la distanza dell'evoluzione e la vista dei mesi (km, gare, forma) restano finché l'app è aperta.
const scelte = { anno: 'sempre', gruppo: null, mesi: 'km' };

const fmtNumero = new Intl.NumberFormat('it-IT');
const fmtDecimale = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
const fmtMese = new Intl.DateTimeFormat('it-IT', { month: 'long' });
const fmtMeseBreve = new Intl.DateTimeFormat('it-IT', { month: 'short', year: '2-digit' });
const fmtGiorno = new Intl.DateTimeFormat('it-IT', { weekday: 'long' });

/** Nome del mese (0 = gennaio), in ora locale. */
const nomeMese = (m) => fmtMese.format(new Date(2026, m, 1));
/** Iniziale del mese per gli assi: G F M A M G L A S O N D. */
const INIZIALI = Array.from({ length: 12 }, (_, m) => nomeMese(m)[0].toUpperCase());
/** "2026-03" → "marzo 2026". */
const meseAnno = (am) => `${nomeMese(Number(am.slice(5, 7)) - 1)} ${am.slice(0, 4)}`;
/** "2026-03-08" → "mar 26" per gli assi. */
const dataBreve = (iso) => { const [a, m, g] = iso.split('-').map(Number); return fmtMeseBreve.format(new Date(a, m - 1, g)); };
/** Passo in secondi → 4'32". */
const passoBreve = (s) => `${Math.floor(Math.round(s) / 60)}'${String(Math.round(s) % 60).padStart(2, '0')}"`;
/** Km con al massimo un decimale, per totali e medie: 88,29 → "88,3". */
const kmTondi = (km) => formattaKm(Math.round(km * 10) / 10);
const gareParola = (n) => (n === 1 ? '1 gara' : `${fmtNumero.format(n)} gare`);

/** Una gara entra nelle statistiche solo se ha tempo e distanza (serve il passo). */
function contaNelleStatistiche(gara) {
  return gara.stato === 'disputata' && gara.risultato?.tempoSecondi > 0 && distanzaPerPasso(gara) > 0;
}

/** Ordine dei gruppi: prima le distanze standard (5k, 10k, …), poi le altre per km. */
function ordineGruppo(chiave) {
  const i = DISTANZE_STANDARD.findIndex((d) => d.valore === chiave);
  if (i >= 0) return i;
  return 100 + parseInt(chiave, 10);
}

const annoDi = (gara) => gara.data.slice(0, 4);

const sotto = (testo) => `<small>${esc(testo)}</small>`;

/** Riga a due righe di testo per lato, che apre la gara. */
function rigaGara(gara, sinistra, destra) {
  return `
    <a class="riga riga-link" href="#/gara/${encodeURIComponent(gara.id)}">
      <span class="riga-doppia">${sinistra}</span>
      <span class="riga-doppia riga-doppia-destra">${destra}</span>
    </a>`;
}

/** Riga con titolo (e una seconda riga sotto, a sinistra) e il valore a destra. */
function rigaInfo(titolo, valore, sottoValore = '') {
  return `
    <div class="riga">
      <span class="riga-doppia"><span>${esc(titolo)}</span>${sottoValore ? sotto(sottoValore) : ''}</span>
      <strong class="riga-numero">${esc(valore)}</strong>
    </div>`;
}

// ---------- Riepilogo (Sempre o un anno) ----------

function htmlTessere(gare) {
  const km = gare.reduce((somma, g) => somma + distanzaPerPasso(g), 0);
  const piuLunga = gare.reduce((a, b) => (distanzaPerPasso(b) > distanzaPerPasso(a) ? b : a));
  const meta = equivalente(km);
  return `
    <div class="stat-tessere">
      <div class="stat-tessera">
        <span class="stat-tessera-etichetta">Gare</span>
        <span class="stat-tessera-valore">${fmtNumero.format(gare.length)}</span>
      </div>
      <div class="stat-tessera">
        <span class="stat-tessera-etichetta">Km totali in gara</span>
        <span class="stat-tessera-valore">${esc(kmTondi(km))}</span>
        ${meta ? `<small class="stat-tessera-frase">${esc(`Hai corso l'equivalente di ${meta.nome}`)}</small>` : ''}
      </div>
      <a class="stat-tessera stat-tessera-larga stat-tessera-link" href="#/gara/${encodeURIComponent(piuLunga.id)}">
        <span class="stat-tessera-etichetta">La più lunga</span>
        <span class="stat-tessera-valore">${esc(formattaKm(distanzaPerPasso(piuLunga)))} km</span>
        <small>${esc(piuLunga.nome)}</small>
      </a>
    </div>`;
}

const VISTE_MESI = [
  ['km', 'Km'],
  ['gare', 'Gare'],
  ['forma', 'Forma'],
];

/**
 * I tuoi mesi (unisce "Km per mese" e "Quando corri", chiesto dall'utente, dic 2026):
 * un grafico con tre viste (km, gare, forma) e sotto i mesi migliori.
 * forma: Map gara.id → % sopra il record della sua distanza (vedi formaDelleGare).
 */
function htmlMesi(gare, forma) {
  const mesi = perMese(gare).map((m) => ({ ...m, forme: [] }));
  for (const g of gare) {
    if (forma.has(g.id)) mesi[Number(g.data.slice(5, 7)) - 1].forme.push(forma.get(g.id));
  }
  for (const m of mesi) m.forma = m.forme.length ? m.forme.reduce((a, b) => a + b, 0) / m.forme.length : null;
  const nelAnno = scelte.anno === 'sempre' ? '' : ` nel ${scelte.anno}`;
  const dalRecord = (v) => (v < 0.05 ? 'al record' : `+${fmtDecimale.format(v)}%`);

  // Il mese migliore per ogni vista, tra quelli con un valore (a parità, il primo dell'anno)
  const migliore = (valore, meglio) => mesi.reduce((scelto, m, i) => {
    const v = valore(m);
    if (v == null) return scelto;
    return scelto === null || meglio(v, valore(mesi[scelto])) ? i : scelto;
  }, null);
  const meseKm = migliore((m) => m.km || null, (a, b) => a > b);
  const meseGare = migliore((m) => m.gare || null, (a, b) => a > b);
  const meseForma = migliore((m) => m.forma, (a, b) => a < b);

  let titolo;
  let grafico;
  if (scelte.mesi === 'forma') {
    titolo = `Forma per mese${nelAnno}`;
    grafico = meseForma === null
      ? '<p class="nota grafico-vuoto">Serve almeno una distanza corsa due volte: la forma è quanto ti avvicini al tuo record.</p>'
      : puntiPerMese(mesi.map((m, i) => ({
        etichetta: INIZIALI[i],
        valore: m.forma,
        // corta, perché sta sopra un mese largo poco: "0%", "1,9%", "12%"
        scritta: m.forma == null ? '' : `${m.forma < 10 ? fmtDecimale.format(m.forma) : Math.round(m.forma)}%`,
        migliore: i === meseForma,
        fumetto: m.forma == null ? '' : `${nomeMese(i)}: in media ${m.forma < 0.05 ? 'al tuo record' : `${fmtDecimale.format(m.forma)}% sopra il record`} (${gareParola(m.forme.length)})`,
      })), {
        descrizione: `${titolo}: ${mesi.map((m, i) => (m.forma == null ? '' : `${nomeMese(i)} ${dalRecord(m.forma)}`)).filter(Boolean).join(', ')}`,
        legenda: 'Più in alto = più vicino ai tuoi record (la riga tratteggiata). Il numero è quanto sei rimasto sopra il record, in media.',
      });
  } else {
    const perGare = scelte.mesi === 'gare';
    titolo = `${perGare ? 'Gare' : 'Km'} per mese${nelAnno}`;
    grafico = colonne(mesi.map((m, i) => ({
      etichetta: INIZIALI[i],
      valore: perGare ? m.gare : m.km,
      scritta: perGare ? (m.gare ? fmtNumero.format(m.gare) : '') : (m.km ? formattaKm(Math.round(m.km)) : ''),
      fumetto: `${nomeMese(i)}: ${kmTondi(m.km)} km, ${gareParola(m.gare)}`,
    })), `${titolo}. ${mesi.map((m, i) => (m.gare ? `${nomeMese(i)} ${perGare ? gareParola(m.gare) : `${kmTondi(m.km)} km`}` : '')).filter(Boolean).join(', ')}`);
  }

  const righe = [];
  if (meseKm !== null) righe.push(rigaInfo('Più km', nomeMese(meseKm), `${kmTondi(mesi[meseKm].km)} km${nelAnno}`));
  if (meseGare !== null && mesi[meseGare].gare > 1) righe.push(rigaInfo('Più gare', nomeMese(meseGare), `${gareParola(mesi[meseGare].gare)}${nelAnno}`));
  if (meseForma !== null) {
    const v = mesi[meseForma].forma;
    righe.push(rigaInfo('Vai più forte', nomeMese(meseForma), v < 0.05 ? 'in media al tuo record' : `in media ${fmtDecimale.format(v)}% sopra il tuo record`));
  }

  return `
    <div class="gruppo">
      <div class="segmenti stat-mesi" role="radiogroup" aria-label="Cosa mostrare per mese">
        ${VISTE_MESI.map(([v, testo]) => `
          <label><input type="radio" name="stat-mesi" value="${v}" ${v === scelte.mesi ? 'checked' : ''}><span>${testo}</span></label>`).join('')}
      </div>
      <p class="grafico-titolo">${esc(titolo)}</p>
      ${grafico}
    </div>
    ${righe.length ? `<div class="gruppo">${righe.join('')}</div>` : ''}`;
}

/** Gare e km anno per anno (con "Sempre", se hai corso in più anni). */
function htmlAnni(gare, anni) {
  const voci = anni.map((anno) => {
    const lista = gare.filter((g) => annoDi(g) === anno);
    const km = lista.reduce((s, g) => s + distanzaPerPasso(g), 0);
    return { etichetta: anno, valore: km, scritta: `${gareParola(lista.length)} · ${formattaKm(Math.round(km))} km` };
  });
  return `<p class="grafico-titolo-fuori">Anno per anno</p>${barreOrizzontali(voci)}`;
}

/**
 * Scelta del periodo: "Sempre" o "Per anno"; con "Per anno" compare il menu
 * con i soli anni in cui hai corso (deciso con l'utente, dic 2026).
 */
function htmlSceltaAnno(anni, gare) {
  const perAnno = scelte.anno !== 'sempre';
  return `
    <div class="segmenti stat-anni" role="radiogroup" aria-label="Periodo">
      <label><input type="radio" name="stat-periodo" value="sempre" ${perAnno ? '' : 'checked'}><span>Sempre</span></label>
      <label><input type="radio" name="stat-periodo" value="anno" ${perAnno ? 'checked' : ''}><span>Per anno</span></label>
    </div>
    <div class="gruppo" id="stat-zona-anno" ${perAnno ? '' : 'hidden'}><div class="campo">
      <label class="campo-etichetta" for="stat-anno">Anno</label>
      <select class="campo-input" id="stat-anno">
        ${anni.map((a) => `<option value="${a}" ${a === scelte.anno ? 'selected' : ''}>${a} · ${gareParola(gare.filter((g) => annoDi(g) === a).length)}</option>`).join('')}
      </select>
    </div></div>`;
}

// ---------- Record personali ----------

function htmlRecord(perGruppo) {
  const righe = [...perGruppo].map(([, gare]) => {
    const migliore = gare.reduce((a, b) => (b.risultato.tempoSecondi < a.risultato.tempoSecondi ? b : a));
    const tempo = migliore.risultato.tempoSecondi;
    return rigaGara(migliore,
      `<strong>${esc(gruppoRecord(migliore).etichetta)}</strong>${sotto(`${migliore.nome} · ${formattaData(migliore.data, { conAnno: true })}`)}`,
      `<strong>${esc(formattaTempo(tempo))}</strong>${sotto(formattaPasso(tempo, distanzaPerPasso(migliore)))}`);
  });
  return `<div class="gruppo">${righe.join('')}</div>`;
}

// ---------- Evoluzione su una distanza ----------

/** Le gare di una distanza in ordine di data, con il confronto col record del momento. */
function cronologia(gare) {
  let record = null;
  return [...gare].sort(piuVicinePrima).map((g) => {
    const tempo = g.risultato.tempoSecondi;
    let confronto;
    let eRecord = false;
    if (record === null) {
      confronto = { testo: 'primo tempo' };
      record = tempo;
      eRecord = true;
    } else if (tempo < record) {
      confronto = { testo: `record −${formattaDifferenza(record - tempo)}`, meglio: true };
      record = tempo;
      eRecord = true;
    } else if (tempo === record) {
      confronto = { testo: 'uguale al record' };
    } else {
      confronto = { testo: `+${formattaDifferenza(tempo - record)} dal record` };
    }
    return { gara: g, tempo, confronto, eRecord };
  });
}

function htmlEvoluzione(gare) {
  const voci = cronologia(gare);
  const grafico = voci.length > 1 ? lineaNelTempo(
    voci.map((v) => ({
      data: v.gara.data,
      valore: v.tempo,
      record: v.eRecord,
      fumetto: `${v.gara.nome} · ${formattaData(v.gara.data, { conAnno: true })} · ${formattaTempo(v.tempo)}`,
    })),
    {
      descrizione: `Tempi su ${gruppoRecord(gare[0]).etichetta} nel tempo: ${voci.map((v) => formattaTempo(v.tempo)).join(', ')}`,
      scriviAsse: formattaTempo,
      scriviData: dataBreve,
    }) : '';
  const righe = voci.map(({ gara: g, tempo, confronto }) => rigaGara(g,
    `<strong>${esc(g.nome)}</strong>${sotto(`${formattaData(g.data, { conAnno: true })} · ${formattaPasso(tempo, distanzaPerPasso(g))}`)}`,
    `<strong>${esc(formattaTempo(tempo))}</strong><small${confronto.meglio ? ' class="stat-meglio"' : ''}>${esc(confronto.testo)}</small>`));
  // Il grafico in ordine di data, l'elenco con la più recente in alto
  return `
    ${grafico ? `<div class="gruppo">${grafico}</div>` : ''}
    <div class="gruppo">${righe.reverse().join('')}</div>`;
}

// ---------- Passo per distanza ----------

function htmlPassi(perGruppo) {
  const righe = [...perGruppo].map(([, gare]) => {
    const migliore = gare.reduce((a, b) => (passoDi(b) < passoDi(a) ? b : a));
    return {
      etichetta: gruppoRecord(gare[0]).etichetta,
      punti: gare.map((g) => ({
        valore: passoDi(g),
        migliore: g === migliore,
        fumetto: `${g.nome} · ${formattaPasso(g.risultato.tempoSecondi, distanzaPerPasso(g))}`,
      })),
    };
  });
  return `
    <h2 class="gruppo-titolo">Passo per distanza</h2>
    <div class="gruppo">
      ${puntiSuRighe(righe, {
        descrizione: `Passo di ogni gara, per distanza. ${righe.map((r) => `${r.etichetta}: migliore ${passoBreve(Math.min(...r.punti.map((p) => p.valore)))} al km`).join('; ')}`,
        scriviAsse: passoBreve,
      })}
    </div>
    <p class="nota nota-gruppo">Ogni punto è una gara. Più è a sinistra, più sei andato veloce al km.</p>`;
}

// ---------- Piazzamenti ----------

function htmlPiazzamenti(gare) {
  const conPosto = gare.map((g) => ({ gara: g, p: piazzamento(g) })).filter((x) => x.p);
  const inCategoria = gare.map((g) => ({ gara: g, c: piazzamentoCategoria(g) })).filter((x) => x.c);
  if (!conPosto.length && !inCategoria.length) return '';
  const righe = [];
  if (conPosto.length) {
    const migliore = conPosto.reduce((a, b) => (b.p.davanti > a.p.davanti ? b : a));
    righe.push(rigaGara(migliore.gara,
      `<span>Miglior piazzamento</span>${sotto(migliore.gara.nome)}`,
      `<strong>${fmtNumero.format(migliore.p.posizione)}° su ${fmtNumero.format(migliore.p.totale)}</strong>`));
  }
  if (inCategoria.length) {
    const migliore = inCategoria.reduce((a, b) => (b.c.posizione < a.c.posizione ? b : a));
    const podi = inCategoria.filter((x) => x.c.posizione <= 3).length;
    righe.push(rigaGara(migliore.gara,
      `<span>Meglio in categoria</span>${sotto(migliore.gara.nome)}`,
      `<strong>${fmtNumero.format(migliore.c.posizione)}°${migliore.c.totale ? ` su ${fmtNumero.format(migliore.c.totale)}` : ''}</strong>${migliore.c.categoria ? sotto(migliore.c.categoria) : ''}`));
    if (podi) righe.push(rigaInfo('Podi di categoria', fmtNumero.format(podi), 'nei primi tre della tua categoria'));
  }
  return `<h2 class="gruppo-titolo">Piazzamenti</h2><div class="gruppo">${righe.join('')}</div>`;
}

// ---------- Che gare corri ----------

function htmlCosa(gare, perGruppo) {
  const distanze = [...perGruppo].map(([, lista]) => ({
    etichetta: gruppoRecord(lista[0]).etichetta,
    valore: lista.length,
    scritta: fmtNumero.format(lista.length),
  }));
  const conteggio = (chiave) => {
    const mappa = new Map();
    for (const g of gare) {
      const k = chiave(g);
      if (k) mappa.set(k, (mappa.get(k) ?? 0) + 1);
    }
    return [...mappa].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it'))
      .map(([etichetta, n]) => ({ etichetta, valore: n, scritta: fmtNumero.format(n) }));
  };
  const tipi = conteggio((g) => TIPI[g.tipo] ?? TIPI.altro);
  const competitive = gare.filter((g) => g.competitiva !== false).length;
  return `
    <h2 class="gruppo-titolo">Che gare corri</h2>
    <p class="grafico-titolo-fuori">Per distanza</p>
    ${barreOrizzontali(distanze, { etichettaLarga: true })}
    ${tipi.length > 1 ? `<p class="grafico-titolo-fuori">Per tipo</p>${barreOrizzontali(tipi, { etichettaLarga: true })}` : ''}
    ${competitive !== gare.length ? `<div class="gruppo">${rigaInfo('Competitive', `${competitive} su ${gare.length}`, gare.length - competitive === 1 ? '1 non competitiva' : `${gare.length - competitive} non competitive`)}</div>` : ''}`;
}

// ---------- Curiosità ----------

/** "2 anni e 3 mesi", "5 mesi", "12 giorni". */
function daQuanto(giorni) {
  const anni = Math.floor(giorni / 365.25);
  const mesi = Math.floor((giorni - anni * 365.25) / 30.44);
  const parola = (n, uno, tanti) => (n === 1 ? `1 ${uno}` : `${n} ${tanti}`);
  if (anni > 0) return `${parola(anni, 'anno', 'anni')}${mesi ? ` e ${parola(mesi, 'mese', 'mesi')}` : ''}`;
  if (mesi > 0) return parola(mesi, 'mese', 'mesi');
  return parola(giorni, 'giorno', 'giorni');
}

function htmlCuriosita(gare) {
  const righe = [];
  const piuVeloce = gare.reduce((a, b) => (passoDi(b) < passoDi(a) ? b : a));
  righe.push(rigaGara(piuVeloce,
    `<span>Il passo più veloce</span>${sotto(piuVeloce.nome)}`,
    `<strong>${esc(formattaPasso(piuVeloce.risultato.tempoSecondi, distanzaPerPasso(piuVeloce)))}</strong>${sotto(gruppoRecord(piuVeloce).etichetta)}`));

  const fila = mesiDiFila(gare);
  if (fila.mesi > 1) righe.push(rigaInfo('Mesi di fila con una gara', fmtNumero.format(fila.mesi), `da ${meseAnno(fila.da)} a ${meseAnno(fila.a)}`));

  const pausa = pausaPiuLunga(gare);
  if (pausa && pausa.giorni > 0) {
    righe.push(rigaInfo('La pausa più lunga', `${fmtNumero.format(pausa.giorni)} giorni`,
      `${formattaData(pausa.prima.data, { conAnno: true })} → ${formattaData(pausa.dopo.data, { conAnno: true })}`));
  }

  const ripetuta = garaPiuRipetuta(gare);
  if (ripetuta) {
    const inOrdine = [...ripetuta].sort(piuVicinePrima);
    righe.push(rigaGara(inOrdine.at(-1),
      `<span>La gara che ripeti</span>${sotto(inOrdine.at(-1).nome)}`,
      `<strong>${fmtNumero.format(ripetuta.length)} volte</strong>${sotto(`dal ${annoDi(inOrdine[0])}`)}`));
  }

  if (gare.length > 2) {
    const { giorno, gare: quante } = giornoPreferito(gare);
    // Il 4 gennaio 2026 era domenica (giorno 0): da lì il nome del giorno
    const nome = fmtGiorno.format(new Date(2026, 0, 4 + giorno));
    righe.push(rigaInfo('Il giorno delle gare', nome, `${quante} gare su ${gare.length}`));
  }

  const prima = [...gare].sort(piuVicinePrima)[0];
  const giorni = giorniTra(prima.data, oggiISO());
  if (giorni > 0) {
    righe.push(rigaGara(prima,
      `<span>Col pettorale da</span>${sotto(`la prima: ${prima.nome}`)}`,
      `<strong>${esc(daQuanto(giorni))}</strong>${sotto(formattaData(prima.data, { conAnno: true }))}`));
  }

  return `<h2 class="gruppo-titolo">Curiosità</h2><div class="gruppo">${righe.join('')}</div>`;
}

// ---------- Vista ----------

export default {
  titolo: 'Statistiche',
  scheda: 'statistiche',

  async mostra(contenitore) {
    const disputate = (await tutteLeGare()).map(completaGara).filter((g) => g.stato === 'disputata');
    const gare = disputate.filter(contaNelleStatistiche);
    const escluse = disputate.length - gare.length;

    const avvisoEscluse = escluse > 0 ? `
      <p class="nota stat-avviso">${escluse === 1 ? '1 gara del medagliere non è contata' : `${escluse} gare del medagliere non sono contate`}:
      manca il tempo o la distanza. <a href="#/medagliere">${escluse === 1 ? 'Completala' : 'Completale'} dal medagliere</a>.</p>` : '';

    if (gare.length === 0) {
      contenitore.innerHTML = statoVuoto(
        icone.grafico,
        'Ancora nessuna statistica',
        escluse > 0
          ? 'Nelle gare del medagliere manca ancora il tempo (o la distanza). Inseriscilo con «Modifica» e qui vedrai record, km e grafici.'
          : 'Record personali per distanza, km totali e grafici compariranno dopo le prime gare nel medagliere, con il tempo inserito.'
      );
      return;
    }

    // Anni con almeno una gara, dal più recente
    const anni = [...new Set(gare.map(annoDi))].sort((a, b) => b.localeCompare(a));
    scelte.anno = 'sempre';

    // Gruppi di distanza, nell'ordine 5k, 10k, …, poi le altre
    // Forma di ogni gara rispetto al record di sempre sulla sua distanza (anche guardando un anno solo)
    const forma = formaDelleGare(gare);

    const perGruppo = new Map();
    for (const g of [...gare].sort((a, b) => ordineGruppo(gruppoRecord(a).chiave) - ordineGruppo(gruppoRecord(b).chiave))) {
      const chiave = gruppoRecord(g).chiave;
      if (!perGruppo.has(chiave)) perGruppo.set(chiave, []);
      perGruppo.get(chiave).push(g);
    }
    if (!perGruppo.has(scelte.gruppo)) {
      // Di partenza la distanza corsa più volte
      scelte.gruppo = [...perGruppo].reduce((a, b) => (b[1].length > a[1].length ? b : a))[0];
    }

    // Tutto dentro un riquadro nuovo a ogni apertura: i fumetti dei grafici
    // si agganciano a lui, così non si accumulano sul contenitore della pagina.
    contenitore.innerHTML = `
      <div class="stat-pagina">
        ${avvisoEscluse}

        <h2 class="gruppo-titolo">Riepilogo</h2>
        ${htmlSceltaAnno(anni, gare)}
        <div id="stat-riepilogo"></div>

        <h2 class="gruppo-titolo">Record personali</h2>
        ${htmlRecord(perGruppo)}

        <h2 class="gruppo-titolo">Evoluzione su una distanza</h2>
        <div class="gruppo"><div class="campo">
          <label class="campo-etichetta" for="stat-distanza">Distanza</label>
          <select class="campo-input" id="stat-distanza">
            ${[...perGruppo].map(([chiave, lista]) => `
              <option value="${esc(chiave)}" ${chiave === scelte.gruppo ? 'selected' : ''}>${esc(gruppoRecord(lista[0]).etichetta)} (${lista.length})</option>`).join('')}
          </select>
        </div></div>
        <div id="stat-evoluzione"></div>

        ${htmlPassi(perGruppo)}

        ${htmlPiazzamenti(gare)}


        ${htmlCosa(gare, perGruppo)}

        ${htmlCuriosita(gare)}
      </div>`;

    attivaFumetti(contenitore.querySelector('.stat-pagina'));

    const zonaRiepilogo = contenitore.querySelector('#stat-riepilogo');
    const mostraRiepilogo = () => {
      const nellAnno = scelte.anno === 'sempre' ? gare : gare.filter((g) => annoDi(g) === scelte.anno);
      zonaRiepilogo.innerHTML = htmlTessere(nellAnno)
        + htmlMesi(nellAnno, forma)
        + (scelte.anno === 'sempre' && anni.length > 1 ? htmlAnni(gare, anni) : '');
    };
    const zonaEvoluzione = contenitore.querySelector('#stat-evoluzione');
    const mostraEvoluzione = () => {
      zonaEvoluzione.innerHTML = htmlEvoluzione(perGruppo.get(scelte.gruppo));
    };
    mostraRiepilogo();
    mostraEvoluzione();

    // Km / Gare / Forma: il selettore si ridisegna col riepilogo, quindi si ascolta dal contenitore
    zonaRiepilogo.addEventListener('change', (evento) => {
      if (evento.target.name !== 'stat-mesi') return;
      scelte.mesi = evento.target.value;
      mostraRiepilogo();
    });

    const zonaAnno = contenitore.querySelector('#stat-zona-anno');
    const menuAnno = contenitore.querySelector('#stat-anno');
    for (const scelta of contenitore.querySelectorAll('[name="stat-periodo"]')) {
      scelta.addEventListener('change', () => {
        const perAnno = scelta.value === 'anno';
        zonaAnno.hidden = !perAnno;
        scelte.anno = perAnno ? menuAnno.value : 'sempre';
        mostraRiepilogo();
      });
    }
    menuAnno.addEventListener('change', () => {
      scelte.anno = menuAnno.value;
      mostraRiepilogo();
    });
    contenitore.querySelector('#stat-distanza').addEventListener('change', (evento) => {
      scelte.gruppo = evento.target.value;
      mostraEvoluzione();
    });
  },
};
