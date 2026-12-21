# Lancement pilote (3 à 5 boutiques)

Guide pour les commerçants : page publique `/guide/` (lien dans le menu de l'application et en bas de l'accueil).

## Checklist avant la première boutique
- [ ] Confirmer l'email du compte Super Admin (« Mot de passe oublié » sur /mot-de-passe-oublie/ si le lien est perdu).
- [ ] Super Admin → Paramètres → « Instructions de paiement » : numéros MTN et Orange Money qui reçoivent les abonnements,
      numéro WhatsApp (actuellement vides : les boutiques ne savent pas où payer).
- [ ] Super Admin → Paramètres → support : téléphone / WhatsApp / email.
- [ ] Faire le test réel ci-dessous avec une deuxième adresse email.
- [ ] Emails par défaut de Supabase : environ 2 emails par heure pour tout le projet (inscriptions, invitations, mots de passe).
      → inscrire les boutiques pilotes une par une, espacées ; inviter les employés de préférence par le lien WhatsApp
      puis inscription de l'employé quand le quota le permet.
- [ ] Textes légaux (/conditions/, /confidentialite/) : ajouter l'identité de l'éditeur, faire relire.

## Test réel (environ 20 minutes)
1. Navigation privée → /inscription/ avec une deuxième adresse email à vous → confirmer l'email → créer « Boutique test ».
2. Paramètres : vérifier les informations du reçu.
3. Produits : créer 3 articles (avec prix d'achat), dont un vendu au sac et au kilo.
4. Stock : entrée de stock de départ.
5. Caisse : ouvrir avec 10 000 FCFA. Vendre : une vente en espèces, une en MTN MoMo (référence), une à crédit pour un client.
6. Couper le réseau (mode avion) → faire une vente → rétablir → vérifier qu'elle apparaît dans Ventes.
7. Ventes : ouvrir une vente → imprimer / partager le reçu. Confirmer le paiement MoMo.
8. Dépenses : saisir un loyer. Résultat du mois : vérifier CA, marge, résultat.
9. Rapports : télécharger « Ventes du mois » et l'ouvrir dans Excel.
10. Caisse : fermer en comptant.
11. Super Admin (votre compte principal) : voir la boutique test, enregistrer un paiement manuel, prolonger.
Noter chaque problème (page, action, message affiché) et me l'envoyer.

## Pendant le pilote (2 à 4 semaines)
- Appeler chaque boutique après 2 jours puis chaque semaine : ce qui bloque, ce qui manque.
- Super Admin → tableau de bord : boutiques actives, essais qui expirent.
- Décider ensuite : SMTP/domaine, SasPay, TVA, factures PDF, budgets.
