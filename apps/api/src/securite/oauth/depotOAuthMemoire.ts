import type { DemandeReinitialisation } from '@lonlonbenu/shared';
import type {
  ChangementCourriel,
  CodeAutorisation,
  Compte,
  DepotOAuth,
  JetonRafraichissement,
} from './depotOAuth.ts';

export function creerDepotOAuthMemoire(): DepotOAuth {
  const reinitialisations = new Map<string, DemandeReinitialisation>();
  const comptes = new Map<string, Compte>();
  const codes = new Map<string, CodeAutorisation>();
  const rafraichissements = new Map<string, JetonRafraichissement>();
  const changementsCourriel = new Map<string, ChangementCourriel>();
  const revoques = new Map<string, string>();
  /** Compte, puis empreinte du téléphone, puis session. */
  const connus = new Map<string, Map<string, string>>();

  const copie = <T>(v: T): T => structuredClone(v);

  return {
    comptes: {
      async parCourriel(courriel) {
        for (const compte of comptes.values()) {
          if (compte.courriel === courriel.toLowerCase()) return copie(compte);
        }
        return undefined;
      },
      async parId(id) {
        const trouve = comptes.get(id);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrer(compte) {
        comptes.set(compte.id, copie(compte));
      },
      async supprimer(id) {
        comptes.delete(id);
        changementsCourriel.delete(id);
        connus.delete(id);
        for (const [cle, jeton] of rafraichissements) {
          if (jeton.compteId === id) rafraichissements.delete(cle);
        }
      },
    },
    codes: {
      async parCode(code) {
        const trouve = codes.get(code);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrer(code) {
        codes.set(code.code, copie(code));
      },
    },
    rafraichissements: {
      async parEmpreinte(empreinte) {
        const trouve = rafraichissements.get(empreinte);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrer(jeton) {
        rafraichissements.set(jeton.empreinte, copie(jeton));
      },
      async revoquerLaFamille(famille, quand) {
        for (const jeton of rafraichissements.values()) {
          if (jeton.famille === famille && !jeton.revoqueLe)
            jeton.revoqueLe = quand;
        }
      },
      async sessions(compteId, maintenant) {
        const jetons = [...rafraichissements.values()].filter(
          (j) => j.compteId === compteId,
        );
        return jetons
          .filter(
            (j) =>
              !j.utiliseLe &&
              !j.revoqueLe &&
              Date.parse(j.expireLe) > Date.parse(maintenant),
          )
          .map((j) => ({
            famille: j.famille,
            ...(j.appareil ? { appareil: j.appareil } : {}),
            ouverteLe: jetons
              .filter((k) => k.famille === j.famille)
              .map((k) => k.emisLe)
              .sort()[0]!,
            activeLe: j.emisLe,
          }))
          .sort((a, b) => b.activeLe.localeCompare(a.activeLe));
      },
      async dejaServi(compteId, saufFamille) {
        return [...rafraichissements.values()].some(
          (j) => j.compteId === compteId && j.famille !== saufFamille,
        );
      },
    },
    appareilsConnus: {
      async connait(compteId, empreinte) {
        return !!connus.get(compteId)?.has(empreinte);
      },
      async retenir(compteId, empreinte, session) {
        const siens = connus.get(compteId) ?? new Map<string, string>();
        connus.set(compteId, siens.set(empreinte, session));
      },
      async oublierDeLaSession(compteId, session) {
        for (const [empreinte, sienne] of connus.get(compteId) ?? []) {
          if (sienne === session) connus.get(compteId)!.delete(empreinte);
        }
      },
      async oublierSaufSession(compteId, session) {
        for (const [empreinte, sienne] of connus.get(compteId) ?? []) {
          if (sienne !== session) connus.get(compteId)!.delete(empreinte);
        }
      },
    },
    reinitialisations: {
      async parEmpreinte(empreinte) {
        const trouvee = reinitialisations.get(empreinte);
        return trouvee ? { ...trouvee } : undefined;
      },
      async enregistrer(demande) {
        reinitialisations.set(demande.empreinte, { ...demande });
      },
      async invaliderPour(compteId, quand) {
        for (const [cle, demande] of reinitialisations) {
          if (demande.compteId === compteId && !demande.utiliseeLe) {
            reinitialisations.set(cle, { ...demande, utiliseeLe: quand });
          }
        }
      },
    },

    changementsCourriel: {
      async pour(compteId) {
        const trouve = changementsCourriel.get(compteId);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrer(changement) {
        changementsCourriel.set(changement.compteId, copie(changement));
      },
    },

    revocations: {
      async revoquer(cle, expireLe) {
        revoques.set(cle, expireLe);
      },
      async estRevoque(cles) {
        return cles.some((cle) => revoques.has(cle));
      },
    },
  };
}
