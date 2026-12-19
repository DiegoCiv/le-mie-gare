// Piccoli grafici SVG disegnati a mano per la scheda Statistiche (nessuna libreria).
// Ogni funzione restituisce l'HTML di un riquadro ".grafico"; i colori vengono dal CSS
// (classi g-*), così seguono da soli il tema chiaro/scuro.
// Toccando una barra o un punto compare un fumetto con i numeri (attivaFumetti).
import { esc } from './html.js';

const LARGHEZZA = 340;

/** Numero con al massimo una cifra decimale, per le coordinate. */
const n = (x) => Math.round(x * 10) / 10;

/** Contenitore comune: svg scalabile + descrizione per VoiceOver. */
function riquadro(altezza, descrizione, corpo, sotto = '') {
  return `
    <div class="grafico">
      <svg viewBox="0 0 ${LARGHEZZA} ${altezza}" role="img" aria-label="${esc(descrizione)}">${corpo}</svg>
      ${sotto}
    </div>`;
}

/** Una "marca" toccabile: area di tocco più grande del segno, con il testo del fumetto. */
function marca(fumetto, contenuto) {
  return `<g class="g-marca" tabindex="0" role="button" aria-label="${esc(fumetto)}" data-fumetto="${esc(fumetto)}">${contenuto}</g>`;
}

/** Barra verticale con gli angoli in alto arrotondati (4 px), appoggiata alla base. */
function barra(x, y, larghezza, base) {
  const altezza = base - y;
  if (altezza <= 0) return '';
  const r = Math.min(4, altezza / 2, larghezza / 2);
  return `<path class="g-barra" d="M${n(x)} ${n(base)}V${n(y + r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}H${n(x + larghezza - r)}Q${n(x + larghezza)} ${n(y)} ${n(x + larghezza)} ${n(y + r)}V${n(base)}Z"/>`;
}

/**
 * Colonne (es. km per mese).
 * dati: [{ etichetta: "G", valore: 21.1, scritta: "21", fumetto: "gennaio: 21 km, 2 gare" }]
 */
export function colonne(dati, descrizione) {
  const altezza = 150;
  const alto = 18;
  const base = altezza - 22;
  const massimo = Math.max(...dati.map((d) => d.valore), 0) || 1;
  const passo = LARGHEZZA / dati.length;
  const larga = Math.min(22, passo * 0.64);
  let corpo = `<line class="g-asse" x1="0" x2="${LARGHEZZA}" y1="${base + 0.5}" y2="${base + 0.5}"/>`;
  dati.forEach((d, i) => {
    const centro = passo * i + passo / 2;
    const x = centro - larga / 2;
    const y = base - (d.valore / massimo) * (base - alto);
    corpo += `<text class="g-testo" x="${n(centro)}" y="${altezza - 6}" text-anchor="middle">${esc(d.etichetta)}</text>`;
    if (d.valore > 0) {
      corpo += marca(d.fumetto, `
        <rect class="g-tocco" x="${n(passo * i)}" y="0" width="${n(passo)}" height="${base}"/>
        ${barra(x, y, larga, base)}
        <text class="g-valore" x="${n(centro)}" y="${n(y - 5)}" text-anchor="middle">${esc(d.scritta)}</text>`);
    }
  });
  return riquadro(altezza, descrizione, corpo);
}

/** "AAAA-MM-GG" → giorni dal 1970, senza passare dal fuso orario. */
function giorno(iso) {
  const [a, m, g] = iso.split('-').map(Number);
  return Date.UTC(a, m - 1, g) / 86400000;
}

/**
 * Tempi su una distanza nel tempo: più in alto = più veloce.
 * punti: [{ data, valore (secondi), record: bool, fumetto }], in ordine di data.
 * scriviAsse: funzione che trasforma un valore in testo per l'asse (es. formattaTempo).
 */
export function lineaNelTempo(punti, { descrizione, scriviAsse, scriviData, piuAltoMeglio = false }) {
  const altezza = 180;
  const sinistra = 46;
  const destra = 12;
  const alto = 14;
  const base = altezza - 26;
  const valori = punti.map((p) => p.valore);
  let minimo = Math.min(...valori);
  let massimo = Math.max(...valori);
  if (minimo === massimo) { minimo -= 30; massimo += 30; }
  const margine = (massimo - minimo) * 0.08;
  minimo -= margine;
  massimo += margine;
  const giorni = punti.map((p) => giorno(p.data));
  const primo = Math.min(...giorni);
  const ultimo = Math.max(...giorni);
  const xDi = (g) => (ultimo === primo
    ? (sinistra + LARGHEZZA - destra) / 2
    : sinistra + ((g - primo) / (ultimo - primo)) * (LARGHEZZA - destra - sinistra));
  // Tempi: il più basso (più veloce) in alto. Percentuali: il più alto in alto.
  const yDi = (v) => (piuAltoMeglio
    ? alto + ((massimo - v) / (massimo - minimo)) * (base - alto)
    : alto + ((v - minimo) / (massimo - minimo)) * (base - alto));

  let corpo = '';
  // Tre righe di riferimento con il valore a sinistra
  for (const quota of [0.15, 0.5, 0.85]) {
    const v = minimo + (massimo - minimo) * quota;
    const y = yDi(v);
    corpo += `<line class="g-griglia" x1="${sinistra}" x2="${LARGHEZZA - destra}" y1="${n(y)}" y2="${n(y)}"/>`;
    corpo += `<text class="g-testo" x="${sinistra - 6}" y="${n(y + 4)}" text-anchor="end">${esc(scriviAsse(v))}</text>`;
  }
  // Date agli estremi
  corpo += `<text class="g-testo" x="${sinistra}" y="${altezza - 6}">${esc(scriviData(punti[0].data))}</text>`;
  if (punti.length > 1 && ultimo !== primo) {
    corpo += `<text class="g-testo" x="${LARGHEZZA - destra}" y="${altezza - 6}" text-anchor="end">${esc(scriviData(punti[punti.length - 1].data))}</text>`;
  }
  if (punti.length > 1) {
    const tratto = punti.map((p, i) => `${i ? 'L' : 'M'}${n(xDi(giorni[i]))} ${n(yDi(p.valore))}`).join('');
    corpo += `<path class="g-linea" d="${tratto}"/>`;
  }
  punti.forEach((p, i) => {
    const x = xDi(giorni[i]);
    const y = yDi(p.valore);
    corpo += marca(p.fumetto, `
      <circle class="g-tocco" cx="${n(x)}" cy="${n(y)}" r="16"/>
      <circle class="${p.record ? 'g-punto' : 'g-punto-vuoto'}" cx="${n(x)}" cy="${n(y)}" r="${p.record ? 5.5 : 4.5}"/>`);
  });
  return riquadro(altezza, descrizione, corpo, punti.some((p) => p.record) ? `
    <p class="grafico-legenda">
      <span><i class="legenda-punto"></i>record del momento</span>
      <span><i class="legenda-punto legenda-punto-vuoto"></i>le altre</span>
      <span class="legenda-verso">${piuAltoMeglio ? '↑ meglio' : '↑ più veloce'}</span>
    </p>` : '');
}

/**
 * Punti su righe (es. passo di ogni gara, una riga per distanza).
 * righe: [{ etichetta, punti: [{ valore, migliore: bool, fumetto }] }]
 * Valori più bassi a sinistra (passo più veloce).
 */
export function puntiSuRighe(righe, { descrizione, scriviAsse, passoAsse = 30 }) {
  const sinistra = 72;
  const destra = 14;
  const alto = 6;
  const altezzaRiga = 34;
  const altezza = alto + righe.length * altezzaRiga + 24;
  const base = alto + righe.length * altezzaRiga;
  const valori = righe.flatMap((r) => r.punti.map((p) => p.valore));
  let minimo = Math.min(...valori);
  let massimo = Math.max(...valori);
  // Bordi arrotondati alla tacca dell'asse, così le tacche cadono su numeri tondi
  minimo = Math.floor((minimo - 5) / passoAsse) * passoAsse;
  massimo = Math.ceil((massimo + 5) / passoAsse) * passoAsse;
  let tacca = passoAsse;
  while ((massimo - minimo) / tacca > 5) tacca *= 2;
  const xDi = (v) => sinistra + ((v - minimo) / (massimo - minimo)) * (LARGHEZZA - destra - sinistra);

  let corpo = '';
  for (let v = minimo; v <= massimo; v += tacca) {
    const x = xDi(v);
    corpo += `<line class="g-griglia" x1="${n(x)}" x2="${n(x)}" y1="${alto}" y2="${base}"/>`;
    corpo += `<text class="g-testo" x="${n(x)}" y="${altezza - 6}" text-anchor="middle">${esc(scriviAsse(v))}</text>`;
  }
  righe.forEach((riga, i) => {
    const y = alto + i * altezzaRiga + altezzaRiga / 2;
    corpo += `<text class="g-testo g-testo-riga" x="0" y="${n(y + 4)}">${esc(riga.etichetta)}</text>`;
    corpo += `<line class="g-asse" x1="${sinistra}" x2="${LARGHEZZA - destra}" y1="${n(y)}" y2="${n(y)}"/>`;
    // Prima le altre, poi la migliore sopra
    const ordinati = [...riga.punti].sort((a, b) => Number(a.migliore) - Number(b.migliore));
    for (const p of ordinati) {
      const x = xDi(p.valore);
      corpo += marca(p.fumetto, `
        <circle class="g-tocco" cx="${n(x)}" cy="${n(y)}" r="14"/>
        <circle class="${p.migliore ? 'g-punto' : 'g-punto-vuoto'}" cx="${n(x)}" cy="${n(y)}" r="${p.migliore ? 5.5 : 4.5}"/>`);
    }
  });
  return riquadro(altezza, descrizione, corpo, `
    <p class="grafico-legenda">
      <span><i class="legenda-punto"></i>la migliore</span>
      <span><i class="legenda-punto legenda-punto-vuoto"></i>le altre</span>
      <span class="legenda-verso">← più veloce</span>
    </p>`);
}

/**
 * Griglia anni × mesi: più è piena la casella, più gare quel mese.
 * righe: [{ anno, mesi: [{ gare, fumetto }] × 12 }]
 */
export function grigliaMesi(righe, iniziali, descrizione) {
  const sinistra = 40;
  const alto = 18;
  const lato = (LARGHEZZA - sinistra) / 12;
  const cella = lato - 4;
  const altezza = alto + righe.length * lato;
  const massimo = Math.max(1, ...righe.flatMap((r) => r.mesi.map((m) => m.gare)));
  let corpo = '';
  iniziali.forEach((lettera, i) => {
    corpo += `<text class="g-testo" x="${n(sinistra + i * lato + cella / 2)}" y="11" text-anchor="middle">${esc(lettera)}</text>`;
  });
  righe.forEach((riga, r) => {
    const y = alto + r * lato;
    corpo += `<text class="g-testo" x="0" y="${n(y + cella / 2 + 4)}">${esc(riga.anno)}</text>`;
    riga.mesi.forEach((mese, i) => {
      const x = sinistra + i * lato;
      if (!mese.gare) {
        corpo += `<rect class="g-cella-vuota" x="${n(x)}" y="${n(y)}" width="${n(cella)}" height="${n(cella)}" rx="4"/>`;
        return;
      }
      // Quattro gradini di intensità, mai troppo tenue
      const livello = Math.ceil((mese.gare / massimo) * 4);
      const opacita = [0, 0.35, 0.58, 0.8, 1][livello];
      corpo += marca(mese.fumetto, `
        <rect class="g-cella" x="${n(x)}" y="${n(y)}" width="${n(cella)}" height="${n(cella)}" rx="4" fill-opacity="${opacita}"/>`);
    });
  });
  return riquadro(altezza, descrizione, corpo, `
    <p class="grafico-legenda grafico-legenda-scala">
      <span>meno</span>
      ${[0, 0.35, 0.58, 0.8, 1].map((o) => `<i class="legenda-cella${o ? '' : ' legenda-cella-vuota'}" style="opacity:${o || 1}"></i>`).join('')}
      <span>più gare</span>
    </p>`);
}

/**
 * Barre orizzontali in HTML (anni, distanze, tipi, città).
 * voci: [{ etichetta, valore, scritta }] già in ordine.
 */
export function barreOrizzontali(voci, { etichettaLarga = false } = {}) {
  const massimo = Math.max(...voci.map((v) => v.valore), 1);
  return `
    <div class="gruppo stat-barre${etichettaLarga ? ' stat-barre-larghe' : ''}">
      ${voci.map((v) => `
        <div class="stat-barra" role="img" aria-label="${esc(`${v.etichetta}: ${v.scritta}`)}">
          <span class="stat-barra-anno">${esc(v.etichetta)}</span>
          <span class="stat-barra-fondo"><span class="stat-barra-pieno" style="width:${Math.max(4, Math.round((v.valore / massimo) * 100))}%"></span></span>
          <span class="stat-barra-numero">${esc(v.scritta)}</span>
        </div>`).join('')}
    </div>`;
}

/**
 * Fumetti: toccando (o passando col mouse, o col tasto Tab) una marca dei grafici
 * compare il suo testo sopra. Un secondo tocco, o un tocco altrove, lo chiude.
 */
export function attivaFumetti(radice) {
  let attiva = null;
  const chiudi = () => {
    if (!attiva) return;
    attiva.classList.remove('attivo');
    const grafico = attiva.closest('.grafico');
    grafico.classList.remove('con-scelta');
    grafico.querySelector('.grafico-fumetto')?.remove();
    attiva = null;
  };
  const apri = (marcaScelta) => {
    if (marcaScelta === attiva) return;
    chiudi();
    attiva = marcaScelta;
    const grafico = marcaScelta.closest('.grafico');
    grafico.classList.add('con-scelta');
    marcaScelta.classList.add('attivo');
    const fumetto = document.createElement('div');
    fumetto.className = 'grafico-fumetto';
    fumetto.setAttribute('aria-hidden', 'true');
    fumetto.textContent = marcaScelta.dataset.fumetto;
    // Misurato appoggiato a sinistra, così la larghezza è quella del testo
    fumetto.style.left = '0px';
    fumetto.style.top = '0px';
    grafico.append(fumetto);
    // Sopra il segno visibile (non l'area di tocco), senza uscire dal riquadro
    const segno = marcaScelta.querySelector(':not(.g-tocco)') ?? marcaScelta;
    const box = grafico.getBoundingClientRect();
    const dove = segno.getBoundingClientRect();
    const mezzo = fumetto.offsetWidth / 2;
    const x = Math.min(Math.max(dove.left + dove.width / 2 - box.left, mezzo + 4), box.width - mezzo - 4);
    let y = dove.top - box.top - 8;
    fumetto.style.left = `${x}px`;
    if (y - fumetto.offsetHeight < 0) {
      // Non c'è spazio sopra: mettilo sotto
      y = dove.bottom - box.top + 8 + fumetto.offsetHeight;
    }
    fumetto.style.top = `${y}px`;
  };

  radice.addEventListener('click', (evento) => {
    const scelta = evento.target.closest('.g-marca');
    if (!scelta) { chiudi(); return; }
    if (scelta === attiva) chiudi();
    else apri(scelta);
  });
  radice.addEventListener('pointerover', (evento) => {
    if (evento.pointerType !== 'mouse') return;
    const scelta = evento.target.closest('.g-marca');
    if (scelta) apri(scelta);
  });
  radice.addEventListener('pointerout', (evento) => {
    if (evento.pointerType !== 'mouse') return;
    const scelta = evento.target.closest('.g-marca');
    if (scelta && !scelta.contains(evento.relatedTarget)) chiudi();
  });
  radice.addEventListener('focusin', (evento) => {
    // Solo con la tastiera: col dito ci pensa il "click" (altrimenti aprirebbe e richiuderebbe)
    const scelta = evento.target.closest('.g-marca');
    if (scelta && scelta.matches(':focus-visible')) apri(scelta);
  });
  radice.addEventListener('focusout', (evento) => {
    if (evento.target.closest('.g-marca') === attiva) chiudi();
  });
  radice.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') chiudi();
  });
}
