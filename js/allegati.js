// Foto degli allegati (SPECIFICHE §3.2 e §6): prima di salvarle le rimpiccioliamo
// con un canvas, così non riempiono la memoria del telefono.
// La foto della medaglia in più viene scontornata (sfondo tolto) e ritagliata al centro.
import { leggiAllegato } from './db.js';

const LATO_FOTO = 1600;       // lato lungo della foto salvata
const LATO_SCONTORNATA = 1200; // lato lungo se è senza sfondo: il PNG pesa più del JPEG
const LATO_MINIATURA = 480;   // lato lungo della miniatura (bacheca): nitida anche sugli schermi Retina
const QUALITA = 0.8;          // JPEG

// Scontorno: distanza di colore (RGB) dallo sfondo
const SFONDO_PIENO = 32;      // sotto: è sfondo, diventa trasparente
const SFONDO_BORDO = 72;      // fra le due: bordo sfumato, trasparente in parte
const BORDO_UNIFORME = 0.6;   // quanta parte del bordo deve avere lo stesso colore per tentare

/** Carica il file in un'immagine. L'<img> rispetta già la rotazione scritta dalla fotocamera. */
function caricaImmagine(file) {
  return new Promise((risolvi, rifiuta) => {
    const indirizzo = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(indirizzo);
      risolvi(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(indirizzo);
      rifiuta(new Error('Foto non leggibile'));
    };
    img.src = indirizzo;
  });
}

/** Disegna l'immagine con il lato lungo al massimo `lato` px e la restituisce come JPEG. */
function rimpicciolisci(img, lato) {
  const scala = Math.min(1, lato / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scala));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scala));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';   // eventuali parti trasparenti (PNG) diventano bianche, non nere
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((risolvi, rifiuta) => {
    canvas.toBlob((blob) => (blob ? risolvi(blob) : rifiuta(new Error('Foto non convertibile'))), 'image/jpeg', QUALITA);
  });
}

/** Da un file scelto dall'utente: { blob, miniatura, nome, mime }, pronti per il database. */
export async function preparaFoto(file) {
  const img = await caricaImmagine(file);
  const [blob, miniatura] = await Promise.all([rimpicciolisci(img, LATO_FOTO), rimpicciolisci(img, LATO_MINIATURA)]);
  const nome = (file.name || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
  return { blob, miniatura, nome, mime: 'image/jpeg' };
}

// ---------- Foto della medaglia: senza sfondo e centrata ----------

function canvasDa(sorgente, larghezza, altezza, lato) {
  const scala = Math.min(1, lato / Math.max(larghezza, altezza));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(larghezza * scala));
  canvas.height = Math.max(1, Math.round(altezza * scala));
  canvas.getContext('2d').drawImage(sorgente, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function comeBlob(canvas, mime) {
  return new Promise((risolvi, rifiuta) => {
    canvas.toBlob((blob) => (blob ? risolvi(blob) : rifiuta(new Error('Foto non convertibile'))), mime, QUALITA);
  });
}

/** true se una parte visibile dell'immagine è già trasparente (es. PNG senza sfondo). */
function haTrasparenza(dati) {
  let trasparenti = 0;
  for (let i = 3; i < dati.length; i += 4) if (dati[i] < 250) trasparenti++;
  return trasparenti > dati.length / 4 / 100;   // più dell'1% dei punti
}

/**
 * Toglie lo sfondo se è di un colore uniforme (bianco, grigio, nero…): parte dai bordi
 * della foto e rende trasparente tutto il colore di sfondo collegato al bordo, così le
 * parti chiare *dentro* la medaglia restano. Restituisce false se il bordo non è uniforme
 * (es. medaglia fotografata sul tavolo): in quel caso la foto resta com'è.
 */
function togliSfondo(dati, l, a) {
  // Colore di sfondo: il più frequente lungo il bordo (raggruppato a passi di 16)
  const bordo = [];
  for (let x = 0; x < l; x++) bordo.push(x, (a - 1) * l + x);
  for (let y = 1; y < a - 1; y++) bordo.push(y * l, y * l + l - 1);
  const gruppi = new Map();
  for (const p of bordo) {
    const i = p * 4;
    const chiave = ((dati[i] >> 4) << 8) | ((dati[i + 1] >> 4) << 4) | (dati[i + 2] >> 4);
    const g = gruppi.get(chiave) ?? { n: 0, r: 0, v: 0, b: 0 };
    g.n++; g.r += dati[i]; g.v += dati[i + 1]; g.b += dati[i + 2];
    gruppi.set(chiave, g);
  }
  const sfondo = [...gruppi.values()].reduce((max, g) => (g.n > max.n ? g : max));
  if (sfondo.n < bordo.length * BORDO_UNIFORME) return false;
  const [r0, v0, b0] = [sfondo.r / sfondo.n, sfondo.v / sfondo.n, sfondo.b / sfondo.n];
  const distanza = (p) => Math.hypot(dati[p * 4] - r0, dati[p * 4 + 1] - v0, dati[p * 4 + 2] - b0);

  // Riempimento dal bordo: si allarga solo attraverso i punti di sfondo pieno
  const visto = new Uint8Array(l * a);
  const coda = new Int32Array(l * a);
  let testa = 0;
  let fine = 0;
  for (const p of bordo) if (!visto[p]) { visto[p] = 1; coda[fine++] = p; }
  while (testa < fine) {
    const p = coda[testa++];
    const d = distanza(p);
    if (d >= SFONDO_BORDO) continue;                 // è già medaglia
    const i = p * 4;
    if (d <= SFONDO_PIENO) {
      dati[i + 3] = 0;
    } else {
      // Bordo sfumato: trasparente in parte, e senza l'alone del colore di sfondo
      const alfa = (d - SFONDO_PIENO) / (SFONDO_BORDO - SFONDO_PIENO);
      dati[i] = Math.max(0, Math.min(255, (dati[i] - r0 * (1 - alfa)) / alfa));
      dati[i + 1] = Math.max(0, Math.min(255, (dati[i + 1] - v0 * (1 - alfa)) / alfa));
      dati[i + 2] = Math.max(0, Math.min(255, (dati[i + 2] - b0 * (1 - alfa)) / alfa));
      dati[i + 3] = Math.round(dati[i + 3] * alfa);
      continue;                                       // dal bordo sfumato non si prosegue
    }
    const x = p % l;
    const vicini = [x > 0 ? p - 1 : -1, x < l - 1 ? p + 1 : -1, p - l, p + l];
    for (const q of vicini) {
      if (q >= 0 && q < l * a && !visto[q]) { visto[q] = 1; coda[fine++] = q; }
    }
  }
  return true;
}

/** Il rettangolo che contiene la parte visibile, con un piccolo margine; null se è tutto trasparente. */
function contenuto(dati, l, a) {
  let [x0, y0, x1, y1] = [l, a, -1, -1];
  for (let y = 0; y < a; y++) {
    for (let x = 0; x < l; x++) {
      if (dati[(y * l + x) * 4 + 3] > 16) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const margine = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03);
  x0 = Math.max(0, x0 - margine);
  y0 = Math.max(0, y0 - margine);
  x1 = Math.min(l - 1, x1 + margine);
  y1 = Math.min(a - 1, y1 + margine);
  return { x: x0, y: y0, l: x1 - x0 + 1, a: y1 - y0 + 1 };
}

/**
 * Come preparaFoto, ma per la medaglia: se la foto ha già lo sfondo trasparente lo tiene,
 * se ha uno sfondo uniforme lo toglie; poi ritaglia via il vuoto intorno, così la medaglia
 * sta al centro. Senza sfondo si salva in PNG (il JPEG non ha la trasparenza).
 */
export async function preparaFotoMedaglia(file) {
  const img = await caricaImmagine(file);
  const lavoro = canvasDa(img, img.naturalWidth, img.naturalHeight, LATO_FOTO);
  const ctx = lavoro.getContext('2d', { willReadFrequently: true });
  const immagine = ctx.getImageData(0, 0, lavoro.width, lavoro.height);
  const senzaSfondo = haTrasparenza(immagine.data) || togliSfondo(immagine.data, lavoro.width, lavoro.height);

  if (!senzaSfondo) return preparaFoto(file);   // sfondo non uniforme: la foto resta com'è

  ctx.putImageData(immagine, 0, 0);
  const area = contenuto(immagine.data, lavoro.width, lavoro.height);
  if (!area) return preparaFoto(file);           // non è rimasto niente: meglio la foto intera
  const ritaglio = document.createElement('canvas');
  ritaglio.width = area.l;
  ritaglio.height = area.a;
  ritaglio.getContext('2d').drawImage(lavoro, area.x, area.y, area.l, area.a, 0, 0, area.l, area.a);

  const [blob, miniatura] = await Promise.all([
    comeBlob(canvasDa(ritaglio, area.l, area.a, LATO_SCONTORNATA), 'image/png'),
    comeBlob(canvasDa(ritaglio, area.l, area.a, LATO_MINIATURA), 'image/png'),
  ]);
  const nome = (file.name || 'medaglia').replace(/\.[^.]+$/, '') + '.png';
  return { blob, miniatura, nome, mime: 'image/png' };
}

// ---------- Mostrare le foto ----------

// Gli indirizzi temporanei (blob:) delle foto mostrate: si liberano quando la pagina cambia.
let indirizziAttivi = [];

/** Libera la memoria delle foto mostrate finora (da chiamare prima di ridisegnare una schermata). */
export function liberaFoto() {
  for (const indirizzo of indirizziAttivi) URL.revokeObjectURL(indirizzo);
  indirizziAttivi = [];
}

/**
 * Mette nelle <img data-allegato="ID"> dentro `contenitore` la foto giusta.
 * `grande`: true per la foto intera, false per la miniatura.
 */
export async function caricaFoto(contenitore, { grande = false } = {}) {
  const immagini = [...contenitore.querySelectorAll('img[data-allegato]')];
  await Promise.all(immagini.map(async (img) => {
    try {
      const allegato = await leggiAllegato(img.dataset.allegato);
      const file = allegato && (grande ? allegato.blob : allegato.miniatura ?? allegato.blob);
      if (!file) {
        img.hidden = true;   // allegato sparito: meglio niente che un'immagine rotta
        return;
      }
      const indirizzo = URL.createObjectURL(file);
      indirizziAttivi.push(indirizzo);
      img.src = indirizzo;
    } catch (errore) {
      img.hidden = true;
      console.warn('[Allegati] Foto non caricata', errore);
    }
  }));
}
