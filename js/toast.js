// Messaggi brevi ("toast") in basso, che spariscono da soli.
// Sta in un file a parte così ogni vista può usarlo senza importare app.js.

let timer = null;

export function mostraToast(testo, durataMs = 2500) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = testo;
  toast.classList.add('visibile');
  clearTimeout(timer);
  timer = setTimeout(() => toast.classList.remove('visibile'), durataMs);
}
