"""Aggiorna il calendario delle prossime gare in Campania da podistiche.it.

Gira su GitHub Actions due volte al giorno (.github/workflows/calendario.yml) e scrive
dati/calendario.json, che l'app scarica a ogni apertura. Non fa parte dell'app: l'app
resta HTML/CSS/JS senza passaggi di build; questo e' solo il "postino" del calendario.

Come lavora, gentile con il sito:
- legge la pagina della Campania e le sue varianti per distanza (?type=10km, ...): una
  decina di richieste, perche' ogni pagina mostra solo le prime gare;
- da quelle pagine prende i dati gia' ordinati (schema.org SportsEvent, in JSON-LD);
- apre la scheda di una gara solo se e' nuova o se non la controlla da 7 giorni,
  per avere luogo preciso, coordinate, prezzo e distanza;
- aspetta qualche secondo tra una richiesta e l'altra;
- salva solo i dati di fatto (nome, data, luogo, distanza, prezzo) e il link alla scheda.
Rispetta robots.txt di podistiche.it (consentite le pagine /gare/, vietate /api/ e /livewire/).

Uso in locale:  python strumenti/aggiorna_calendario.py
Solo Python di base, nessuna libreria da installare.
"""

import html
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
    FUSO = ZoneInfo('Europe/Rome')
except Exception:  # Windows senza il pacchetto tzdata: basta l'ora italiana invernale
    FUSO = timezone(timedelta(hours=1))

SITO = 'https://podistiche.it'
PAGINA_REGIONE = f'{SITO}/gare/campania'
REGIONE = 'Campania'
FILE_USCITA = Path(__file__).resolve().parent.parent / 'dati' / 'calendario.json'

AGENTE = 'Pettorali/1.0 (calendario personale di gare podistiche; 2 letture al giorno)'
PAUSA_SECONDI = 2.5           # tra una richiesta e l'altra
GIORNI_RICONTROLLO = 7        # ogni quanto riaprire la scheda di una gara gia' nota
MAX_SCHEDE_PER_GIRO = 40      # tetto alle schede aperte in un solo giro

# Distanza nota dalla pagina "per tipo"
KM_PER_TIPO = {
    '5km': 5, '10km': 10, '10miles': 16.093, '30km': 30,
    'half_marathon': 21.097, 'marathon': 42.195,
}
TIPO_GARA_PER_TIPO = {'sky': 'montagna', 'trail': 'trail'}


def scarica(url):
    """Scarica una pagina come testo (con una pausa prima, per non disturbare il sito)."""
    time.sleep(PAUSA_SECONDI)
    richiesta = urllib.request.Request(url, headers={'User-Agent': AGENTE, 'Accept-Language': 'it'})
    with urllib.request.urlopen(richiesta, timeout=30) as risposta:
        return risposta.read().decode('utf-8', errors='replace')


def blocchi_json_ld(pagina):
    """Tutti i blocchi <script type="application/ld+json"> della pagina, gia' decodificati."""
    blocchi = []
    for trovato in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', pagina, re.S):
        try:
            blocchi.append(json.loads(trovato.group(1)))
        except json.JSONDecodeError:
            pass
    return blocchi


def nodi(blocchi):
    """Appiattisce i blocchi JSON-LD (anche quelli con "@graph") in un elenco di oggetti."""
    for blocco in blocchi:
        if isinstance(blocco, dict) and '@graph' in blocco:
            yield from blocco['@graph']
        elif isinstance(blocco, list):
            yield from blocco
        else:
            yield blocco


def eventi_elenco(pagina):
    """Le gare di una pagina elenco, dall'ItemList. Due formati:
    - vecchio: ogni elemento contiene un SportsEvent completo (con data, luogo, ...);
    - nuovo (da dicembre 2026): ogni ListItem ha solo nome e link; il resto si legge
      dalla scheda della gara."""
    eventi = []
    for nodo in nodi(blocchi_json_ld(pagina)):
        if nodo.get('@type') == 'ItemList':
            for elemento in nodo.get('itemListElement', []):
                evento = elemento.get('item')
                if isinstance(evento, dict) and evento.get('@type') == 'SportsEvent' and evento.get('url'):
                    eventi.append(evento)
                elif '/gare/' in str(elemento.get('url', '')):
                    eventi.append({'url': elemento['url'], 'name': elemento.get('name', '')})
    return eventi


def evento_scheda(pagina):
    """Dalla scheda di una gara: l'evento, il testo delle domande frequenti (distanza, prezzo)
    e la pagina stessa (dove la citta' compare con la provincia, es. "Melito di Napoli (NA)")."""
    evento, faq = None, ''
    for nodo in nodi(blocchi_json_ld(pagina)):
        if nodo.get('@type') == 'SportsEvent' and evento is None:
            evento = nodo
        elif nodo.get('@type') == 'FAQPage':
            faq = ' '.join(
                f"{d.get('name', '')} {d.get('acceptedAnswer', {}).get('text', '')}"
                for d in nodo.get('mainEntity', [])
            )
    return evento, faq, pagina


def pulisci(testo):
    return re.sub(r'\s+', ' ', html.unescape(str(testo or ''))).strip()


def numero(testo):
    try:
        return float(str(testo).replace(',', '.'))
    except (TypeError, ValueError):
        return None


def provincia_da(*testi):
    """"... a Nola (NA): ..." -> "NA"."""
    for testo in testi:
        trovata = re.search(r'\(([A-Z]{2})\)', testo or '')
        if trovata:
            return trovata.group(1)
    return ''


def km_da(*testi):
    """"percorso di 10 km" / "gara di 21,1 km" -> 10.0 / 21.1 (il primo che trova)."""
    for testo in testi:
        trovato = re.search(r'(?:percorso|gara|distanza)\s+di\s+(\d+(?:[.,]\d+)?)\s*km', testo or '', re.I)
        if trovato:
            return numero(trovato.group(1))
    return None


def slug(url):
    return url.rstrip('/').rsplit('/', 1)[-1]


def provincia_in_pagina(pagina, citta):
    """Cerca "Citta' (XX)" nel testo della scheda."""
    if not pagina or not citta:
        return ''
    trovata = re.search(re.escape(html.escape(citta, quote=False)) + r'\s*\(([A-Z]{2})\)', pagina) \
        or re.search(re.escape(citta) + r'\s*\(([A-Z]{2})\)', pagina)
    return trovata.group(1) if trovata else ''


def gara_da_evento(evento, tipo_pagina, scheda=None, faq='', pagina_scheda=''):
    """Trasforma l'evento schema.org nella forma che usa l'app."""
    fonte = scheda or evento
    inizio = fonte.get('startDate') or evento.get('startDate') or ''
    data, ora = inizio[:10], inizio[11:16]
    if ora == '00:00':
        ora = ''  # ora non indicata
    luogo = fonte.get('location', {}) or {}
    indirizzo = luogo.get('address', {}) or {}
    descrizione = pulisci(evento.get('description'))
    descrizione_scheda = pulisci((scheda or {}).get('description'))
    testi = (descrizione_scheda, descrizione, pulisci(faq))

    km = KM_PER_TIPO.get(tipo_pagina) or km_da(*testi)
    prezzo = numero((fonte.get('offers') or {}).get('price'))
    geo = luogo.get('geo') or {}
    tipo = TIPO_GARA_PER_TIPO.get(tipo_pagina, '')
    if not tipo:
        tipo = 'trail' if re.search(r'\btrail\b', ' '.join(testi), re.I) else 'strada'
    testo_tutto = ' '.join(testi).lower()
    competitiva = True if 'fidal' in testo_tutto else (False if 'non competitiva' in testo_tutto else None)
    stato_evento = str(fonte.get('eventStatus', ''))

    nome_luogo = pulisci(luogo.get('name'))
    via = pulisci(indirizzo.get('streetAddress'))
    ritrovo = via or ('' if nome_luogo.lower() in ('', 'ritrovo gara') else nome_luogo)

    citta = pulisci(indirizzo.get('addressLocality'))
    return {
        'id': f'podistiche:{slug(evento["url"])}',
        'nome': pulisci(fonte.get('name') or evento.get('name')),
        'data': data,
        'ora': ora,
        'citta': citta,
        'provincia': provincia_da(*testi) or provincia_in_pagina(pagina_scheda, citta),
        'luogo': ritrovo,
        'distanzaKm': round(km, 3) if km else None,
        'tipo': tipo,
        'competitiva': competitiva,
        # prezzo 0 nelle pagine elenco significa quasi sempre "non indicato"
        'prezzo': prezzo if prezzo else None,
        'organizzatore': pulisci((fonte.get('organizer') or {}).get('name')),
        'link': evento['url'],
        'lat': geo.get('latitude'),
        'lon': geo.get('longitude'),
        'annullata': 'Cancelled' in stato_evento or 'Postponed' in stato_evento,
    }


def main():
    oggi = datetime.now(FUSO).date().isoformat()
    adesso = datetime.now(timezone.utc)

    precedente = {}
    if FILE_USCITA.exists():
        try:
            precedente = json.loads(FILE_USCITA.read_text(encoding='utf-8'))
        except json.JSONDecodeError:
            precedente = {}
    gia_note = {g['id']: g for g in precedente.get('gare', [])}

    # 1. Pagina della regione e varianti per distanza
    pagina = scarica(PAGINA_REGIONE)
    tipi = sorted(set(re.findall(r'href="https://podistiche\.it/gare/campania\?type=([a-z0-9_]+)"', pagina)))
    pagine = [('', pagina)]
    for tipo in tipi:
        try:
            pagine.append((tipo, scarica(f'{PAGINA_REGIONE}?type={tipo}')))
        except Exception as errore:  # una pagina che non risponde non ferma tutto
            print(f'Attenzione: pagina {tipo} non letta ({errore})', file=sys.stderr)

    # 2. Unisce le gare trovate (la stessa gara puo' comparire in piu' pagine)
    eventi = {}
    for tipo, testo in pagine:
        for evento in eventi_elenco(testo):
            url = evento['url']
            if url not in eventi or (tipo and not eventi[url][0]):
                eventi[url] = (tipo, evento)
    if not eventi:
        print('Nessuna gara trovata: la pagina potrebbe essere cambiata. File non modificato.', file=sys.stderr)
        sys.exit(1)

    # 3. Schede delle gare nuove o da ricontrollare
    def data_nota(voce):
        """Data della gara: dall'elenco se c'e', altrimenti da quella gia' salvata ('' = ignota)."""
        url, (_, evento) = voce
        nota = gia_note.get(f'podistiche:{slug(url)}') or {}
        return (evento.get('startDate') or '')[:10] or nota.get('data') or ''

    gare, schede_aperte = [], 0
    # prima le gare con data nota (in ordine), poi quelle mai viste (data ignota)
    for voce in sorted(eventi.items(), key=lambda v: (data_nota(v) == '', data_nota(v))):
        url, (tipo, evento) = voce
        data_elenco = (evento.get('startDate') or '')[:10]
        data = data_nota(voce)
        if data and data < oggi:
            continue
        identificativo = f'podistiche:{slug(url)}'
        nota = gia_note.get(identificativo)
        controllata = nota and nota.get('controllata')
        recente = controllata and datetime.fromisoformat(controllata) > adesso - timedelta(days=GIORNI_RICONTROLLO)
        # se l'elenco non dice la data, ci si fida di quella salvata fino al prossimo ricontrollo
        stessa_data = nota and (not data_elenco or nota.get('data') == data_elenco)

        if nota and recente and stessa_data:
            gare.append(nota)
            continue
        if schede_aperte >= MAX_SCHEDE_PER_GIRO:
            if nota:
                gare.append(nota)
            elif data_elenco:
                gare.append({**gara_da_evento(evento, tipo), 'controllata': None})
            # gara nuova senza data: la si legge al prossimo giro
            continue
        try:
            scheda, faq, pagina_scheda = evento_scheda(scarica(url))
            schede_aperte += 1
        except Exception as errore:
            print(f'Attenzione: scheda {url} non letta ({errore})', file=sys.stderr)
            scheda, faq, pagina_scheda = None, '', ''
        if not scheda and not data_elenco:
            if nota:
                gare.append(nota)  # scheda non letta: si tengono i dati di prima
            continue
        gara = gara_da_evento(evento, tipo, scheda, faq, pagina_scheda)
        if not gara['data'] or gara['data'] < oggi:
            continue
        gara['controllata'] = adesso.isoformat(timespec='seconds') if scheda else (nota or {}).get('controllata')
        gare.append(gara)

    # 4. Provincia mancante: se un'altra gara nella stessa citta' ce l'ha, si usa quella
    province = {g['citta'].lower(): g['provincia'] for g in gare if g['provincia'] and g['citta']}
    for gara in gare:
        if not gara['provincia']:
            gara['provincia'] = province.get(gara['citta'].lower(), '')

    gare.sort(key=lambda g: (g['data'], g['ora'] or '99', g['nome']))

    # 5. Scrive il file solo se le gare sono cambiate (cosi' non si creano commit inutili)
    if gare == precedente.get('gare'):
        print(f'Nessuna novita\' ({len(gare)} gare).')
        return
    uscita = {
        'fonte': 'podistiche.it',
        'fonteLink': PAGINA_REGIONE,
        'regione': REGIONE,
        'aggiornatoIl': adesso.isoformat(timespec='seconds'),
        'gare': gare,
    }
    FILE_USCITA.parent.mkdir(parents=True, exist_ok=True)
    FILE_USCITA.write_text(json.dumps(uscita, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'Calendario aggiornato: {len(gare)} gare, {schede_aperte} schede aperte.')


if __name__ == '__main__':
    main()
