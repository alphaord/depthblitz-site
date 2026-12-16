# Fabrique les pages anglaises du site (/en/) et le plan du site (sitemap.xml) à partir des pages françaises.
# À relancer après CHAQUE modification de index.html, wiki.html ou presse.html :   py .github/scripts/version_anglaise.py
# Les pages de /en/ ne se modifient jamais à la main : elles sont réécrites à chaque fois.
import datetime, json, os, re

SITE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
URL = 'https://depthblitz.fr/'
DESC = {
    'index.html': 'Pilot your submarine, blast sea monsters and beat giant bosses. A free roguelike shooter you can play offline. Coming soon to iPhone and Android.',
    'wiki.html': 'The 7 submarines and their powers, the 3 worlds (Aphotia, Bathysis, Catabyssia) and answers to your questions about Depth Blitz.',
    'presse.html': 'Fact sheet, description, logo and icon to download: everything you need to cover Depth Blitz, the roguelike submarine shooter for mobile.',
}
JEU = "Roguelike submarine shooter: pilot your submarine, blast sea monsters and beat giant bosses, even offline."
ATTRIBUTS = {  # textes d'accessibilité : image et étiquettes
    'Icône de Depth Blitz': 'Depth Blitz icon', 'Icône Depth Blitz': 'Depth Blitz icon', 'Logo Depth Blitz': 'Depth Blitz logo',
    'Télécharger': 'Download', 'Captures du jeu': 'Game screenshots', 'QR code vers depthblitz.fr/jouer': 'QR code to depthblitz.fr/jouer',
    'Depth Blitz – accueil': 'Depth Blitz – home', 'Liens': 'Links', 'Lire la bande-annonce': 'Play the trailer', 'Accueil': 'Home',
}
AUTRES = ['contact.html', 'credits.html', 'cgu.html', 'confidentialite.html', 'suppression-compte.html', 'mentions-legales.html', 'jouer/']


def adresse(page, en=False):
    return ('en/' if en else '') + ('' if page == 'index.html' else page)


def remplacer(t, motif, par, n=1):
    t, k = re.subn(motif, lambda m: par if isinstance(par, str) else par(m), t, flags=re.S)
    assert k == n, (motif, k)
    return t


def meta(t, cle, val, attr='name'):
    return remplacer(t, r'(<meta %s="%s" content=")[^"]*(">)' % (attr, re.escape(cle)), lambda m: m[1] + val + m[2])


def anglaise(page):
    t = open(os.path.join(SITE, page), encoding='utf-8').read().replace('\r\n', '\n')
    fr, en = URL + adresse(page), URL + adresse(page, True)
    titre = re.search(r'<meta name="db-title-en" content="([^"]*)"', t)[1]
    t = re.sub(r'[ \t]*<!--.*?-->\n?', '', t, flags=re.S)                      # les notes restent dans la page française
    for m in re.findall(r'<span lang="fr">(.*?)</span>', t, flags=re.S):
        assert '<span' not in m, m
    t = re.sub(r'<span lang="fr">.*?</span>', '', t, flags=re.S)
    t = re.sub(r'[ \t]*<img lang="fr"[^>]*>\n?', '', t)
    t = remplacer(t, r'<html [^>]*>', '<html lang="en" data-lang="en" data-page="en" data-autre="/%s">' % adresse(page))
    assert ' lang="fr"' not in t.replace('hreflang="fr"', ''), page
    t = remplacer(t, r'<title>.*?</title>', '<title>%s</title>' % titre)
    t = meta(t, 'description', DESC[page])
    for c, v in (('og:title', titre), ('og:description', DESC[page]), ('og:url', en), ('og:locale', 'en_US'), ('og:locale:alternate', 'fr_FR')):
        t = meta(t, c, v, 'property')
    t = remplacer(t, r'<link rel="canonical" href="[^"]*">', '<link rel="canonical" href="%s">' % en)
    # Tous les chemins (images, styles, scripts, données) partent de la racine du site
    t = remplacer(t, r'  <meta charset="utf-8">\n', '  <meta charset="utf-8">\n  <!-- Page fabriquée par .github/scripts/version_anglaise.py : ne pas la modifier à la main -->\n  <base href="/">\n')
    moi = '/' + adresse(page, True)
    t = re.sub(r'href="#([\w-]+)"', lambda m: 'href="%s#%s"' % (moi, m[1]), t)
    for p in DESC:
        t = re.sub(r'href="%s(#[\w-]+)?"' % re.escape(p), lambda m: 'href="/%s%s"' % (adresse(p, True), m[1] or ''), t)
    t = remplacer(t, r'<a class="lang" href="[^"]*" hreflang="en">EN</a>', '<a class="lang" href="/%s" hreflang="fr">FR</a>' % adresse(page))

    def traduire(m):
        v = m[2]
        if v in ATTRIBUTS:
            v = ATTRIBUTS[v]
        else:
            assert not re.search(r'[éèêàùçôîÉ]', v), (page, v)
        return m[1] + v + '"'
    t = re.sub(r'((?:alt|aria-label|title)=")([^"]*)"', traduire, t)

    def donnees(m):
        d = json.loads(m[2])
        for o in d['@graph']:
            if 'MobileApplication' in o['@type']:
                o['description'] = JEU
            if o['@type'] == 'BreadcrumbList':
                for e, nom in zip(o['itemListElement'], ('Depth Blitz', titre.split(' – ')[0])):
                    e['name'] = nom
                    e['item'] = e['item'].replace(URL, URL + 'en/')
        return m[1] + '\n'.join('  ' + l for l in json.dumps(d, ensure_ascii=False, indent=1).split('\n')) + m[3]
    t = re.sub(r'(<script type="application/ld\+json">\n)(.*?)(\n  </script>)', donnees, t, flags=re.S)
    os.makedirs(os.path.join(SITE, 'en'), exist_ok=True)
    open(os.path.join(SITE, 'en', page), 'w', encoding='utf-8', newline='\n').write(t)
    print('en/' + page, len(t) // 1024, 'Ko')


def plan():
    jour = lambda p: datetime.date.fromtimestamp(os.path.getmtime(os.path.join(SITE, p))).isoformat()
    s = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for p in DESC:
        for en in (False, True):
            s += ['  <url>', '    <loc>%s</loc>' % (URL + adresse(p, en)), '    <lastmod>%s</lastmod>' % jour(p)]
            for l, u in (('fr', adresse(p)), ('en', adresse(p, True)), ('x-default', adresse(p, True))):
                s.append('    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (l, URL + u))
            s.append('  </url>')
    for p in AUTRES:
        s += ['  <url>', '    <loc>%s</loc>' % (URL + p), '    <lastmod>%s</lastmod>' % jour(p + 'index.html' if p.endswith('/') else p), '  </url>']
    s.append('</urlset>')
    open(os.path.join(SITE, 'sitemap.xml'), 'w', encoding='utf-8', newline='\n').write('\n'.join(s) + '\n')
    print('sitemap.xml', sum('<loc>' in l for l in s), 'adresses')


if __name__ == '__main__':
    for p in DESC:
        anglaise(p)
    plan()
