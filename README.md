# NBA Fantasy Stats Tracker

Compagnon fantasy statique, orienté comparaison de joueurs et trades. Node.js 22+ sert uniquement aux outils locaux et aux tests ; aucune dépendance à installer, aucun backend ni compte utilisateur dans le site.

```sh
npm test
npm run validate
npm run preview
```

Ouvrir `http://127.0.0.1:4173/NBA-Fantasy-Stats-Tracker/`. Le serveur écoute uniquement sur cet ordinateur. Le sous-chemin reproduit celui de GitHub Pages. L'ouverture directe en `file://` n'est pas prise en charge : utiliser le serveur HTTP.

## Fonctionnalités

- Recherche avec clavier et noms accentués ; profils, graphiques, classements et comparaison historique de 2 à 4 joueurs.
- Archive 2021–22 à 2025–26 conservée à l'identique : 1 029 joueurs, 2 867 lignes, identifiants NBA originaux. Les 17 avertissements d'arrondi préexistants restent visibles. Les totaux reconstruits depuis ces moyennes sont approximatifs.
- Trades de 1 à 5 joueurs par côté, dont 2v1 et 3v2. Le nombre de places est celui du côté le plus grand. Chaque place libérée reçoit une hypothèse de free agent à **28,5 FPTS/match**, modifiable. Affichage de la somme des AVG, de la moyenne par place et de B − A. Cela ne mesure pas l'effet exact sur une moyenne d'équipe pondérée par matchs et ne représente pas une disponibilité réelle en free agency.
- Une même période et un même barème s'appliquent aux deux côtés. Une moyenne absente bloque le calcul ; une vraie moyenne de zéro reste valable. Exemple de référence testé : 40 + 35 contre 50 + 28,5 → 75 contre 78,5, écart +3,5 et +1,75 par place.
- 2026–27 uniquement : lignes par match, sommes brutes, moyennes, pourcentages calculés depuis les tirs cumulés, forme sur 7/14/30 jours calendaires UTC, journal et comparaison aux années antérieures.
- Similitudes selon postes ESPN compatibles, proximité d'AVG ou les deux ; période, taille d'échantillon, DNP et lignes manquantes affichés. Au moins 3 matchs complets par défaut, réglable. Les combinaisons ESPN sont des ensembles de PG/SG/SF/PF/C ; G/F/C historique ne sert jamais à les inventer.
- Initiales, aucune photo. Aucun compte ni watchlist.

## État des données

**Les données Highlightly 2026–27 sont connectées sous autorisation du propriétaire, mais l’import reste partiel.** Le point de départ du 10 novembre contient 154 matchs réguliers recensés et 22 box scores vérifiés. Les compteurs du fichier publié font foi pour l’état actuel. Les anciennes saisons sont conservées. Les matchs manquants ne sont jamais interprétés comme des zéros.

Le workflow quotidien tente une collecte à **09:23 UTC**, avec des vérifications de secours à **11:41, 13:41, 15:41, 18:41 et 21:41 UTC**. Ces horaires peuvent être retardés ou ignorés par GitHub Actions ; ils ne garantissent pas une heure de publication. Une journée déjà réservée est ignorée explicitement, sans second appel, même si la première collecte a échoué. Le plafond reste de 90 requêtes maximum avec une réservation durable empêchant une seconde consommation le même jour. Il inventorie la saison, contrôle jusqu’à six matchs récents puis importe les box scores manquants du plus ancien au plus récent. Chaque réponse reçue est sauvegardée dans une quarantaine chiffrée avant validation et avant l’appel suivant, y compris lorsqu’elle est rejetée ; chaque match accepté possède aussi son checkpoint normalisé. Les erreurs fournisseur restent signalées et ne sont pas publiées comme statistiques. Une liaison NBA manquante ne bloque plus les statistiques : la fiche de saison reste utilisable et l’historique est rapproché séparément, sans jointure par nom. Aucun secret ni réponse brute en clair n’est publié. La récupération des archives exige de conserver la clé utilisée lors de leur création ; voir les limites et procédures dans [DATA-OPERATIONS](docs/DATA-OPERATIONS.md).

Le barème par défaut reste :

`PTS + 3PM + 2 × FGM − FGA + FTM − FTA + REB + 2 × AST + 4 × STL + 4 × BLK − 2 × TO`

Les barèmes personnalisés sont conservés localement et signalés « Custom scoring ». Aucun arrondi intermédiaire : l'affichage seul arrondit. Avec un barème personnalisé, l'hypothèse de free agent doit être évaluée dans ce même barème.

## Architecture

- `data/history-v1.json` : archive originale extraite du HTML, vérifiée par empreinte et comparaison complète avec le commit d'origine.
- `assets/core.mjs` : calculs et validation partagés entre navigateur, collecteur et tests.
- `assets/legacy.js` : moteur historique local explicite ; aucun remplacement global de `window.fetch`.
- `assets/adapter.js`, `app.js`, `companion.js` : adaptation des fonctions existantes et interface actuelle.
- `data/manifest.json` : référence relative et SHA-256 d'un fichier immuable dans `data/releases/`.
- `tools/collect.mjs` : collecte hors navigateur, candidat local dans `.local/`, jamais de push ni déploiement.
- `tools/import-positions.mjs` : import ESPN séparé avec validation de chaque identité, date et source.
- `tools/publish.mjs` : sélection d'un JSON validé **sur disque local**, remplacement atomique du manifeste, conservation du manifeste précédent et de toutes les versions.
- `sw.js` : cache complet distinct par version publiée, contrôles automatiques dans les onglets actifs et conservation des saisies avant rechargement. `assets/loader.mjs` conserve séparément la dernière version de données validée. Voir [les détails et preuves de migration](docs/APP-UPDATES.md).

La première visite demande une connexion. « Offline app cache ready » dans Data & scoring confirme la préparation du cache. Une reprise sur version en cache conserve sa date de collecte et affiche un avertissement. Les requêtes de données expirent au bout de 8 secondes avant repli. L’installation du cache applicatif utilise un délai de 10 secondes par ressource. Les chemins, icônes et manifeste sont relatifs au dossier du site.

## Connexion future et publication

Lire [le guide de collecte](docs/DATA-OPERATIONS.md) avant toute première exécution. Les exemples de configuration et de planning restent **désactivés**. Le site utilise le déploiement GitHub Pages/Jekyll existant depuis `main`. `_config.yml` exclut outils, tests, documentation, configurations et fichiers locaux du site ; le workflow Highlightly quotidien est dans `.github/workflows/highlightly-daily.yml`.

Prérequis avant alimentation 2026-27 : accès aux données de cette saison et droits de republication à vérifier ; champs réels des box scores à contrôler ; règles de classification de matchs et correspondances d’identités vérifiées ; source/date de l’import manuel ESPN. L’actualisation quotidienne a été autorisée ; le rattrapage complet reste soumis aux quotas, à la qualité du fournisseur et aux classifications de matchs vérifiées. Les correspondances NBA sont facultatives pour importer les compteurs, mais obligatoires pour relier l’historique. Les clés restent exclusivement dans le processus local, hors du dépôt et du navigateur.

Résultats de validation et limites : [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Highlightly : publication sous attestation

Le collecteur reste désactivé par défaut. La publication des statistiques normalisées exige une attestation explicite du propriétaire confirmant la permission du fournisseur pour le fichier public. Le site signale les échantillons partiels et leurs dates. Le runner quotidien traite désormais le retard de toute la saison, avec reprises durables ; une fenêtre de trois jours sert uniquement aux corrections récentes. Le secret reste dans GitHub Actions. Voir [la procédure et les limites](docs/DATA-OPERATIONS.md#publication-highlightly-autorisée-et-fréquence).

## Autonomie et dépannage

Voir [le guide sans ChatGPT](docs/AUTONOMY.md) : contrôles indépendants, réparation hors API, erreurs et limites.
