# Suivi des nids — Groupe rapaces

Application web installable (PWA) pour suivre les nids de rapaces du groupe de Saône-et-Loire :
nids, observations datées, états historisés, carte IGN, synthèse de saison, saisie hors ligne.

- `app/` : l'application (SvelteKit en mode 100 % navigateur, Firebase Auth + Firestore, hébergement Firebase)
- `migration/` : script de reprise du classeur Excel d'origine

## Modèle de données (Firestore)

| Collection | Contenu | Qui lit | Qui écrit |
|---|---|---|---|
| `nids/{code}` | fiche du nid (commune, boisement, état…) ; `espece` et `certitudeEspece` : valeur du fichier d'origine, jamais modifiée | tous | participant : crée ; auteur : modifie ; tout participant : change l'état ; admin : tout |
| `coords/{code}` | position WGS84 + précision GPS, **séparée de la fiche** | participants, admins | auteur ou admin (déplacer un nid) |
| `observations/{id}` | date, observateurs, espèce, indice de reproduction, non occupé, poussins / jeunes (+ précision : exact, au moins, incertain), remarque | tous | participant : ajoute ; auteur : modifie ou supprime ; admin : tout |
| `etats/{id}` | historique des états (en place, dégradé, disparu, à rechercher, archivé) | tous | participant : ajoute ; admin : corrige |
| `users/{uid}` | profil : nom, rôle, nom dans le fichier importé | soi-même, admins | création via invitation ; admin |
| `invitations/{email}` | invitations en attente, avec le rôle prévu | admins | admins |
| `usage/{jour}` | compteurs de consommation du jour (ouvertures, lectures, écritures, personnes), estimés par les appareils | admins | chacun ajoute les siens |
| `journalConnexions/{id}`, `journalExports/{id}` | qui s'est connecté ou a exporté, quand, sur quel type d'appareil ; écrit par les appareils, effacé au bout d'un an | admins | chacun ajoute les siennes ; jamais modifiées |
| `journalSaisies/{id}` | qui a créé, modifié ou supprimé un nid ou une observation, quand, et ce qui a changé (jamais les coordonnées) ; écrit par les appareils, effacé au bout d'un an | admins | chaque participant ajoute les siennes ; jamais modifiées |
| `config/app` | espèces, personnes, essences, seuils, périodes sensibles | tous | admins |

Rôles : **lecteur externe** (tout sauf les positions, pas de carte), **participant** (tout, saisit, modifie ses
propres données), **administrateur** (tout, comptes, paramètres, sauvegarde et restauration).
Les règles sont dans `app/firestore.rules` : elles sont appliquées par le serveur, l'interface ne fait que suivre.

Le bilan d'une saison (jeunes au nid / nid occupé / autre) est calculé à partir des observations :
pas de saisie en double. Les seuils sont réglables dans l'administration.

**L'espèce n'est pas une propriété du nid** : un nid peut servir à plusieurs espèces au fil du temps. Elle vient des
observations datées (dernière espèce vue, espèces successives). Un nid vide n'est rattaché à aucune espèce, d'où des
taux de contrôle et d'occupation tous nids confondus, et un simple nombre de nids occupés par espèce.

## Mise en route

### 1. Créer le projet Firebase (une fois)

1. Avec un compte Google **dédié au groupe** (pas un compte personnel), ouvrir https://console.firebase.google.com
   et créer un projet, par exemple `rapaces71` (l'adresse sera `rapaces71.web.app`).
2. **Firestore Database** → Créer → mode production → région **`eur3` (Europe)**. La région ne se change plus ensuite.
3. **Authentication** → Commencer → activer **Adresse e-mail/Mot de passe** (sans le lien par e-mail).
   Ajouter aussi le fournisseur **Google** (e-mail d'assistance : celui du compte du groupe).
   Un compte Google n'a accès à rien sans invitation pour son adresse.
   Dans Paramètres → Modèles, mettre les e-mails en français.
4. **Paramètres du projet** → Vos applications → ajouter une application Web → copier la configuration
   dans `app/.env` (modèle : `app/.env.exemple`).
5. Ajouter un deuxième administrateur au projet Google (Paramètres → Utilisateurs et autorisations).

### 2. Déployer

```bash
cd app
npm install
npx firebase login
npx firebase use --add          # choisir le projet créé
npm run deployer                # build + règles Firestore + hébergement
```

### 3. Premier administrateur

Dans la console Firestore, créer à la main le document `invitations/<votre e-mail en minuscules>`
avec les champs `email` (texte) et `role` = `admin`. L'**ID du document** doit être l'adresse elle-même : ne pas
laisser la console en générer un (« ID automatique »), sinon l'invitation n'est pas trouvée. Puis, dans l'appli : **Créer mon compte** avec cette adresse,
confirmer l'e-mail, saisir son nom. Les invitations suivantes se font depuis Plus → Administration.

### 4. Importer le fichier Excel

```bash
cd migration
python3 -m venv .venv && .venv/bin/pip install openpyxl pyproj
.venv/bin/python migrer.py "fichier_nids.xlsx" sortie
```

Produit `sortie/import.json`, `sortie/a_verifier.xlsx` (lignes à corriger) et `sortie/rapport.md`.
Dans l'appli : Administration → Sauvegarde → Restaurer → choisir `import.json` (mode Fusionner).
`sortie/` contient les positions des nids : ne pas le partager ni le committer (il est ignoré par git).

Les données importées n'appartiennent à personne : seuls les admins peuvent les modifier. Quand une personne a
son compte, l'admin choisit son « nom dans le fichier importé » puis clique sur **Lui rattacher les données
importées** : elle devient propriétaire de ses nids et observations.

## Déploiement automatique (GitHub Actions)

Pousser un tag commençant par `v` lance les tests puis le déploiement (hébergement + règles Firestore) :

```bash
git tag v1.0.0 && git push origin v1.0.0
```

Le déploiement est refusé si le commit étiqueté n'est pas sur `main`.

Le workflow (`.github/workflows/deployer.yml`) peut aussi être lancé à la main depuis l'onglet Actions.
Réglages du dépôt (Settings > Secrets and variables > Actions) :

- variables `VITE_FIREBASE_*` : la configuration web, comme dans `app/.env` ;
- secret `FIREBASE_SERVICE_ACCOUNT` : clé JSON d'un compte de service du projet
  (console Google Cloud > IAM > Comptes de service, rôle « Administrateur Firebase »).

## Adresses

L'appli est servie sur https://nids-rapaces.web.app. L'ancienne adresse (`rapaces71.web.app`) reçoit la même version, avec un
bandeau de déménagement (`app/src/lib/adresse.js`). Les deux sites sont déclarés dans `app/firebase.json`.
Une nouvelle adresse doit être ajoutée dans Authentication → Paramètres → Domaines autorisés, sinon la connexion Google échoue.

## Retours des testeurs

Un compte coché « Testeur » (Administration → Comptes) voit un bouton pour épingler des commentaires sur les pages, répondre et
suivre leur état, à la manière de Vercel. Le widget [SitePing](https://siteping.dev) n'est téléchargé que par ces comptes, et
le serveur auto-hébergé (`ADRESSE_RETOURS`) vérifie ce droit avec le jeton de connexion Firebase. Un administrateur coché
« Testeur » peut résoudre ou supprimer tous les commentaires. Aucune capture d'écran n'est envoyée.
`VITE_RETOURS` donne une autre adresse de serveur pour les essais.

## Développement

```bash
cd app
npm run dev                     # avec un .env rempli
npm test                        # tests des règles métier (bilans, taux, alertes, Lambert 93, filtres)
npm run test:regles             # tests des droits Firestore contre l'émulateur (nécessite Java 21+)
```

Mode démo sans Firebase (développement uniquement, lecture seule) :
`VITE_DEMO=/@fs/chemin/absolu/vers/import.json npm run dev`, puis ajouter `?role=lecteur|participant|admin` à l'URL.

## Hors ligne

- Les données lues restent sur l'appareil (cache Firestore). Les saisies faites sans réseau sont gardées et
  envoyées automatiquement ; un compteur « en attente d'envoi » s'affiche, puis un message confirme l'envoi.
- Le service worker (`app/scripts/sw-modele.js`, généré au build) garde l'appli et les fonds IGN consultés.
  Plus → Cartes hors ligne permet de pré-télécharger une zone.
- Sur iPhone, l'appli doit être **ajoutée à l'écran d'accueil** pour que Safari ne supprime pas les données.
- La première connexion sur un appareil demande du réseau. La déconnexion efface les données de l'appareil.

## Quotas gratuits Firebase (offre Spark)

50 000 lectures et 20 000 écritures par jour, 1 Go stocké, 10 Go d'hébergement. Avec environ 200 nids et
quelques centaines d'observations par an, l'usage reste très en dessous de ces limites.
