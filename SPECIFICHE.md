# Specifiche – Web app "Pettorali" (PWA per iPhone)

Nome dell'app: **Pettorali** (scelto dall'utente, dic 2026; prima "Le mie gare"). Logo: due pettorali sovrapposti, quello davanti con la "P", accanto al nome scritto in corsivo pesante. L'indirizzo su GitHub Pages resta `.../le-mie-gare/`.

Versione 1.0 · dicembre 2026 · uso personale (un solo utente)

## 1. Obiettivo

Una web app installabile sulla schermata Home dell'iPhone (PWA) per tenere traccia delle gare podistiche:

- **In programma**: sopra le gare **in calendario** (quelle che correrò davvero), con lo stato di iscrizione e pagamento sempre in vista; sotto le gare che **mi piacciono**, trovate su garepodistiche.com, podistiche.it, social, passaparola.
- **Medagliere**: le gare disputate, mostrate come una bacheca di medaglie, con risultati, foto della medaglia e note.
- **Statistiche**: record personali per distanza, km totali, gare per anno.

L'utente è un podista tesserato FIDAL con una ASD campana. Corre soprattutto in Campania, a volte fuori regione. Spesso si iscrive tramite la società: prima viene prenotato, poi deve pagare per completare l'iscrizione.

## 2. Vincoli tecnici (decisi)

| Tema | Decisione |
|---|---|
| Tipo di app | PWA (HTML + CSS + JavaScript), niente app nativa |
| Framework | Nessuno: JavaScript "vanilla" con moduli ES. Nessun passaggio di build (niente npm, bundler, TypeScript) |
| Dati | Solo sul telefono, in IndexedDB. Nessun server, nessun account, nessun cloud |
| Offline | Funziona completamente offline grazie a un service worker |
| Hosting | GitHub Pages (gratis), sotto un sottopercorso tipo `https://utente.github.io/le-mie-gare/` |
| Dati esterni | Nessuno scraping nella v1. Inserimento manuale con link alla pagina della gara |
| Notifiche | Niente notifiche push. Avvisi visivi dentro l'app (vedi §7) |
| Lingua | Interfaccia solo in italiano. Date in formato italiano (es. "dom 15 mar 2026"), fuso Europe/Rome |
| Dispositivo principale | iPhone con Safari, app aggiunta alla Home. Deve funzionare anche su browser desktop per i test |

## 3. Modello dati

Due archivi (object store) in IndexedDB, database `pettorali`, versione 1.

### 3.1 `gare`

```js
{
  id: "g_1733932800000_ab12",      // stringa univoca generata al momento della creazione
  nome: "Napoli City Half Marathon",
  data: "2027-02-28",              // stringa YYYY-MM-DD (MAI oggetti Date salvati, evita problemi di fuso)
  ora: "09:00",                    // stringa HH:MM, opzionale
  citta: "Napoli",
  provincia: "NA",                 // opzionale
  luogoRitrovo: "Via Caracciolo",  // opzionale

  distanzaKm: 21.097,              // numero, obbligatorio: distanza UFFICIALE, come la annuncia l'organizzatore
  distanzaMisurata: null,          // numero, opzionale: distanza reale (GPS o percorso misurato), es. 9.9
  distanzaStandard: "mezza",       // "5k" | "10k" | "15k" | "mezza" | "30k" | "maratona" | "altra"
  tipo: "strada",                  // "strada" | "trail" | "pista" | "cross" | "montagna" | "altro"
  competitiva: true,               // true = competitiva FIDAL, false = non competitiva/ludico-motoria

  link: "https://...",             // pagina della gara (garepodistiche, sito ufficiale, ecc.)
  organizzatore: "",               // opzionale

  stato: "in_programma",           // "mi_piace" | "in_programma" | "disputata" | "non_partecipato"
  rinviata: false,                 // true = gara in calendario rinviata, nuova data ancora da definire (§4.2)

  iscrizione: {
    stato: "prenotato",            // "non_iscritto" | "prenotato" | "iscritto"
                                   // prenotato = prenotato tramite società, iscrizione non ancora completata
    pagato: false,
    modalita: "societa",           // "societa" | "singolo"
    scadenza: "2027-02-20",        // YYYY-MM-DD, data limite iscrizioni, opzionale
    prezzo: 20,                    // numero in euro, prezzo attuale, opzionale
    notaPrezzo: "sale a 25 € dal 1/2", // testo libero sui cambi di prezzo
    limiteIscritti: 3000,          // numero, modificabile in ogni momento, opzionale
    pettorale: "",                 // testo, opzionale
    dataPagamento: null            // YYYY-MM-DD quando segno "pagato"
  },

  risultato: {                     // compilato solo per le gare disputate
    tempoSecondi: 5730,            // tempo ufficiale (real time se disponibile)
    posizioneAssoluta: 412,
    totaleArrivati: 2800,
    categoria: "SM40",
    posizioneCategoria: 35,
    totaleCategoria: 260,
    note: ""
  },

  allegati: ["a_..."],             // id degli allegati (vedi 3.2), in ordine
  fotoMedagliaId: null,            // id di un allegato di tipo "medaglia"
  note: "",                        // note libere sulla gara
  daCompletare: false,             // true per le gare importate con dati ancora da verificare
  creatoIl: "2026-12-11T16:40:00Z",
  aggiornatoIl: "2026-12-11T16:40:00Z"
}
```

Indici: `data`, `stato`.

**Archivi del database** (deciso): un solo database `pettorali`, versione 1, con tre store:
- `gare` (chiave `id`, indici `data` e `stato`);
- `allegati` (chiave `id`, indice `garaId`): file e miniatura stanno nello stesso record come `Blob` (IndexedDB non carica il file in memoria finché non lo si apre);
- `impostazioni` (chiave = nome dell'impostazione).
L'elenco delle gare non legge mai gli allegati: le miniature si caricano solo quando servono. L'eliminazione di una gara e dei suoi allegati avviene in un'unica transazione.

**Passo** (min/km): non si salva, si calcola sempre da `tempoSecondi / distanza`, dove distanza = `distanzaMisurata` se presente, altrimenti `distanzaKm`. Si mostra come `4'32"/km`.

**Distanza: arrotondata fuori, precisa nel dettaglio** (deciso con l'utente, dic 2026). Come fanno tutti i siti di gare, la distanza si arrotonda: una gara annunciata come 10 km può misurarne 9,9, ma resta "la 10 km".
- **Elenchi, schede, statistiche, avvisi**: distanza arrotondata. Se c'è una distanza standard si usa la sua etichetta ("5 km", "10 km", "Mezza", "Maratona"); altrimenti i km ufficiali arrotondati all'intero ("11 km").
- **Dettaglio gara**: il dato preciso, se presente: "10 km · ufficiale 10 km, misurata 9,90 km".
- Nel modulo: campo "Distanza (km)" obbligatorio e campo facoltativo "Distanza misurata (km)" con la spiegazione "se diversa da quella ufficiale".

**Distanza standard**: quando l'utente inserisce i km ufficiali, l'app propone in automatico la distanza standard (tra 4,8 e 5,3 → 5k; tra 9,5 e 10,5 → 10k; tra 14,5 e 15,5 → 15k; tra 20,8 e 21,5 → mezza; tra 29,5 e 30,5 → 30k; tra 41,8 e 42,6 → maratona; altrimenti "altra"), ma l'utente può cambiarla dal menu. I record si basano su `distanzaStandard`, così una "10 km" misurata 9,9 conta comunque come 10k. Le gare "altra" hanno record raggruppati per km ufficiali arrotondati (es. "11 km").

### 3.2 `allegati`

```js
{
  id: "a_1733932800000_cd34",
  garaId: "g_...",
  tipo: "regolamento",             // "regolamento" | "locandina" | "medaglia" | "foto" | "altro"
  nome: "regolamento-2027.pdf",
  mime: "application/pdf",         // pdf, image/jpeg, image/png, image/heic se possibile
  blob: Blob,                      // il file vero e proprio
  dimensione: 523000,              // byte
  creatoIl: "..."
}
```

- Le **foto** vengono ridimensionate prima del salvataggio (lato lungo max 1600 px, JPEG qualità 0,8) con un canvas, per non riempire la memoria. Generare anche una miniatura da usare negli elenchi, salvata in un campo `miniatura: Blob`: lato lungo **480 px** (era 300; alzato a dic 2026 perché nella bacheca la medaglia è larga ~110 punti, cioè ~330 pixel sull'iPhone, e a 300 px risultava sfocata).
- **Foto della medaglia senza sfondo** (chiesto dall'utente, dic 2026): se la foto ha già lo sfondo trasparente (PNG) si tiene; se ha uno sfondo di colore uniforme (bianco, grigio…) l'app lo toglie da sola, partendo dai bordi, così le parti chiare *dentro* la medaglia restano; poi ritaglia il vuoto intorno, così la medaglia sta al centro. Senza sfondo si salva in PNG (lato lungo max 1200 px), perché il JPEG non ha la trasparenza. Se lo sfondo non è uniforme (medaglia fotografata sul tavolo) la foto resta com'è, in JPEG. Prima la trasparenza diventava bianca: per le foto già salvate basta "Cambia foto" e sceglierla di nuovo.
- I **PDF** si salvano così come sono. Avvisare se un file supera 10 MB.
- Se si elimina una gara, si eliminano anche i suoi allegati.

### 3.3 Impostazioni

Store `impostazioni` in IndexedDB (chiave → valore), **non** `localStorage`: così tutti i dati stanno in un unico posto, finiscono tutti nel backup e iOS li tratta allo stesso modo. Contiene:
- `ultimoBackup`: data dell'ultimo backup esportato
- `societa`: nome della propria ASD (testo libero, per riferimento)

Unica eccezione: il **tema** (automatico / chiaro / scuro) sta nel `localStorage` (chiave `pettorali-tema`), perché va letto prima di disegnare la pagina per evitare un lampo del tema sbagliato. È una preferenza del telefono, non un dato da backup.

## 4. Navigazione e schermate

Barra di navigazione in basso, stile iOS, con 4 schede (decise con l'utente, dic 2026):

1. **In programma** (scheda iniziale all'apertura): sezione "In calendario" sopra, "Mi piace" sotto
2. **Medagliere**
3. **Gare**: le prossime gare proposte dal calendario (con ricerca e cuore) e le gare aggiunte a mano (§4.7)
4. **Statistiche**

- **Testata in alto**, sempre visibile e ferma durante le animazioni:
  - nelle schede principali: al centro il **logo con il nome "Pettorali"**, in alto a destra l'**ingranaggio** che apre le Impostazioni (§4.6);
  - nelle schermate interne (Impostazioni, dettaglio gara, modulo): "Indietro" a sinistra e il titolo della schermata al centro, niente ingranaggio.
- **Niente pulsante "+" fluttuante**: si aggiunge una gara solo dalla scheda Gare.
- Ogni titolo di sezione mostra il **numero di gare** tra parentesi, es. "In calendario (2)", "Mi piace (5)", "Inserite a mano (12)".
- **Passaggio tra le schede animato, "di corsa"** (niente dissolvenze): la pagina vecchia esce tutta da un lato mentre la nuova entra dall'altro, attaccate. Partono veloci, la nuova supera di poco il bordo e frena tornando al suo posto; durante la corsa sono leggermente inclinate in avanti. Direzione: da destra se la scheda è più a destra nella barra, da sinistra se è più a sinistra; i dettagli entrano da destra. Durata circa mezzo secondo. Si usano le View Transitions del browser (Safari 18+); dove mancano, solo la pagina nuova entra di corsa. Con "Riduci movimento" attivo sull'iPhone niente animazioni.
- **Swipe**: trascinando il dito a sinistra o a destra (in qualunque punto tranne la barra in basso) si passa alla scheda accanto, come sfogliare le pagine. Nelle schermate interne lo swipe verso destra torna indietro.

### 4.1 In programma

In cima, il **riquadro avvisi** (vedi §7). Poi due sezioni separate da una linea: **In calendario** (§4.1) e **Mi piace** (§4.2). Le gare in calendario saranno poche alla volta, quindi stanno sopra e sempre in vista.

**In calendario**: le gare con `stato = "in_programma"`, ordinate per data crescente. Ogni scheda gara mostra:

- data (giorno della settimana + giorno + mese) e "tra X giorni"
- nome, città, distanza
- due "pillole" di stato ben leggibili:
  - **Iscrizione**: "Non iscritto" / "Prenotato" / "Iscritto"
  - **Pagamento**: "Da pagare" / "Pagato"
- se non pagato e c'è una scadenza: indicatore colorato della scadenza (vedi §7.1) con testo, es. "Scade tra 3 giorni"
- prezzo, se presente

Azioni rapide da ogni scheda (con swipe o menu "…"), senza aprire il dettaglio:
- "Segna come pagato" (imposta `pagato = true`, `dataPagamento = oggi`, e se lo stato era "prenotato" lo porta a "iscritto")
- "Segna come iscritto"

Le gare in programma con data passata vanno mostrate in una sezione separata in fondo, "Da archiviare", con il pulsante **"Com'è andata?"** che apre il modulo risultato (§5.3), **"Rinviata"** ed **"Elimina"**. Deciso con l'utente (dic 2026), al posto di "Non ho partecipato":
- **Rinviata** (es. per maltempo): chiede se la nuova data si sa già. Se sì, la chiede (dopo quella vecchia) e la gara torna tra quelle in arrivo. Se no, la gara diventa **rinviata, in attesa** (campo `rinviata`). In entrambi i casi resta "In calendario" con iscrizione e pagamento com'erano. Dopo che hai cambiato la data, il calendario delle Proposte non la sovrascrive più (§4.8): conta la tua.
- **Gara rinviata, nuova data da definire** (chiesto dall'utente, dic 2026: i rinvii arrivano di solito la mattina della gara, per il maltempo). Si segna dal pulsante "Rinviata" qui sopra o, nel modulo di una gara in calendario, con l'interruttore **"Gara rinviata"** sotto la data. La gara resta in "In calendario", in fondo all'elenco, con la data vecchia attenuata e la pillola "Rinviata · nuova data da definire"; nel dettaglio "Nuova data da definire, era il …". Non va in "Da archiviare", non dà avvisi né scadenze né badge. Il rinvio finisce da solo quando cambia la data: nel modulo (l'interruttore si spegne appena scegli una data nuova) o dal calendario delle Proposte, se il sito pubblica la data nuova e tu non avevi toccato la data.
- **Elimina**: cancella la gara, con conferma. Serve per le gare che non hai corso.

Fatto (dic 2026): riquadro "Da fare" (§7.2, il nome della gara in grassetto all'inizio di ogni riga, così la frase funziona con qualunque nome); indicatore di scadenza con pallino colorato + testo e prezzo se ancora da pagare; pulsanti "Segna iscritto" / "Segna pagato" sotto ogni carta (al posto dello swipe, che serve già a cambiare scheda); "Da archiviare" in fondo alla scheda. Il controllo del backup nel riquadro si accende quando ci sarà il backup (§8). Badge sull'icona con rilevamento della funzione (da provare sull'iPhone).

### 4.2 Mi piace (sezione sotto "In calendario")

**Deciso con l'utente (dic 2026):** la sezione si chiama "Mi piace" e si riempie soprattutto mettendo il cuore ♥ a una gara proposta nella scheda Gare (§4.7). Al posto dei due link esterni c'è il pulsante "Scopri le prossime gare" che apre le Proposte.

Elenco delle gare con `stato = "mi_piace"`, ordinate per data. Le gare passate si nascondono (con un interruttore "mostra passate"). Sistema volutamente semplice: niente valutazioni o punteggi, una gara o ti piace o no.

- Filtri semplici sopra l'elenco: "Tutte / Questo mese / Prossimi 3 mesi" e filtro per distanza standard.
- Ogni scheda: data, nome, città, distanza, scadenza iscrizioni se presente.
- Azione rapida principale: **"In calendario"** → sposta la gara sopra (`stato = "in_programma"`, `iscrizione.stato = "non_iscritto"`). Azione secondaria: "Non mi interessa più" (elimina, con conferma).
- In fondo alla scheda, due link esterni comodi: "Cerca su garepodistiche.com" e "Cerca su podistiche.it" (aprono i siti nel browser; nessun dato viene letto da lì). Restano nella v1 perché costano zero; quando ci sarà l'importazione automatica (§12) verranno sostituiti dal calendario dentro l'app.

### 4.3 Medagliere

Deve essere la zona "bella" dell'app: una bacheca di medaglie, viva e da sfogliare. Gare con `stato = "disputata"`, dalla più recente.

- Raggruppate per anno, con intestazione "2026 · 2 gare · 21 km".
- Ogni gara è una **medaglia**: la foto della medaglia, intera e senza sfondo, con un'etichetta dei km; se manca la foto, una medaglia disegnata con i km scritti sopra, grandi e su una riga ("10 km"). Sotto: nome breve e data.
- **Tocco sulla medaglia**: la medaglia si gira (animazione 3D, rispettando "riduci movimento") e sul retro mostra tempo, passo, posizione e il pulsante "Dettaglio gara" (§4.4).
- Record personale: nastrino "PB" sulla medaglia. Gare con `daCompletare = true`: piccolo segno "Dati da completare".
- Le gare `non_partecipato` non sono nel medagliere. Lo stato non si sceglie più (dic 2026): una gara che non hai corso si elimina; restano solo quelle vecchie.
- **Deciso con l'utente (dic 2026):** in cima al Medagliere due linguette, **"Medaglie"** (la bacheca) ed **"Elenco"** (le carte delle disputate per anno). La scheda si apre sempre sulle Medaglie. Se la gara ha la foto della medaglia, nella bacheca si vede intera e centrata (era tonda dentro una cornice d'oro: cambiato con l'utente, dic 2026, perché tagliava la medaglia), con in alto a sinistra un'etichetta dei km ("10 km") del colore del nastro di quella distanza; altrimenti la medaglia è disegnata: oro, con i km grandi e sulla stessa riga ("10 km", "21 km", "42 km": l'utente preferisce "km" a "K", e dic 2026 li ha voluti in riga invece del numero sopra e "km" sotto; la scritta ha il carattere più grande che sta dentro il filo chiaro del cerchio, misurata sul telefono, e per coerenza è uguale su tutte le medaglie con 1 o 2 cifre, appena più piccola con 3 cifre) e il nastro di un colore per distanza. "PB" = record personale attuale su quella distanza (solo gare con tempo e distanza); il segno "!" = dati da completare (`daCompletare` o tempo mancante). Il retro ha nome, tempo, passo, posizione e "Dettaglio gara"; un tocco sul retro la rigira, e ne resta girata una sola alla volta.

### 4.4 Dettaglio gara

Si apre toccando una scheda. Mostra tutti i dati raggruppati:

1. **Gara**: nome, data e ora, luogo, distanza, tipo, competitiva sì/no, link (pulsante "Apri pagina gara"), organizzatore.
2. **Iscrizione** (nascosta per le gare che mi piacciono se vuota): stato, pagato, modalità (società/singolo), scadenza, prezzo + nota prezzo, limite iscritti, pettorale.
3. **Risultato** (solo disputate): tempo, passo, posizione assoluta "412° su 2800", categoria "35° SM40 su 260", note.
4. **Allegati**: griglia di miniature (foto) e icone (PDF). Tocco = apre il file (vedi §6). Pulsante "Aggiungi allegato".
5. **Medaglia** (solo gare disputate): foto intera, con "Cambia foto" e "Togli foto" (con conferma); se manca, due pulsanti affiancati: "Aggiungi foto" (`<input type="file" accept="image/*">`: sull'iPhone scatta o sceglie dalla libreria) e **"Cerca sul web"** (deciso con l'utente, dic 2026), che apre in Safari una ricerca di immagini Google "medaglia <nome gara> <anno>"; sotto, la spiegazione "tienila premuta → Salva in Foto → Aggiungi foto". Niente recupero automatico delle foto: l'app non può leggere altri siti, e scaricarle con lo script su GitHub (repository pubblico) rivelerebbe le gare corse e ripubblicherebbe foto degli organizzatori. Fatto dic 2026: la foto si salva come allegato di tipo "medaglia" (`fotoMedagliaId`), gara e allegato nella stessa transazione.
6. **Note**.

Pulsanti: "Modifica", "Sposta in…" (Mi piace / In calendario / Disputata), "Elimina" (con conferma). "Non partecipato" è stato tolto con l'utente (dic 2026), sia da "Sposta in…" sia dallo stato nel modulo (resta visibile solo per le gare che lo erano già).

**Deciso con l'utente (dic 2026):** una gara "In calendario" non si può rimettere in "Mi piace", né da "Sposta in…" né dallo stato nel modulo. Se non ti interessa più la elimini; se veniva dal calendario di podistiche.it la ritrovi nelle Proposte, col cuore vuoto. Le finestre di conferma si aprono senza fuoco visibile su un pulsante (niente cornice su "Annulla").

**Deciso con l'utente (dic 2026):** una gara "Disputata" (Medagliere) è nel passato e non si sposta più: nel dettaglio non c'è "Sposta in…" e nel modulo lo stato non si può cambiare (restano "Modifica", per tempo, posizione e dati, ed "Elimina"). Se è sbagliata si elimina e si reinserisce.

"Sposta in → Disputata" apre il modulo con lo stato già su Disputata, per inserire subito il risultato. Le conferme (elimina, uscire dal modulo senza salvare) usano una finestra dentro l'app (`<dialog>`), non il `confirm()` del browser. Nel modulo lo swipe "indietro" è disattivato, e "Indietro" chiede conferma se ci sono modifiche non salvate.

### 4.5 Statistiche

**Deciso con l'utente (dic 2026):** nelle statistiche entra solo una gara disputata di cui si conosce il passo, cioè con **tempo e distanza** inseriti. Le altre restano nel medagliere; in cima alla scheda una nota dice quante non sono contate, con il link al medagliere per completarle. Km e passo usano la distanza misurata se c'è, altrimenti l'ufficiale. Il riepilogo si apre sempre su **"Sempre"**. **Niente passo medio**: mescolerebbe distanze diverse, il passo conta gara per gara (record ed evoluzione).

**Più statistiche e grafici (dic 2026):** l'utente ha chiesto di "sbizzarrirsi"; poi deciderà cosa tenere, cambiare o togliere. I grafici sono SVG disegnati a mano (`js/grafici.js`, nessuna libreria), di un solo colore (l'accento del tema); toccando una barra o un punto compare un fumetto con i numeri. I calcoli sono in `js/stats.js`.

- **Riepilogo**: selettore a segmenti **"Sempre" / "Per anno"**; con "Per anno" compare il menu con i soli anni in cui si è corso, con il numero di gare (chiesto dall'utente, dic 2026: prima c'era un segmento per ogni anno). Tessere: **gare**, **"Km totali in gara"** con sotto "Hai corso l'equivalente di Napoli → Roma" (la meta, con distanza stradale indicativa da Napoli, più vicina in proporzione ai km corsi) e **la più lunga** (tocco → dettaglio). Tolti su richiesta dell'utente (dic 2026): media dei km a gara, tempo in gara, la frase "Ancora N km per…".
- **I tuoi mesi** (unisce "Km per mese" e "Quando corri", chiesto dall'utente, dic 2026): selettore **Km / Gare** e grafico per mese (con "Sempre" tutti gli anni sommati). Sotto, i mesi con più km e con più gare. La vista "Forma" (percentuale sopra il record, media per mese) e la riga "Vai più forte" sono state tolte perché difficili da capire (dic 2026): al loro posto c'è **Stato di forma**. Con "Sempre" e più anni, anche le barre **anno per anno** (gare e km).
- **Record personali**: una riga per ogni distanza standard con almeno una gara disputata: miglior tempo, passo, nome e data della gara (tocco → dettaglio). Ordine: 5k, 10k, 15k, mezza, 30k, maratona.
- **Stato di forma** (dic 2026, al posto della vecchia "Forma"): detto in tempi, non in percentuali, e riferito agli ultimi 365 giorni. Una riga "Record battuti negli ultimi 12 mesi" (record migliorati, il primo tempo su una distanza non conta) su quante gare; poi, per ogni distanza corsa almeno due volte e con l'ultima gara negli ultimi 365 giorni, l'ultima gara: a sinistra la differenza con la volta prima ("15" meglio della volta prima"), a destra il tempo e la differenza col record (tocco → dettaglio). La più recente in alto. Se nell'ultimo anno non ci sono gare, la sezione non compare.
- **Evoluzione su una distanza**: per la distanza selezionata, grafico dei tempi nel tempo (più in alto = più veloce, i record del momento pieni) e sotto l'elenco con la differenza rispetto al record precedente.
- **Passo per distanza**: una riga per distanza, un punto per gara; la migliore piena.
- **Piazzamenti** (solo se inseriti): miglior piazzamento, migliore in categoria e podi di categoria. Tolti su richiesta dell'utente (dic 2026): il grafico della parte di arrivati dietro e la media.
- **Che gare corri**: barre per distanza e per tipo, competitive / non competitive ("Dove corri di più" tolto su richiesta dell'utente, dic 2026).
- **Curiosità**: passo più veloce, mesi di fila con una gara, pausa più lunga, la gara ripetuta più volte, da quanto tempo si corre col pettorale.

### 4.6 Impostazioni e backup (dall'ingranaggio in alto a destra)

- **Aspetto**: selettore a segmenti Scuro / Chiaro / Automatico. **Scuro è il tema predefinito** (deciso con l'utente, dic 2026); Automatico segue l'iPhone; la scelta si applica subito.
- Nome della propria società (testo).
- **Esporta backup** (§8).
- **Importa backup** (§8).
- Spazio usato (stima con `navigator.storage.estimate()`) e numero di gare/allegati.
- Data dell'ultimo backup.
- Versione dell'app.
- "Elimina tutti i dati" con doppia conferma.

### 4.7 Gare

**Rifatta con l'utente (dic 2026).** In alto un selettore a due voci: **Prossime** (si apre questa) e **Inserimento manuale** (nomi scelti dall'utente, dic 2026; prima "Proposte" e "Le mie gare", poi "Cerca" e "Inserimento manuale": nel resto del documento "Proposte" vuol dire la vista Prossime). Sono due linguette di solo testo, senza cornice, per non confondersi con il selettore della zona: la voce scelta è colorata e sottolineata.

**Prossime** (le Proposte): le prossime gare della Campania dai calendari di **podistiche.it** e **CorriCorri** (file `dati/calendario.json`, vedi §4.8).
- Ricerca per nome, città o organizzatore: cercando si guarda in tutta la regione.
- Filtri, con due aspetti diversi perché funzionano in modo diverso (corretto con l'utente, dic 2026):
  - **zona**: selettore a segmenti, sempre una delle due, "Napoli e provincia" (scelta all'inizio) / "Tutta la Campania";
  - **distanza**: riga di pillole con l'etichetta "Distanza" (5 km, 10 km, Mezza, Maratona, Altre); se ne accende al massimo una, con la × per spegnerla; tutte spente = tutte le distanze.
- Elenco per mese ("DICEMBRE 2026"). Ogni carta: calendarietto, nome, città (provincia), distanza, "tra N giorni", ora; tocco = apre la scheda della gara sul sito da cui arriva (podistiche.it o CorriCorri). Le gare senza distanza indicata dal sito stanno sotto "Altre". In fondo, i link ai due siti e l'ora dell'ultimo aggiornamento.
- **Cuore ♥**: mette la gara in "Mi piace" (crea una gara collegata alla proposta, campo `fonte`); toccarlo di nuovo la toglie, chiedendo conferma solo se ci hai aggiunto dati tuoi. Se la gara è già "In calendario" o "Disputata" al posto del cuore c'è la pillola dello stato e il tocco apre la tua gara.
- **Calendario 📅+** accanto al cuore (aggiunto con l'utente, dic 2026): mette la gara direttamente "In calendario" (`stato = "in_programma"`, `iscrizione.stato = "non_iscritto"`), anche se era già in "Mi piace". Per toglierla: dal dettaglio della gara ("Sposta in…" o "Elimina").
- In fondo: fonte e ora dell'ultimo aggiornamento, e il pulsante **"Aggiungi una gara a mano"** (il modulo §5), che resta una cosa a parte.

**Inserimento manuale**: solo le gare **aggiunte a mano** (quelle senza `fonte`), in qualunque stato, con "Aggiungi una gara a mano" in cima. Deciso con l'utente (dic 2026): le gare prese dalle Proposte si vedono già in In programma e nel Medagliere, quindi qui non si ripetono. Le gare delle Proposte segnate "Non partecipato" (prima che in "Da archiviare" ci fosse "Elimina", o da "Sposta in…") restano salvate (e nel backup) ma non compaiono in nessun elenco.

- In cima il pulsante grande **"Aggiungi una gara a mano"**, che apre il modulo (§5). Il modulo chiede lo stato: "Mi piace" (default), "In calendario", "Disputata".
- Sotto, "Inserite a mano (N)": casella di ricerca per nome/città e filtro per stato (Tutte / In calendario / Mi piace / Disputate; "Non partecipate" solo se ce n'è qualcuna vecchia).
- Ogni scheda: data, nome, città, distanza arrotondata e una pillola con lo stato. Tocco → dettaglio gara (§4.4), dove ci sono tutte le azioni già descritte (modifica, sposta, elimina, allegati).
- Ordine: dalla più recente/futura alla più vecchia.
- Fatto (dic 2026): ricerca senza accenti/maiuscole, filtri a "pillole" che scorrono in orizzontale con il numero di gare per stato; ricerca e filtro restano quando torni dal dettaglio.
- Ogni carta ha a sinistra un **calendarietto** (giorno della settimana, giorno, mese e anno abbreviato se non è l'anno corrente, es. "GEN '27").

### 4.8 Calendario automatico delle gare (deciso con l'utente, dic 2026)

- **Fonti: podistiche.it e CorriCorri** (corricorri.com, aggiunto con l'utente a dic 2026 perché su podistiche.it mancavano gare come CorriAngri e Corri per Quarto). Entrambi permettono la lettura automatica nel robots.txt e hanno i dati già ordinati (schema.org `SportsEvent`).
  - podistiche.it: pagina della Campania e varianti per distanza.
  - CorriCorri: `calendario_corse_campania`, pagina per pagina (`?pagina=2`, …; oggi 5 pagine, tutto l'anno). La distanza si legge dalla domanda "Quanto è lunga?" della scheda; se ci sono più percorsi ("10 km e 3 km") si crea una gara per percorso, saltando quelli sotto i 4 km se ce n'è uno più lungo. Id: `corricorri:{slug}` per il percorso più lungo, `corricorri:{slug}@3km` per gli altri. Se la scheda non dice la distanza la gara resta senza (non si indovina dal testo).
  - **Doppioni**: una gara che è su tutti e due i siti si tiene una volta sola, quella di podistiche.it (così le gare già salvate restano collegate). Stessa gara = stessa data, distanza compatibile e stessa città, oppure stessa provincia e nome quasi uguale (i siti a volte scrivono comuni vicini diversi).
  - **Percorsi corti** (deciso con l'utente, dic 2026): podistiche.it a volte mette il percorso corto di una gara come gara a sé (es. "Corsa di Santo Stefano" a Melito: 10 km e 2 km). Un percorso sotto i 4 km si toglie se nello stesso giorno, nella stessa città e con nome quasi uguale c'è un percorso da almeno 4 km. Vale per tutti e due i siti. I percorsi lunghi diversi della stessa manifestazione (es. Neapolis: maratona, mezza, 11 km) restano gare separate nel file. I percorsi tolti finiscono anche loro in `doppioni`.
  - **Più percorsi = una carta sola** (l'utente li vedeva come doppioni, dic 2026: Aequastabia mezza e 10 km, Vesuvio Ultra Marathon 65, 43 e 21 km). Nel file restano gare separate, ognuna col suo id (la gara salvata si collega a quello del suo percorso); è l'app (`raggruppaPercorsi` in `js/calendario.js`) a riunirle in una carta: stesso giorno, stessa città e **stesso nome** (a parte numeri, anno ed edizione). Nomi diversi restano carte diverse: "Neapolis Marathon", "Neapolis Half Marathon" e "Neapolis Sea Run" sono tre carte, come vuole l'utente (dic 2026; una prima versione le univa). La carta mostra tutte le distanze ("Mezza e 10 km"), nome e link del percorso più lungo; i filtri e la ricerca valgono se almeno un percorso corrisponde. Cuore e calendario chiedono "Quale distanza?"; scelta fatta, la carta mostra la pillola "La tua: 10 km".
  - Se un sito non risponde si tengono le sue gare dell'ultima volta e GitHub mostra un avviso (senza email); se non risponde nessuno dei due, il file resta com'è e c'è solo un avviso (succede ogni tanto: i siti a volte non rispondono bene ai server di GitHub, ma da casa sì). Il giro fallisce, e GitHub manda una email, solo se nessuno dei due risponde e il calendario è fermo da più di 10 giorni (chiesto dall'utente, dic 2026: troppe email per errori passeggeri).
  - garepodistiche.com e garapodistica.it sono stati scartati: il robots.txt del primo vieta gli assistenti AI (`Claude-User`), il secondo è una pagina scritta a mano senza dati ordinati. Molte gare di garepodistiche.com arrivano comunque tramite CorriCorri.
- **Chi lo aggiorna**: GitHub Actions (`.github/workflows/calendario.yml`), **due volte al giorno** (6:17 e 18:17 ora italiana d'inverno), esegue `strumenti/aggiorna_calendario.py` (solo Python di base) e salva `dati/calendario.json` nel repository solo se è cambiato. Si può avviare anche a mano da GitHub → Actions → "Run workflow".
- **Gentile con i siti**: una quindicina di pagine elenco a giro, una pausa di 2,5 s tra le richieste, la scheda di ogni gara riaperta al massimo una volta a settimana. Si salvano solo dati di fatto (nome, data, ora, luogo, provincia, distanza, prezzo, organizzatore, coordinate) e il link alla scheda; niente descrizioni né immagini.
- **Limite noto**: ogni pagina elenco di podistiche.it mostra solo le prime 15 gare, quindi da lì arrivano solo i prossimi mesi; CorriCorri copre invece tutto l'anno. Al primo giro con una fonte nuova si aprono al massimo 40 schede: le gare restanti hanno all'inizio solo i dati dell'elenco e si completano ai giri successivi.
- **Nell'app** (`js/calendario.js`): il file si scarica all'apertura e quando torni nell'app dopo almeno un'ora; il service worker tiene l'ultima copia per l'uso offline (cache `calendario-dati`, prima la rete).
- **Le tue gare si aggiornano**: per ogni gara collegata (`fonte.id`), ancora "Mi piace" o "In calendario", se il calendario cambia un campo (nome, data, ora, città, provincia, ritrovo, distanza, link, organizzatore, prezzo) e tu quel campo non l'avevi modificato, prende il valore nuovo. Il confronto usa l'ultima versione vista (`fonte.valori`). Un messaggio avvisa: "1 tua gara aggiornata dal calendario".

## 5. Moduli di inserimento

Un unico modulo gara, a sezioni, che mostra solo i campi utili allo stato scelto. Campi obbligatori: **nome, data, distanza**. Tutto il resto è opzionale. Usare gli input nativi iOS (`type="date"`, `type="time"`, `inputmode="decimal"` per km e prezzo, `inputmode="numeric"` per posizioni).

### 5.1 Nuova gara che mi piace
Nome, data, ora, città, provincia, distanza (km) con distanza standard proposta, tipo, competitiva, link, scadenza iscrizioni, prezzo + nota, note.

### 5.2 Gara in programma
Come sopra più la sezione Iscrizione: stato (Non iscritto / Prenotato con la società / Iscritto), pagato sì/no, modalità (Società / Singolo, default Società), scadenza, prezzo + nota, limite iscritti, pettorale.

### 5.3 Risultato ("Com'è andata?")
Modulo rapido che appare quando si porta una gara a "Disputata":
- Tempo: tre campi separati ore / minuti / secondi (più comodo sul telefono che un testo "1:35:30"). In alternativa accettare anche un testo tipo `1:35:30` o `42:15`.
- Passo calcolato mostrato in tempo reale.
- Posizione assoluta e totale arrivati, categoria, posizione di categoria e totale categoria.
- Foto medaglia (fotocamera o libreria: `<input type="file" accept="image/*">`).
- Note.
- Se il tempo è un nuovo record per quella distanza, mostrare un messaggio di festa ("Nuovo record sui 10 km! −0'42"").

## 6. Allegati: aggiungere e aprire

- **Aggiungere**: `<input type="file" accept="image/*,application/pdf">`. Su iPhone questo permette di scegliere dalla libreria foto, scattare una foto o prendere un PDF da File. Chiedere il tipo (regolamento / locandina / medaglia / foto / altro), proponendo "regolamento" per i PDF e "locandina" per le immagini.
- **Aprire una foto**: visualizzatore a schermo intero dentro l'app (sfondo scuro, chiusura con tocco o pulsante "Chiudi", possibilmente zoom con pinch).
- **Aprire un PDF**: creare un URL con `URL.createObjectURL(blob)` e aprirlo. Nelle PWA a schermo intero su iOS l'apertura dei blob può comportarsi in modo diverso, quindi:
  1. tentativo principale: visualizzatore interno con `<iframe>` o `<object>` a schermo intero;
  2. pulsante sempre presente "Condividi / Apri in…" che usa `navigator.share({ files: [file] })`, così l'utente può aprire il PDF in File o Libri.
  Va testato sull'iPhone reale (vedi §11).

## 7. Promemoria e avvisi (senza notifiche)

### 7.1 Indicatore di scadenza
Vale per le gare **in programma non pagate** (o non iscritte). La data di riferimento è solo `iscrizione.scadenza`, il termine ultimo per iscriversi. **Il giorno della gara non è una scadenza** (corretto con l'utente, dic 2026): se la scadenza non è indicata, niente indicatore; restano le pillole "Non iscritto" / "Da pagare" e, nell'ultima settimana, la riga "si corre…" del riquadro avvisi ricorda cosa manca ("si corre domani alle 09:00 e non sei ancora iscritto").

| Giorni mancanti | Colore | Testo esempio |
|---|---|---|
| più di 14 | grigio/neutro | "Scade il 20 feb" |
| da 8 a 14 | verde | "Scade tra 10 giorni" |
| da 4 a 7 | giallo/arancio | "Scade tra 5 giorni" |
| da 0 a 3 | rosso | "Scade domani!" / "Scade oggi!" |
| scaduta | rosso scuro barrato | "Scadenza passata" |

Le gare **iscritte e pagate** non mostrano la riga della scadenza: bastano le pillole verdi "Iscritto" e "✓ Pagato" (deciso con l'utente, dic 2026: niente "Tutto a posto").
Il colore non deve essere l'unico segnale: c'è sempre anche il testo (accessibilità).

### 7.2 Riquadro avvisi all'apertura
In cima a "In programma", un riquadro che riassume solo ciò che richiede un'azione, al massimo 4 righe, dal più urgente:
- "Paga la **Napoli 10K** entro venerdì 20 (20 €)"
- "Iscriviti alla **Corri a Pomigliano**: scade tra 6 giorni"
- "**Domenica** corri la Mezza di Salerno, pettorale 1234"
- "Com'è andata la **Corsa di Natale**? Inserisci il risultato"
- "Non fai un backup da 35 giorni" (se sono passati più di 30 giorni o non è mai stato fatto e ci sono dati)

Se non c'è nulla: "Niente da fare, buone corse!" in piccolo. Toccare una riga apre la gara.

### 7.3 Badge sull'icona (facoltativo)
Se `navigator.setAppBadge` è disponibile, mostrare sull'icona il numero di gare da pagare con scadenza entro 7 giorni. Se non è disponibile, ignorare senza errori.

### 7.4 Esporta nel Calendario (v1.1, facoltativo)
Pulsante nel dettaglio gara "Aggiungi al calendario" che genera un file `.ics` con l'evento gara e, se presente, un evento "Scadenza iscrizione" con promemoria (VALARM) il giorno prima. Si condivide con `navigator.share` o si scarica: il Calendario di iPhone gestirà la notifica vera. Da fare dopo che il resto funziona.

## 8. Backup

I dati stanno solo sul telefono, quindi il backup è essenziale.

- **Esporta**: un unico file JSON `pettorali-backup-AAAA-MM-GG.json` con:
  ```js
  { app: "pettorali", versioneSchema: 1, esportatoIl: "...", impostazioni: {...},
    gare: [...], allegati: [{...metadati, dati: "base64..."}] }
  ```
  Gli allegati sono inclusi codificati in base64. Su iPhone usare `navigator.share({ files: [file] })` se disponibile (così si può salvare in File, iCloud Drive o inviarlo), altrimenti download classico con link `<a download>`.
- **Importa**: `<input type="file" accept="application/json,.json">`. Prima di importare mostrare un riepilogo ("32 gare, 18 allegati, backup del 3 dic 2026") e due scelte:
  - **Unisci**: aggiunge le gare nuove; per quelle con lo stesso `id` vince quella con `aggiornatoIl` più recente.
  - **Sostituisci tutto**: cancella i dati attuali e carica il backup (doppia conferma).
- Validare il file (campo `app` e `versioneSchema`); in caso di errore, messaggio chiaro e nessuna modifica ai dati.
- Dopo l'esportazione aggiornare `ultimoBackup`.

## 9. Prime gare dell'utente (niente dati precaricati)

Il repository è pubblico, quindi **nel codice non ci sono gare personali** e l'app parte vuota.
Le prime gare dell'utente, con i dati verificati, stanno nella cartella `privato/` (esclusa da Git).
Quando sarà pronto "Importa backup" (§8), da lì si genera un file di backup da importare sull'iPhone con "Unisci".
Fino ad allora l'utente può inserirle a mano con il modulo gara.

## 10. Requisiti PWA e iPhone

- `manifest.webmanifest` con: `name: "Pettorali"`, `short_name: "Pettorali"`, `display: "standalone"`, `start_url: "./"`, `scope: "./"`, `lang: "it"`, `theme_color`, `background_color`, icone 192 e 512 px (anche `maskable`).
- **Percorsi sempre relativi** (`./`, mai `/`), perché su GitHub Pages l'app vive in un sottopercorso.
- Nel `<head>`: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">` (180×180), `<meta name="apple-mobile-web-app-capable" content="yes">`, `<meta name="mobile-web-app-capable" content="yes">`, `<meta name="apple-mobile-web-app-title" content="Pettorali">`, `<meta name="apple-mobile-web-app-status-bar-style" content="black">` (barra di stato scura, in tinta con il tema scuro predefinito).
- Rispettare le aree sicure (notch, barra Home) con `env(safe-area-inset-*)`, soprattutto per la barra di navigazione in basso.
- **Service worker**: precache di tutti i file dell'app (strategia cache-first), con nome cache versionato (es. `gare-v1`). A ogni modifica dei file si incrementa la versione e si eliminano le cache vecchie. Mostrare un piccolo avviso "Nuova versione disponibile, tocca per aggiornare" quando c'è un aggiornamento.
- **Persistenza**: all'avvio chiamare `navigator.storage.persist()` se disponibile, per ridurre il rischio che iOS cancelli i dati.
- Testo minimo 16 px negli input (evita lo zoom automatico di Safari).
- Aree toccabili di almeno 44×44 px.
- Tema: **scuro di partenza**, oppure chiaro o automatico (`prefers-color-scheme`) scelti in Impostazioni (§4.6). Icona dell'app, splash e barra di stato sono nei colori del tema scuro (icona: pettorali gialli su blu notte `#0c1427`; `apple-mobile-web-app-status-bar-style` = `black`). Chiaro: grigio chiaro iOS con accento arancione. Scuro: nero e blu notte (sfondo `#060a14`, riquadri `#111a2e`) con accento **giallo** (`#ffd23f`) e testo scuro sui pulsanti gialli.
- Nessuna risorsa da CDN o Google Fonts: tutto locale, così funziona offline. Usare il font di sistema (`-apple-system, system-ui, sans-serif`).

## 11. Test di accettazione

Da verificare sull'iPhone reale, con l'app aggiunta alla Home:

1. L'app si apre a schermo intero dalla Home, con l'icona giusta.
2. In modalità aereo l'app si apre e mostra tutti i dati.
3. Aggiungo una gara che mi piace, la porto in calendario, la segno prenotata, poi pagata: le pillole e i colori cambiano correttamente.
4. Una gara non pagata con scadenza tra 2 giorni appare rossa e compare nel riquadro avvisi.
5. Allego un PDF del regolamento e lo riapro; allego una foto della locandina e la vedo a schermo intero.
6. Porto una gara a "Disputata", inserisco tempo e foto medaglia: il passo è giusto e, se è record, compare il messaggio.
7. Le statistiche mostrano record, km totali e gare per anno coerenti.
8. Esporto il backup, elimino tutti i dati, reimporto: tutto torna, allegati compresi.
9. Dopo aver pubblicato una modifica, l'app propone l'aggiornamento e dopo il tocco mostra la nuova versione.

## 12. Fuori dalla v1 (idee future)

- Altre regioni nelle Proposte (basta aggiungere le loro pagine allo script), e più mesi di calendario se il sito offre un elenco completo.
- (Fatto in dic 2026, vedi §4.8, con podistiche.it.) Idea originale: importazione automatica delle gare da garepodistiche.com o podistiche.it. L'app non può leggere direttamente quei siti (il browser lo blocca: CORS). Soluzione proposta, gratuita e senza server: un'azione automatica di GitHub (GitHub Actions) che una volta al giorno legge il calendario della Campania, salva un file `dati/calendario.json` nel repository e lo pubblica insieme all'app; l'app lo mostra in "Mi piacciono" con un pulsante "Aggiungi". Prima di farlo: verificare le condizioni d'uso dei due siti e accettare che, se cambiano grafica, l'importazione si rompe finché non la si sistema. Da fare dopo che la v1 funziona.
- Sincronizzazione tra più dispositivi.
- Collegamento con Strava o Garmin.
- Mappa delle gare.
- Esportazione `.ics` nel calendario (vedi §7.4, se non fatta nella v1).
