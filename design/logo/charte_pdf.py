# -*- coding: utf-8 -*-
"""Compose le PDF de la charte à partir de sa source, `design/logo/charte.html`.

La page web et le PDF sortent du **même fichier**, rangé dans le dépôt : la
première version n'existait que chez son hébergeur, et a dû être recomposée le
jour où il a fallu la mettre à jour. On n'ajoute ici que la feuille d'impression.

Usage :
    python3 design/logo/charte_pdf.py design/logo/charte.html <sortie.pdf>
"""
import io
import os
import pathlib
import subprocess
import sys
import tempfile

NAVIGATEURS = [
    r'C:\Program Files\Google\Chrome\Application\chrome.exe',
    r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
    r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
]

def navigateur():
    for chemin in NAVIGATEURS:
        if os.path.exists(chemin):
            return chemin
    raise SystemExit('aucun navigateur sans interface trouvé')


def composer(source, feuille):
    corps = io.open(source, encoding='utf-8').read()
    impression = io.open(feuille, encoding='utf-8').read()
    # La feuille d'impression est déjà bornée par @page et les surcharges ;
    # l'envelopper dans @media print laisserait l'aperçu à l'écran intact et
    # n'appliquerait rien au rendu PDF sur certaines versions.
    avant, fin = corps.rsplit('</body>', 1)
    return f'{avant}<style>\n{impression}\n</style>\n</body>{fin}'


if __name__ == '__main__':
    source, sortie = sys.argv[1], sys.argv[2]
    feuille = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           'charte-impression.css')

    dossier = tempfile.mkdtemp(prefix='charte-')
    page = os.path.join(dossier, 'charte.html')
    io.open(page, 'w', encoding='utf-8', newline='\n').write(composer(source, feuille))

    os.makedirs(os.path.dirname(os.path.abspath(sortie)), exist_ok=True)
    subprocess.run([
        navigateur(),
        '--headless',
        '--disable-gpu',
        '--no-pdf-header-footer',
        '--print-to-pdf-no-header',
        # Les polices viennent de Google Fonts : il faut laisser le temps au
        # réseau, sans quoi le PDF sort en police de repli sans rien signaler.
        '--virtual-time-budget=20000',
        '--print-to-pdf=' + os.path.abspath(sortie),
        pathlib.Path(page).as_uri(),
    ], check=True, capture_output=True)

    print(f'{sortie} — {os.path.getsize(sortie)} octets')
