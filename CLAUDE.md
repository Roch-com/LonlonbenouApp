# LONLONBENU — L'application hub du couple

> Contexte projet pour Claude Code. Référence complète : `docs/cahier-des-charges.pdf` (à copier dans le repo).
> Nom de marque : **LONLONBENU** (Lonlon = l'amour, Benou = la chose → « la chose de l'amour »).
> Couple pilote / environnement de test : **Rochaelle** (Rochambeau & Gaëlle).

## Vision

Hub numérique premium pour couples : communication, organisation, présence et intimité dans une seule app. Objectif produit : devenir le "mémoire externe" du couple pour réduire les ruptures liées au manque de communication.

## Garde-fous éthiques — NON NÉGOCIABLES

Ces règles priment sur toute autre considération technique. Toute fonctionnalité touchant aux modules sensibles (position, cycle, axes de croissance, score, confidences) DOIT respecter :

1. **Réciprocité stricte** — ce qui est visible par l'un l'est dans les mêmes conditions pour l'autre. Jamais d'observation à sens unique. À vérifier explicitement dans chaque PR touchant à ces modules.
2. **Consentement et opt-in symétrique** — activation conjointe à l'onboarding, désactivation possible à tout moment par chacun, sans notification négative envoyée à l'autre.
3. **Aucun mode furtif** — aucune fonctionnalité ne doit permettre à un partenaire d'observer l'autre sans que celui-ci en soit informé (ex. : pause du partage de position toujours notifiée symétriquement).
4. **Bienveillance dans les textes** — micro-copy, notifications, messages d'erreur : jamais de ton culpabilisant ou moralisateur.

Si une implémentation demandée contredit ces principes, le signaler avant de coder.

## Stack technique recommandée

- **Mobile** : React Native (cross-platform iOS/Android)
- **Backend** : API REST/GraphQL, Node.js ou équivalent, PostgreSQL pour les données structurées
- **Données sensibles** (position, cycle, chat, confidences) : chiffrement de bout en bout (protocole type Signal), chiffrement au repos AES-256 pour le reste
- **Temps réel** : WebSocket ou service managé (Firebase/Pusher) pour le chat
- **Cartographie** : Mapbox ou Google Maps Platform, géolocalisation adaptative (fréquence réduite à l'arrêt)
- **Notifications** : FCM / APNs
- **Auth** : OAuth2/JWT

## Identité de marque (pour le design système)

**La source de vérité est `packages/shared/src/design/tokens.ts`**, jamais cette
section : elle a décrit pendant un temps une palette dorée qui n'existait plus
dans le code.

- **Le bleu est la couleur principale** : `#1D4E89`, `#123661` en foncé.
- **L'or (`#A98A4C`) est un accent secondaire**, réservé aux moments rares. Le
  répandre le banalise et le fait virer « application bancaire ».
- Rose `#A8455A`, ivoire `#F5F8FC`, encre `#0F1D30`.
- Typographie : serif élégante pour les titres (ex. Cormorant Garamond), sans-serif lisible pour le contenu (ex. Manrope)
- Ton : premium, glamour, fluide — jamais utilitaire ou froid

### Le langage des écrans

- **Une couverture bleu nuit porte le titre**, un seul par écran, et le contenu
  se pose dessus comme une feuille. L'écran déclare son `EnTete` en premier
  enfant ; `composition.tsx` le remonte. Ne pas remettre de titre dans le
  défilement.
- **Pas d'emoji dans l'interface.** `Pictogramme` donne à chaque emoji du
  catalogue partagé son dessin et sa teinte ; un nouvel emoji de catégorie s'y
  ajoute. Les emojis restent dans les messages, les réactions et les
  notifications.
- `surCouverture*` ne bascule pas avec le thème : la couverture reste sombre
  dans les deux, et la barre d'état y reste claire.
- Une rubrique vide passe par `EtatVide`, un titre de carte par `surtitre`
  (sans capitales).
- **Un texte se mérite.** Pas de phrase sous le titre d'un écran, pas
  d'explication d'un réglage déjà accordé, une garantie se dit une seule fois
  (« Qui voit quoi » la porte en entier). Restent : ce qui précède un
  consentement, ce qui est irréversible, les réserves médicales, le rappel fait
  au partenaire sur le cycle. Deux lignes au plus.
- Vérifier à **360 points de large**, la largeur du couple pilote.

### Le logo — « Le Creux »

Deux moitiés qui se rejoignent ; le cœur n'est jamais dessiné, c'est le vide
qu'elles laissent entre elles. Trois choix l'éloignent du carré bleu générique :
une **superellipse** plutôt qu'un rectangle arrondi (elle se tient comme un
sceau, pas comme une pastille d'interface), **deux bleus** plutôt qu'un (deux
personnes, pas un bloc), et une **ligne d'or à la jointure, interrompue par le
cœur**.

`design/logo/creux.py` fait foi pour le dessin. Il produit deux choses, et les
deux doivent être régénérées ensemble après toute retouche :

```
python3 design/logo/creux.py apps/mobile/assets          # les icônes
python3 design/logo/creux.py --ts > apps/mobile/src/components/chrome/traces.ts
```

`traces.ts` est engendré — ne pas le modifier à la main. Il porte les mêmes
contours en SVG : les deux moitiés, leurs versions monochromes, le creux et la
jointure. `Marque.tsx` en tire les déclinaisons (couleur, monochrome, inversée
et les assemblages), `MarqueAnimee.tsx` l'ouverture.

La charte complète (construction, déclinaisons, air minimal, interdits, cas
d'usage, mouvement, langage des écrans) a pour source `design/logo/charte.html`.
Elle est en ligne, en accès privé : <https://claude.ai/artifact/4kRBuEgDqZmQwDqVmY7Xpq>

L'ancienne adresse (`1ad1721b…`) porte la v1 et n'est plus modifiable : elle
n'appartient pas au compte actuel.

Le PDF s'engendre de la **même** page, seule s'ajoute la feuille d'impression.
Après toute retouche, régénérer le PDF **et** remettre la page en ligne :

```
python3 design/logo/charte_pdf.py design/logo/charte.html docs/LONLONBENU_Charte_Marque_Le_Creux.pdf
```

Deux choses à savoir si on y retouche. La feuille d'impression doit redéclarer
ses jetons clairs sur `:root:not([data-theme="light"])` et pas seulement sur
`:root` : la page porte ses jetons sombres sur ce sélecteur-là, plus spécifique,
et un aperçu sorti sur une machine en thème sombre donne du texte clair sur le
fond blanc forcé. Et les polices viennent de Google Fonts au moment du rendu :
sans `--virtual-time-budget`, le PDF sort en police de repli sans rien dire.

Deux pièges rencontrés, à ne pas réintroduire :

- **Le rognage d'Android** ne suit pas la boîte englobante mais le **rayon
  maximal depuis le centre**. Le premier avant-plan débordait du cercle alors
  que sa boîte tenait. `SUR_ANDROID` le calcule.
- **La ligne d'or ne peut pas être percée par « pair-impair »**, contrairement
  au sceau : ce mode inverse ce qui est couvert deux fois, et le cœur étant
  bien plus large que la bande, c'est le cœur entier qui se remplissait d'or.
  La soustraction est faite dans le générateur (`jointure_svg`), qui livre deux
  polygones disjoints.
- **Alléger un contour se fait avant de le couper, jamais après.** La coupe
  introduit les deux sommets qui tiennent le bord droit d'une moitié ; les
  décimer ensuite en supprime un sur six, et le bord devient une diagonale qui
  traverse le sceau.

## Les 6 pôles fonctionnels et priorités MVP

Légende : **P0** = MVP obligatoire · **P1** = V1.1 · **P2** = évolution ultérieure

### Pôle ① — Présence & connexion quotidienne

- Tableau de bord / Accueil — **P0**
- Carte & Présence (géoloc) — **P0** statuts manuels + check-in + SOS · **P1** carte temps réel, ETA, geofencing, point de rencontre à mi-chemin
- Chat du couple — **P0** messagerie + notes douces + humeur · **P1** messages programmés, modèles guidés
- Compteur & Widgets — **P0** compteur · **P1** widgets écran verrouillé

### Pôle ② — Communication profonde & croissance

- Axes de croissance (fonctionnement en miroir obligatoire, jamais à sens unique) — **P0** structure de base · **P1** assistant de reformulation
- Espace de confidences — **P0** gratitude + lettres · **P1** questions de complicité, brouillon différé 24h
- Parcours guidé du couple — **P1**
- Score d'implication (jamais une note de la personne, toujours de l'activité observable ; score de couple mis en avant plutôt que classement individuel) — **P0** base + suggestions privées · **P1** historique avancé

### Pôle ③ — Vie pratique partagée

- Calendrier partagé — **P0**
- Projets de couple — **P0** projets/jalons · **P1** projet surprise (visible d'un seul partenaire jusqu'à révélation programmée)
- Finances partagées — **P1** saisie manuelle · **P2** agrégation bancaire
- Initiatives & sorties — **P0** création/journal · **P1** catalogue algorithmique

### Pôle ④ — Intimité & bien-être

- Cycle & fertilité (3 niveaux de partage contrôlés EXCLUSIVEMENT par la partenaire concernée) — **P0** saisie/calcul/partage niv.1-2 · **P1** synchro santé, mode désir d'enfant
- Complicité & connexion — **P1**

### Pôle ⑤ — Mémoire & complicité

- Souvenirs / Album — **P1**
- Love Map — **P1**
- Journal du couple — **P2**

### Pôle ⑥ — Sécurité & réglages (transverse)

- Réglages du couple — **P0**
- Notifications intelligentes — **P0** socle · **P1** personnalisation fine
- Sécurité & confidentialité (verrou biométrique, dissociation de compte en cas de rupture avec révocation immédiate des accès croisés) — **P0**

## Conventions de code (à ajuster en Sprint 0)

- Structure suggérée : `/apps/mobile`, `/apps/api`, `/packages/shared` (types, design tokens)
- Nommage des dossiers par pôle : `features/presence`, `features/croissance`, `features/vie-pratique`, `features/intimite`, `features/memoire`, `features/reglages`
- Toute entité sensible (position, cycle, confidences, messages) porte un champ de visibilité explicite en base — ne jamais faire de requête qui contourne ce filtre
- Tests obligatoires sur la logique de réciprocité avant de merger un module sensible
- **Toute modification du schéma ou d'un type persisté doit être vérifiée contre PostgreSQL**, pas seulement en mémoire :

  ```
  LONLONBENU_TEST_DATABASE_URL=<url> npx vitest run apps/api
  ```

  Le dépôt en mémoire range l'objet entier ; l'adaptateur SQL n'écrit que les colonnes qu'il nomme, et la base porte des contraintes que la mémoire ignore. Un champ ajouté à un type et oublié dans la migration compile, passe toute la suite en mémoire, et se perd **silencieusement** à chaque écriture réelle. C'est arrivé deux fois : `dureeDeclaree` du cycle, et le module `activite` absent du `CHECK` de `partages`.
- Ne jamais compléter une migration déjà appliquée : le lanceur l'enregistre et ne la rejoue nulle part. Toujours un nouveau fichier numéroté.
- **Monter `expo.version` dès qu’une dépendance native change** (ajout, retrait ou montée de version d’un module natif). La version d’exécution des mises à jour OTA en découle (`runtimeVersion: appVersion`) : l’oublier laisserait un JavaScript neuf atterrir sur un binaire qui ne l’attend pas.

  La politique `fingerprint`, plus automatique, a été essayée puis retirée : elle exige que la machine locale et EAS calculent le même hachage, ce qu’un `app.config.js` conditionnel et des paquets désalignés suffisent à casser. Le build échoue alors à « Configure expo-updates », sans qu’aucune vérification locale ne l’ait vu venir.
- **`eas update` ne lit pas le bloc `env` du profil de build.** Celui-ci ne vaut
  que pour `eas build`. Les variables `EXPO_PUBLIC_*` d'une mise à jour à
  distance viennent des variables d'environnement **EAS** (`eas env:set
  --environment preview`), et elles sont insérées dans le paquet au moment de
  l'empaquetage.

  Publier une mise à jour sans elles produit une application qui cherche son
  serveur sur `127.0.0.1` et n'affiche qu'un « pas de connexion ». Rien ne dit
  que c'est un défaut de configuration. C'est arrivé, et les deux comptes se
  sont retrouvés déconnectés.

  Vérifier avant chaque `eas update` : `npx eas-cli env:list --environment
  preview` doit montrer `EXPO_PUBLIC_API_URL`. Hors développement, l'absence
  d'adresse est désormais signalée à l'écran plutôt que déguisée en panne de
  réseau (`estConfigurationManquante` dans `lib/api/configuration.ts`).
- **Mises à jour.** Deux chemins, à ne pas confondre :

  - *Mineure* (JavaScript seul) : `eas update`, rien à annoncer. L'application
    la télécharge en silence et propose de redémarrer ; elle ne redémarre
    **jamais d'elle-même**. Le brouillon de la conversation est gardé
    (`lib/brouillons.ts`), pas la saisie d'un formulaire ouvert.
  - *Majeure* (nouveau binaire, `expo.version` montée) : c'est `GET /version`
    qui l'annonce, depuis l'environnement du serveur et **sans toucher la base**.

  Pour annoncer une majeure, dans cet ordre : **le binaire d'abord, l'annonce
  ensuite.**

  1. Construire et mettre en ligne le binaire, puis ouvrir son lien depuis un
     téléphone.
  2. Dans Render : `LONLONBENU_LIEN_ANDROID` et/ou `LONLONBENU_LIEN_IOS`
     (`https://`, ou `market://details?…` / `itms-apps://`),
     `LONLONBENU_NOUVEAUTES` (trois au plus, 80 caractères, séparées par `|`),
     puis `LONLONBENU_VERSION_DERNIERE`, qui allume l'annonce.
  3. Vérifier `/version`. `annonce: null` veut dire qu'une valeur manque ou est
     fausse : une seule suffit à tout taire, et le journal de démarrage la nomme.
  4. `LONLONBENU_VERSION_MINIMALE` en dernier, et seulement si l'ancienne version
     ne peut plus fonctionner : en dessous, seul le SOS reste accessible. Le
     serveur doit donc continuer d'accepter le SOS des anciennes versions.

  Un binaire antérieur à cette fonction n'affiche rien tant qu'il n'a pas reçu
  par `eas update` le JavaScript qui la porte.
- **Ne jamais interroger la base plus souvent qu'elle ne s'endort.** Le
  balayage des rappels tournait toutes les cinq minutes dans le processus du
  serveur ; Neon suspend son calcul après cinq minutes d'inactivité. La base
  ne dormait donc jamais, tournait jour et nuit, et le palier gratuit a fini
  par refuser toute connexion — `53000`, « quota dépassé ». Plus personne ne
  pouvait se connecter, et `/sante` répondait « ok », puisqu'elle ne regardait
  que le processus.

  `LONLONBENU_RAPPELS_INTERVALLE_MIN=0` éteint le balayage interne ; c'est la
  tâche planifiée externe qui appelle `/taches/rappels` et fixe la cadence.
  La sonde de maintien en éveil de Render doit viser `/sante`, qui ne touche
  pas la base — jamais une route qui s'en sert.

  `/sante/base` donne l'état réel et nomme la cause (`quota_depasse`,
  `mot_de_passe_refuse`, `hote_introuvable`…) sans livrer la chaîne de
  connexion. Elle est séparée de `/sante` à dessein : liée à la sonde de
  l'hébergeur, une base tombée ferait redémarrer le service en boucle.

- **Le serveur démarre sans sa base, et se relève seul.** Le schéma
  s'appliquait avant que quoi que ce soit ne réponde : une base injoignable
  emportait donc l'application *et* tout moyen de savoir pourquoi — plus de
  `/sante`, plus de journal, rien. `preparerLaBase` le fait désormais en tâche
  de fond et réessaie (5 s, 15 s, 30 s, puis la minute) tant que l'erreur dit
  l'indisponibilité. Quand la base revient, l'application repart d'elle-même,
  sans redéploiement.

  Une migration fautive, elle, tue toujours le processus : `causeIndisponibilite`
  dans `db/disponibilite.ts` fait le tri, et ce n'est pas un état passager.
  Ajouter un code à cette table le rend réessayable — à ne faire qu'en
  connaissance de cause.

- Les journaux de build EAS sont compressés en **Brotli** : `curl --compressed` pour les lire. Ils portent la vraie cause, là où `eas build:view` ne rend qu’un « Unknown error ».

## État actuel du projet

- [x] Cahier des charges v1.2 validé (voir `docs/`)
- [x] Sprint 0 : Expo SDK 57 côté mobile ; Node.js + Fastify + PostgreSQL côté API ; auth OAuth2 (Authorization Code + PKCE, JWT RS256) ; schéma dans `apps/api/src/db/schema.sql`
- [x] Scaffold initial de l'app mobile — Expo SDK 57 + expo-router, monorepo npm workspaces
- [x] MVP P0, pôle par pôle — ① ② ③ ④ ⑥ faits ; ⑤ n'a rien en P0 (tout est P1/P2)
- [x] Client réseau mobile : OAuth2 PKCE, jetons au trousseau, rafraîchissement automatique ; axes de croissance adossés au serveur (première tranche verticale)
- [x] Cycle (④) adossé au serveur : `vuePartenaire` rejoué côté serveur, onboarding rewiré sur le vrai appairage
- [x] Confidences (②) adossées au serveur : brouillons strictement locaux, envoi irréversible
- [x] Chat (①) chiffré de bout en bout (X25519 + XChaCha20-Poly1305) et Présence (①) adossés au serveur
- [x] Vie pratique (③) adossée au serveur ; rappels émis par un planificateur serveur via `deciderRemise`, la boucle mobile est supprimée
- [x] **Tous les pôles sont adossés au serveur** — plus aucune source de vérité locale
- [x] P1 : Carte & Présence, pôle ⑤ (Souvenirs, Love Map), Finances partagées
- [x] P1 : Parcours guidé (§8.7), Complicité & connexion (§8.14)
- [x] P2 : Journal du couple (§8.17) — module de synthèse, ne stocke rien
- [x] §8.11 complété : enveloppes de projet, factures récurrentes et leurs rappels
- [x] **Audit ligne à ligne du cahier v1.1** — six manques trouvés et comblés :
      §8.1 (prochaine échéance de projet, dernière note douce reçue), §8.5
      (importance, progrès reconnu, limite d'axes actifs), §8.10 (catégorie,
      jalons assignables), §8.18 (nom d'espace, qui ne quittait jamais le
      téléphone qui l'avait choisi)

- [x] Notes vocales (§8.3) — audio scellé, rangé en base, durée plafonnée à
      deux minutes. **Version montée à 0.2.0** : `expo-audio` est un module
      natif, l'APK 0.1.0 ne recevra plus les mises à jour.

- [x] Logo « Le Creux » et ouverture animée — les deux moitiés se rejoignent et
      le cœur naît de leur rencontre. **Version montée à 0.4.0** :
      `react-native-svg` est un module natif, et une mise à jour OTA portant ce
      JavaScript atterrirait sur un binaire qui ne l'embarque pas. Il faut un
      nouveau build, pas un `eas update`.

- [x] Carnet du cycle (§8.13) — roue, calendrier, historique, fenêtre fertile,
      tests d'ovulation, rappels privés et niveau 3 (« phase + énergie et
      humeur du jour »). Trois règles à ne pas défaire :
      les cycles irréguliers se disent en **fourchette**, jamais en date seule ;
      le désir d'enfant et les rappels ne se lisent que chez la personne
      concernée, **y compris à travers les autres modules** (le parcours guidé
      l'annonçait au partenaire) ; et une clé de rappel ne porte pas de date,
      car elle survit à l'effacement du carnet.

- [x] Notifications poussées de bout en bout — messages, confidences, SOS et
      check-ins préviennent l'autre. Ce qu'il ne faut pas défaire :
      `prevenirLAutre` choisit seul le destinataire, donc **jamais l'auteur** ;
      la phrase poussée nomme la rubrique, jamais le contenu ; les réglages
      partent au serveur (`useSynchroPreferences`), sans quoi « jamais » et le
      silence nocturne n'ont aucun effet. `/sante/push` dit quelles plateformes
      ont réellement leurs clés.

- [x] Photos de l'album (§8.15) sur **Cloudflare R2**, appels qui sonnent
      application fermée, remise à l'heure exacte. **Version montée à 0.5.0** :
      `expo-image-picker` et `expo-image-manipulator` sont des modules natifs.
      Ce qu'il ne faut pas défaire :

      - L'image est **scellée sur le téléphone** ; le serveur ne fait que signer
        des adresses à usage court (`stockagePhotos.ts`). Le cache du téléphone
        garde des fichiers scellés, jamais d'image en clair.
      - Une photo effacée garde sa ligne (`photos.efface_le`) **jusqu'à ce que
        l'image soit détruite** chez Cloudflare. D'où l'absence de clé étrangère.
      - `rappels/reveil.ts` arme une minuterie sur la prochaine échéance connue
        au lieu de sonder la base. Tout ce qui doit partir plus tard passe par
        `reveil.armer` ; `heureDeRemise` est le seul calcul de l'heure.
      - Les préférences portent le **fuseau** de la personne : le serveur vit en
        temps universel, et 7 h 30 n'y tombe pas au même moment.
      - Un appel suit le réglage des messages et le silence nocturne. Il n'est
        jamais mis en file. À la connexion du canal, le serveur redonne la
        sonnerie en cours (`quiSonnePour`).
      - `/sante/photos` nomme la cause : `non_configurees`, `acces_refuse`,
        `compartiment_introuvable`, `injoignable`.

- [x] Réactions aux confidences reçues (migration 021), phases du cycle datées
      avec la possibilité de grossesse. Le degré le plus bas se dit « faible »,
      jamais « nulle ».

- [x] Ce que le partenaire voit du cycle (migration 029). À partir du niveau
      « phases », la personne concernée peut ouvrir, une par une, ses dates, sa
      fertilité, ses symptômes du jour et son envie du jour. Ce qu'il ne faut
      pas défaire :

      - **Tout est fermé au départ**, elle seule ouvre, et l'autre n'en est
        jamais notifié. Redescendre de niveau referme tout, sans réouverture
        silencieuse en remontant.
      - **L'envie d'intimité est dite, jamais calculée.** Aucune phase ne
        l'annonce : l'app parlerait de consentement à la place de quelqu'un.
      - La fertilité voyage avec sa réserve : ni feu vert, ni contraception.
      - Notes, flux, tests d'ovulation, rappels et désir d'enfant ne sortent
        jamais. Les champs sont recopiés un par un dans `vuePartenaire`.
      - Ce qui est ouvert ne s'écrit pas dans le cache du partenaire
        (`sansDetails`) : elle doit pouvoir le refermer pour de bon.
      - L'écran du partenaire ne signale jamais ce qui manque ou a été refermé.

- [x] Ouverture sans vide. L'écran natif montre les deux moitiés
      (`splash-moities.png`) là où `MarqueAnimee` les prend. Taille, écart et
      échelle sont recopiés dans `creux.py` : changer l'un sans régénérer
      l'autre ferait sauter la marque. L'image est dans le binaire, donc elle
      n'arrive **qu'avec un nouveau build**.

- [x] Poids de l'APK. Le 0.5.0 pesait 174 Mo, dont 75 pour les processeurs
      d'émulateur. `app.config.js` ne garde que `armeabi-v7a` et `arm64-v8a`,
      et compresse le code natif. Le profil `development` garde tout. R8 reste
      éteint : il peut retirer du code appelé par son nom sans que le build le
      signale, et demande une passe complète sur téléphone.

- [x] Accueil et cloche mènent à ce qu'ils annoncent : `useAttentes` est leur
      source unique, `?section=…` ouvre le bon onglet (`useSectionDemandee`).
      L'identité des non-lus est celle **du serveur**, jamais `useMoi().id`.

- [x] Gestion de compte, photos de profil et du couple, vie pratique complète
      (migrations 023 à 028). Ce qu'il ne faut pas défaire :

      - **Un bouton « + » unique**, `BoutonAjout`, à la même place sur chaque
        écran. Pas de formulaire ouvert en permanence. Toucher un élément ouvre
        sa fiche, où se trouvent Modifier et Supprimer.
      - Confidences est un onglet ; Croissance s'ouvre depuis l'accueil et le
        menu. `/croissance?section=confidences` redirige : d'anciennes
        notifications y mènent encore.
      - **Séparer les comptes commence par le serveur.** Le téléphone n'efface
        rien tant qu'il n'a pas confirmé (`lib/coupure.ts`), et celui de l'autre
        se vide aussi, en le disant. Toute nouvelle donnée locale s'ajoute à
        `features/reglages/services/dissociation.ts`.
      - **L'export rejoue les règles des écrans** (`compte.service.ts`) : axes
        couverts, projets surprise et messages programmés de l'autre n'y sont
        pas. Une nouvelle entité exportée passe par son filtre.
      - « Qui a payé » porte l'identité **du serveur** (`usePersonnes`).
      - La conversation se lit par pages (`chat.page`) ; toute lecture partielle
        ignore un message programmé dont l'heure n'est pas venue.
      - Une logique mobile à tester vit dans `apps/mobile/src/lib`, sans
        importer de module natif, même indirectement.

- [x] « Annuler » après une suppression, et renvoi automatique des messages.
      Ce qu'il ne faut pas défaire :

      - **Rien ne part au serveur avant la fin du délai** (`lib/suppression.ts`) :
        annuler n'a rien à recréer, et l'autre n'est prévenu de rien. Toute
        liste relue du serveur passe par `sansMasques`. L'application rangée ou
        déconnectée conclut tout de suite.
      - Une suppression `annulable` ne pose pas de question, sauf si elle a une
        `consequence` à dire. Retirer un message **pour les deux** reste
        immédiat : l'autre pourrait le lire pendant le délai.
      - Les messages partent par une file, **dans l'ordre d'écriture**
        (`lib/envois.ts`) : au premier échec réseau, la suite attend aussi.
        `idClient` évite les doublons. Passé un jour, ou sur un refus du
        serveur, c'est à la personne de décider.

- [x] Relais des appels (TURN) chez Cloudflare Realtime, clé en place depuis le
      25/12/2026 : `/sante/appels` répond `ok`. Ce qu'il ne faut pas défaire :

      - La clé reste sur le serveur (`appels/relais.ts`), les téléphones ne
        reçoivent que des accès de douze heures. Jamais de clé dans une
        variable `EXPO_PUBLIC_*` : elle se lit dans l'APK.
      - Un relais absent, muet ou en panne ne bloque jamais un appel : il part
        en liaison directe après quatre secondes au plus (`lib/relais.ts`).

- [x] Alerte de nouvel appareil et date isolée d'une série (migration 030). Ce
      qu'il ne faut pas défaire :

      - L'alerte ne va **qu'au titulaire du compte**, par courriel et sur ses
        autres téléphones. Jamais au partenaire, jamais de lieu ni d'adresse
        réseau. Elle passe le silence nocturne et n'a pas de réglage : pouvoir
        la taire servirait à celui qui vient d'entrer.
      - Le téléphone se reconnaît à un identifiant tiré au hasard, qui survit à
        la déconnexion ; la base n'en garde que l'empreinte. Un appareil
        déconnecté à la main redevient inconnu.
      - Une date retirée d'une série vit dans `datesRetirees`, tenu par le
        serveur seul. La corriger la détache en événement à part, **dans la même
        transaction** (`Changer`, paramètre `avec`).

- [x] Sauvegarde de la clé des messages (migration 031). Un code de vingt
      caractères rouvre messages, photos et confidences sur un nouveau
      téléphone. Ce qu'il ne faut pas défaire :

      - **Une clé publiée ne se remplace jamais en silence.** Un second téléphone
        du même compte le faisait, et rendait tout illisible pour les deux. Le
        serveur répond 409 `cle_deja_publiee` ; seul `remplacer: true`, après une
        question, passe outre. C'est au serveur de l'imposer : un binaire
        fraîchement installé exécute d'abord son ancien JavaScript.
      - Le code est tiré au hasard, jamais choisi, et ne part nulle part. Le
        serveur ne garde qu'une enveloppe `lb1.`, qu'il ne peut pas ouvrir.
      - Tant que la bonne clé manque (`cles.ailleurs`), `cles.autre` est absente :
        c'est ce qui empêche tous les modules de sceller avec une mauvaise clé.
      - L'autre ne sait jamais si une sauvegarde existe.
      - Repartir avec une clé neuve rend l'ancien contenu illisible **pour cette
        personne seulement**. L'autre le garde grâce aux anciennes clés
        publiques (`cles_publiques.anciennes`, migration 032), essayées après la
        clé en vigueur dans `ouvrirMessage` et `ouvrirOctets`. On n'y scelle
        jamais rien, et un appel les refuse (`ouvrirMessageDuMoment`).
      - L'autre peut lui **rendre** cet historique (migration 033), par un geste,
        après avoir comparé le nombre de vérification. Jamais tout seul : un
        voleur de mot de passe l'obtiendrait. L'accord vaut pour une seule clé ;
        une nouvelle clé en redemande un. Seules partent les clés du couple
        d'avant, scellées, jamais une clé privée.
      - `/sante` porte `version`, les sept premiers caractères du commit : c'est
        ainsi qu'on vérifie qu'un déploiement a abouti.

- [x] Vidéos de l'album (§8.15, migration 034). **Version montée à 0.6.0** :
      `expo-video` et le module maison `apps/mobile/modules/videos` sont natifs.
      Ce qu'il ne faut pas défaire :

      - Une vidéo est réduite (720p, une minute au plus), **débarrassée de son
        lieu et de sa date**, puis scellée, le tout sur le téléphone. Le serveur
        ne reçoit que du scellé et n'en connaît que la durée.
      - Le scellement se fait par morceaux d'1 Mio (`Coffre.kt`, format `LBV1`) :
        une vidéo entière ne tient pas dans la mémoire du JavaScript. Le dernier
        morceau est marqué, sans quoi une vidéo coupée s'ouvrirait sans rien dire.
      - Un téléphone qui ne sait pas lire les vidéos ne demande pas `videos=1` :
        le serveur ne lui en donne que l'aperçu.
      - Media3 suit la version qu'embarquent `expo-video` et `expo-audio`. Les
        désaligner casse le build. Le module n'existe que pour Android.

### Ce qui reste, et pourquoi

Bloqué sur autre chose que du code — à ne pas redémarrer sans avoir levé le
préalable :

- [x] **Compartiment R2 ouvert** le 24/12/2026 — `/sante/photos` répond `ok`.
- [ ] **Images de couverture (§8.10)** — le stockage existe ; reste l'écran.
- [ ] **Vidéos sur iPhone** — le module natif n'est écrit que pour Android.
- [ ] **Widgets écran verrouillé (§8.4, P1)** — cibles natives WidgetKit (iOS) et
      App Widgets (Android) : `expo prebuild`, du Swift et du Kotlin, et rien de
      vérifiable sans build sur appareil.
- [ ] **Synchro santé (§8.13, P1)** — Apple Health / Google Fit : autorisations
      natives, et une revue de confidentialité d'App Store pour les données de santé.
- [ ] **Agrégation bancaire (§8.11, P2)** — exige un contrat d'agrégateur
      (Bridge, Powens…) et les obligations réglementaires qui vont avec.

Restant purement technique :

- [ ] Chat : passer à un double ratchet (bibliothèque auditée) pour la confidentialité persistante
- [ ] Tests avec le couple pilote Rochaelle
