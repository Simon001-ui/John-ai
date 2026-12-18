# John AI v2

Assistant conversationnel francophone de **Simon NKA** (Codes with Nexgen IA).
Page statique installable, reliée à un modèle d'IA gratuit par un relais Google Apps Script.
Aucune clé API dans la page.

Site : https://simon001-ui.github.io/John-ai/

## Fichiers

| Fichier | Rôle |
|---|---|
| index.html | Interface complète, sept vues |
| style.css | Design bleu et blanc, thème sombre, responsive |
| app.js | Discussions, historique local, envoi, Markdown |
| manifest.json | Installation sur téléphone |
| service-worker.js | Coquille hors ligne |
| icon.svg | Icône |
| relay/Code.gs | Relais Apps Script (clés côté serveur) |
| vercel.json | En-têtes de sécurité (déploiement Vercel facultatif) |

## Brancher l'IA en dix minutes

1. Ouvrir https://script.google.com et créer un projet nommé « John AI Relay ».
2. Y coller le contenu de `relay/Code.gs`.
3. Paramètres du projet > Propriétés du script, ajouter :
   - `GEMINI_KEY` : clé gratuite sur https://aistudio.google.com/apikey (recommandé) ;
   - ou `OPENROUTER_KEY` : clé sur https://openrouter.ai/keys (prioritaire si présente) ;
   - `SHARED_TOKEN` (facultatif) pour limiter l'accès.
4. Déployer > Nouveau déploiement > Application web : exécuter en tant que **moi**, accès **Tout le monde**.
5. Copier l'URL terminant par `/exec`, l'ouvrir une fois : elle doit renvoyer `{"ok":true,...}`.
6. Sur le site, ouvrir Paramètres, coller cette URL, enregistrer.

## Structure de l'interface

Discussion, Historique, À propos, Confidentialité, Contact, Partager, Paramètres.
L'historique reste dans le navigateur du visiteur ; le relais transmet seulement les derniers messages.

## Limites

- Le relais doit être public, sinon l'appel échoue.
- Sans relais, l'application affiche une erreur explicite : aucune réponse fictive.
- Les modèles gratuits peuvent être lents ou saturés.

— John AI v2, construit pour Simon NKA.
