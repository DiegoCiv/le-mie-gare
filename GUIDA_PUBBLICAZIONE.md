# Guida passo passo: dal PC Windows all'iPhone

Questa guida si fa una volta sola; dopo, per aggiornare l'app basta un `push`.

## Parte 1 – Preparare il PC (una volta)

1. **Installa Git per Windows**: vai su https://git-scm.com/download/win, scarica e installa lasciando le opzioni predefinite.
2. **Configura il tuo nome in Git**: apri VS Code, menu *Terminale → Nuovo terminale*, e scrivi (con i tuoi dati):
   ```
   git config --global user.name "il-tuo-nome-utente-github"
   git config --global user.email "la-tua-email-di-github"
   ```
3. **Estensione Live Server**: in VS Code apri la barra *Estensioni* (icona dei quadratini a sinistra), cerca "Live Server" (di Ritwick Dey) e installala. Serve a provare l'app sul PC.

## Parte 2 – Creare il repository su GitHub

1. Vai su https://github.com e accedi.
2. In alto a destra: **+ → New repository**.
3. Nome: `le-mie-gare` (sarà anche parte dell'indirizzo dell'app).
4. Visibilità: **Public**. Con l'account gratuito GitHub Pages funziona solo con i repository pubblici. Non è un problema: nel repository c'è solo il codice, **i tuoi dati restano sul telefono**.
5. Spunta **Add a README file** e premi **Create repository**.

## Parte 3 – Portare il progetto in VS Code

1. Nella pagina del repository premi il pulsante verde **Code** e copia l'indirizzo HTTPS (finisce con `.git`).
2. In VS Code: *Visualizza → Riquadro comandi* (Ctrl+Maiusc+P), scrivi **Git: Clone**, incolla l'indirizzo, scegli una cartella (es. `Documenti\Progetti`). Se chiede di accedere a GitHub, accetta: si apre il browser per il login.
3. Apri la cartella clonata quando VS Code lo propone.
4. Copia dentro la cartella i file **CLAUDE.md** e **SPECIFICHE.md** che ti ho dato.
5. Apri Claude in VS Code e incolla il messaggio che trovi in **PRIMO_MESSAGGIO.md**.

## Parte 4 – Provare sul PC

1. Quando Claude ha creato i primi file, clic destro su `index.html` → **Open with Live Server**.
2. Si apre il browser su un indirizzo tipo `http://127.0.0.1:5500`. Per simulare l'iPhone: tasto F12 → icona del telefono (modalità dispositivo) → scegli un iPhone.

## Parte 5 – Pubblicare su GitHub Pages

1. Nel terminale di VS Code:
   ```
   git add .
   git commit -m "Prima versione"
   git push
   ```
   (In alternativa usa la scheda *Controllo del codice sorgente* a sinistra: scrivi il messaggio, **Commit**, poi **Sincronizza**.)
2. Su GitHub, nel repository: **Settings → Pages** (menu a sinistra).
3. In *Build and deployment*: Source = **Deploy from a branch**, Branch = **main**, cartella **/ (root)**, poi **Save**.
4. Dopo 1–2 minuti in cima alla pagina compare l'indirizzo: `https://TUO-UTENTE.github.io/le-mie-gare/`.

## Parte 6 – Installare sull'iPhone

1. Apri **Safari** (deve essere Safari) e vai all'indirizzo di sopra.
2. Tocca il pulsante **Condividi** (quadrato con la freccia in su; nelle versioni recenti di iOS può essere dentro il menu "…").
3. Scorri e tocca **Aggiungi alla schermata Home**. Se vedi l'opzione "Apri come app web", lasciala attiva.
4. Tocca **Aggiungi**. L'icona "Pettorali" compare sulla Home e si apre a schermo intero, come un'app.

## Aggiornare l'app in futuro

1. Fai le modifiche con Claude in VS Code (ricordagli di aumentare la versione in `sw.js`).
2. `git add .` → `git commit -m "cosa ho cambiato"` → `git push`.
3. Aspetta 1–2 minuti, apri l'app sull'iPhone: comparirà "Nuova versione disponibile", toccalo. Se non compare, chiudi l'app dal multitasking e riaprila.

## Due regole d'oro sui dati

- **Fai il backup** ogni tanto (Impostazioni → Esporta backup) e salvalo in File / iCloud Drive. L'app te lo ricorderà dopo 30 giorni.
- **Non eliminare l'icona dalla Home** senza un backup: su iPhone, togliendo la web app si cancellano anche i suoi dati.
