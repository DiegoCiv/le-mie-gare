// Foto degli allegati (SPECIFICHE §3.2 e §6): prima di salvarle le rimpiccioliamo
// con un canvas, così non riempiono la memoria del telefono.
// Per ora si usa per la foto della medaglia.
import { leggiAllegato } from './db.js';

const LATO_FOTO = 1600;       // lato lungo della foto salvata
const LATO_MINIATURA = 480;   // lato lungo della miniatura (bacheca): nitida anche sugli schermi Retina
const QUALITA = 0.8;          // JPEG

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
