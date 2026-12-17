# John AI v2

Assistant conversationnel francophone créé par **Simon NKA**, étudiant en génie logiciel à l'Université Officielle de Mbujimayi (RDC) et créateur de Codes with Nexgen IA.

Cette version 2 est une refonte complète : nouveau design, responsive mobile / tablette / ordinateur, historique de conversations, thèmes clair et sombre, et connexion à un vrai modèle d'IA via un relais sécurisé et gratuit.

## Structure du projet

```
john-ai/
├── app/                  Application web statique (aucune étape de build)
│   ├── index.html        Interface : discussion, historique, à propos,
│   │                     confidentialité, contact, partager, paramètres
│   ├── style.css         Design blanc / bleu / vert, thème sombre, responsive
│   ├── app.js            Logique : conversations, rendu Markdown, appel API
│   ├── manifest.json     PWA (installation sur l'écran d'accueil)
│   ├── service-worker.js Cache de l'interface pour chargement rapide
│   ├── icon-192.png
│   └── icon-512.png
├── relay/
│   └── Code.gs           Relais Google Apps Script double API (OpenRouter + Google AI Studio)
└── README.md             Ce guide
```

## Ce qui a changé par rapport à la v1

- **Design entièrement repensé** : interface de discussion moderne et minimaliste, barre latérale avec historique, bulles de messages, indicateur de frappe, suggestions de questions, icônes SVG (aucun emoji).
- **Totalement responsive** : menu coulissant sur mobile, mise en page adaptée tablette et ordinateur, aucun débordement horizontal.
- **Thèmes clair et sombre**, avec détection automatique de la préférence de l'appareil.
- **Plusieurs conversations** enregistrées dans le navigateur (localStorage) : créer, rouvrir, renommer, supprimer, tout effacer.
- **Rendu Markdown léger** dans les réponses : gras, listes, titres, blocs de code avec bouton « Copier ».
- **Vraie connexion API sécurisée** : l'application appelle un relais Google Apps Script ; les clés API restent côté serveur, jamais dans le navigateur ni sur GitHub.
- **Pages conservées** de la v1, devenues des vues de l'application : Historique, À propos, Confidentialité, Contact, Partager, plus une page Paramètres.
- **PWA à jour** : manifest et service worker corrigés (la v1 pointait vers des chemins absolus cassés).

## ⚠️ Sécurité — à faire immédiatement

L'ancienne version (le zip `Ultimate` et l'ancien code du dépôt) contenait des **clés API exposées en clair** dans `script.js` et `server.js`. Toute clé publiée dans un navigateur ou sur GitHub doit être considérée comme compromise :

1. **Révoquez ces anciennes clés** chez leurs fournisseurs (OpenRouter / OpenAI / Google selon les clés concernées).
2. **Ne réutilisez jamais** ces clés dans la v2.
3. Créez une **nouvelle clé** OpenRouter et placez-la uniquement dans les Propriétés du script Apps Script (voir ci-dessous).
4. Avant de pousser le code sur GitHub, vérifiez qu'aucune clé ne s'y trouve : cherchez `sk-or`, `sk-` et `AIza` dans tout le dépôt — il ne doit y avoir aucun résultat.

La v2 ne contient aucun secret : c'est fait exprès.

## Mettre John AI en marche (générer de vraies réponses)

Il y a trois étapes : créer la clé, déployer le relais, brancher l'application.

### Étape 1 — Créer les deux clés gratuites

**Clé 1, fournisseur principal — OpenRouter :**

1. Allez sur [openrouter.ai](https://openrouter.ai) et connectez-vous (ou créez un compte).
2. Ouvrez **Settings → API Keys** ([openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)).
3. Cliquez **Create Key**, nommez-la `John AI`, puis copiez la clé.
4. Gardez-la pour l'étape 2. Ne la collez **ni** dans le chat, **ni** dans GitHub, **ni** dans le code de l'application.

**Clé 2, fournisseur de secours — Google AI Studio (Gemini) :**

1. Allez sur [aistudio.google.com](https://aistudio.google.com) et connectez-vous avec votre compte Google.
2. Ouvrez **Get API key** → **Create API key**, choisissez un projet, puis copiez la clé.
3. Gardez-la aussi pour l'étape 2, avec les mêmes règles de sécurité.

Le relais essaie d'abord OpenRouter. Quand sa limite gratuite du jour est atteinte (ou s'il est indisponible), il bascule **automatiquement** sur Gemini, sans que l'utilisateur ait quoi que ce soit à faire.

### Étape 2 — Déployer le relais Google Apps Script (gratuit)

1. Allez sur [script.google.com](https://script.google.com) → **Nouveau projet**. Nommez-le `John AI - relais`.
2. Supprimez le contenu de `Code.gs` et collez à la place tout le contenu du fichier [`relay/Code.gs`](relay/Code.gs) de ce projet.
3. Ouvrez **Paramètres du projet** (icône engrenage) → section **Propriétés du script** → **Ajouter une propriété du script** :
   - Propriété : `OPENROUTER_API_KEY`, valeur : votre clé OpenRouter
   - Ajoutez une deuxième propriété : `GEMINI_API_KEY`, valeur : votre clé Google AI Studio
   - Optionnel : propriété `GEMINI_MODEL` pour changer le modèle Gemini (défaut : `gemini-2.5-flash`)
4. Cliquez **Déployer → Nouveau déploiement**, choisissez le type **Application Web** :
   - **Exécuter en tant que** : Moi
   - **Qui a accès** : Tout le monde
5. Autorisez le script quand Google le demande, puis **copiez l'URL** qui se termine par `/exec`.
6. Vérification : ouvrez cette URL dans un navigateur. Vous devez voir `{"service":"Relais John AI (double API)","openrouter":"configuré (...)","gemini":"configuré (...)"}`.

> À chaque modification du code du relais, il faut créer un **nouveau déploiement** (ou gérer les déploiements → modifier la version) pour que l'URL `/exec` serve le nouveau code.

### Étape 3 — Brancher l'application sur le relais

Deux possibilités, au choix :

- **Pour vous seul / pour tester** : ouvrez John AI → **Paramètres** → collez l'URL `/exec` → **Enregistrer**. L'URL est gardée dans votre navigateur. Envoyez « Bonjour, qui es-tu ? » pour tester.
- **Pour tous les visiteurs** : ouvrez `app/app.js` et collez l'URL dans la constante en haut du fichier :
  ```js
  const DEFAULT_RELAY_URL = "https://script.google.com/macros/s/…/exec";
  ```
  L'URL du relais n'est pas un secret : le modèle est fixé côté serveur sur le gratuit, donc personne ne peut vous faire payer un modèle payant. En revanche, n'importe qui connaissant l'URL peut consommer le quota gratuit du jour — acceptable pour un prototype, à protéger plus tard si John AI grandit (par exemple avec un code d'accès vérifié dans le relais).

Tant qu'aucune URL n'est configurée, John AI affiche un avis de configuration clair au lieu de fausses réponses.

## Limites gratuites à connaître

- **Fournisseur principal, OpenRouter** : modèle `openrouter/free`, **50 requêtes par jour** et 20 par minute, tant que le compte n'a pas acheté au moins 10 $ de crédits (1 000/jour ensuite). Le compteur repart à minuit UTC, soit **02h00 à Lubumbashi**.
- **Fournisseur de secours, Google AI Studio (Gemini)** : modèle `gemini-2.5-flash` par défaut, avec ses propres quotas gratuits par minute et par jour, affichés dans AI Studio pour votre projet. La bascule est automatique quand OpenRouter renvoie une limite atteinte ou une erreur.
- Quand les deux limites du jour sont atteintes, John AI affiche un message clair à l'utilisateur.

## Publier sur GitHub Pages (gratuit)

1. Poussez le contenu du dossier `app/` à la racine de votre dépôt `John-ai` (ou dans un dossier `docs/`), **sans** l'ancien code contenant les clés exposées, et après avoir révoqué ces clés.
2. Sur GitHub : **Settings → Pages → Build and deployment → Source : Deploy from a branch**, branche `main`, dossier `/ (root)` (ou `/docs` si vous avez choisi ce dossier).
3. Après quelques minutes, le site est en ligne à l'adresse `https://simon001-ui.github.io/John-ai/`.
4. Pensez à renseigner `DEFAULT_RELAY_URL` dans `app.js` avant de publier, sinon chaque visiteur devra configurer l'URL lui-même.

## Lancer en local

Aucune installation nécessaire. Servez le dossier `app/` avec n'importe quel serveur statique, par exemple :

```bash
cd app
python -m http.server 8000
# puis ouvrez http://localhost:8000
```

(Ouvrir `index.html` directement en `file://` fonctionne aussi pour l'interface, mais le service worker et l'installation PWA exigent http/https.)

## Idées d'évolution

- Réponses en streaming (affichage mot à mot).
- Choix d'un modèle gratuit précis pour des réponses plus régulières en français.
- Code d'accès dans le relais pour protéger le quota.
- Entrée vocale et lecture des réponses.
- Synchronisation de l'historique entre appareils.

---

*Apprendre le code. Maîtriser l'IA. Construire le futur.* — Codes with Nexgen IA
