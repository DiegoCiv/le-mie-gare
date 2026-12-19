// Scheda "Statistiche" (SPECIFICHE §4.5): riepilogo (sempre o per anno) con km per mese,
// record personali, evoluzione dei tempi su una distanza, passo per distanza, piazzamenti,
// quando corri, che gare corri e qualche curiosità.
// Conta solo le gare disputate con tempo e distanza, cioè quelle di cui si conosce il passo:
// le altre restano nel medagliere, ma qui non entrano finché non le completi.
import { icone, statoVuoto } from '../icone.js';
import { esc } from '../html.js';
import { tutteLeGare } from '../db.js';
import { completaGara, distanzaPerPasso, gruppoRecord, DISTANZE_STANDARD, piuVicinePrima, TIPI } from '../gara.js';
import { formattaData, formattaTempo, formattaPasso, formattaKm, formattaDifferenza, oggiISO } from '../date.js';
import {
  passoDi, perMese, piazzamento, piazzamentoCategoria, garaPiuRipetuta, mesiDiFila,
  pausaPiuLunga, giornoPreferito, viaggio, giorniTra,
} from '../stats.js';
import { colonne, lineaNelTempo, puntiSuRighe, grigliaMesi, barreOrizzontali, attivaFumetti } from '../grafici.js';

// Le scelte fatte nella scheda. L'anno riparte sempre da "Sempre" a ogni apertura;
// la distanza dell'evoluzione resta finché l'app è aperta, anche cambiando scheda.
const scelte = { anno: 'sempre', gruppo: null };

const fmtNumero = new Intl.NumberFormat('it-IT');
const fmtPercento = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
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

/** Durata lunga: 45240 s → "12 h 34 min". */
function durata(secondi) {
  const ore = Math.floor(secondi / 3600);
  const minuti = Math.round((secondi % 3600) / 60);
  if (ore === 0) return `${minuti} min`;
  return minuti ? `${fmtNumero.format(ore)} h ${minuti} min` : `${fmtNumero.format(ore)} h`;
}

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
  const tempo = gare.reduce((somma, g) => somma + g.risultato.tempoSecondi, 0);
  const piuLunga = gare.reduce((a, b) => (distanzaPerPasso(b) > distanzaPerPasso(a) ? b : a));
  const { superata, prossima, mancano } = viaggio(km);
  const frase = [
    superata ? `Hai già corso più di ${superata.nome} (${fmtNumero.format(superata.km)} km).` : '',
    prossima ? `Ancora ${fmtNumero.format(Math.ceil(mancano))} km per ${prossima.nome}.` : '',
  ].filter(Boolean).join(' ');
  return `
    <div class="stat-tessere">
      <div class="stat-tessera">
        <span class="stat-tessera-etichetta">Gare</span>
        <span class="stat-tessera-valore">${fmtNumero.format(gare.length)}</span>
        <small>${esc(`in media ${kmTondi(km / gare.length)} km`)}</small>
      </div>
      <div class="stat-tessera">
        <span class="stat-tessera-etichetta">Km totali</span>
        <span class="stat-tessera-valore">${esc(kmTondi(km))}</span>
        <small>km in gara</small>
      </div>
      <div class="stat-tessera">
        <span class="stat-tessera-etichetta">Tempo in gara</span>
        <span class="stat-tessera-valore">${esc(durata(tempo))}</span>
        <small>col pettorale addosso</small>
      </div>
      <a class="stat-tessera stat-tessera-link" href="#/gara/${encodeURIComponent(piuLunga.id)}">
        <span class="stat-tessera-etichetta">La più lunga</span>
        <span class="stat-tessera-valore">${esc(formattaKm(distanzaPerPasso(piuLunga)))} km</span>
        <small>${esc(piuLunga.nome)}</small>
      </a>
    </div>
    ${frase ? `<p class="nota stat-viaggio">${esc(frase)}</p>` : ''}`;
}

function htmlKmPerMese(gare) {
  const mesi = perMese(gare);
  const dati = mesi.map((m, i) => ({
    etichetta: INIZIALI[i],
    valore: m.km,
    scritta: m.km ? formattaKm(Math.round(m.km)) : '',
    fumetto: `${nomeMese(i)}: ${kmTondi(m.km)} km, ${gareParola(m.gare)}`,
  }));
  const titolo = scelte.anno === 'sempre' ? 'Km per mese, tutti gli anni insieme' : `Km per mese nel ${scelte.anno}`;
  const descrizione = `${titolo}. ${mesi.map((m, i) => (m.km ? `${nomeMese(i)} ${kmTondi(m.km)} km` : '')).filter(Boolean).join(', ')}`;
  return `
    <div class="gruppo">
      <p class="grafico-titolo">${esc(titolo)}</p>
      ${colonne(dati, descrizione)}
    </div>`;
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
  let html = '<h2 class="gruppo-titolo">Piazzamenti</h2>';
  if (conPosto.length > 1) {
    const ordinati = [...conPosto].sort((a, b) => piuVicinePrima(a.gara, b.gara));
    let meglio = -1;
    const punti = ordinati.map(({ gara: g, p }) => {
      const record = p.davanti > meglio;
      if (record) meglio = p.davanti;
      return {
        data: g.data,
        valore: p.davanti,
        record,
        fumetto: `${g.nome} · ${fmtNumero.format(p.posizione)}° su ${fmtNumero.format(p.totale)}`,
      };
    });
    html += `
      <div class="gruppo">
        <p class="grafico-titolo">Che parte degli arrivati avevi dietro</p>
        ${lineaNelTempo(punti, {
          descrizione: `Percentuale di arrivati dietro di te, gara per gara: ${ordinati.map(({ p }) => `${fmtPercento.format(p.davanti)}%`).join(', ')}`,
          scriviAsse: (v) => `${fmtPercento.format(Math.min(100, Math.max(0, v)))}%`,
          scriviData: dataBreve,
          piuAltoMeglio: true,
        })}
      </div>`;
  }
  const righe = [];
  if (conPosto.length) {
    const migliore = conPosto.reduce((a, b) => (b.p.davanti > a.p.davanti ? b : a));
    righe.push(rigaGara(migliore.gara,
      `<span>Miglior piazzamento</span>${sotto(migliore.gara.nome)}`,
      `<strong>${fmtNumero.format(migliore.p.posizione)}° su ${fmtNumero.format(migliore.p.totale)}</strong>${sotto(`davanti al ${fmtPercento.format(migliore.p.davanti)}%`)}`));
    if (conPosto.length > 1) {
      const media = conPosto.reduce((s, x) => s + x.p.davanti, 0) / conPosto.length;
      righe.push(rigaInfo('Arrivati dietro di te', `${fmtPercento.format(media)}%`, `in media, su ${conPosto.length} gare`));
    }
  }
  if (inCategoria.length) {
    const migliore = inCategoria.reduce((a, b) => (b.c.posizione < a.c.posizione ? b : a));
    const podi = inCategoria.filter((x) => x.c.posizione <= 3).length;
    righe.push(rigaGara(migliore.gara,
      `<span>Meglio in categoria</span>${sotto(migliore.gara.nome)}`,
      `<strong>${fmtNumero.format(migliore.c.posizione)}°${migliore.c.totale ? ` su ${fmtNumero.format(migliore.c.totale)}` : ''}</strong>${migliore.c.categoria ? sotto(migliore.c.categoria) : ''}`));
    if (podi) righe.push(rigaInfo('Podi di categoria', fmtNumero.format(podi), 'nei primi tre della tua categoria'));
  }
  return `${html}<div class="gruppo">${righe.join('')}</div>`;
}

// ---------- Quando corri ----------

function htmlQuando(gare, anni) {
  const righe = anni.map((anno) => {
    const mesi = perMese(gare.filter((g) => annoDi(g) === anno));
    return {
      anno,
      mesi: mesi.map((m, i) => ({
        gare: m.gare,
        fumetto: `${nomeMese(i)} ${anno}: ${gareParola(m.gare)}, ${kmTondi(m.km)} km`,
      })),
    };
  });
  const perAnno = anni.map((anno) => {
    const lista = gare.filter((g) => annoDi(g) === anno);
    const km = lista.reduce((s, g) => s + distanzaPerPasso(g), 0);
    return { etichetta: anno, valore: lista.length, scritta: `${lista.length} · ${formattaKm(Math.round(km))} km` };
  });
  return `
    <h2 class="gruppo-titolo">Quando corri</h2>
    <div class="gruppo">
      ${grigliaMesi(righe, INIZIALI, `Gare per mese e anno. ${righe.map((r) => `${r.anno}: ${gareParola(r.mesi.reduce((s, m) => s + m.gare, 0))}`).join(', ')}`)}
    </div>
    ${anni.length > 1 ? `<p class="grafico-titolo-fuori">Gare e km per anno</p>${barreOrizzontali(perAnno)}` : ''}`;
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
  const citta = conteggio((g) => (g.citta || '').trim()).slice(0, 5);
  const competitive = gare.filter((g) => g.competitiva !== false).length;
  return `
    <h2 class="gruppo-titolo">Che gare corri</h2>
    <p class="grafico-titolo-fuori">Per distanza</p>
    ${barreOrizzontali(distanze, { etichettaLarga: true })}
    ${tipi.length > 1 ? `<p class="grafico-titolo-fuori">Per tipo</p>${barreOrizzontali(tipi, { etichettaLarga: true })}` : ''}
    ${citta.length > 1 ? `<p class="grafico-titolo-fuori">Dove corri di più</p>${barreOrizzontali(citta, { etichettaLarga: true })}` : ''}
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

  // Mese con più km e mese con più gare (con l'anno)
  const perMeseAnno = new Map();
  for (const g of gare) {
    const am = g.data.slice(0, 7);
    const voce = perMeseAnno.get(am) ?? { km: 0, gare: 0 };
    voce.km += distanzaPerPasso(g);
    voce.gare += 1;
    perMeseAnno.set(am, voce);
  }
  const mesi = [...perMeseAnno];
  const meseKm = mesi.reduce((a, b) => (b[1].km > a[1].km ? b : a));
  righe.push(rigaInfo('Il mese con più km', `${kmTondi(meseKm[1].km)} km`, meseAnno(meseKm[0])));
  const meseGare = mesi.reduce((a, b) => (b[1].gare > a[1].gare ? b : a));
  if (meseGare[1].gare > 1) righe.push(rigaInfo('Più gare in un mese', fmtNumero.format(meseGare[1].gare), meseAnno(meseGare[0])));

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

        ${htmlQuando(gare, anni)}

        ${htmlCosa(gare, perGruppo)}

        ${htmlCuriosita(gare)}
      </div>`;

    attivaFumetti(contenitore.querySelector('.stat-pagina'));

    const zonaRiepilogo = contenitore.querySelector('#stat-riepilogo');
    const mostraRiepilogo = () => {
      const nellAnno = scelte.anno === 'sempre' ? gare : gare.filter((g) => annoDi(g) === scelte.anno);
      zonaRiepilogo.innerHTML = htmlTessere(nellAnno) + htmlKmPerMese(nellAnno);
    };
    const zonaEvoluzione = contenitore.querySelector('#stat-evoluzione');
    const mostraEvoluzione = () => {
      zonaEvoluzione.innerHTML = htmlEvoluzione(perGruppo.get(scelte.gruppo));
    };
    mostraRiepilogo();
    mostraEvoluzione();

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
