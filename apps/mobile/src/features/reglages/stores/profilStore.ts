/**
 * Pôle ⑥ — les deux profils, et la photo du couple.
 *
 * ## Le mien s'écrit d'abord ici
 *
 * Avant l'appairage il n'existe pas de clé commune, donc rien à envoyer : ce
 * que je choisis reste sur le téléphone, marqué « à publier », et part dès que
 * le couple est relié. La même marque couvre une coupure de réseau.
 *
 * ## Quand l'autre change de téléphone
 *
 * Sa clé change, et ce que j'avais scellé pour lui ne s'ouvre plus. Mon profil
 * est donc republié avec la nouvelle clé, sans rien demander.
 *
 * ## Peu de requêtes
 *
 * Une lecture à l'ouverture, une quand le canal dit que quelque chose a changé.
 * Le portrait ne se télécharge que si sa version n'est pas celle du téléphone.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import {
  COTE_COUVERTURE,
  COTE_PORTRAIT,
  LONGUEUR_NONCE,
  ouvrirMessage,
  ouvrirPortrait,
  scellerMessage,
  scellerPortrait,
} from '@lonlonbenu/shared';
import { ErreurApi, messageLisible } from '@/lib/api/erreurs';
import { usePortraits } from '@/lib/portraits';
import { stockage } from '@/lib/stockage';
import { cleDeMessages } from '@/features/presence/services/clesMessages';
import { useChat } from '@/features/presence/stores/chatStore';
import {
  lireCouvertureScellee,
  lirePortraitScelle,
  lireProfils,
  modifierMonProfil,
  poserLaCouverture,
  poserMonPortrait,
  retirerLaCouverture,
  retirerMonPortrait,
  type ProfilServeur,
} from '../api/profil.api';
import {
  AccesRefuse,
  effacerLesPortraits,
  effacerPortrait,
  enImage,
  garderPortrait,
  imageEnSuspens,
  lirePortrait,
  prendreUneImage,
  reduire,
  type Cliche,
  type Role,
  type SourcePhoto,
} from '../services/portraits';
import { useSession } from './sessionStore';
import { useSessionServeur } from './sessionServeurStore';

export interface Fiche {
  /** `AAAA-MM-JJ`. */
  anniversaire?: string;
  mot?: string;
}

/** Ce que je peux choisir : mon portrait, ou la photo du couple. */
type Cible = 'moi' | 'couple';

type Partie = 'prenom' | 'fiche' | 'photo' | 'couverture';

const PARTIE = { moi: 'photo', couple: 'couverture' } as const;

interface EtatProfil {
  moi: Fiche;
  autre: Fiche;
  /** Version du portrait gardé sur ce téléphone. Absente : pas de portrait. */
  photos: Partial<Record<Cliche, string>>;
  /**
   * Ce qui n'est pas encore parti. La valeur identifie la modification : une
   * seconde, faite pendant l'envoi de la première, reste à publier.
   */
  aPublier: Partial<Record<Partie, string>>;
  /** Clé publique de l'autre avec laquelle mon profil a été scellé. */
  scellePour?: string;
  /**
   * Clé avec laquelle la photo du couple est scellée. À part : elle n'est pas
   * qu'à moi, et ne se republie que si le serveur a bien celle d'ici.
   */
  couverturePour?: string;
  /** Portraits qui ne s'ouvrent pas, pour ne pas les redemander sans fin. */
  illisibles: Partial<Record<Cliche, string>>;
  coupleId?: string;
  cachePour?: string;
  /** Pour qui un choix de photo est ouvert. Survit à une fermeture par le système. */
  choixPour?: Cible;

  /** Une photo est en préparation. */
  enCours: boolean;
  erreur?: string;
  /** L'accès à la caméra se rouvre dans les réglages du téléphone. */
  accesRefuse: boolean;

  synchroniser: (options?: { force?: boolean }) => Promise<void>;
  modifier: (prenom: string, fiche: Fiche) => void;
  /** Vit ici et non dans l'écran : le verrou peut démonter celui-ci entre-temps. */
  choisirPhoto: (source: SourcePhoto, cible?: Cible) => Promise<void>;
  reprendreLeChoix: () => Promise<void>;
  retirerPhoto: (cible?: Cible) => void;
  oublierLErreur: () => void;
  vider: () => void;
}

const VIDE = {
  moi: {},
  autre: {},
  photos: {},
  aPublier: {},
  scellePour: undefined,
  couverturePour: undefined,
  illisibles: {},
  coupleId: undefined,
  cachePour: undefined,
  choixPour: undefined,
  enCours: false,
  erreur: undefined,
  accesRefuse: false,
} as const;

/** Le canal prévient des changements ; ceci rattrape ceux qu'il a manqués. */
const FRAICHEUR_MS = 10 * 60_000;

/**
 * Appelé quand le serveur confirme une séparation que ce téléphone ignorait.
 * Posé de l'extérieur : le vidage connaît tous les stores, celui-ci compris.
 */
let surSeparation: (() => void) | undefined;
export const quandLesComptesSontSepares = (suite: () => void): (() => void) => {
  surSeparation = suite;
  return () => {
    surSeparation = undefined;
  };
};

/** Les réponses qui disent « ce couple n'est plus le vôtre ». */
const COUPLE_PERDU = ['couple_dissocie', 'couple_introuvable', 'non_membre'];

// Hors du store : des images et des repères de passage, rien à persister.
let ouverts: Partial<Record<Cliche, string>> = {};
let derniere: { quand: number; cle?: string; coupleId: string } | undefined;
let passage: Promise<void> | undefined;
let encore = false;
let choixVivant = false;
/** Une seule fois par lancement : un serveur qui le perdrait nous ferait tourner. */
let prenomPropose = false;
/** Change à chaque vidage : un passage commencé avant n'a plus rien à écrire. */
let epoque = 0;

/** Dépose les portraits là où `Avatar` les cherche. */
export function afficherLesPortraits(): void {
  const { couple, moiId } = useSession.getState();
  const { partenaireId, partenaires } = useSessionServeur.getState();
  const images: Record<string, string> = {};
  // Deux jeux d'identifiants cohabitent : celui du téléphone et celui du serveur.
  for (const [liste, moi] of [
    [couple.partenaires, moiId],
    [partenaires ?? [], partenaireId],
  ] as const) {
    for (const { id } of liste) {
      const image = ouverts[id === moi ? 'moi' : 'autre'];
      if (image) images[id] = image;
    }
  }
  usePortraits.setState({ images, couverture: ouverts.couple });
}

const montrer = (role: Cliche, octets?: Uint8Array) => {
  ouverts = { ...ouverts, [role]: octets && enImage(octets) };
  afficherLesPortraits();
};

/** Le serveur fait autorité sur les prénoms ; un prénom vide n'apprend rien. */
function appliquerLesPrenoms(profils: ProfilServeur[], moiId: string): void {
  useSessionServeur.setState({
    partenaires: profils.map((p) => ({
      id: p.partenaireId,
      prenom: p.prenom,
      initiales: p.initiales,
    })),
  });
  const mien = profils.find((p) => p.partenaireId === moiId)?.prenom ?? '';
  const sien = profils.find((p) => p.partenaireId !== moiId)?.prenom ?? '';
  const session = useSession.getState();
  const [a, b] = session.couple.partenaires;
  const [prenomA, prenomB] = a.id === session.moiId ? [mien, sien] : [sien, mien];
  if ((prenomA && prenomA !== a.prenom) || (prenomB && prenomB !== b.prenom)) {
    session.definirPrenoms(prenomA, prenomB);
  }
}

const monPrenom = () => {
  const { couple, moiId } = useSession.getState();
  return couple.partenaires.find((p) => p.id === moiId)?.prenom.trim() ?? '';
};

export const useProfil = create<EtatProfil>()(
  persist(
    (set, get) => {
      const marquer = (...parties: Partie[]) => {
        const marque = Crypto.randomUUID();
        set((e) => ({
          aPublier: {
            ...e.aPublier,
            ...Object.fromEntries(parties.map((p) => [p, marque])),
          },
        }));
      };

      /** Retire la marque, sauf si une autre modification l'a remplacée. */
      const publie = (partie: Partie, marque: string | undefined) =>
        set((e) => {
          if (e.aPublier[partie] !== marque) return {};
          const { [partie]: _, ...reste } = e.aPublier;
          return { aPublier: reste };
        });

      /** Un refus net ne s'arrangera pas en réessayant : on le dit, une fois. */
      const envoyer = async (
        partie: Partie,
        envoi: () => Promise<void>,
      ): Promise<void> => {
        const marque = get().aPublier[partie];
        try {
          await envoi();
          publie(partie, marque);
        } catch (erreur) {
          const refus =
            erreur instanceof ErreurApi &&
            (erreur.statut === 400 || erreur.statut === 413);
          if (!refus) throw erreur;
          publie(partie, marque);
          set({ erreur: messageLisible(erreur) });
        }
      };

      const publier = async (
        coupleId: string,
        cle: Uint8Array | undefined,
        clePublique: string | undefined,
      ) => {
        const commence = epoque;
        const sceller = (texte: string | undefined) =>
          texte
            ? scellerMessage(cle!, Crypto.getRandomBytes(LONGUEUR_NONCE), texte)
            : null;

        if (get().aPublier.prenom) {
          await envoyer('prenom', () =>
            modifierMonProfil(coupleId, { prenom: monPrenom() }),
          );
        }
        if (cle && get().aPublier.fiche) {
          const { anniversaire, mot } = get().moi;
          await envoyer('fiche', () =>
            modifierMonProfil(coupleId, {
              anniversaireScelle: sceller(anniversaire),
              motScelle: sceller(mot),
            }),
          );
        }
        for (const cible of ['moi', 'couple'] as const) {
          const partie = PARTIE[cible];
          if (!get().aPublier[partie]) continue;
          if (!get().photos[cible]) {
            await envoyer(partie, () =>
              cible === 'moi'
                ? retirerMonPortrait(coupleId)
                : retirerLaCouverture(coupleId),
            );
          } else if (cle) {
            const octets = await lirePortrait(cible);
            await envoyer(partie, async () => {
              const marque = get().aPublier[partie];
              const poser = cible === 'moi' ? poserMonPortrait : poserLaCouverture;
              const { version } = await poser(
                coupleId,
                scellerPortrait(cle, Crypto.getRandomBytes(LONGUEUR_NONCE), octets),
              );
              // Remplacé ou retiré pendant l'envoi : cette version est déjà passée.
              if (commence !== epoque || get().aPublier[partie] !== marque) return;
              set((e) => ({
                photos: { ...e.photos, [cible]: version },
                ...(cible === 'couple' ? { couverturePour: clePublique } : {}),
              }));
            });
          }
        }
      };

      const recevoirLImage = async (
        role: Cliche,
        version: string | undefined,
        telecharger: () => Promise<{ version: string; photoScellee: string }>,
        cle: Uint8Array | undefined,
        clePublique: string | undefined,
      ) => {
        const commence = epoque;
        const mienEnAttente = () =>
          role !== 'autre' && !!get().aPublier[PARTIE[role]];
        const oublier = () => {
          effacerPortrait(role);
          set((e) => ({ photos: { ...e.photos, [role]: undefined } }));
          montrer(role);
        };

        if (mienEnAttente()) return;
        if (!version) {
          if (get().photos[role]) oublier();
          return;
        }
        const marque = `${version}|${clePublique}`;
        if (
          !cle ||
          version === get().photos[role] ||
          marque === get().illisibles[role]
        ) {
          return;
        }

        const recu = await telecharger();
        let octets: Uint8Array;
        try {
          octets = ouvrirPortrait(cle, recu.photoScellee);
        } catch {
          if (commence !== epoque) return;
          set((e) => ({ illisibles: { ...e.illisibles, [role]: marque } }));
          // L'ancien portrait n'est plus celui que l'autre a choisi.
          if (role !== 'moi') oublier();
          return;
        }
        // Un choix fait, ou une séparation survenue, pendant le téléchargement.
        if (commence !== epoque || mienEnAttente()) return;
        await garderPortrait(role, octets);
        if (commence !== epoque) return effacerLesPortraits();
        set((e) => ({
          photos: { ...e.photos, [role]: recu.version },
          ...(role === 'couple' ? { couverturePour: clePublique } : {}),
        }));
        montrer(role, octets);
      };

      const recevoirLaFiche = (
        role: Role,
        profil: ProfilServeur,
        cle: Uint8Array | undefined,
      ) => {
        if (!cle || (role === 'moi' && get().aPublier.fiche)) return;
        const avant = get()[role];
        const ouvrir = (enveloppe: string | undefined, connu?: string) => {
          if (!enveloppe) return undefined;
          try {
            return ouvrirMessage(cle, enveloppe);
          } catch {
            return role === 'moi' ? connu : undefined;
          }
        };
        const fiche: Fiche = {
          anniversaire: ouvrir(profil.anniversaireScelle, avant.anniversaire),
          mot: ouvrir(profil.motScelle, avant.mot),
        };
        set(role === 'moi' ? { moi: fiche } : { autre: fiche });
      };

      const passer = async (force: boolean): Promise<void> => {
        const session = useSessionServeur.getState();
        const moiId = session.partenaireId;
        if (session.etat !== 'connecte' || !moiId) return;

        const { cachePour, coupleId: connu } = get();
        if (
          (cachePour && cachePour !== moiId) ||
          (connu && session.coupleId && connu !== session.coupleId)
        ) {
          get().vider();
        }
        // Sans couple annoncé, on interroge le dernier connu : c'est ce qui
        // apprend une séparation faite depuis l'autre téléphone.
        const coupleId = session.coupleId ?? get().coupleId;
        if (!coupleId) return;

        const clePublique = useChat.getState().cles?.autre;
        const cle = clePublique ? await cleDeMessages(clePublique) : undefined;

        if (clePublique && get().scellePour !== clePublique) {
          const { moi, photos } = get();
          if (moi.anniversaire || moi.mot) marquer('fiche');
          if (photos.moi) marquer('photo');
          set({ scellePour: clePublique });
        }

        const recente =
          derniere?.coupleId === coupleId &&
          derniere.cle === clePublique &&
          Date.now() - derniere.quand < FRAICHEUR_MS;
        const enAttente = Object.keys(get().aPublier).length > 0;
        if (recente && !force && !enAttente) return;

        const commence = epoque;
        try {
          await publier(coupleId, cle, clePublique);
          const { profils, couvertureVersion } = await lireProfils(coupleId);
          if (commence !== epoque) return;

          // Le prénom de qui a émis l'invitation n'est jamais parti.
          const mien = profils.find((p) => p.partenaireId === moiId);
          if (!mien?.prenom && monPrenom() && !prenomPropose) {
            prenomPropose = true;
            marquer('prenom');
            encore = true;
          }
          if (!get().aPublier.prenom) appliquerLesPrenoms(profils, moiId);

          set({ coupleId, cachePour: moiId });
          for (const profil of profils) {
            const role = profil.partenaireId === moiId ? 'moi' : 'autre';
            recevoirLaFiche(role, profil, cle);
            await recevoirLImage(
              role,
              profil.photoVersion,
              () => lirePortraitScelle(coupleId, profil.partenaireId),
              cle,
              clePublique,
            );
            if (commence !== epoque) return;
          }
          await recevoirLImage(
            'couple',
            couvertureVersion,
            () => lireCouvertureScellee(coupleId),
            cle,
            clePublique,
          );
          if (commence !== epoque) return;
          // L'autre a changé de téléphone : il ne peut plus ouvrir celle-ci.
          if (
            cle &&
            couvertureVersion &&
            couvertureVersion === get().photos.couple &&
            get().couverturePour !== clePublique &&
            !get().aPublier.couverture
          ) {
            marquer('couverture');
            encore = true;
          }
          derniere = {
            quand: Date.now(),
            coupleId,
            ...(clePublique ? { cle: clePublique } : {}),
          };
        } catch (erreur) {
          if (
            commence === epoque &&
            erreur instanceof ErreurApi &&
            COUPLE_PERDU.includes(erreur.motif ?? '')
          ) {
            get().vider();
            if (erreur.motif !== 'non_membre') surSeparation?.();
          }
          // Le reste est sans gravité : ce qui attend repartira au prochain passage.
        }
      };

      const adopter = async (uri: string, cible: Cible) => {
        const commence = epoque;
        const octets = await reduire(
          uri,
          cible === 'moi' ? COTE_PORTRAIT : COTE_COUVERTURE,
        );
        if (commence !== epoque) return;
        await garderPortrait(cible, octets);
        if (commence !== epoque) return effacerLesPortraits();
        set((e) => ({ photos: { ...e.photos, [cible]: 'locale' } }));
        marquer(PARTIE[cible]);
        montrer(cible, octets);
        void get().synchroniser({ force: true });
      };

      return {
        ...VIDE,

        synchroniser({ force = false } = {}) {
          // Un passage à la fois. Une demande forcée arrivée entre-temps en
          // relance un : elle annonce peut-être ce que le premier a raté.
          if (passage) {
            if (force) encore = true;
            return passage;
          }
          passage = (async () => {
            let forcer = force;
            do {
              encore = false;
              await passer(forcer);
              forcer = true;
            } while (encore);
          })().finally(() => {
            passage = undefined;
          });
          return passage;
        },

        modifier(prenom, fiche) {
          const propre = prenom.trim();
          if (propre && propre !== monPrenom()) {
            const { couple, moiId, definirPrenoms } = useSession.getState();
            const premier = couple.partenaires[0].id === moiId;
            definirPrenoms(premier ? propre : '', premier ? '' : propre);
            marquer('prenom');
          }
          const { moi } = get();
          const mot = fiche.mot?.trim() || undefined;
          const anniversaire = fiche.anniversaire || undefined;
          if (mot !== moi.mot || anniversaire !== moi.anniversaire) {
            set({ moi: { mot, anniversaire } });
            marquer('fiche');
          }
          void get().synchroniser({ force: true });
        },

        async choisirPhoto(source, cible = 'moi') {
          if (get().enCours) return;
          choixVivant = true;
          set({
            enCours: true,
            choixPour: cible,
            erreur: undefined,
            accesRefuse: false,
          });
          try {
            const uri = await prendreUneImage(source);
            if (uri) await adopter(uri, cible);
          } catch (cause) {
            const refus = cause instanceof AccesRefuse;
            set({
              accesRefuse: refus,
              erreur: refus
                ? 'L’appareil photo n’est pas autorisé.'
                : source === 'camera'
                  ? 'La photo n’a pas pu être prise. Réessayez.'
                  : 'Cette image n’a pas pu être ouverte. Essayez-en une autre.',
            });
          } finally {
            choixVivant = false;
            set({ enCours: false, choixPour: undefined });
          }
        },

        async reprendreLeChoix() {
          const cible = get().choixPour;
          if (choixVivant || !cible) return;
          set({ choixPour: undefined });
          try {
            const uri = await imageEnSuspens();
            if (uri) await adopter(uri, cible);
          } catch {
            // Rien de perdu : l'ancien portrait est toujours là.
          }
        },

        retirerPhoto(cible = 'moi') {
          effacerPortrait(cible);
          set((e) => ({
            photos: { ...e.photos, [cible]: undefined },
            erreur: undefined,
            accesRefuse: false,
          }));
          marquer(PARTIE[cible]);
          montrer(cible);
          void get().synchroniser({ force: true });
        },

        oublierLErreur: () => set({ erreur: undefined, accesRefuse: false }),

        vider() {
          epoque += 1;
          derniere = undefined;
          ouverts = {};
          usePortraits.setState({ images: {}, couverture: undefined });
          effacerLesPortraits();
          set(VIDE);
        },
      };
    },
    {
      name: 'lonlonbenu.profil',
      storage: stockage,
      partialize: (e) => ({
        moi: e.moi,
        autre: e.autre,
        photos: e.photos,
        aPublier: e.aPublier,
        scellePour: e.scellePour,
        couverturePour: e.couverturePour,
        illisibles: e.illisibles,
        coupleId: e.coupleId,
        cachePour: e.cachePour,
        choixPour: e.choixPour,
      }),
      onRehydrateStorage: () => (etat) => {
        if (etat) void ouvrirLesPortraits();
      },
    },
  ),
);

/** Au lancement, pour que les portraits soient là avant le premier écran. */
async function ouvrirLesPortraits(): Promise<void> {
  const commence = epoque;
  for (const role of ['moi', 'autre', 'couple'] as const) {
    if (!useProfil.getState().photos[role]) continue;
    try {
      const octets = await lirePortrait(role);
      if (commence !== epoque) return;
      montrer(role, octets);
    } catch {
      // Illisible : sans version connue, il sera redemandé. Et surtout pas
      // « à publier », qui se lirait comme un retrait.
      useProfil.setState((e) => {
        const aPublier = { ...e.aPublier };
        if (role !== 'autre') delete aPublier[PARTIE[role]];
        return { photos: { ...e.photos, [role]: undefined }, aPublier };
      });
    }
  }
}

// La déconnexion efface l'identité ; une session expirée, non.
useSessionServeur.subscribe((etat, avant) => {
  if (avant.partenaireId && !etat.partenaireId) useProfil.getState().vider();
});
