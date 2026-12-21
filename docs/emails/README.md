# Modèles d'emails (Supabase → Authentication → Emails → Templates)

| Modèle Supabase | Objet à coller | Fichier |
|---|---|---|
| Confirm signup | Confirmez votre adresse email – COMPTABLE | `1-confirmation-inscription.html` |
| Invite user | Invitation à rejoindre une boutique sur COMPTABLE | `2-invitation-employe.html` |
| Reset password | Réinitialisation de votre mot de passe – COMPTABLE | `3-mot-de-passe-oublie.html` |

Copier le contenu du fichier dans « Message body » (onglet Source), l'objet dans « Subject », puis « Save changes ».
Variables Supabase utilisées : `{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .Data.invited_company }}` (nom de la boutique, envoyé par la fonction `team-invite`).
