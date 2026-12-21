# Livret « Guide simple » (PDF A5, 19 pages)

Régénérer après une modification du texte (`build.py`) ou du style (`style.css`), depuis la racine du dépôt :
1. `node docs/livret/icons.cjs /tmp/livret/icons.json` (icônes lucide → SVG)
2. Copier `build.py`, `style.css` dans `/tmp/livret/`, adapter la variable `D` de `build.py`, puis `python3 build.py`
3. `node docs/livret/pdf.cjs /tmp/livret/livret.html docs/Guide-COMPTABLE-commercants.pdf` (signale les pages qui débordent)
