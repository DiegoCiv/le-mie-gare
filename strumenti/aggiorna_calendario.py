"""Aggiorna il calendario delle prossime gare in Campania da due siti:
podistiche.it e CorriCorri (corricorri.com).

Gira su GitHub Actions due volte al giorno (.github/workflows/calendario.yml) e scrive
dati/calendario.json, che l'app scarica a ogni apertura. Non fa parte dell'app: l'app
resta HTML/CSS/JS senza passaggi di build; questo e' solo il "postino" del calendario.

Come lavora, gentile con i siti:
- podistiche.it: legge la pagina della Campania e le sue varianti per distanza
  (?type=10km, ...), perche' ogni pagina mostra solo le prime gare;
- CorriCorri: legge il calendario della Campania, pagina per pagina (?pagina=2, ...);
- da quelle pagine prende i dati gia' ordinati (schema.org SportsEvent, in JSON-LD);
- apre la scheda di una gara solo se e' nuova o se non la controlla da 7 giorni,
  per avere luogo preciso, coordinate, prezzo e distanza;
- aspetta qualche secondo tra una richiesta e l'altra;
- salva solo i dati di fatto (nome, data, luogo, distanza, prezzo) e il link alla scheda.
Una gara presente su tutti e due i siti si tiene una volta sola (quella di podistiche.it).
Se un sito non risponde si tengono le sue gare dell'ultima volta.
Rispetta robots.txt di podistiche.it (consentite le pagine /gare/, vietate /api/ e /livewire/)
e di CorriCorri (consentito tutto tranne /admin/, /app/ e le ricerche ?cerca=).

Uso in locale:  python strumenti/aggiorna_calendario.py
Solo Python di base, nessuna libreria da installare.
"""

import html
import json
import re
import sys
import time
import unicodedata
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

CORRICORRI = 'https://www.corricorri.com'
CORRICORRI_REGIONE = f'{CORRICORRI}/calendario_corse_campania'
CORRICORRI_MAX_PAGINE = 12    # oggi sono 5 (12 gare a pagina, tutto l'anno)
KM_MINIMI = 4                 # percorsi piu' corti saltati se la stessa gara ne ha uno lungo (bambini, camminate)

FONTI = [
    {'nome': 'podistiche.it', 'link': PAGINA_REGIONE},
    {'nome': 'CorriCorri', 'link': CORRICORRI_REGIONE},
]

AGENTE = 'Pettorali/1.0 (calendario personale di gare podistiche; 2 letture al giorno)'
PAUSA_SECONDI = 2.5           # tra una richiesta e l'altra
GIORNI_RICONTROLLO = 7        # ogni quanto riaprire la scheda di una gara gia' nota
MAX_SCHEDE_PER_GIRO = 40      # tetto alle schede aperte in un solo giro
GIORNI_SENZA_AGGIORNAMENTI = 10  # se i siti non rispondono, errore (e mail) solo dopo tanti giorni fermo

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


def gara_da_evento(evento, tipo_pagina, scheda=None, faq='', pagina_scheda='',
                   identificativo=None, sito='podistiche.it', km=None, tipo=None):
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

    km = km or KM_PER_TIPO.get(tipo_pagina) or km_da(*testi)
    prezzo = numero((fonte.get('offers') or {}).get('price'))
    geo = luogo.get('geo') or {}
    tipo = tipo or TIPO_GARA_PER_TIPO.get(tipo_pagina, '')
    if not tipo:
        tipo = 'trail' if re.search(r'\btrail\b', ' '.join(testi), re.I) else 'strada'
    testo_tutto = ' '.join(testi).lower()
    competitiva = True if 'fidal' in testo_tutto else (False if 'non competitiva' in testo_tutto else None)
    stato_evento = str(fonte.get('eventStatus', ''))

    nome_luogo = pulisci(luogo.get('name'))
    via = pulisci(indirizzo.get('streetAddress'))
    citta = pulisci(indirizzo.get('addressLocality'))
    # il "luogo" che ripete solo il nome della citta' non dice niente di piu'
    ritrovo = via or ('' if nome_luogo.lower() in ('', 'ritrovo gara', citta.lower()) else nome_luogo)
    provincia = pulisci(indirizzo.get('addressRegion'))
    organizzatore = pulisci((fonte.get('organizer') or {}).get('name'))
    if organizzatore.lower() == citta.lower():
        organizzatore = ''  # CorriCorri a volte mette solo il nome del comune
    return {
        'id': identificativo or f'podistiche:{slug(evento["url"])}',
        'sito': sito,
        'nome': pulisci(fonte.get('name') or evento.get('name')),
        'data': data,
        'ora': ora,
        'citta': citta,
        'provincia': (provincia if re.fullmatch(r'[A-Z]{2}', provincia) else '')
                     or provincia_da(*testi) or provincia_in_pagina(pagina_scheda, citta),
        'luogo': ritrovo,
        'distanzaKm': round(km, 3) if km else None,
        'tipo': tipo,
        'competitiva': competitiva,
        # prezzo 0 nelle pagine elenco significa quasi sempre "non indicato"
        'prezzo': prezzo if prezzo else None,
        'organizzatore': organizzatore,
        'link': evento['url'],
        'lat': geo.get('latitude'),
        'lon': geo.get('longitude'),
        'annullata': 'Cancelled' in stato_evento or 'Postponed' in stato_evento,
    }


class Giro:
    """Cose comuni a tutto il giro: oggi, adesso, gare gia' note, schede aperte."""

    def __init__(self, gia_note):
        self.oggi = datetime.now(FUSO).date().isoformat()
        self.adesso = datetime.now(timezone.utc)
        self.gia_note = gia_note
        self.schede_aperte = 0

    def recente(self, nota):
        """True se la scheda di questa gara e' stata letta negli ultimi giorni."""
        controllata = nota and nota.get('controllata')
        return bool(controllata) and \
            datetime.fromisoformat(controllata) > self.adesso - timedelta(days=GIORNI_RICONTROLLO)

    def puo_aprire(self):
        return self.schede_aperte < MAX_SCHEDE_PER_GIRO


# ---------------------------------------------------------------- podistiche.it

def gare_podistiche(giro):
    gia_note = giro.gia_note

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
        raise RuntimeError('nessuna gara trovata: la pagina potrebbe essere cambiata')

    # 3. Schede delle gare nuove o da ricontrollare
    def data_nota(voce):
        """Data della gara: dall'elenco se c'e', altrimenti da quella gia' salvata ('' = ignota)."""
        url, (_, evento) = voce
        nota = gia_note.get(f'podistiche:{slug(url)}') or {}
        return (evento.get('startDate') or '')[:10] or nota.get('data') or ''

    gare = []
    # prima le gare con data nota (in ordine), poi quelle mai viste (data ignota)
    for voce in sorted(eventi.items(), key=lambda v: (data_nota(v) == '', data_nota(v))):
        url, (tipo, evento) = voce
        data_elenco = (evento.get('startDate') or '')[:10]
        data = data_nota(voce)
        if data and data < giro.oggi:
            continue
        identificativo = f'podistiche:{slug(url)}'
        nota = gia_note.get(identificativo)
        # se l'elenco non dice la data, ci si fida di quella salvata fino al prossimo ricontrollo
        stessa_data = nota and (not data_elenco or nota.get('data') == data_elenco)

        if nota and giro.recente(nota) and stessa_data:
            gare.append(nota)
            continue
        if not giro.puo_aprire():
            if nota:
                gare.append(nota)
            elif data_elenco:
                gare.append({**gara_da_evento(evento, tipo), 'controllata': None})
            # gara nuova senza data: la si legge al prossimo giro
            continue
        try:
            scheda, faq, pagina_scheda = evento_scheda(scarica(url))
            giro.schede_aperte += 1
        except Exception as errore:
            print(f'Attenzione: scheda {url} non letta ({errore})', file=sys.stderr)
            scheda, faq, pagina_scheda = None, '', ''
        if not scheda and not data_elenco:
            if nota:
                gare.append(nota)  # scheda non letta: si tengono i dati di prima
            continue
        gara = gara_da_evento(evento, tipo, scheda, faq, pagina_scheda)
        if not gara['data'] or gara['data'] < giro.oggi:
            continue
        gara['controllata'] = giro.adesso.isoformat(timespec='seconds') if scheda else (nota or {}).get('controllata')
        gare.append(gara)
    return gare


# ---------------------------------------------------------------- CorriCorri

def distanze_corricorri(testo):
    """Dalla risposta a "Quanto e' lunga?" (o dalla descrizione) i km dei percorsi,
    dal piu' lungo: "Sono previsti 2 percorsi: 10 km e 3 km" -> [10.0, 3.0].
    I percorsi molto corti si saltano se ce n'e' uno lungo (di solito bambini o camminate)."""
    km = []
    for trovato in re.finditer(r'(\d+(?:[.,]\d+)?)\s*km\b', testo or '', re.I):
        valore = numero(trovato.group(1))
        if valore and 0 < valore < 400 and valore not in km:
            km.append(valore)
    km.sort(reverse=True)
    if km and km[0] >= KM_MINIMI:
        km = [k for k in km if k >= KM_MINIMI]
    return km


def tipo_corricorri(*testi):
    testo = ' '.join(testi).lower()
    if 'montagna' in testo or 'sky' in testo:
        return 'montagna'
    if 'trail' in testo:
        return 'trail'
    if 'campestre' in testo or 'cross' in testo:
        return 'cross'
    return 'strada'


def faq_corricorri(scheda_pagina):
    """Le risposte delle domande frequenti della scheda, per domanda (minuscola)."""
    risposte = {}
    for nodo in nodi(blocchi_json_ld(scheda_pagina)):
        if nodo.get('@type') == 'FAQPage':
            for domanda in nodo.get('mainEntity', []):
                risposte[pulisci(domanda.get('name')).lower()] = \
                    pulisci(re.sub(r'<[^>]+>', ' ', str(domanda.get('acceptedAnswer', {}).get('text', ''))))
    return risposte


def gare_da_corricorri(evento, scheda=None, pagina_scheda=''):
    """Una gara per ogni percorso. Il percorso piu' lungo tiene l'id semplice
    ("corricorri:forio_in_corsa-14633"), gli altri hanno i km in fondo ("...@3km")."""
    base = f'corricorri:{slug(evento["url"])}'
    faq = faq_corricorri(pagina_scheda) if pagina_scheda else {}
    lunghezza = next((r for d, r in faq.items() if 'quanto' in d and 'lung' in d), '')
    # senza scheda: la distanza tra parentesi nella descrizione dell'elenco, "competitiva (10 km)"
    tra_parentesi = ' '.join(re.findall(r'\(([^)]*\bkm\b[^)]*)\)', pulisci(evento.get('description'))))
    km = distanze_corricorri(lunghezza) or distanze_corricorri(tra_parentesi)
    tipo = tipo_corricorri(str((scheda or {}).get('keywords', '')), lunghezza, evento.get('name', ''))
    gare = []
    for posizione, k in enumerate(km or [None]):
        identificativo = base if posizione == 0 else f'{base}@{str(k).rstrip("0").rstrip(".").replace(".", ",")}km'
        gare.append(gara_da_evento(evento, '', scheda, ' '.join(faq.values()), pagina_scheda,
                                   identificativo=identificativo, sito='CorriCorri', km=k, tipo=tipo))
    return gare


def eventi_corricorri():
    """Tutte le gare del calendario della Campania, pagina per pagina."""
    eventi, visti = [], set()
    for numero_pagina in range(1, CORRICORRI_MAX_PAGINE + 1):
        url = CORRICORRI_REGIONE if numero_pagina == 1 else f'{CORRICORRI_REGIONE}?pagina={numero_pagina}'
        nuovi = [e for e in eventi_elenco(scarica(url)) if e.get('url', '').startswith(CORRICORRI)]
        nuovi = [e for e in nuovi if e['url'] not in visti]
        if not nuovi:
            break  # dopo l'ultima pagina il sito ripete l'ultima: niente di nuovo, si smette
        for evento in nuovi:
            visti.add(evento['url'])
            eventi.append(evento)
    if not eventi:
        raise RuntimeError('nessuna gara trovata: la pagina potrebbe essere cambiata')
    return eventi


def gare_corricorri(giro):
    gia_note = giro.gia_note
    gare = []
    for evento in sorted(eventi_corricorri(), key=lambda e: e.get('startDate') or ''):
        data_elenco = (evento.get('startDate') or '')[:10]
        if not data_elenco or data_elenco < giro.oggi:
            continue
        base = f'corricorri:{slug(evento["url"])}'
        nota = gia_note.get(base)
        # le altre distanze della stessa gara, salvate l'ultima volta
        note = [g for i, g in gia_note.items() if i == base or i.startswith(base + '@')]

        if nota and giro.recente(nota) and nota.get('data') == data_elenco:
            gare.extend(note)
            continue
        if not giro.puo_aprire():
            if note:
                gare.extend(note)
            else:
                gare.extend({**g, 'controllata': None} for g in gare_da_corricorri(evento))
            continue
        try:
            pagina_scheda = scarica(evento['url'])
            giro.schede_aperte += 1
            scheda = next((n for n in nodi(blocchi_json_ld(pagina_scheda)) if n.get('@type') == 'SportsEvent'), None)
        except Exception as errore:
            print(f'Attenzione: scheda {evento["url"]} non letta ({errore})', file=sys.stderr)
            pagina_scheda, scheda = '', None
        if not scheda and note:
            gare.extend(note)  # scheda non letta: si tengono i dati di prima
            continue
        controllata = giro.adesso.isoformat(timespec='seconds') if scheda else None
        for gara in gare_da_corricorri(evento, scheda, pagina_scheda):
            if gara['data'] and gara['data'] >= giro.oggi:
                gare.append({**gara, 'controllata': controllata})
    return gare


# ---------------------------------------------------------------- unione

def chiave_citta(citta):
    """"Sant’Angelo a Cupolo" e "Sant'Angelo a Cupolo" -> "santangeloacupolo"."""
    testo = unicodedata.normalize('NFKD', citta or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', testo)


PAROLE_VUOTE = {'del', 'della', 'delle', 'dei', 'di', 'da', 'la', 'il', 'lo', 'le', 'gli', 'per', 'con',
                'in', 'a', 'e', 'citta', 'memorial', 'trofeo', 'edizione', 'corsa', 'gara', 'podistica'}


def parole_nome(nome):
    """Le parole che contano nel nome: senza numeri, edizioni (XI, 12^, 11ª), anni e parole vuote.
    "XI LA CLASSICA D'INVERNO" e "11ª La Classica d'Inverno" -> {"classica", "inverno"}."""
    testo = unicodedata.normalize('NFKD', nome or '').encode('ascii', 'ignore').decode().lower()
    parole = set(re.findall(r'[a-z]{3,}', testo))
    romani = {p for p in parole if re.fullmatch(r'[ivxlc]+', p)}
    return parole - PAROLE_VUOTE - romani


def nomi_simili(a, b):
    pa, pb = parole_nome(a), parole_nome(b)
    return bool(pa and pb) and len(pa & pb) / len(pa | pb) >= 0.5


def stessa_distanza(a, b):
    if not a or not b:
        return True
    return abs(a - b) <= max(0.6, 0.06 * max(a, b))


def stessa_gara(a, b):
    """Stessa data e distanza compatibile, e poi stessa citta' oppure (i due siti a volte
    scrivono comuni vicini diversi) stessa provincia e nome quasi uguale."""
    if a['data'] != b['data'] or not stessa_distanza(a['distanzaKm'], b['distanzaKm']):
        return False
    if chiave_citta(a['citta']) == chiave_citta(b['citta']):
        return True
    stessa_provincia = not a['provincia'] or not b['provincia'] or a['provincia'] == b['provincia']
    return stessa_provincia and nomi_simili(a['nome'], b['nome'])


def togli_doppioni(principali, altre):
    """Le gare di `altre` che sono gia' in `principali` si tolgono: resta quella di podistiche.it."""
    per_giorno = {}
    for gara in principali:
        per_giorno.setdefault(gara['data'], []).append(gara)
    return [gara for gara in altre
            if not any(stessa_gara(gara, p) for p in per_giorno.get(gara['data'], []))]


def togli_percorsi_corti(gare):
    """Il percorso corto di una gara (es. la "Corsa di Santo Stefano" di 10 km e la sua da 2 km,
    che podistiche.it mette come due gare) non e' una gara in piu': si tiene solo quella lunga.
    Stessa gara = stesso giorno, stessa citta' e nome quasi uguale.
    Restituisce (gare da tenere, percorsi corti tolti)."""
    def corta(gara):
        return bool(gara['distanzaKm']) and gara['distanzaKm'] < KM_MINIMI

    tenute, tolte = [], []
    for gara in gare:
        sorella_lunga = corta(gara) and any(
            altra is not gara and altra['data'] == gara['data']
            and (altra['distanzaKm'] or 0) >= KM_MINIMI
            and chiave_citta(altra['citta']) == chiave_citta(gara['citta'])
            and nomi_simili(altra['nome'], gara['nome'])
            for altra in gare)
        (tolte if sorella_lunga else tenute).append(gara)
    return tenute, tolte


def main():
    precedente = {}
    if FILE_USCITA.exists():
        try:
            precedente = json.loads(FILE_USCITA.read_text(encoding='utf-8'))
        except json.JSONDecodeError:
            precedente = {}
    # copie: le gare riusate si possono ritoccare senza cambiare il "prima" del confronto finale
    gia_note = {g['id']: dict(g) for g in precedente.get('gare', []) + precedente.get('doppioni', [])}
    giro = Giro(gia_note)

    def di_prima(prefisso):
        """Le gare future di un sito salvate l'ultima volta (se oggi il sito non risponde)."""
        return [g for g in gia_note.values() if g['id'].startswith(prefisso) and g.get('data', '') >= giro.oggi]

    falliti = []
    try:
        podistiche = gare_podistiche(giro)
    except Exception as errore:
        print(f'::warning::podistiche.it non letto ({errore}): tengo le gare di prima.', file=sys.stderr)
        podistiche, falliti = di_prima('podistiche:'), falliti + ['podistiche.it']
    try:
        corricorri = gare_corricorri(giro)
    except Exception as errore:
        print(f'::warning::CorriCorri non letto ({errore}): tengo le gare di prima.', file=sys.stderr)
        corricorri, falliti = di_prima('corricorri:'), falliti + ['CorriCorri']
    if len(falliti) == 2:
        # Capita ogni tanto che i siti non rispondano bene ai server di GitHub, e il giro dopo
        # vanno di nuovo: allora solo un avviso, senza errore (l'errore manda una mail ogni volta).
        # Se pero' il calendario e' fermo da troppi giorni, il problema e' vero: errore e mail.
        try:
            ultimo = datetime.fromisoformat(precedente['aggiornatoIl'])
        except (KeyError, TypeError, ValueError):
            ultimo = None
        if ultimo and giro.adesso - ultimo < timedelta(days=GIORNI_SENZA_AGGIORNAMENTI):
            print('::warning::Nessuno dei due siti ha risposto: file non modificato, riprovo al prossimo giro.',
                  file=sys.stderr)
            return
        print(f'Nessuno dei due siti ha risposto e il calendario e\' fermo da piu\' di '
              f'{GIORNI_SENZA_AGGIORNAMENTI} giorni: file non modificato.', file=sys.stderr)
        sys.exit(1)

    solo_corricorri = togli_doppioni(podistiche, corricorri)
    # i doppioni si ricordano a parte (l'app non li usa): cosi' la loro scheda non si riapre a ogni giro
    doppioni = [g for g in corricorri if g not in solo_corricorri]
    gare, corti = togli_percorsi_corti(podistiche + solo_corricorri)
    doppioni += corti
    podistiche_tenute = sum(1 for g in gare if g['id'].startswith('podistiche:'))
    for gara in gare:
        # le gare salvate prima di CorriCorri non avevano il sito
        gara.setdefault('sito', 'CorriCorri' if gara['id'].startswith('corricorri:') else 'podistiche.it')
        # un "luogo di ritrovo" che ripete solo la citta' non dice niente di piu'
        if gara.get('luogo') and gara['luogo'].lower() == (gara.get('citta') or '').lower():
            gara['luogo'] = ''

    # Provincia mancante: se un'altra gara nella stessa citta' ce l'ha, si usa quella
    province = {g['citta'].lower(): g['provincia'] for g in gare if g['provincia'] and g['citta']}
    for gara in gare:
        if not gara['provincia']:
            gara['provincia'] = province.get(gara['citta'].lower(), '')

    gare.sort(key=lambda g: (g['data'], g['ora'] or '99', g['nome'], g['id']))

    # Scrive il file solo se le gare sono cambiate (cosi' non si creano commit inutili)
    doppioni.sort(key=lambda g: (g['data'], g['id']))
    if gare == precedente.get('gare') and doppioni == precedente.get('doppioni', []):
        print(f'Nessuna novita\' ({len(gare)} gare).')
        return
    uscita = {
        'fonte': 'podistiche.it e CorriCorri',
        'fonteLink': PAGINA_REGIONE,
        'fonti': FONTI,
        'regione': REGIONE,
        'aggiornatoIl': giro.adesso.isoformat(timespec='seconds'),
        'gare': gare,
        'doppioni': doppioni,
    }
    FILE_USCITA.parent.mkdir(parents=True, exist_ok=True)
    FILE_USCITA.write_text(json.dumps(uscita, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'Calendario aggiornato: {len(gare)} gare ({podistiche_tenute} da podistiche.it, '
          f'{len(gare) - podistiche_tenute} solo su CorriCorri; percorsi corti tolti: {len(corti)}), '
          f'{giro.schede_aperte} schede aperte.')


if __name__ == '__main__':
    main()
