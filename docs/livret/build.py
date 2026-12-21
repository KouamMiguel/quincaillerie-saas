import json, base64, sys

D = "/tmp/claude-0/s/792947692540/scratchpad/livret/"
ICONS = json.load(open(D + "icons.json"))
LOGO = base64.b64encode(open("/home/user/quincaillerie-saas/public/icons/icon-192.png", "rb").read()).decode()
URL = "quincaillerie-saas.netlify.app"

def ic(name, cls="ic"):
    return f'<span class="{cls}">{ICONS[name]}</span>'

def steps(items):
    return '<ol class="steps">' + "".join(f'<li><span class="n">{i+1}</span><div>{t}</div></li>' for i, t in enumerate(items)) + "</ol>"

def box(kind, title, text):
    icon = {"ok": "CheckCircle2", "warn": "AlertTriangle", "tip": "Lightbulb"}[kind]
    return f'<div class="box {kind}">{ic(icon, "bi")}<div><b>{title}</b><br>{text}</div></div>'

def page(icon, num, title, body, color="brand"):
    return f'''<section class="page">
  <header class="ph {color}">{ic(icon, "hic")}<div><small>{num}</small><h2>{title}</h2></div></header>
  <div class="pb">{body}</div>
  <footer>COMPTABLE · Guide simple</footer>
</section>'''

B = lambda t: f'<span class="btn">{t}</span>'   # bouton de l'application
M = lambda t: f'<span class="menu">{t}</span>'  # entrée du menu

pages = []

# ---------- Couverture
pages.append(f'''<section class="page cover">
  <img src="data:image/png;base64,{LOGO}" class="logo">
  <h1>COMPTABLE</h1>
  <p class="sub">Le guide simple pour gérer<br>votre quincaillerie sur téléphone</p>
  <div class="cover-icons">{ic("Package")}{ic("ShoppingCart")}{ic("Wallet")}{ic("LineChart")}</div>
  <ul class="cover-list">
    <li>Votre stock</li><li>Vos ventes et votre caisse</li><li>Vos clients qui doivent</li><li>Votre bénéfice du mois</li>
  </ul>
  <p class="url">{URL}</p>
</section>''')

# ---------- 1. C'est quoi
pages.append(page("Smartphone", "Partie 1", "COMPTABLE, c’est quoi ?", f'''
<p class="big">C’est votre <b>cahier de boutique</b>, mais dans le téléphone.<br>Il calcule tout seul.</p>
<div class="grid">
  <div class="card">{ic("Package")}<b>Stock</b><span>Combien il reste de chaque article</span></div>
  <div class="card">{ic("ShoppingCart")}<b>Ventes</b><span>Chaque vente notée, avec reçu</span></div>
  <div class="card">{ic("Wallet")}<b>Caisse</b><span>L’argent qui doit être dans le tiroir</span></div>
  <div class="card">{ic("HandCoins")}<b>Crédits</b><span>Qui vous doit, et combien</span></div>
  <div class="card">{ic("Receipt")}<b>Dépenses</b><span>Loyer, transport, courant…</span></div>
  <div class="card">{ic("TrendingUp")}<b>Bénéfice</b><span>Ce que vous gagnez vraiment</span></div>
</div>
{box("ok", "Ce qu’il faut", "Un téléphone (ou un ordinateur), une adresse email, et internet de temps en temps. <b>Même sans réseau, vous pouvez vendre.</b>")}
'''))

# ---------- 2. Créer le compte
pages.append(page("UserPlus", "Partie 2", "Créer votre compte", steps([
    f"Ouvrez <b>{URL}</b> dans Chrome.",
    f"Appuyez sur {B('Créer mon compte')}. Mettez votre nom, téléphone, email et un mot de passe.",
    "Ouvrez votre <b>email</b> et appuyez sur le lien de confirmation.<br><small>Pas d’email ? Regardez dans les <b>Spams</b>.</small>",
    "Écrivez le <b>nom de la quincaillerie</b> et la <b>ville</b>. C’est prêt !",
]) + box("ok", "30 jours gratuits", "Vous essayez tout gratuitement pendant 30 jours.")
  + box("tip", "Mettre l’icône sur le téléphone", "Dans Chrome : appuyez sur <b>⋮</b> en haut, puis <b>« Ajouter à l’écran d’accueil »</b>. COMPTABLE s’ouvre ensuite comme une application.")))

# ---------- 3. Articles
pages.append(page("Package", "Partie 3", "Ajouter vos articles", steps([
    f"Menu {M('Produits')} → {B('Nouveau produit')}.",
    "Écrivez le <b>nom</b> (ex. : Ciment 50 kg).",
    "Mettez le <b>prix de vente</b> et le <b>prix d’achat</b>.",
    "Si besoin, l’unité : sac, kilo, mètre, pièce…",
    "Enregistrez. Recommencez pour les autres articles.",
]) + box("warn", "Très important : le prix d’achat", "Sans prix d’achat, l’application ne peut pas calculer votre bénéfice.")
  + box("tip", "Commencez petit", "Mettez d’abord vos <b>20 à 50 articles les plus vendus</b>. Le reste, petit à petit.")
  + f'<p class="note">{ic("ScanBarcode","si")} Vous pouvez scanner le code-barres avec l’appareil photo.</p>'))

# ---------- 4. Stock
pages.append(page("Boxes", "Partie 4", "Mettre votre stock", steps([
    f"Menu {M('Stock')}.",
    f"Choisissez {B('Mouvement de stock')} puis <b>Entrée / réception</b>.",
    "Choisissez l’article et la <b>quantité</b> que vous avez.",
    "Enregistrez.",
]) + '''<p class="big">Ensuite, <b>chaque vente enlève le stock toute seule</b>.</p>'''
  + box("ok", "Quand la marchandise arrive", "Faites une <b>Entrée</b> à chaque livraison du fournisseur.")
  + box("warn", "Casse, perte, vol", "Faites une <b>Sortie</b> avec la raison. Comme ça le stock reste juste.")
  + box("tip", "Alerte", "La page Stock montre en rouge les articles <b>en rupture</b> ou <b>presque finis</b>.")))

# ---------- 5. Caisse le matin
pages.append(page("Sun", "Partie 5", "Le matin : ouvrir la caisse", steps([
    f"Menu {M('Caisse')}.",
    "Comptez l’argent dans le tiroir (la monnaie de départ).",
    f"Écrivez ce montant dans <b>Fond de caisse</b> et appuyez sur {B('Ouvrir la caisse')}.",
]) + box("ok", "Pourquoi ?", "Le soir, l’application vous dira combien d’argent <b>doit</b> être dans le tiroir. Vous verrez tout de suite s’il manque quelque chose.")))

# ---------- 6. Vendre
pages.append(page("ShoppingCart", "Partie 6", "Vendre", steps([
    f"Menu {M('Vendre')}.",
    "Touchez les <b>articles</b> (ou scannez). Réglez la quantité avec <b>+</b> et <b>−</b>.",
    "Si c’est un client connu, choisissez-le.",
    "Choisissez comment il paie : <b>Espèces</b>, <b>MTN MoMo</b>, <b>Orange Money</b> ou <b>Crédit</b>.",
    f"Appuyez sur {B('Encaisser')}. Le reçu apparaît.",
]) + box("warn", "Mobile Money", "Notez la <b>référence</b> du message. La vente reste <b>« à vérifier »</b> jusqu’à ce que vous voyiez l’argent sur votre relevé.")
  + box("tip", "Crédit", "Choisissez <b>Crédit client</b> : la dette est notée automatiquement sur la fiche du client.")))

# ---------- 7. Reçu + vérifier MoMo
pages.append(page("Printer", "Partie 7", "Le reçu et le Mobile Money", f'''
<h3>Donner le reçu</h3>
<p>Après la vente (ou dans {M('Ventes')} → la vente) :</p>
<div class="two"><div class="card">{ic("Printer")}<b>Imprimer / PDF</b></div><div class="card">{ic("MessageCircle")}<b>WhatsApp</b><span>envoyé au client</span></div></div>
<h3>Vérifier un paiement Mobile Money</h3>
''' + steps([
    "Regardez votre relevé MTN ou Orange.",
    f"Menu {M('Ventes')} → ouvrez la vente.",
    "L’argent est arrivé ? Confirmez <b>« Reçu sur le relevé »</b>. Pas arrivé ? <b>Rejeter le paiement</b>.",
]) + box("warn", "Attention aux faux messages", "Une capture d’écran ou un SMS montré par le client <b>ne suffit pas</b>. Vérifiez toujours votre relevé.")))

# ---------- 8. Sans réseau
pages.append(page("WifiOff", "Partie 8", "Pas de réseau ? Pas de problème", '''
<p class="big">Vous pouvez <b>continuer à vendre</b> sans internet.</p>
''' + steps([
    "Vendez normalement. Un message indique <b>« Mode hors ligne »</b>.",
    "Les ventes sont gardées dans le téléphone (numéro provisoire).",
    "Quand le réseau revient, elles partent <b>toutes seules</b>.",
]) + box("warn", "À éviter", "Ne vous déconnectez pas et ne videz pas le navigateur tant que des ventes attendent d’être envoyées.")
  + box("tip", "Première fois", "Ouvrez l’application <b>une fois avec internet</b> sur chaque téléphone avant de l’utiliser sans réseau.")))

# ---------- 9. Soir
pages.append(page("Moon", "Partie 9", "Le soir : fermer la caisse", steps([
    f"Menu {M('Caisse')}.",
    "Regardez <b>Espèces attendues dans le tiroir</b>.",
    "Comptez l’argent du tiroir et écrivez-le dans <b>Montant compté</b>.",
    f"Appuyez sur {B('Clôturer la caisse')}.",
]) + box("ok", "L’écart", "<b>0</b> = tout va bien. <b>Moins</b> = il manque de l’argent. <b>Plus</b> = il y a trop (une vente oubliée ?).")
  + box("tip", "Argent sorti du tiroir", "Si vous payez quelque chose avec l’argent du tiroir, notez-le (Sortie d’espèces ou Dépense). Sinon l’écart sera faux.")))

# ---------- 10. Clients et crédits
pages.append(page("HandCoins", "Partie 10", "Les clients qui vous doivent", steps([
    f"Menu {M('Clients et crédits')} → {B('Nouveau client')} (nom + téléphone).",
    "Vendez à crédit : la dette s’ajoute toute seule.",
    "Quand le client rembourse : ouvrez sa fiche et notez le <b>remboursement</b> (montant + moyen).",
]) + box("ok", "Toujours à jour", "Vous voyez en un coup d’œil <b>qui doit</b>, <b>combien</b> et <b>depuis quand</b>.")
  + box("tip", "Fournisseurs", f"Dans {M('Fournisseurs')}, gardez les noms et numéros de vos fournisseurs.")))

# ---------- 11. Dépenses
pages.append(page("Receipt", "Partie 11", "Noter vos dépenses", steps([
    f"Menu {M('Dépenses')} → {B('Nouvelle dépense')}.",
    "Choisissez la <b>catégorie</b> : loyer, salaires, transport, courant, téléphone…",
    "Mettez le <b>montant</b> et comment vous avez payé.",
    "Enregistrez.",
]) + box("warn", "Achat de marchandises", "L’achat de marchandises <b>n’est pas une perte</b> : il va dans votre stock. Le bénéfice compte seulement ce que vous avez vendu.")
  + box("tip", "Erreur ?", "Une dépense ne s’efface pas : on l’<b>annule</b> avec une raison. Tout reste visible.")))

# ---------- 12. Résultat
pages.append(page("TrendingUp", "Partie 12", "Est-ce que je gagne de l’argent ?", f'''
<p>Menu {M('Résultat du mois')}. Les mots simplement :</p>
<table class="words">
<tr><td><b>Chiffre d’affaires</b></td><td>Tout l’argent des ventes du mois.</td></tr>
<tr><td><b>Coût des marchandises</b></td><td>Ce que vous aviez payé pour les articles vendus.</td></tr>
<tr><td><b>Marge brute</b></td><td>Ventes − prix d’achat des articles vendus.</td></tr>
<tr><td><b>Dépenses</b></td><td>Loyer, salaires, transport, courant…</td></tr>
<tr><td><b>Pertes de stock</b></td><td>Casse, perte, articles périmés.</td></tr>
<tr class="hl"><td><b>Résultat net</b></td><td>Ce qui reste vraiment. <b>Positif = vous gagnez.</b></td></tr>
</table>
<div class="calc">Ventes <b>500 000</b> − prix d’achat <b>350 000</b> − dépenses <b>100 000</b> = <b class="g">50 000 FCFA gagnés</b></div>
''' + box("tip", "Comparer", "L’application compare avec le <b>mois précédent</b> : vous voyez si ça monte ou si ça baisse.")))

# ---------- 13. Rapports
pages.append(page("FileSpreadsheet", "Partie 13", "Les rapports pour le comptable", steps([
    f"Menu {M('Rapports')}.",
    "Choisissez le <b>mois</b>.",
    f"Appuyez sur {B('Télécharger (CSV)')} sur le rapport voulu.",
    "Envoyez le fichier à votre comptable (WhatsApp, email). Il s’ouvre avec <b>Excel</b>.",
]) + '''<div class="grid g2">
<div class="card"><b>Ventes du mois</b></div><div class="card"><b>Encaissements</b></div>
<div class="card"><b>Dépenses</b></div><div class="card"><b>Résultat du mois</b></div>
<div class="card"><b>État du stock</b></div></div>
''' + box("ok", "Réseau", "Les rapports demandent internet.")))

# ---------- 14. Employés
pages.append(page("UserCog", "Partie 14", "Ajouter vos employés", steps([
    f"Menu {M('Équipe')}.",
    "Écrivez l’<b>email</b> de l’employé et choisissez son <b>rôle</b>.",
    f"Appuyez sur {B("Envoyer l’invitation")}. Vous pouvez aussi lui envoyer le lien par <b>WhatsApp</b>.",
    "L’employé se connecte avec <b>cet email</b> et appuie sur <b>Rejoindre</b>.",
]) + '''<table class="words">
<tr><td><b>Vendeur</b></td><td>Vend et note les clients.</td></tr>
<tr><td><b>Caissier</b></td><td>Vend, gère la caisse et les remboursements.</td></tr>
<tr><td><b>Gestionnaire de stock</b></td><td>Articles, stock, inventaires, fournisseurs.</td></tr>
<tr><td><b>Comptable</b></td><td>Regarde les chiffres, les dépenses et les rapports.</td></tr>
<tr><td><b>Responsable</b></td><td>Ventes, stock, prix, remises, dépenses. Ne voit pas le bénéfice.</td></tr>
</table>''' + box("ok", "Votre argent est protégé", "Un vendeur <b>ne voit pas</b> votre bénéfice. Vous pouvez <b>retirer</b> un employé à tout moment.")))

# ---------- 15. Abonnement
pages.append(page("CreditCard", "Partie 15", "L’abonnement", '''
<table class="price">
<tr><th>Offre</th><th>Prix / mois</th><th>Pour qui</th></tr>
<tr><td><b>Essentiel</b></td><td>7 500 FCFA</td><td>1 boutique, 3 personnes</td></tr>
<tr><td><b>Pro</b></td><td>25 000 FCFA</td><td>3 boutiques, 10 personnes</td></tr>
<tr><td><b>Entreprise</b></td><td>50 000 FCFA</td><td>Sans limite</td></tr>
</table>
''' + steps([
    f"Menu {M('Abonnement')}.",
    "Envoyez le montant par <b>MTN MoMo</b> ou <b>Orange Money</b> au numéro affiché.",
    "Envoyez la <b>référence</b> par WhatsApp avec le bouton prévu.",
    "Votre abonnement est activé <b>après vérification</b>.",
]) + box("ok", "Vos données ne disparaissent jamais", "Si vous ne payez pas à temps, la boutique passe en <b>lecture seule</b> : vous voyez tout, mais vous ne pouvez plus ajouter. Après paiement, tout revient.")))

# ---------- 16. Règles d'or
pages.append(page("ShieldCheck", "Partie 16", "Les 6 règles d’or", '''<ol class="gold">
<li><b>Notez chaque vente</b>, même petite.</li>
<li><b>Mettez le prix d’achat</b> de chaque article.</li>
<li><b>Ouvrez la caisse le matin, fermez-la le soir.</b></li>
<li><b>Vérifiez le Mobile Money</b> sur votre relevé, pas sur le téléphone du client.</li>
<li><b>Notez les dépenses</b> le jour même.</li>
<li><b>Ne donnez jamais votre mot de passe.</b> Chaque employé a son propre compte.</li>
</ol>''', "accent"))

# ---------- 17. Problèmes
faq = [
    ("Je ne reçois pas l’email", "Regardez dans les <b>Spams</b>. Attendez quelques minutes, puis réessayez. Toujours rien ? Contactez-nous."),
    ("J’ai oublié mon mot de passe", "Sur la page de connexion : <b>Mot de passe oublié</b>. Un lien arrive par email."),
    ("Une vente n’apparaît pas", "Elle attend peut-être le réseau. Reconnectez-vous à internet : elle partira toute seule."),
    ("Mon bénéfice est bizarre", "Vérifiez que vos articles ont un <b>prix d’achat</b> et que les dépenses sont bien notées."),
    ("Le stock n’est pas juste", "Faites un <b>Inventaire</b> (menu Stock) : comptez et l’application corrige."),
    ("L’employé ne voit pas l’invitation", "Il doit se connecter avec <b>exactement</b> l’email invité, et confirmer cet email."),
    ("Je ne peux plus rien ajouter", "L’abonnement est peut-être fini. Menu <b>Abonnement</b> pour payer."),
]
pages.append(page("HelpCircle", "Partie 17", "Petits problèmes, solutions", "".join(
    f'<div class="faq"><b>{q}</b><p>{a}</p></div>' for q, a in faq) +
    box("tip", "Besoin d’aide ?", "Écrivez-nous sur <b>WhatsApp</b> au numéro affiché sur la page <b>Abonnement</b>.")))

# ---------- 18. Mémo
pages.append(f'''<section class="page memo">
  <h2>Ma journée avec COMPTABLE</h2>
  <p class="sub2">À imprimer et coller près de la caisse</p>
  <div class="mrow"><div class="mt sun">{ic("Sun")}<b>Matin</b></div><div class="md">Caisse → <b>Ouvrir la caisse</b> (fond de caisse)</div></div>
  <div class="mrow"><div class="mt day">{ic("ShoppingCart")}<b>Journée</b></div><div class="md">
     • Chaque vente dans <b>Vendre</b><br>• Mobile Money : noter la <b>référence</b><br>• Crédit : choisir le <b>client</b><br>• Livraison reçue : <b>Entrée</b> de stock<br>• Dépense : la noter tout de suite</div></div>
  <div class="mrow"><div class="mt eve">{ic("Moon")}<b>Soir</b></div><div class="md">• Vérifier le Mobile Money sur le relevé<br>• Caisse → compter → <b>Clôturer la caisse</b></div></div>
  <div class="mrow"><div class="mt month">{ic("Calendar")}<b>Fin du mois</b></div><div class="md">• Regarder le <b>Résultat du mois</b><br>• <b>Rapports</b> → envoyer au comptable<br>• Payer l’abonnement</div></div>
  <p class="url">{URL}</p>
</section>''')

CSS = open(D + "style.css").read()
html = f'<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>COMPTABLE – Guide simple</title><style>{CSS}</style></head><body>{"".join(pages)}</body></html>'
open(D + "livret.html", "w").write(html)
print(len(pages), "pages")
