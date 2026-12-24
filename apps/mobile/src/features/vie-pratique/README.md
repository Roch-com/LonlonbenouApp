# Pôle ③ — Vie pratique partagée

Agenda, projets, sorties et comptes. Chaque élément se touche pour ouvrir sa
fiche (`Fiche*.tsx`, sur `FeuilleActions`), et le même formulaire
(`Formulaire*.tsx`) sert à le créer et à le corriger.

- **Supprimer ne ressuscite pas.** Le serveur relit la ligne dans la transaction
  qui la modifie : un élément supprimé entre-temps répond « introuvable ».
- **Une surprise ne se devine pas.** Pour l'autre, toute route répond comme si le
  projet n'existait pas, et aucun signal temps réel ne part.
- **Un événement qui revient est une seule ligne.** Ses dates se calculent
  (`shared/calendrier/recurrence.ts`) ; modifier ou supprimer vaut pour toutes.
- **Les personnes viennent de `usePersonnes`**, jamais de `useMoi()` : l'identité
  locale est la même sur les deux téléphones.

## Le pôle est passé au serveur

**Cinquième et dernière tranche verticale.** Le rejeu a été le plus direct de
tous : ces données sont `couple` par construction, il n'y a ni consentement à
vérifier, ni miroir à faire jouer, ni niveau de partage. Le serveur contrôle
l'appartenance au couple, et c'est tout.

Le store ne garde plus qu'un cache d'affichage hors ligne. Aucune écriture sans
réseau : un événement ajouté hors ligne partirait on ne sait quand, et le
partenaire le découvrirait après coup — ou jamais.

## Les rappels ont quitté le mobile

`hooks/useRappels.ts` **a été supprimé**, et c'est le point de cette tranche.

Cette boucle ne tournait que l'app ouverte, toutes les cinq minutes : un rappel
du matin n'arrivait que si quelqu'un ouvrait l'app, c'est-à-dire à peu près
jamais au moment utile. Le planificateur serveur balaie les couples quoi que
fassent les deux téléphones, et passe par le même `deciderRemise` — donc reste
soumis au mode ne pas déranger et aux fréquences choisies.

Le mobile n'émet plus aucun rappel. Il n'en garde même plus les clés
d'idempotence : elles sont en base.

## Symétrie

Les trois modules sont **symétriques par construction**. Les fonctions de
lecture (`evenementsAVenir`, `avancementProjet`, `journal`) ne prennent aucun
lecteur en paramètre : il n'existe donc pas de version de l'agenda, du projet ou
du journal propre à l'un des deux. C'est le même procédé que pour le score de
couple du pôle ②, et il rend l'asymétrie impossible plutôt qu'interdite.

## Aucun décompte par personne

Deux tests verrouillent cette décision, un dans `avancement.test.ts`, l'autre
dans `journal.test.ts` : **aucune fonction n'agrège par partenaire**.

- Un projet de couple avance ou n'avance pas ; personne n'avance plus que
  l'autre. Une barre de progression par partenaire serait un classement
  individuel déguisé.
- Savoir « qui propose le plus de sorties » transformerait un élan en dette.

`Jalon.faitPar` et `Initiative.proposeePar` sont conservés pour afficher qui a
coché _un_ jalon donné ou proposé _une_ envie — information anodine et utile —
mais rien ne les compte.

## Le champ `visibilite` du calendrier

Il vaut **toujours `couple` en P0**. Un calendrier partagé avec des trous n'en
est plus un, et inventer un mécanisme de masquage que personne n'a demandé
aurait ouvert une porte difficile à refermer. Le champ existe parce que la
convention l'exige sur toute entité sensible. Le projet surprise, lui, tient à sa
date de révélation (`encoreSecret`), bornée dans le temps.

## Rappels

`shared/rappels/rappels.ts` **propose** des rappels ; il n'en envoie aucun. La
décision de transmettre, grouper ou taire appartient au socle du pôle ⑥
(`deciderRemise`), qui reste le point de passage unique. Un rappel de la vie
pratique est donc soumis au mode ne pas déranger et aux fréquences choisies,
comme tout le reste.

Deux propriétés testées :

- **Un rappel s'adresse toujours aux deux.** Prévenir un seul partenaire
  reviendrait à lui confier la charge d'un agenda commun.
- **Chaque rappel porte une clé d'idempotence.** On ne redit pas deux fois la
  même chose : c'est ce qui sépare un rappel utile d'un harcèlement. Les clés
  émises sont conservées dans le store, sur une fenêtre glissante.

Fenêtres : événements selon le délai choisi à la création (1 h à 3 jours),
jalons de projet la veille et le jour même, sorties programmées le jour même.
Au-delà, on n'insiste pas.

## Un piège corrigé en route

`estPasse` comparait le début d'un événement « journée entière » à l'instant
courant, ce qui le faisait basculer dans le passé dès minuit une. Une journée
entière court jusqu'au bout du jour civil — le test `agenda.test.ts` couvre le
cas.
