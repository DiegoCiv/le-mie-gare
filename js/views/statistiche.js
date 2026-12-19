// Scheda "Statistiche" (SPECIFICHE §4.5): riepilogo per anno, record personali,
// gare per anno e evoluzione dei tempi su una distanza.
// Conta solo le gare disputate con tempo e distanza, cioè quelle di cui si conosce il passo:
// le altre restano nel medagliere, ma qui non entrano finché non le completi.
import { icone, statoVuoto } from '../icone.js';
import { esc } from '../html.js';
import { tutteLeGare } from '../db.js';
import { completaGara, distanzaPerPasso, gruppoRecord, DISTANZE_STANDARD, piuVicinePrima } from '../gara.js';
import { formattaData, formattaTempo, formattaPasso, formattaKm, formattaDifferenza } from '../date.js';

// Le scelte (anno, distanza) restano finché l'app è aperta, anche cambiando scheda.
const scelte = { anno: null, gruppo: null };

const fmtNumero = new Intl.NumberFormat('it-IT');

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

/** Riga a due righe di testo per lato, che apre la gara. */
function rigaGara(gara, sinistra, destra) {
  return `
    <a class="riga riga-link" href="#/gara/${encodeURIComponent(gara.id)}">
      <span class="riga-doppia">${sinistra}</span>
      <span class="riga-doppia riga-doppia-destra">${destra}</span>
    </a>`;
}

const sotto = (testo) => `<small>${esc(testo)}</small>`;

// ---------- Per anno ----------

function htmlRiepilogo(gare) {
  const km = gare.reduce((somma, g) => somma + distanzaPerPasso(g), 0);
  const secondi = gare.reduce((somma, g) => somma + g.risultato.tempoSecondi, 0);
  const piuLunga = gare.reduce((a, b) => (distanzaPerPasso(b) > distanzaPerPasso(a) ? b : a));
  return `
    <div class="gruppo">
      <div class="riga"><span>Gare</span><span class="riga-valore">${fmtNumero.format(gare.length)}</span></div>
      <div class="riga"><span>Km di gara</span><span class="riga-valore">${esc(formattaKm(km))} km</span></div>
      <div class="riga"><span>Passo medio</span><span class="riga-valore">${esc(formattaPasso(secondi, km))}</span></div>
      ${rigaGara(piuLunga,
        `<span>Gara più lunga</span>`,
        `<strong>${esc(formattaKm(distanzaPerPasso(piuLunga)))} km</strong>${sotto(piuLunga.nome)}`)}
    </div>`;
}

function htmlSceltaAnno(anni) {
  const opzioni = [...anni.map((a) => [a, a]), ['sempre', 'Sempre']];
  // Con pochi anni i segmenti; con tanti un menu, che non si schiaccia.
  if (opzioni.length <= 4) {
    return `
      <div class="segmenti stat-anni" role="radiogroup" aria-label="Anno">
        ${opzioni.map(([v, testo]) => `
          <label><input type="radio" name="stat-anno" value="${v}" ${v === scelte.anno ? 'checked' : ''}><span>${testo}</span></label>`).join('')}
      </div>`;
  }
  return `
    <div class="gruppo"><div class="campo">
      <label class="campo-etichetta" for="stat-anno">Anno</label>
      <select class="campo-input" id="stat-anno" name="stat-anno">
        ${opzioni.map(([v, testo]) => `<option value="${v}" ${v === scelte.anno ? 'selected' : ''}>${testo}</option>`).join('')}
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

// ---------- Gare per anno (barre) ----------

function htmlBarre(gare) {
  const conteggi = new Map();
  for (const g of gare) conteggi.set(annoDi(g), (conteggi.get(annoDi(g)) ?? 0) + 1);
  const anni = [...conteggi].sort(([a], [b]) => b.localeCompare(a));
  const massimo = Math.max(...conteggi.values());
  return `
    <div class="gruppo stat-barre">
      ${anni.map(([anno, n]) => `
        <div class="stat-barra" aria-label="${anno}: ${n} gare">
          <span class="stat-barra-anno">${anno}</span>
          <span class="stat-barra-fondo"><span class="stat-barra-pieno" style="width:${Math.max(4, Math.round((n / massimo) * 100))}%"></span></span>
          <span class="stat-barra-numero">${n}</span>
        </div>`).join('')}
    </div>`;
}

// ---------- Evoluzione su una distanza ----------

function htmlEvoluzione(gare) {
  let record = null;
  const righe = [...gare].sort(piuVicinePrima).map((g) => {
    const tempo = g.risultato.tempoSecondi;
    let confronto;
    if (record === null) {
      confronto = '<small>primo tempo</small>';
      record = tempo;
    } else if (tempo < record) {
      confronto = `<small class="stat-meglio">record −${esc(formattaDifferenza(record - tempo))}</small>`;
      record = tempo;
    } else if (tempo === record) {
      confronto = '<small>uguale al record</small>';
    } else {
      confronto = `<small>+${esc(formattaDifferenza(tempo - record))} dal record</small>`;
    }
    return rigaGara(g,
      `<strong>${esc(g.nome)}</strong>${sotto(`${formattaData(g.data, { conAnno: true })} · ${formattaPasso(tempo, distanzaPerPasso(g))}`)}`,
      `<strong>${esc(formattaTempo(tempo))}</strong>${confronto}`);
  });
  // La più recente in alto, ma il confronto è calcolato in ordine di data
  return `<div class="gruppo">${righe.reverse().join('')}</div>`;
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
          ? 'Nelle gare del medagliere manca ancora il tempo (o la distanza). Inseriscilo con «Modifica» e qui vedrai record, km e passo medio.'
          : 'Record personali per distanza, km totali e gare per anno compariranno dopo le prime gare nel medagliere, con il tempo inserito.'
      );
      return;
    }

    // Anni con almeno una gara, dal più recente
    const anni = [...new Set(gare.map(annoDi))].sort((a, b) => b.localeCompare(a));
    const annoCorrente = String(new Date().getFullYear());
    if (scelte.anno !== 'sempre' && !anni.includes(scelte.anno)) {
      scelte.anno = anni.includes(annoCorrente) ? annoCorrente : 'sempre';
    }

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

    contenitore.innerHTML = `
      ${avvisoEscluse}

      <h2 class="gruppo-titolo">Per anno</h2>
      ${htmlSceltaAnno(anni)}
      <div id="stat-riepilogo"></div>

      <h2 class="gruppo-titolo">Record personali</h2>
      ${htmlRecord(perGruppo)}

      ${anni.length > 1 ? `<h2 class="gruppo-titolo">Gare per anno</h2>${htmlBarre(gare)}` : ''}

      <h2 class="gruppo-titolo">Evoluzione su una distanza</h2>
      <div class="gruppo"><div class="campo">
        <label class="campo-etichetta" for="stat-distanza">Distanza</label>
        <select class="campo-input" id="stat-distanza">
          ${[...perGruppo].map(([chiave, lista]) => `
            <option value="${esc(chiave)}" ${chiave === scelte.gruppo ? 'selected' : ''}>${esc(gruppoRecord(lista[0]).etichetta)} (${lista.length})</option>`).join('')}
        </select>
      </div></div>
      <div id="stat-evoluzione"></div>`;

    const zonaRiepilogo = contenitore.querySelector('#stat-riepilogo');
    const mostraRiepilogo = () => {
      const nellAnno = scelte.anno === 'sempre' ? gare : gare.filter((g) => annoDi(g) === scelte.anno);
      zonaRiepilogo.innerHTML = htmlRiepilogo(nellAnno);
    };
    const zonaEvoluzione = contenitore.querySelector('#stat-evoluzione');
    const mostraEvoluzione = () => {
      zonaEvoluzione.innerHTML = htmlEvoluzione(perGruppo.get(scelte.gruppo));
    };
    mostraRiepilogo();
    mostraEvoluzione();

    for (const scelta of contenitore.querySelectorAll('[name="stat-anno"]')) {
      scelta.addEventListener('change', () => {
        scelte.anno = scelta.value;
        mostraRiepilogo();
      });
    }
    contenitore.querySelector('#stat-distanza').addEventListener('change', (evento) => {
      scelte.gruppo = evento.target.value;
      mostraEvoluzione();
    });
  },
};
