/**
 * Pôle ⑥ — le profil de chacun, côté serveur.
 *
 * ## Symétrique, sans interrupteur
 *
 * Les deux lisent les deux profils, et la réponse est la même pour l'un et pour
 * l'autre. Personne n'écrit que le sien : aucune méthode d'écriture ne prend
 * d'autre identité que celle du jeton.
 *
 * ## Ce que le serveur détient
 *
 * Le prénom en clair, et des enveloppes. Il ne voit ni le visage, ni la date de
 * naissance, ni le mot. Il peut seulement refuser ce qui n'est pas scellé, et
 * ce qui pèse trop lourd.
 */
import { randomUUID } from 'node:crypto';
import {
  estScelleMessage,
  initialesDuPrenom,
  nettoyerPrenom,
  POIDS_MAX_PORTRAIT,
  POIDS_MAX_TEXTE_PROFIL,
  type PartenaireId,
} from '@lonlonbenu/shared';
import type {
  CoupleServeur,
  Depot,
  FicheProfil,
  PortraitScelle,
  ProfilServeur,
} from '../../domaine/depot.ts';

export type RefusProfil =
  | 'couple_introuvable'
  | 'non_membre'
  | 'couple_dissocie'
  | 'donnees_invalides'
  | 'prenom_vide'
  | 'contenu_non_scelle'
  | 'portrait_trop_lourd'
  | 'introuvable';

type Resultat<T = object> =
  ({ ok: true; motif?: undefined } & T) | { ok: false; motif: RefusProfil };

export interface ProfilLu extends ProfilServeur {
  prenom: string;
  initiales: string;
}

/** Absent : inchangé. `null` : effacé. */
export interface ModificationProfil extends FicheProfil {
  prenom?: string;
}

export interface ServiceProfil {
  lire(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<Resultat<{ profils: ProfilLu[]; couvertureVersion?: string }>>;
  photo(
    coupleId: string,
    lecteurId: PartenaireId,
    deQui: PartenaireId,
  ): Promise<Resultat<{ photo: PortraitScelle }>>;
  modifier(
    coupleId: string,
    moiId: PartenaireId,
    modification: ModificationProfil,
  ): Promise<Resultat>;
  definirPhoto(
    coupleId: string,
    moiId: PartenaireId,
    photoScellee: string,
  ): Promise<Resultat<{ version: string }>>;
  retirerPhoto(coupleId: string, moiId: PartenaireId): Promise<Resultat>;
  /** La photo du couple : les deux la lisent, la changent et la retirent. */
  couverture(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<Resultat<{ photo: PortraitScelle }>>;
  definirCouverture(
    coupleId: string,
    moiId: PartenaireId,
    photoScellee: string,
  ): Promise<Resultat<{ version: string }>>;
  retirerCouverture(coupleId: string, moiId: PartenaireId): Promise<Resultat>;
}

async function autoriser(
  depot: Depot,
  coupleId: string,
  lecteurId: PartenaireId,
): Promise<{ couple: CoupleServeur } | { motif: RefusProfil }> {
  const enregistrement = await depot.couples.parId(coupleId);
  if (!enregistrement) return { motif: 'couple_introuvable' };
  if (enregistrement.dissocieLe) return { motif: 'couple_dissocie' };
  if (!enregistrement.couple.partenaires.some((p) => p.id === lecteurId)) {
    return { motif: 'non_membre' };
  }
  return { couple: enregistrement };
}

export function creerServiceProfil(depot: Depot): ServiceProfil {
  return {
    async lire(coupleId, lecteurId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const [ranges, couvertureVersion] = await Promise.all([
        depot.profils.parCouple(coupleId),
        depot.profils.versionCouverture(coupleId),
      ]);
      return {
        ok: true,
        ...(couvertureVersion ? { couvertureVersion } : {}),
        profils: acces.couple.couple.partenaires.map((p) => ({
          ...ranges.find((r) => r.partenaireId === p.id),
          partenaireId: p.id,
          prenom: p.prenom,
          initiales: p.initiales,
        })),
      };
    },

    async photo(coupleId, lecteurId, deQui) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const photo = await depot.profils.photo(coupleId, deQui);
      return photo ? { ok: true, photo } : { ok: false, motif: 'introuvable' };
    },

    async modifier(coupleId, moiId, { prenom, anniversaireScelle, motScelle }) {
      const acces = await autoriser(depot, coupleId, moiId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      for (const enveloppe of [anniversaireScelle, motScelle]) {
        if (enveloppe === undefined || enveloppe === null) continue;
        if (!estScelleMessage(enveloppe)) {
          return { ok: false, motif: 'contenu_non_scelle' };
        }
        if (enveloppe.length > POIDS_MAX_TEXTE_PROFIL) {
          return { ok: false, motif: 'donnees_invalides' };
        }
      }

      if (prenom !== undefined) {
        const propre = nettoyerPrenom(prenom);
        if (!propre) return { ok: false, motif: 'prenom_vide' };
        await depot.profils.definirPrenom(
          coupleId,
          moiId,
          propre,
          initialesDuPrenom(propre),
        );
      }
      if (anniversaireScelle !== undefined || motScelle !== undefined) {
        await depot.profils.definirFiche(
          coupleId,
          moiId,
          { anniversaireScelle, motScelle },
          new Date().toISOString(),
        );
      }
      return { ok: true };
    },

    async definirPhoto(coupleId, moiId, photoScellee) {
      // Avant la base : un envoi démesuré ne mérite pas qu'on la réveille.
      if (photoScellee.length > POIDS_MAX_PORTRAIT) {
        return { ok: false, motif: 'portrait_trop_lourd' };
      }
      if (!estScelleMessage(photoScellee)) {
        return { ok: false, motif: 'contenu_non_scelle' };
      }
      const acces = await autoriser(depot, coupleId, moiId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const version = randomUUID();
      await depot.profils.definirPhoto(
        coupleId,
        moiId,
        { version, photoScellee },
        new Date().toISOString(),
      );
      return { ok: true, version };
    },

    async retirerPhoto(coupleId, moiId) {
      const acces = await autoriser(depot, coupleId, moiId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      await depot.profils.retirerPhoto(coupleId, moiId, new Date().toISOString());
      return { ok: true };
    },

    async couverture(coupleId, lecteurId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const trouvee = await depot.profils.couverture(coupleId);
      if (!trouvee) return { ok: false, motif: 'introuvable' };
      const { version, photoScellee } = trouvee;
      return { ok: true, photo: { version, photoScellee } };
    },

    async definirCouverture(coupleId, moiId, photoScellee) {
      if (photoScellee.length > POIDS_MAX_PORTRAIT) {
        return { ok: false, motif: 'portrait_trop_lourd' };
      }
      if (!estScelleMessage(photoScellee)) {
        return { ok: false, motif: 'contenu_non_scelle' };
      }
      const acces = await autoriser(depot, coupleId, moiId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const version = randomUUID();
      await depot.profils.definirCouverture(
        coupleId,
        { version, photoScellee, poseePar: moiId },
        new Date().toISOString(),
      );
      return { ok: true, version };
    },

    async retirerCouverture(coupleId, moiId) {
      const acces = await autoriser(depot, coupleId, moiId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      await depot.profils.retirerCouverture(coupleId);
      return { ok: true };
    },
  };
}
