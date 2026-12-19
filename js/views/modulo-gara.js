// Modulo gara: un unico modulo a sezioni per aggiungere o modificare una gara (SPECIFICHE §5).
// Mostra solo le sezioni utili allo stato scelto:
//  - Mi piace:      dati della gara + scadenza e prezzo
//  - In calendario: + iscrizione (prenotato/iscritto, pagato, società/singolo, pettorale...)
//  - Disputata:     + risultato (tempo con passo calcolato, posizioni, categoria)
// Obbligatori solo nome, data e distanza.
import { icone } from '../icone.js';
import { esc } from '../html.js';
import { leggiGara, salvaGara, tutteLeGare } from '../db.js';
import { mostraToast } from '../toast.js';
import { chiediConferma } from '../conferma.js';
import { controllaRecord } from '../stats.js';
import {
  STATI, DISTANZE_STANDARD, TIPI, STATI_ISCRIZIONE, MODALITA_ISCRIZIONE,
  garaVuota, completaGara, propostaDistanzaStandard,
} from '../gara.js';
import {
  oggiISO, isoValida, leggiNumero, leggiIntero, formattaPasso, formattaDifferenza,
} from '../date.js';

// Numero salvato → testo nel campo, senza arrotondare (21.097 → "21,097")
const perCampo = (n) => (n == null ? '' : String(n).replace('.', ','));

// ---------- Pezzi di HTML del modulo ----------

function campo({ id, etichetta, valore = '', tipo = 'text', attributi = '', aiuto = '', classe = '' }) {
  return `
    <div class="campo ${classe}">
      <label class="campo-etichetta" for="${id}">${etichetta}</label>
      <input class="campo-input" id="${id}" name="${id}" type="${tipo}" value="${esc(valore)}" ${attributi}>
      ${aiuto ? `<p class="campo-aiuto">${aiuto}</p>` : ''}
      <p class="campo-errore" id="${id}-errore" hidden></p>
    </div>`;
}

function selezione({ id, etichetta, valore, opzioni, classe = '' }) {
  return `
    <div class="campo ${classe}">
      <label class="campo-etichetta" for="${id}">${etichetta}</label>
      <select class="campo-input" id="${id}" name="${id}">
        ${opzioni.map(([v, testo]) => `<option value="${esc(v)}" ${v === valore ? 'selected' : ''}>${esc(testo)}</option>`).join('')}
      </select>
    </div>`;
}

function segmenti({ nome, etichetta, valore, opzioni, dueRighe = false }) {
  return `
    <div class="campo">
      <span class="campo-etichetta" id="etichetta-${nome}">${etichetta}</span>
      <fieldset class="segmenti ${dueRighe ? 'due-righe' : ''}" aria-labelledby="etichetta-${nome}">
        ${opzioni.map(([v, testo]) => `
          <label>
            <input type="radio" name="${nome}" value="${esc(v)}" ${v === valore ? 'checked' : ''}>
            <span>${esc(testo)}</span>
          </label>`).join('')}
      </fieldset>
    </div>`;
}

function interruttore({ id, etichetta, acceso }) {
  return `
    <label class="campo campo-interruttore" for="${id}">
      <span>${etichetta}</span>
      <input type="checkbox" class="interruttore" id="${id}" name="${id}" ${acceso ? 'checked' : ''}>
    </label>`;
}

const affiancati = (...campi) => `<div class="campi-affiancati">${campi.join('')}</div>`;

function htmlModulo(gara, nuova, statoSalvato) {
  const isc = gara.iscrizione;
  const ris = gara.risultato ?? {};
  const t = ris.tempoSecondi ?? null;
  const ore = t != null ? Math.floor(t / 3600) : '';
  const minuti = t != null ? Math.floor((t % 3600) / 60) : '';
  const secondi = t != null ? Math.round(t % 60) : '';

  // Tre stati. "Non partecipato" compare solo per le gare vecchie che lo sono già
  // (non si sceglie più: una gara che non hai corso si elimina).
  // Una gara già in calendario non torna in "Mi piace": se non ti interessa più, la elimini
  // (e, se viene dal calendario, la ritrovi nelle Proposte col cuore vuoto).
  // Una gara già salvata come "Disputata" è nel passato: lo stato non si cambia più
  // (se è sbagliata, la elimini e la reinserisci). Il gruppo "Stato" resta nel modulo ma nascosto.
  const bloccata = statoSalvato === 'disputata';
  const sceltaStati = Object.entries(STATI)
    .filter(([v]) => !bloccata || v === 'disputata')
    .filter(([v]) => v !== 'non_partecipato' || statoSalvato === 'non_partecipato')
    .filter(([v]) => !(statoSalvato === 'in_programma' && v === 'mi_piace'))
    .map(([v, s]) => [v, s.etichetta]);

  return `
    <form class="modulo" novalidate>
      <h2 class="gruppo-titolo" ${bloccata ? 'hidden' : ''}>Stato</h2>
      <div class="gruppo" ${bloccata ? 'hidden' : ''}>
        ${segmenti({ nome: 'stato', etichetta: 'Questa gara…', valore: gara.stato, opzioni: sceltaStati, dueRighe: sceltaStati.length > 3 })}
      </div>

      <h2 class="gruppo-titolo">Gara</h2>
      <div class="gruppo">
        ${campo({ id: 'nome', etichetta: 'Nome *', valore: gara.nome, attributi: 'required autocomplete="off" autocapitalize="words" enterkeyhint="next"' })}
        ${affiancati(
          campo({ id: 'data', etichetta: 'Data *', valore: gara.data, tipo: 'date', attributi: 'required' }),
          campo({ id: 'ora', etichetta: 'Ora', valore: gara.ora, tipo: 'time' })
        )}
        ${nuova ? '' : `
          <div class="campo-rinvio" data-per="in_programma">
            ${interruttore({ id: 'rinviata', etichetta: 'Gara rinviata', acceso: gara.rinviata })}
            <p class="campo-aiuto">Rinviata e la nuova data non si sa ancora: resta in calendario «in attesa». Quando esce, cambia la data qui sopra e il rinvio si spegne da solo.</p>
          </div>`}
        ${affiancati(
          campo({ id: 'citta', etichetta: 'Città', valore: gara.citta, attributi: 'autocomplete="off" autocapitalize="words"', classe: 'campo-largo' }),
          campo({ id: 'provincia', etichetta: 'Prov.', valore: gara.provincia, attributi: 'maxlength="2" autocomplete="off" autocapitalize="characters"', classe: 'campo-stretto' })
        )}
        ${campo({ id: 'luogoRitrovo', etichetta: 'Luogo di ritrovo', valore: gara.luogoRitrovo, attributi: 'autocomplete="off"' })}
      </div>

      <h2 class="gruppo-titolo">Distanza e tipo</h2>
      <div class="gruppo">
        ${affiancati(
          campo({ id: 'distanzaKm', etichetta: 'Distanza (km) *', valore: perCampo(gara.distanzaKm), attributi: 'inputmode="decimal" autocomplete="off" placeholder="es. 10"' }),
          selezione({ id: 'distanzaStandard', etichetta: 'Distanza standard', valore: gara.distanzaStandard, opzioni: DISTANZE_STANDARD.map((d) => [d.valore, d.etichetta]) })
        )}
        ${campo({ id: 'distanzaMisurata', etichetta: 'Distanza misurata (km)', valore: perCampo(gara.distanzaMisurata), attributi: 'inputmode="decimal" autocomplete="off" placeholder="es. 9,9"', aiuto: 'Solo se diversa da quella ufficiale (GPS o percorso misurato). Serve per un passo più preciso.' })}
        ${selezione({ id: 'tipo', etichetta: 'Tipo', valore: gara.tipo, opzioni: Object.entries(TIPI) })}
        ${interruttore({ id: 'competitiva', etichetta: 'Competitiva', acceso: gara.competitiva })}
      </div>

      <div data-per="in_programma">
        <h2 class="gruppo-titolo">Iscrizione</h2>
        <div class="gruppo">
          ${segmenti({ nome: 'statoIscrizione', etichetta: 'Stato iscrizione', valore: isc.stato, opzioni: Object.entries(STATI_ISCRIZIONE) })}
          ${segmenti({ nome: 'modalita', etichetta: 'Come mi iscrivo', valore: isc.modalita, opzioni: Object.entries(MODALITA_ISCRIZIONE) })}
          ${interruttore({ id: 'pagato', etichetta: 'Pagato', acceso: isc.pagato })}
          ${affiancati(
            campo({ id: 'pettorale', etichetta: 'Pettorale', valore: isc.pettorale, attributi: 'autocomplete="off"' }),
            campo({ id: 'limiteIscritti', etichetta: 'Limite iscritti', valore: perCampo(isc.limiteIscritti), attributi: 'inputmode="numeric" autocomplete="off"' })
          )}
        </div>
      </div>

      <div data-per="mi_piace in_programma">
        <h2 class="gruppo-titolo">Scadenza e prezzo</h2>
        <div class="gruppo">
          ${affiancati(
            campo({ id: 'scadenza', etichetta: 'Scadenza iscrizioni', valore: isc.scadenza, tipo: 'date' }),
            campo({ id: 'prezzo', etichetta: 'Prezzo (€)', valore: perCampo(isc.prezzo), attributi: 'inputmode="decimal" autocomplete="off"' })
          )}
          ${campo({ id: 'notaPrezzo', etichetta: 'Nota sul prezzo', valore: isc.notaPrezzo, attributi: 'autocomplete="off" placeholder="es. sale a 25 € dal 1/2"' })}
        </div>
      </div>

      <div data-per="disputata">
        <h2 class="gruppo-titolo">Risultato</h2>
        <div class="gruppo">
          <div class="campo">
            <span class="campo-etichetta" id="etichetta-tempo">Tempo ufficiale</span>
            <div class="tempo" role="group" aria-labelledby="etichetta-tempo">
              <label><input class="campo-input" id="ore" name="ore" inputmode="numeric" maxlength="2" autocomplete="off" value="${ore}" placeholder="0"><span>h</span></label>
              <label><input class="campo-input" id="minuti" name="minuti" inputmode="numeric" maxlength="2" autocomplete="off" value="${minuti}" placeholder="00"><span>min</span></label>
              <label><input class="campo-input" id="secondi" name="secondi" inputmode="numeric" maxlength="2" autocomplete="off" value="${secondi}" placeholder="00"><span>s</span></label>
            </div>
            <p class="passo-calcolato" id="passo-calcolato" aria-live="polite"></p>
            <p class="campo-errore" id="tempo-errore" hidden></p>
          </div>
          ${affiancati(
            campo({ id: 'posizioneAssoluta', etichetta: 'Posizione', valore: perCampo(ris.posizioneAssoluta), attributi: 'inputmode="numeric" autocomplete="off"' }),
            campo({ id: 'totaleArrivati', etichetta: 'Su arrivati', valore: perCampo(ris.totaleArrivati), attributi: 'inputmode="numeric" autocomplete="off"' })
          )}
          ${campo({ id: 'categoria', etichetta: 'Categoria', valore: ris.categoria, attributi: 'autocomplete="off" autocapitalize="characters" placeholder="es. SM40"' })}
          ${affiancati(
            campo({ id: 'posizioneCategoria', etichetta: 'Pos. categoria', valore: perCampo(ris.posizioneCategoria), attributi: 'inputmode="numeric" autocomplete="off"' }),
            campo({ id: 'totaleCategoria', etichetta: 'Su', valore: perCampo(ris.totaleCategoria), attributi: 'inputmode="numeric" autocomplete="off"' })
          )}
          ${campo({ id: 'noteRisultato', etichetta: 'Com\'è andata', valore: ris.note, attributi: 'autocomplete="off"' })}
        </div>
      </div>

      <h2 class="gruppo-titolo">Link e note</h2>
      <div class="gruppo">
        ${campo({ id: 'link', etichetta: 'Pagina della gara', valore: gara.link, tipo: 'url', attributi: 'autocomplete="off" autocapitalize="none" placeholder="https://…"' })}
        ${campo({ id: 'organizzatore', etichetta: 'Organizzatore', valore: gara.organizzatore, attributi: 'autocomplete="off"' })}
        <div class="campo">
          <label class="campo-etichetta" for="note">Note</label>
          <textarea class="campo-input" id="note" name="note" rows="3">${esc(gara.note)}</textarea>
        </div>
      </div>

      <button type="submit" class="pulsante-principale">${icone.spunta}<span>${nuova ? 'Salva gara' : 'Salva modifiche'}</span></button>
    </form>`;
}

// ---------- Lettura e controllo dei campi ----------

/** Legge il modulo: restituisce { gara, errori } dove errori = [{ campo, testo }]. */
function leggiModulo(form, base) {
  const v = (nome) => (form.elements[nome]?.value ?? '').trim();
  const scelto = (nome) => form.querySelector(`input[name="${nome}"]:checked`)?.value;
  const errori = [];

  const stato = scelto('stato') || 'mi_piace';
  const distanzaKm = leggiNumero(v('distanzaKm'));
  const distanzaMisurata = leggiNumero(v('distanzaMisurata'));
  const prezzo = leggiNumero(v('prezzo'));

  if (!v('nome')) errori.push({ campo: 'nome', testo: 'Scrivi il nome della gara.' });
  if (!isoValida(v('data'))) errori.push({ campo: 'data', testo: 'Scegli la data della gara.' });
  if (!distanzaKm || distanzaKm <= 0 || distanzaKm > 500) {
    errori.push({ campo: 'distanzaKm', testo: 'Scrivi i km, es. 10 oppure 21,097.' });
  }
  if (v('distanzaMisurata') && (!distanzaMisurata || distanzaMisurata <= 0 || distanzaMisurata > 500)) {
    errori.push({ campo: 'distanzaMisurata', testo: 'Non sembra una distanza valida.' });
  }
  if (v('prezzo') && (prezzo === null || prezzo < 0)) errori.push({ campo: 'prezzo', testo: 'Scrivi solo il numero, es. 15 o 12,50.' });
  if (v('scadenza') && !isoValida(v('scadenza'))) errori.push({ campo: 'scadenza', testo: 'Data non valida.' });

  const interi = ['limiteIscritti', 'posizioneAssoluta', 'totaleArrivati', 'posizioneCategoria', 'totaleCategoria'];
  const numeri = {};
  for (const nome of interi) {
    numeri[nome] = leggiIntero(v(nome));
    if (v(nome) && numeri[nome] === null) errori.push({ campo: nome, testo: 'Solo numeri interi.' });
  }

  // Tempo: ore, minuti e secondi separati
  let tempoSecondi = null;
  const [h, m, s] = ['ore', 'minuti', 'secondi'].map((n) => leggiIntero(v(n)));
  const tempoScritto = ['ore', 'minuti', 'secondi'].some((n) => v(n));
  if (stato === 'disputata' && tempoScritto) {
    const scrittiMale = ['ore', 'minuti', 'secondi'].some((n) => v(n) && leggiIntero(v(n)) === null);
    if (scrittiMale || (m ?? 0) > 59 || (s ?? 0) > 59) {
      errori.push({ campo: 'tempo', testo: 'Controlla il tempo: minuti e secondi vanno da 0 a 59.' });
    } else {
      tempoSecondi = (h ?? 0) * 3600 + (m ?? 0) * 60 + (s ?? 0);
      if (tempoSecondi === 0) tempoSecondi = null;
    }
  }

  const pagato = form.elements.pagato.checked;
  const gara = {
    ...base,
    stato,
    nome: v('nome'),
    data: v('data'),
    ora: v('ora'),
    citta: v('citta'),
    provincia: v('provincia').toUpperCase(),
    luogoRitrovo: v('luogoRitrovo'),
    distanzaKm,
    distanzaMisurata: distanzaMisurata && distanzaMisurata !== distanzaKm ? distanzaMisurata : null,
    distanzaStandard: v('distanzaStandard') || propostaDistanzaStandard(distanzaKm),
    tipo: v('tipo') || 'strada',
    competitiva: form.elements.competitiva.checked,
    // il rinvio vale solo per le gare in calendario (SPECIFICHE §4.2)
    rinviata: stato === 'in_programma' && Boolean(form.elements.rinviata?.checked),
    link: v('link'),
    organizzatore: v('organizzatore'),
    note: v('note'),
    iscrizione: {
      ...base.iscrizione,
      stato: scelto('statoIscrizione') || 'non_iscritto',
      modalita: scelto('modalita') || 'societa',
      pagato,
      // la data del pagamento si segna da sola quando accendi "Pagato"
      dataPagamento: pagato ? (base.iscrizione.dataPagamento || oggiISO()) : null,
      pettorale: v('pettorale'),
      limiteIscritti: numeri.limiteIscritti,
      scadenza: v('scadenza'),
      prezzo,
      notaPrezzo: v('notaPrezzo'),
    },
  };

  if (stato === 'disputata') {
    gara.risultato = {
      ...(base.risultato ?? {}),
      tempoSecondi,
      posizioneAssoluta: numeri.posizioneAssoluta,
      totaleArrivati: numeri.totaleArrivati,
      categoria: v('categoria').toUpperCase(),
      posizioneCategoria: numeri.posizioneCategoria,
      totaleCategoria: numeri.totaleCategoria,
      note: v('noteRisultato'),
    };
  }

  return { gara, errori };
}

function mostraErrori(form, errori) {
  for (const p of form.querySelectorAll('.campo-errore')) {
    p.hidden = true;
    p.textContent = '';
  }
  for (const campo of form.querySelectorAll('[aria-invalid]')) campo.removeAttribute('aria-invalid');

  for (const { campo, testo } of errori) {
    const p = form.querySelector(`#${campo}-errore`);
    if (p) {
      p.textContent = testo;
      p.hidden = false;
    }
    const input = campo === 'tempo' ? form.elements.ore : form.elements[campo];
    input?.setAttribute('aria-invalid', 'true');
    input?.setAttribute('aria-describedby', `${campo}-errore`);
  }
}

// ---------- La vista ----------

function creaModulo(nuova) {
  let modificato = false; // ci sono cambiamenti non salvati?

  return {
    titolo: nuova ? 'Nuova gara' : 'Modifica gara',
    indietro: true,
    livello: 2,
    senzaSwipe: true, // niente swipe "indietro" qui: si perderebbe quello che hai scritto

    /** Chiamata dal pulsante "Indietro": chiede conferma se hai scritto qualcosa. */
    async puoUscire() {
      if (!modificato) return true;
      return chiediConferma({
        titolo: 'Uscire senza salvare?',
        testo: 'Quello che hai scritto andrà perso.',
        conferma: 'Esci',
        annulla: 'Continua a scrivere',
        pericolosa: true,
      });
    },

    async mostra(contenitore, [id, statoRichiesto] = []) {
      modificato = false;
      let base;
      if (nuova) {
        base = garaVuota('mi_piace');
      } else {
        const trovata = await leggiGara(id);
        if (!trovata) {
          contenitore.innerHTML = '<p class="nota">Questa gara non esiste più.</p>';
          return;
        }
        base = completaGara(trovata);
      }

      // "Sposta in → Disputata" (o "Com'è andata?") apre il modulo con lo stato già scelto.
      // Finché non scrivi niente, uscire non chiede conferma: lo stato si salva solo con "Salva".
      const garaIniziale = { ...base };
      // (Una gara già disputata resta disputata: lo stato nell'indirizzo non conta.)
      if (statoRichiesto && STATI[statoRichiesto] && base.stato !== 'disputata') garaIniziale.stato = statoRichiesto;

      contenitore.innerHTML = htmlModulo(garaIniziale, nuova, nuova ? null : base.stato);
      const form = contenitore.querySelector('form');

      // Sezioni visibili in base allo stato
      const aggiornaSezioni = () => {
        const stato = form.querySelector('input[name="stato"]:checked')?.value;
        for (const sezione of form.querySelectorAll('[data-per]')) {
          sezione.hidden = !sezione.dataset.per.split(' ').includes(stato);
        }
      };

      // Distanza standard proposta in automatico, finché non la scegli tu dal menu
      const campoKm = form.elements.distanzaKm;
      const menuStandard = form.elements.distanzaStandard;
      let standardScelta = !nuova && base.distanzaStandard !== propostaDistanzaStandard(base.distanzaKm);
      campoKm.addEventListener('input', () => {
        if (!standardScelta) menuStandard.value = propostaDistanzaStandard(leggiNumero(campoKm.value));
      });
      menuStandard.addEventListener('change', () => {
        standardScelta = true;
      });

      // Passo calcolato mentre scrivi il tempo
      const zonaPasso = form.querySelector('#passo-calcolato');
      const aggiornaPasso = () => {
        const [h, m, s] = ['ore', 'minuti', 'secondi'].map((n) => leggiIntero(form.elements[n].value) ?? 0);
        const secondi = h * 3600 + m * 60 + s;
        const km = leggiNumero(form.elements.distanzaMisurata.value) || leggiNumero(campoKm.value);
        const passo = m < 60 && s < 60 ? formattaPasso(secondi, km) : '';
        zonaPasso.textContent = passo ? `Passo ${passo}` : '';
      };

      form.addEventListener('input', (evento) => {
        modificato = true;
        aggiornaPasso();
        // appena correggi un campo, il suo avviso rosso sparisce
        const nome = ['ore', 'minuti', 'secondi'].includes(evento.target.name) ? 'tempo' : evento.target.name;
        const avviso = form.querySelector(`#${nome}-errore`);
        if (avviso && !avviso.hidden) {
          avviso.hidden = true;
          (nome === 'tempo' ? form.elements.ore : evento.target).removeAttribute('aria-invalid');
        }
      });
      form.addEventListener('change', (evento) => {
        modificato = true;
        if (evento.target.name === 'stato') aggiornaSezioni();
        // Gara rinviata: scegliere una data nuova vuol dire che il rinvio è finito
        const rinvio = form.elements.rinviata;
        if (evento.target.name === 'data' && rinvio?.checked && evento.target.value && evento.target.value !== base.data) {
          rinvio.checked = false;
          mostraToast('Nuova data: la gara non è più «rinviata»');
        }
      });

      form.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const { gara, errori } = leggiModulo(form, base);
        mostraErrori(form, errori);
        if (errori.length) {
          const primo = errori[0].campo === 'tempo' ? form.elements.ore : form.elements[errori[0].campo];
          primo?.focus();
          primo?.scrollIntoView({ block: 'center' });
          return;
        }

        const pulsante = form.querySelector('[type="submit"]');
        pulsante.disabled = true;
        try {
          const tutte = await tutteLeGare();
          const salvata = await salvaGara(gara);
          modificato = false;

          const record = controllaRecord(salvata, tutte);
          if (record && !record.primo) {
            mostraToast(`Nuovo record sui ${record.etichetta}! −${formattaDifferenza(record.migliorati)}`, 4000);
          } else if (record?.primo) {
            mostraToast(`Gara salvata · primo tempo sui ${record.etichetta}`);
          } else {
            mostraToast(nuova ? 'Gara salvata' : 'Modifiche salvate');
          }

          if (nuova) {
            // Il modulo lascia il posto al dettaglio: "Indietro" poi riporta all'elenco
            location.replace(`#/gara/${encodeURIComponent(salvata.id)}`);
          } else if (history.length > 1) {
            history.back(); // torna al dettaglio, che si ridisegna con i dati nuovi
          } else {
            location.replace(`#/gara/${encodeURIComponent(salvata.id)}`);
          }
        } catch (errore) {
          console.error('[Modulo] Salvataggio non riuscito', errore);
          mostraToast('Non sono riuscito a salvare. Riprova.');
          pulsante.disabled = false;
        }
      });

      aggiornaSezioni();
      aggiornaPasso();
    },
  };
}

export const nuovaGara = creaModulo(true);
export const modificaGara = creaModulo(false);
