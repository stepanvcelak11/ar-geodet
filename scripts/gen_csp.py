#!/usr/bin/env python3
"""PRAVIDLO ZABEZPEČENÍ (Content-Security-Policy) v index.html — v461.

Proč: GitHub Pages neumí posílat hlavičky, pravidlo proto stojí v <meta> hned za <meta charset>.
Co hlídá (i kdyby se do stránky dostal cizí kód, třeba v názvu bodu z cizího souboru):
  · script-src-elem — spustí se jen soubory appky a vložené skripty z index.html (otisk sha256),
  · script-src-attr — příkaz v onclick/onchange/… jen když je v kódu slovo od slova (otisk),
  · connect-src     — data smí odejít jen na adresy, které appka zná (sbírají se z js/, sw.js),
  · object-src, base-uri, form-action — vypnuté.
⚠ script-src samo nechává 'unsafe-inline': telefony před iOS 15.4 neznají -elem/-attr a jinak by jim
  nešlo jediné tlačítko. Novější prohlížeče se řídí přísnějšími dvěma.
⚠ 'unsafe-eval' drží vědecká kalkulačka (new Function) a čtení textu z fotek (WASM).

Příkaz s proměnnou (onclick="smaz('${id}')") otisk mít nemůže → použij AG.akce(jméno, hodnoty…) z js/geo-core.js.
Skript na takovém příkazu SKONČÍ CHYBOU, aby v appce nevzniklo mrtvé tlačítko.

  python3 scripts/gen_csp.py          přepíše pravidlo v index.html (volá ho i gen_sw_assets.py a nasazení)
  python3 scripts/gen_csp.py --check  jen ověří, že sedí
"""
import base64, glob, hashlib, html, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'index.html')
META = re.compile(r'[ \t]*<meta http-equiv="Content-Security-Policy" content="[^"]*">\n')
UDAL = (r'(?<![\w.$-])on(?:click|dblclick|change|input|keydown|keyup|submit|focus|blur|error|load|toggle|paste|'
        r'touchstart|touchend|pointerdown|pointerup|mousedown|mouseup)')
# adresy, kam appka jen odkazuje (nebo jsou to jména formátů) — data tam odejít nesmí
JEN_ODKAZ = {'www.google.com', 'maps.google.com', 'www.w3.org', 'www.opengis.net', 'www.topografix.com',
             'www.landxml.org', 'ag-mapa.invalid', 'mapy.cz', 'qtrig.pages.dev', 'lidarmag.com'}
# sdílené úložiště: povolit jen konkrétní složku, ne celý server
SLOZKA = {'s3.amazonaws.com': '/elevation-tiles-prod/', 'protomaps.github.io': '/basemaps-assets/'}


def otisk(s):
    return "'sha256-" + base64.b64encode(hashlib.sha256(s.encode('utf-8')).digest()).decode() + "'"


def cti(p):
    with open(p, encoding='utf-8', newline='') as f:
        return f.read()


def js_text(s):
    """Obsah řetězce v JS → skutečný text (\\' → ', \\u2713 → ✓)."""
    def n(m):
        x = m.group(1)
        if x[0] == 'u':
            return chr(int(x[1:], 16))
        return {'n': '\n', 't': '\t', 'r': '\r'}.get(x, x)
    return re.sub(r'\\(u[0-9a-fA-F]{4}|.)', n, s)


def prikazy():
    out, chyby = set(), []
    h = re.sub(r'<!--.*?-->', '', cti(IDX), flags=re.S)
    h = re.sub(r'(<script\b[^>]*>).*?</script>', r'\1</script>', h, flags=re.S)
    for m in re.finditer(r'\s(on[a-z]+)\s*=\s*(["\'])(.*?)\2', h, re.S):
        out.add(html.unescape(m.group(3)).replace('\r\n', '\n'))
    for f in sorted(glob.glob(os.path.join(ROOT, 'js', '*.js'))):
        t = cti(f)
        for m in re.finditer(UDAL + r'=(\\?["\'])', t):
            radek = t[t.rfind('\n', 0, m.start()) + 1:t.find('\n', m.end())]
            if radek.lstrip().startswith(('//', '*', '/*')):
                continue
            q = m.group(1)
            e = t.find(q, m.end())
            v = t[m.end():e]
            # cizí uvozovka neuvozená lomítkem = řetězec tu končí a skládá se s proměnnou
            if '${' in v or re.search(r"(?<!\\)'\s*\+|\+\s*(?<!\\)'", v) or '\n' in v:
                chyby.append('%s:%d  %s' % (os.path.relpath(f, ROOT), t.count('\n', 0, m.start()) + 1, v[:110].replace('\n', ' ')))
                continue
            out.add(html.unescape(js_text(v)))
    if chyby:
        sys.stderr.write('gen_csp: příkaz tlačítka s proměnnou — přepiš na AG.akce(…):\n  ' + '\n  '.join(chyby) + '\n')
        raise SystemExit(1)
    return sorted(out)


def adresy():
    vse = set()
    for f in glob.glob(os.path.join(ROOT, 'js', '*.js')) + [os.path.join(ROOT, 'sw.js')]:
        for a in re.findall(r'https:(?:\\?/){2}([a-z0-9-]+(?:\.[a-z0-9-]+)+)', cti(f)):
            vse.add(a)
    return ['https://' + a + SLOZKA.get(a, '') for a in sorted(vse - JEN_ODKAZ)]


def vlozene(h):
    # poznámky a skripty se čtou jedním průchodem, jak to dělá prohlížeč (v poznámkách se o <script> píše)
    return [otisk(m.group(2).replace('\r\n', '\n')) for m in re.finditer(r'<!--.*?-->|<script([^>]*)>(.*?)</script>', h, re.S)
            if m.group(1) is not None and 'src=' not in m.group(1) and m.group(2).strip()]


def pravidlo(h):
    a = ' '.join(adresy())
    mistni = 'http://127.0.0.1:* http://localhost:*'   # vlastní telefon / testy
    return '; '.join([
        "default-src 'self'",
        "script-src 'self' blob: 'unsafe-inline' 'unsafe-eval'",
        "script-src-elem 'self' blob: " + ' '.join(sorted(set(vlozene(h)))),
        "script-src-attr 'unsafe-hashes' " + ' '.join(sorted({otisk(p) for p in prikazy()})),
        "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
        "img-src 'self' data: blob: https: " + mistni, "media-src 'self' data: blob: mediastream:",
        "worker-src 'self' blob:", "frame-src 'self' blob: " + a, "connect-src 'self' data: blob: " + a + ' ' + mistni,
        "object-src 'none'", "base-uri 'none'", "form-action 'none'"])


def hlavni(check=False):
    h = cti(IDX)
    bez = META.sub('', h)
    eol = '\r\n' if '\r\n' in bez else '\n'
    meta = '    <meta http-equiv="Content-Security-Policy" content="%s">' % pravidlo(bez) + eol
    m = re.search(r'[ \t]*<meta charset="[^"]+">\r?\n', bez, re.I)
    if not m:
        raise SystemExit('gen_csp: v index.html chybí <meta charset>')
    nove = bez[:m.end()] + meta + bez[m.end():]
    if check:
        if nove != h:
            print('gen_csp: pravidlo zabezpečení v index.html nesedí s kódem — spusť python3 scripts/gen_csp.py')
            return 1
        print('OK — pravidlo zabezpečení sedí (%d příkazů, %d adres).' % (len(prikazy()), len(adresy())))
        return 0
    if nove != h:
        with open(IDX, 'w', encoding='utf-8', newline='') as f:
            f.write(nove)
    print('gen_csp: %d příkazů, %d adres, %d znaků' % (len(prikazy()), len(adresy()), len(meta)))
    return 0


if __name__ == '__main__':
    raise SystemExit(hlavni('--check' in sys.argv))
