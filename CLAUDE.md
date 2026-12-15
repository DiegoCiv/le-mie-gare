# CLAUDE.md – Pettorali

Istruzioni per Claude in questo progetto. Le specifiche complete sono in `SPECIFICHE.md`: leggile prima di scrivere codice e seguile. Se qualcosa non è chiaro o va in conflitto, chiedi all'utente.

## Chi è l'utente

- L'utente è un podista tesserato FIDAL, usa un iPhone e sviluppa su **Windows** con VS Code.
- Non è uno sviluppatore esperto: spiega i passaggi in italiano semplice, un comando alla volta, e di' sempre cosa deve aspettarsi di vedere.
- Rispondi e scrivi commenti nel codice **in italiano**. Nomi di variabili e funzioni in italiano o inglese, ma coerenti in tutto il progetto (preferenza: italiano per i dati del dominio, es. `gara`, `iscrizione`, `scadenza`).

## Cosa stiamo costruendo

**Pettorali**: una PWA personale per tracciare gare podistiche (in programma: in calendario e mi piacciono; medagliere; statistiche), installata sulla Home dell'iPhone e pubblicata su GitHub Pages. Dati solo locali in IndexedDB, nessun server.

## Stack e regole tecniche

- **HTML + CSS + JavaScript vanilla** con moduli ES (`<script type="module">`).
- **Nessun passaggio di build**: niente npm, Node, bundler, TypeScript, framework. I file che scriviamo sono esattamente quelli pubblicati.
- **Nessuna dipendenza esterna da CDN** né Google Fonts. Se serve davvero una piccola libreria, copiala nella cartella `vendor/` e chiedi prima all'utente.
- IndexedDB con un piccolo wrapper scritto da noi (`js/db.js`) basato su Promise.
- **Percorsi sempre relativi** (`./js/app.js`, non `/js/app.js`): l'app gira in un sottopercorso di GitHub Pages.
- Date salvate come stringhe `YYYY-MM-DD`; mai calcoli con `new Date("YYYY-MM-DD")` senza tener conto del fuso (usa funzioni di utilità in `js/date.js` che lavorano in ora locale).
- Formattazione italiana con `Intl.DateTimeFormat('it-IT')` e `Intl.NumberFormat('it-IT')`.
- Mobile first, pensato per iPhone (Safari). Testo input ≥16 px, aree tocco ≥44 px, aree sicure con `env(safe-area-inset-*)`, tema chiaro/scuro automatico.
- Interfaccia a schede con una sola pagina (`index.html`) e navigazione gestita in JS con hash (`#/in-programma`, `#/gara/ID`, ecc.), così il tasto "indietro" funziona.

## Struttura cartelle prevista

```
/
├── index.html
├── manifest.webmanifest
├── sw.js                  # service worker (deve stare nella radice)
├── css/
│   └── style.css
├── js/
│   ├── app.js             # avvio, router, schede
│   ├── db.js              # IndexedDB: gare, allegati, impostazioni
│   ├── date.js            # utilità date e formattazione
│   ├── stats.js           # record personali e statistiche
│   ├── scadenze.js        # colori scadenza e riquadro avvisi
│   ├── allegati.js        # aggiunta, ridimensionamento foto, apertura file
│   ├── backup.js          # esporta / importa JSON
│   └── views/             # una vista per schermata
├── icons/                 # icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
├── dati/
│   └── calendario.json    # prossime gare in Campania, scritto da GitHub Actions (non a mano)
├── strumenti/
│   └── aggiorna_calendario.py  # legge podistiche.it; NON fa parte dell'app (gira su GitHub)
├── .github/workflows/
│   └── calendario.yml     # esegue lo script due volte al giorno e salva dati/calendario.json
├── SPECIFICHE.md
├── CLAUDE.md
└── privato/               # dati personali, ESCLUSA da Git (.gitignore)
```

Lo script in `strumenti/` è l'unica eccezione alla regola "niente build": gira su GitHub, non nel telefono, e usa solo Python di base (nessuna libreria). L'app non dipende da lui: legge solo il file `dati/calendario.json`.

**Il repository è pubblico.** Nei file che finiscono su GitHub non scrivere mai dati personali dell'utente: nome, società, gare corse, tempi. Questi stanno solo in `privato/` (esclusa da Git) o nell'app sul telefono.

Puoi adattarla se serve, ma spiega il motivo.

## Service worker

- Strategia cache-first con elenco esplicito dei file da precaricare.
- Costante `VERSIONE` (es. `"pettorali-v5"`) in `sw.js`: **incrementala a ogni modifica dei file dell'app** e ricorda all'utente che serve per vedere l'aggiornamento sull'iPhone.
- Elimina le cache vecchie in `activate`. Mostra nell'app un avviso "Nuova versione disponibile" con aggiornamento al tocco.

## Modo di lavorare

1. Procedi **per piccoli passi** che si possono provare subito: prima lo scheletro (schede vuote + manifest + service worker + icone provvisorie), poi database e modulo gara, poi le singole schermate, poi statistiche, allegati e backup.
2. Alla fine di ogni passo: elenca i file toccati, spiega come provarlo in locale e proponi il messaggio di commit.
3. Prova in locale con l'estensione **Live Server** di VS Code (oppure `python -m http.server 8000` se Python è installato). Ricorda che il service worker funziona solo su `localhost` o `https`.
4. Non toccare mai i dati dell'utente in modo distruttivo senza conferma nell'interfaccia (eliminazioni, import "sostituisci tutto").
5. Le icone provvisorie si possono generare come SVG/PNG semplici (es. un omino che corre o un pettorale con "G"); l'utente potrà sostituirle. Le icone attuali (due pettorali gialli su blu notte, con la "P") hanno il sorgente in `icons/icon.svg`.
6. Le funzioni iOS meno sicure (apertura PDF da blob in modalità standalone, `navigator.share` con file, `setAppBadge`) vanno scritte con rilevamento della funzione e alternativa, e segnalate all'utente come "da provare sull'iPhone".

## Comandi Git utili (Windows, terminale di VS Code)

```
git status
git add .
git commit -m "messaggio"
git push
```

Dopo il `push`, GitHub Pages aggiorna il sito in 1–2 minuti.
