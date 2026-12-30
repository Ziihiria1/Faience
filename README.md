# Jeux à deux

Deux jeux pour deux joueurs, chacun sur son téléphone : **Faïence** (d'après Azul) et **Chakras** (d'après Chakra, jeu de base sans les modules d'extension). Au lancement, on choisit le jeu. Site statique pour GitHub Pages ; les parties transitent par une base Firebase Realtime Database gratuite.

## Fonctionnement

- Chaque téléphone a son profil (nom + personnage), enregistré sur le téléphone.
- **Nouvelle partie** crée un salon avec un code à 5 caractères (sans I, O, 0 ni 1).
- **Rejoindre une partie** : l'autre joueur tape ce code, ou ouvre le lien partagé. La partie démarre aussitôt.
- Les parties en cours sont en tête de l'accueil, avec « À toi de jouer » en premier. Un code collé avec tout le message d'invitation est reconnu.
- Le bouton ou geste **Retour** du téléphone ferme la dernière chose ouverte (fenêtre, sélection, partie, jeu) sans quitter l'application. Une partie quittée reste enregistrée.
- La partie se joue téléphone à l'horizontale. Si la rotation automatique est bloquée, l'écran se tourne tout seul : tourne le téléphone vers la gauche.
- La vignette de l'adversaire, avec l'icône à quatre carrés, affiche son plateau.
- Pendant le tour adverse, **Prévenir** ouvre le partage du téléphone avec un rappel et le lien de la partie.
- Faïence : les tuiles du centre sont regroupées par couleur, avec leur nombre.
- Chakras : une action en pointillés explique, quand on la touche, ce qu'elle fait et pourquoi elle est indisponible. Le menu propose des signes sur les énergies pour mieux distinguer les couleurs.
- La partie reste dans le salon : on peut fermer la page et reprendre plus tard depuis « Parties en cours ». En fin de partie, **Revanche** relance dans le même salon et le compteur de victoires continue.

## Direction artistique

Des cartes à collectionner : aplats de couleur vive, personnages au trait noir épais, gribouillis d'une seule couleur, titres très gras. Deux règles :

1. **Aplat = fond. Contour noir épais = pièce, personnage ou commande.** Un élément qui ne se touche pas n'a pas de contour.
2. **Citron vert = maintenant** : à qui de jouer, ce qui est choisi, le bouton qui valide.

- Cinq personnages, un par couleur de tuile, servent d'emblèmes de profil et d'illustrations : Cyklo (bleu), Piou (orange), Croc (rouge), Minuit (noir), Dodo (cyan).
- En partie, les tuiles à motifs et le plateau pierre et bleu de Faïence gardent leur dessin d'origine.
- Bleu pour Faïence, prune pour Chakras. Le thème sombre assombrit les fonds et garde les pièces.
- Tous les dessins sont originaux et se trouvent dans `art.js`. Police : Archivo.
- Après une modification, augmente le numéro `?v=` des fichiers dans `index.html` : les téléphones chargent alors la nouvelle version ensemble.

## Chakras : choix d'interprétation

- Jetons Plénitude : 8 jetons, deux de chaque valeur de 1 à 4 ; 7 sont tirés au hasard pour le Karma.
- Un chakra harmonisé est verrouillé : ses énergies ne bougent plus, et les déplacements le sautent.
- Les énergies de couleur ne descendent pas dans la Terre ; seules les noires y sont apaisées.
- On ne remonte pas d'énergie dans les bulles de Bhagya.
- Bonus d'alignement : chakras harmonisés consécutifs en partant du rouge ; +2 au(x) joueur(s) qui en ont le plus (au moins 1).
- Si le sac et le Maya sont vides, la partie se termine à la fin du tour, comme pour 5 chakras harmonisés.
- Les valeurs de plénitude sont cachées à l'écran mais présentes dans les données du salon.

## Installation (une fois, ~10 minutes)

### 1. Créer la base Firebase

1. Va sur <https://console.firebase.google.com> avec un compte Google, puis **Créer un projet** (Google Analytics inutile).
2. Menu **Créer › Realtime Database › Créer une base de données**. Emplacement : **Belgique (europe-west1)**. Mode : **verrouillé**.
3. Onglet **Règles** : remplace tout par le contenu de `database.rules.json`, puis **Publier**.

### 2. Déclarer l'application Web

1. Roue dentée **Paramètres du projet › Général › Vos applications**, icône **`</>`** (Web). Donne un nom, pas besoin d'hébergement Firebase.
2. Firebase affiche un bloc `const firebaseConfig = { … }`. Copie ses valeurs dans `config.js` à la place des `COLLE-ICI`.
3. Vérifie que `databaseURL` est présent (si le bloc ne l'affiche pas, copie l'URL en haut de l'onglet Realtime Database, du type `https://xxx-default-rtdb.europe-west1.firebasedatabase.app`).

Ces valeurs ne sont pas secrètes : elles identifient la base. La sécurité vient des règles (on ne peut lire un salon qu'en connaissant son code, et on ne peut pas lister les salons).

### 3. Publier sur GitHub Pages

1. Crée un dépôt sur GitHub et dépose-y tous les fichiers de ce dossier (bouton **Add file › Upload files**).
2. **Settings › Pages › Build and deployment** : Source **Deploy from a branch**, branche **main**, dossier **/ (root)**, **Save**.
3. Une à deux minutes plus tard, le site est en ligne à `https://<ton-pseudo>.github.io/<nom-du-depot>/`.

### 4. Sur vos téléphones

1. Ouvrez l'adresse, créez chacun votre profil.
2. Conseillé : **Ajouter à l'écran d'accueil** (Safari : bouton Partager ; Chrome : menu ⋮). Le jeu s'ouvre alors en plein écran, sans barres du navigateur, et le plateau est plus grand.

## Tester sans Firebase

Ouvre `index.html?local` (ou le bouton « Tester sur cet appareil ») dans deux onglets du même navigateur, un profil par onglet. Les salons restent dans ce navigateur.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page unique |
| `style.css` | Mise en forme (portrait pour les menus, paysage pour la partie) |
| `art.js` | Dessins : tuiles, énergies, personnages, gribouillis |
| `engine.js` | Règles de Faïence (pur, sans réseau) |
| `chakra-engine.js` | Règles de Chakras (pur, sans réseau) |
| `chakra-ui.js` | Écran de partie de Chakras |
| `backend.js` | Accès Firebase, et stockage local pour le mode test |
| `app.js` | Écrans et interactions |
| `config.js` | Configuration Firebase à remplir |
| `database.rules.json` | Règles de sécurité à coller dans Firebase |
| `manifest.webmanifest`, `icon-*.png` | Installation sur l'écran d'accueil |

## Limites connues

- Pas de notification quand c'est ton tour si l'application est fermée. Page ouverte : le titre affiche « ● À toi » et Android vibre.
- Les profils ne sont pas protégés par mot de passe : quelqu'un qui connaît le code d'un salon et ouvre le site peut y lire la partie. Les codes ne sont pas listables.
- Quota gratuit Firebase (Spark) : 1 Go stocké, 10 Go transférés par mois, 100 connexions simultanées. Une partie pèse quelques kilo-octets.
