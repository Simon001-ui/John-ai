# John AI v2

Assistant conversationnel francophone de **Simon NKA** (Codes with Nexgen IA).
Page statique installable, reliée à un modèle d'IA par un relais Google Apps Script.

- Site : https://simon001-ui.github.io/John-ai/
- Relais déjà déployé et branché par défaut dans l'interface.

## Fichiers

| Fichier | Rôle |
|---|---|
| index.html | Interface complète, sept vues |
| style.css | Design bleu et blanc, thème sombre, responsive |
| app.js | Discussions, historique local, envoi, rendu Markdown |
| manifest.json | Installation sur téléphone |
| service-worker.js | Coquille hors ligne |
| icon.svg | Icône |
| relay/Code.gs | Relais Apps Script (double API) |
| vercel.json | En-têtes de sécurité (déploiement Vercel facultatif) |

## Relais

Projet Apps Script : « John AI », fichier \`Code\`.
URL de déploiement (déjà intégrée dans \`app.js\`) :

\`\`\`
https://script.google.com/macros/s/AKfycbxtulrVW8rbXntsNO42eArF0yvwuhQyK_3i7iGSO0D2tS1XknfOsTtqb7spoCzcGO2-Qg/exec
\`\`\`

Ordre d'appel : **OpenRouter** (\`openrouter/free\`), puis **Gemini** (\`gemini-2.5-flash\`) en repli automatique,
notamment quand le quota gratuit du jour est atteint.

Clés attendues dans *Paramètres du projet > Propriétés du script* : \`OPENROUTER_API_KEY\`, \`GEMINI_API_KEY\`,
et au besoin \`GEMINI_MODEL\` ou \`OPENROUTER_MODEL\`.

Vérification : ouvrir l'URL \`/exec\` dans un navigateur renvoie
\`{"service":"Relais John AI (double API)","statut":"en ligne",...}\`.

## Interface

Discussion, Historique, À propos, Confidentialité, Contact, Partager, Paramètres.
L'historique reste dans le navigateur du visiteur ; seuls les derniers messages partent au relais.
Le visiteur peut remplacer l'URL du relais dans Paramètres ; ce choix reste local.

## Limites

- Le relais doit rester déployé avec l'accès « Tout le monde ».
- Les quotas gratuits peuvent être atteints : le relais bascule alors de fournisseur, puis répond une erreur claire.
- Sans relais joignable, l'application affiche une erreur explicite : aucune réponse fictive.

— John AI v2, construit pour Simon NKA.
