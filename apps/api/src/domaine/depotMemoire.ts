/**
 * Adaptateur en mémoire.
 *
 * Sert aux tests et au développement local. L'adaptateur PostgreSQL reste à
 * écrire (voir `src/db/migrations/001_socle.sql`, qui décrit les tables attendues) : ce qui
 * compte à ce stade, c'est que la logique des quatre exigences soit vérifiable
 * sans base de données, donc vérifiable en intégration continue.
 */

import {
  ENVELOPPE_RETIREE,
  peutRetirerSaPart,
  peutRetirerSaReponse,
  PREFERENCES_PAR_DEFAUT,
  type ActiviteBrute,
  type AxeCroissance,
  type SouvenirScelle,
  type Confidence,
  type Evenement,
  type Initiative,
  type Projet,
  type FactureScellee,
  type ParcoursEngage,
  journeeVide,
  type JourneeCycle,
  type PartageCycle,
  type ReponsesLangages,
  type PartenaireId,
  type Regles,
  type Symptome,
} from '@lonlonbenu/shared';
import { ANCIENNES_CLES_MAX } from './depot.ts';
import type {
  AlerteServeur,
  Appareil,
  CheckInServeur,
  CoupleServeur,
  Depot,
  InvitationServeur,
  BudgetProjetScelle,
  Changer,
  DepenseScellee,
  EpingleServeur,
  MessageScelle,
  ReponseCompliciteServeur,
  NotificationServeur,
  ReglagesFinancesServeur,
  PhotoServeur,
  CleDeSecours,
  CouvertureScellee,
  PortraitScelle,
  PositionServeur,
  ProfilServeur,
  StatutServeur,
  MessageAllege,
  PositionMessage,
} from './depot.ts';

export function creerDepotMemoire(): Depot {
  const couples = new Map<string, CoupleServeur>();
  const axes = new Map<string, AxeCroissance[]>();
  const invitations = new Map<string, InvitationServeur>();
  const preferences = new Map<PartenaireId, typeof PREFERENCES_PAR_DEFAUT>();
  const notifications: NotificationServeur[] = [];
  const appareils: Appareil[] = [];
  const partagesCycle = new Map<string, PartageCycle>();
  const regles = new Map<string, Regles[]>();
  const symptomes = new Map<string, Symptome[]>();
  const journeesCycle = new Map<string, JourneeCycle[]>();
  const confidences = new Map<string, Confidence[]>();
  /** `confidence|personne`. */
  const masquees = new Set<string>();
  const evenements = new Map<string, Evenement[]>();
  const projets = new Map<string, Projet[]>();
  const initiatives = new Map<string, Initiative[]>();
  const rappelsEmis = new Map<string, string[]>();
  const clesPubliques = new Map<
    string,
    {
      cle: string;
      anciennes: string[];
      secours?: CleDeSecours | undefined;
      rendues?: string;
    }
  >();
  const messages = new Map<string, MessageScelle[]>();
  const activite = new Map<string, ActiviteBrute[]>();
  const souvenirs = new Map<string, SouvenirScelle[]>();
  /** Par couple, puis par personne. */
  const couvertures = new Map<string, CouvertureScellee>();
  const profils = new Map<
    string,
    Map<PartenaireId, ProfilServeur & { portrait?: PortraitScelle }>
  >();
  const profilDe = (coupleId: string, partenaireId: PartenaireId) => {
    const duCouple = profils.get(coupleId) ?? new Map();
    profils.set(coupleId, duCouple);
    const profil = duCouple.get(partenaireId) ?? { partenaireId };
    duCouple.set(partenaireId, profil);
    return profil as ProfilServeur & { portrait?: PortraitScelle };
  };
  const photos = new Map<string, PhotoServeur & { effaceLe?: string }>();
  /** Messages programmés déjà annoncés. */
  const annonces = new Set<string>();
  /** Dernier changement d'un message, à la place de `modifie_le`. */
  const modifications = new Map<string, string>();
  /** `couple/auteur/idClient` → message, à la place de l'index unique. */
  const idsClients = new Map<string, string>();

  /** Les photos vivent à part, comme en base : le souvenir ne fait que les citer. */
  const avecPhotos = (souvenir: SouvenirScelle): SouvenirScelle => {
    const siennes = [...photos.values()].filter(
      (p) => p.souvenirId === souvenir.id && !p.effaceLe,
    );
    const videos = siennes.flatMap((p) => (p.dureeS ? [[p.id, p.dureeS]] : []));
    return {
      ...copie(souvenir),
      ...(siennes.length > 0 ? { photos: siennes.map((p) => p.id) } : {}),
      ...(videos.length > 0 ? { videos: Object.fromEntries(videos) } : {}),
    };
  };
  const depenses = new Map<string, DepenseScellee[]>();
  const complicite = new Map<string, ReponseCompliciteServeur[]>();
  const parcours = new Map<string, ParcoursEngage[]>();
  const epingles = new Map<string, EpingleServeur>();
  const langages = new Map<string, ReponsesLangages[]>();
  const factures = new Map<string, FactureScellee[]>();
  const budgets = new Map<string, BudgetProjetScelle[]>();
  const reglagesFinances = new Map<string, ReglagesFinancesServeur>();
  const positions = new Map<string, PositionServeur[]>();
  const statuts = new Map<string, StatutServeur[]>();
  const checkIns = new Map<string, CheckInServeur[]>();
  const alertes = new Map<string, AlerteServeur[]>();

  const copie = <T>(valeur: T): T => structuredClone(valeur);

  /** Sans ceux dont l'heure de remise n'est pas venue. */
  const messagesRemis = (coupleId: string, maintenant: string) =>
    (messages.get(coupleId) ?? []).filter(
      (m) => !m.remettreLe || Date.parse(m.remettreLe) <= Date.parse(maintenant),
    );

  const sansAudio = ({ vocal, ...message }: MessageScelle): MessageAllege =>
    copie({ ...message, ...(vocal ? { vocal: { dureeS: vocal.dureeS } } : {}) });

  /** Remplace en place, sans jamais recréer ce qui a été supprimé. */
  const changerDans =
    <T extends { id: string }>(rangement: Map<string, T[]>): Changer<T> =>
    async (coupleId, id, changement, avec) => {
      const liste = rangement.get(coupleId) ?? [];
      const rang = liste.findIndex((element) => element.id === id);
      if (rang < 0) return undefined;
      const change = changement(copie(liste[rang]!));
      if (!change) return undefined;
      liste[rang] = copie(change);
      if (avec) liste.push(copie(avec));
      return change;
    };

  const retirerDe = <T extends { id: string }>(
    rangement: Map<string, T[]>,
    coupleId: string,
    id: string,
  ): boolean => {
    const avant = rangement.get(coupleId) ?? [];
    const apres = avant.filter((element) => element.id !== id);
    rangement.set(coupleId, apres);
    return apres.length < avant.length;
  };

  return {
    couples: {
      async parId(coupleId) {
        const trouve = couples.get(coupleId);
        return trouve ? copie(trouve) : undefined;
      },
      async parPartenaire(partenaireId) {
        for (const couple of couples.values()) {
          if (couple.couple.partenaires.some((p) => p.id === partenaireId)) {
            return copie(couple);
          }
        }
        return undefined;
      },
      async actifs() {
        return copie([...couples.values()].filter((c) => !c.dissocieLe));
      },
      async enregistrer(couple) {
        couples.set(couple.id, copie(couple));
      },
    },

    axes: {
      async parCouple(coupleId) {
        return copie(axes.get(coupleId) ?? []);
      },
      async parId(coupleId, axeId) {
        const trouve = (axes.get(coupleId) ?? []).find((a) => a.id === axeId);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrer(coupleId, axe) {
        const liste = axes.get(coupleId) ?? [];
        const index = liste.findIndex((a) => a.id === axe.id);
        if (index >= 0) liste[index] = copie(axe);
        else liste.push(copie(axe));
        axes.set(coupleId, liste);
      },
      async retirerContribution(coupleId, axeId, partenaireId) {
        const axe = (axes.get(coupleId) ?? []).find((a) => a.id === axeId);
        if (!axe || !peutRetirerSaPart(axe, partenaireId)) {
          return false;
        }
        axe.contributions = [];
        return true;
      },
      async supprimer(coupleId, axeId) {
        axes.set(
          coupleId,
          (axes.get(coupleId) ?? []).filter((a) => a.id !== axeId),
        );
      },
      async effacerPourCouple(coupleId) {
        axes.delete(coupleId);
      },
    },

    invitations: {
      async parId(id) {
        const trouve = invitations.get(id);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrer(entree) {
        invitations.set(entree.id, copie(entree));
      },
    },

    notifications: {
      async preferences(partenaireId) {
        return copie(preferences.get(partenaireId) ?? PREFERENCES_PAR_DEFAUT);
      },
      async definirPreferences(partenaireId, valeur) {
        preferences.set(partenaireId, copie(valeur));
      },
      async ajouter(notification) {
        notifications.push(copie(notification));
      },
      async enAttente(partenaireId) {
        return copie(
          notifications
            .filter(
              (n) =>
                n.destinataireId === partenaireId &&
                !n.expedieeLe &&
                n.remise !== 'ignoree',
            )
            .sort((a, b) => a.emiseLe.localeCompare(b.emiseLe)),
        );
      },
      async marquerExpediees(ids, quand) {
        const aMarquer = new Set(ids);
        for (const notification of notifications) {
          if (aMarquer.has(notification.id)) notification.expedieeLe = quand;
        }
      },
      async destinatairesEnAttente() {
        return [
          ...new Set(
            notifications
              .filter((n) => !n.expedieeLe && n.remise !== 'ignoree')
              .map((n) => n.destinataireId),
          ),
        ];
      },
      async journal(partenaireId) {
        return copie(
          notifications
            .filter((n) => n.destinataireId === partenaireId)
            .sort((a, b) => b.emiseLe.localeCompare(a.emiseLe)),
        );
      },
    },

    viePratique: {
      async evenements(coupleId) {
        return copie(evenements.get(coupleId) ?? []);
      },
      async enregistrerEvenement(coupleId, evenement) {
        const liste = (evenements.get(coupleId) ?? []).filter(
          (e) => e.id !== evenement.id,
        );
        liste.push(copie(evenement));
        evenements.set(coupleId, liste);
      },
      changerEvenement: changerDans(evenements),
      async supprimerEvenement(coupleId, id) {
        return retirerDe(evenements, coupleId, id);
      },
      async projets(coupleId) {
        return copie(projets.get(coupleId) ?? []);
      },
      async projetParId(coupleId, id) {
        const trouve = (projets.get(coupleId) ?? []).find((p) => p.id === id);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrerProjet(coupleId, projet) {
        const liste = (projets.get(coupleId) ?? []).filter(
          (p) => p.id !== projet.id,
        );
        liste.push(copie(projet));
        projets.set(coupleId, liste);
      },
      changerProjet: changerDans(projets),
      async supprimerProjet(coupleId, id) {
        if (!retirerDe(projets, coupleId, id)) return false;
        budgets.set(
          coupleId,
          (budgets.get(coupleId) ?? []).filter((b) => b.projetId !== id),
        );
        return true;
      },
      async initiatives(coupleId) {
        return copie(initiatives.get(coupleId) ?? []);
      },
      async initiativeParId(coupleId, id) {
        const trouve = (initiatives.get(coupleId) ?? []).find((i) => i.id === id);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrerInitiative(coupleId, initiative) {
        const liste = (initiatives.get(coupleId) ?? []).filter(
          (i) => i.id !== initiative.id,
        );
        liste.push(copie(initiative));
        initiatives.set(coupleId, liste);
      },
      changerInitiative: changerDans(initiatives),
      async supprimerInitiative(coupleId, id) {
        return retirerDe(initiatives, coupleId, id);
      },
      async rappelsEmis(coupleId) {
        return copie(rappelsEmis.get(coupleId) ?? []);
      },
      async noterRappelsEmis(coupleId, cles) {
        rappelsEmis.set(coupleId, [...(rappelsEmis.get(coupleId) ?? []), ...cles]);
      },
      async effacerPourCouple(coupleId) {
        evenements.delete(coupleId);
        projets.delete(coupleId);
        initiatives.delete(coupleId);
        rappelsEmis.delete(coupleId);
      },
    },

    chat: {
      async clePublique(partenaireId) {
        return clesPubliques.get(partenaireId)?.cle;
      },
      async definirClePublique(partenaireId, cle, remplacer) {
        const avant = clesPubliques.get(partenaireId);
        if (avant && (avant.cle === cle || !remplacer)) return avant.cle;
        const anciennes = avant
          ? [...avant.anciennes.filter((a) => a !== cle), avant.cle]
          : [];
        clesPubliques.set(partenaireId, {
          cle,
          anciennes: anciennes.slice(-ANCIENNES_CLES_MAX),
        });
        return cle;
      },
      async anciennesCles(partenaireId) {
        return [...(clesPubliques.get(partenaireId)?.anciennes ?? [])];
      },
      async clesRendues(partenaireId) {
        return clesPubliques.get(partenaireId)?.rendues;
      },
      async definirClesRendues(partenaireId, cle, rendues) {
        const ligne = clesPubliques.get(partenaireId);
        if (ligne?.cle !== cle) return false;
        clesPubliques.set(partenaireId, { ...ligne, rendues });
        return true;
      },
      async effacerClePublique(partenaireId) {
        clesPubliques.delete(partenaireId);
      },
      async secours(partenaireId) {
        return clesPubliques.get(partenaireId)?.secours;
      },
      async definirSecours(partenaireId, cle, secours) {
        const ligne = clesPubliques.get(partenaireId);
        if (ligne?.cle !== cle) return false;
        clesPubliques.set(partenaireId, { ...ligne, secours });
        return true;
      },
      async messages(coupleId) {
        return copie(
          (messages.get(coupleId) ?? []).sort((a, b) =>
            a.envoyeLe.localeCompare(b.envoyeLe),
          ),
        );
      },
      async ajouter(coupleId, message, idClient) {
        const liste = messages.get(coupleId) ?? [];
        if (idClient !== undefined) {
          const cle = `${coupleId}/${message.auteurId}/${idClient}`;
          if (idsClients.has(cle)) return false;
          idsClients.set(cle, message.id);
        }
        liste.push(copie(message));
        messages.set(coupleId, liste);
        return true;
      },
      async parIdClient(coupleId, auteurId, idClient) {
        const id = idsClients.get(`${coupleId}/${auteurId}/${idClient}`);
        const trouve = (messages.get(coupleId) ?? []).find((m) => m.id === id);
        return trouve ? copie(trouve) : undefined;
      },
      async page(coupleId, { limite, avant, maintenant }) {
        const place = (m: MessageScelle): PositionMessage => ({
          date: m.remettreLe ?? m.envoyeLe,
          id: m.id,
        });
        const comparer = (a: PositionMessage, b: PositionMessage) =>
          Date.parse(a.date) - Date.parse(b.date) ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        return messagesRemis(coupleId, maintenant)
          .filter((m) => !avant || comparer(place(m), avant) < 0)
          .sort((a, b) => comparer(place(a), place(b)))
          .slice(-limite)
          .map(sansAudio);
      },
      async parIds(coupleId, ids, maintenant) {
        return messagesRemis(coupleId, maintenant)
          .filter((m) => ids.includes(m.id))
          .map(sansAudio);
      },
      async modifiesDepuis(coupleId, depuis, limite, maintenant) {
        return messagesRemis(coupleId, maintenant)
          .filter((m) => {
            const quand = modifications.get(m.id);
            return !!quand && Date.parse(quand) >= Date.parse(depuis);
          })
          .slice(0, limite)
          .map(sansAudio);
      },
      async nombreNonLus(coupleId, lecteurId, maintenant) {
        return messagesRemis(coupleId, maintenant).filter(
          (m) => m.auteurId !== lecteurId && !m.luLe && !m.retireLe,
        ).length;
      },
      async audio(coupleId, messageId, maintenant) {
        return messagesRemis(coupleId, maintenant).find((m) => m.id === messageId)
          ?.vocal?.audioScelle;
      },
      async programmesAAnnoncer(maintenant) {
        return [...messages].flatMap(([coupleId, liste]) =>
          liste
            .filter(
              (m) =>
                m.remettreLe &&
                Date.parse(m.remettreLe) <= Date.parse(maintenant) &&
                !m.retireLe &&
                !annonces.has(m.id),
            )
            .map((m) => ({
              id: m.id,
              coupleId,
              auteurId: m.auteurId,
              dejaLu: !!m.luLe,
            })),
        );
      },
      async marquerAnnonce(id) {
        annonces.add(id);
      },
      async prochainProgramme(apres) {
        return [...messages.values()]
          .flat()
          .flatMap((m) => (m.remettreLe ? [m.remettreLe] : []))
          .filter((r) => Date.parse(r) > Date.parse(apres))
          .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
      },
      async supprimer(coupleId, id) {
        messages.set(
          coupleId,
          (messages.get(coupleId) ?? []).filter((m) => m.id !== id),
        );
      },
      async marquerLus(coupleId, lecteurId, quand) {
        for (const m of messages.get(coupleId) ?? []) {
          if (m.auteurId === lecteurId || m.luLe) continue;
          m.luLe = quand;
          modifications.set(m.id, quand);
        }
      },
      async messageParId(coupleId, id) {
        const trouve = (messages.get(coupleId) ?? []).find((m) => m.id === id);
        return trouve ? copie(trouve) : undefined;
      },
      async retirer(coupleId, id, quand) {
        for (const m of messages.get(coupleId) ?? []) {
          if (m.id !== id) continue;
          // L'enveloppe est vidée, la ligne reste : c'est ce qui distingue un
          // message retiré d'un message qui n'a jamais existé.
          m.enveloppe = ENVELOPPE_RETIREE;
          m.retireLe = quand;
          modifications.set(id, quand);
          m.reactions = [];
          // Une note vocale retirée doit l'être vraiment : garder l'audio
          // ferait mentir « ce message a été retiré ».
          delete m.vocal;
        }
      },
      async reagir(coupleId, messageId, reaction) {
        for (const m of messages.get(coupleId) ?? []) {
          if (m.id !== messageId) continue;
          m.reactions = [
            ...(m.reactions ?? []).filter(
              (r) => r.partenaireId !== reaction.partenaireId,
            ),
            copie(reaction),
          ];
          modifications.set(messageId, reaction.majLe);
        }
      },
      async retirerReaction(coupleId, messageId, partenaireId, quand) {
        for (const m of messages.get(coupleId) ?? []) {
          if (m.id !== messageId) continue;
          m.reactions = (m.reactions ?? []).filter(
            (r) => r.partenaireId !== partenaireId,
          );
          modifications.set(messageId, quand);
        }
      },
      async epingle(coupleId) {
        const trouve = epingles.get(coupleId);
        return trouve ? copie(trouve) : undefined;
      },
      async epingler(coupleId, epingle) {
        epingles.set(coupleId, copie(epingle));
      },
      async desepingler(coupleId) {
        epingles.delete(coupleId);
      },
      async effacerPourCouple(coupleId) {
        messages.delete(coupleId);
        epingles.delete(coupleId);
      },
    },

    activite: {
      async parCouple(coupleId) {
        return copie(activite.get(coupleId) ?? []);
      },
      async signaler(coupleId, brute) {
        // Écrasement pur : une seule ligne par personne, aucun historique.
        const liste = (activite.get(coupleId) ?? []).filter(
          (a) => a.partenaireId !== brute.partenaireId,
        );
        liste.push(copie(brute));
        activite.set(coupleId, liste);
      },
      async effacerPourCouple(coupleId) {
        activite.delete(coupleId);
      },
    },

    complicite: {
      async reponses(coupleId, jour) {
        return copie(
          (complicite.get(coupleId) ?? []).filter((r) => r.jour === jour),
        );
      },
      async retirer(coupleId, jour, partenaireId) {
        const toutes = complicite.get(coupleId) ?? [];
        const duJour = toutes.filter((r) => r.jour === jour);
        if (!peutRetirerSaReponse(duJour, partenaireId)) return false;
        complicite.set(
          coupleId,
          toutes.filter((r) => r.jour !== jour),
        );
        return true;
      },
      async repondre(coupleId, reponse) {
        // Une seule réponse par personne et par jour : répondre à nouveau
        // remplace, plutôt que d'empiler des versions successives.
        const liste = (complicite.get(coupleId) ?? []).filter(
          (r) =>
            !(r.jour === reponse.jour && r.partenaireId === reponse.partenaireId),
        );
        liste.push(copie(reponse));
        complicite.set(coupleId, liste);
      },
      async effacerPourCouple(coupleId) {
        complicite.delete(coupleId);
      },
    },

    connexion: {
      async langages(coupleId) {
        return copie(langages.get(coupleId) ?? []);
      },
      async definirLangages(coupleId, reponses) {
        const liste = (langages.get(coupleId) ?? []).filter(
          (r) => r.partenaireId !== reponses.partenaireId,
        );
        liste.push(copie(reponses));
        langages.set(coupleId, liste);
      },
      async effacerPourCouple(coupleId) {
        langages.delete(coupleId);
      },
    },

    parcours: {
      async engages(coupleId) {
        return copie(parcours.get(coupleId) ?? []);
      },
      async parId(coupleId, parcoursId) {
        const trouve = (parcours.get(coupleId) ?? []).find(
          (e) => e.parcoursId === parcoursId,
        );
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrer(coupleId, engage) {
        const liste = (parcours.get(coupleId) ?? []).filter(
          (e) => e.parcoursId !== engage.parcoursId,
        );
        liste.push(copie(engage));
        parcours.set(coupleId, liste);
      },
      async abandonner(coupleId, parcoursId) {
        parcours.set(
          coupleId,
          (parcours.get(coupleId) ?? []).filter((e) => e.parcoursId !== parcoursId),
        );
      },
      async effacerPourCouple(coupleId) {
        parcours.delete(coupleId);
      },
    },

    finances: {
      async reglages(coupleId) {
        const trouve = reglagesFinances.get(coupleId);
        return trouve ? copie(trouve) : undefined;
      },
      async definirReglages(coupleId, reglages) {
        reglagesFinances.set(coupleId, copie(reglages));
      },
      async depenses(coupleId) {
        return copie(depenses.get(coupleId) ?? []);
      },
      async depenseParId(coupleId, id) {
        const trouve = (depenses.get(coupleId) ?? []).find((d) => d.id === id);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrerDepense(coupleId, depense) {
        const liste = (depenses.get(coupleId) ?? []).filter(
          (d) => d.id !== depense.id,
        );
        liste.push(copie(depense));
        depenses.set(coupleId, liste);
      },
      changerDepense: changerDans(depenses),
      async supprimerDepense(coupleId, id) {
        depenses.set(
          coupleId,
          (depenses.get(coupleId) ?? []).filter((d) => d.id !== id),
        );
      },
      async factures(coupleId) {
        return copie(factures.get(coupleId) ?? []);
      },
      async factureParId(coupleId, id) {
        const trouve = (factures.get(coupleId) ?? []).find((f) => f.id === id);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrerFacture(coupleId, facture) {
        const liste = (factures.get(coupleId) ?? []).filter(
          (f) => f.id !== facture.id,
        );
        liste.push(copie(facture));
        factures.set(coupleId, liste);
      },
      changerFacture: changerDans(factures),
      async supprimerFacture(coupleId, id) {
        return retirerDe(factures, coupleId, id);
      },
      async budgets(coupleId) {
        return copie(budgets.get(coupleId) ?? []);
      },
      async definirBudget(coupleId, budget) {
        const liste = (budgets.get(coupleId) ?? []).filter(
          (b) => b.projetId !== budget.projetId,
        );
        liste.push(copie(budget));
        budgets.set(coupleId, liste);
      },
      async supprimerBudget(coupleId, projetId) {
        budgets.set(
          coupleId,
          (budgets.get(coupleId) ?? []).filter((b) => b.projetId !== projetId),
        );
      },
      async effacerPourCouple(coupleId) {
        depenses.delete(coupleId);
        reglagesFinances.delete(coupleId);
        factures.delete(coupleId);
        budgets.delete(coupleId);
      },
    },

    photos: {
      async ajouter(photo) {
        photos.set(photo.id, copie(photo));
      },
      async parIds(coupleId, ids) {
        return ids.flatMap((id) => {
          const p = photos.get(id);
          return p && p.coupleId === coupleId && !p.effaceLe ? [copie(p)] : [];
        });
      },
      async poids(coupleId) {
        return [...photos.values()]
          .filter((p) => p.coupleId === coupleId && !p.effaceLe)
          .reduce((total, p) => total + p.octets, 0);
      },
      async rattacher(souvenirId, ids) {
        for (const id of ids) {
          const p = photos.get(id);
          if (!p) continue;
          // Retirée puis remise : l'ordre d'insertion est celui de l'affichage.
          photos.delete(id);
          photos.set(id, { ...p, souvenirId });
        }
      },
      async effacer(ids, quand) {
        for (const id of ids) {
          const p = photos.get(id);
          if (p) p.effaceLe = quand;
        }
      },
      async effacerPourSouvenir(souvenirId, quand) {
        for (const p of photos.values()) {
          if (p.souvenirId === souvenirId) p.effaceLe = quand;
        }
      },
      async effacerPourCouple(coupleId, quand) {
        for (const p of photos.values()) {
          if (p.coupleId === coupleId) p.effaceLe = quand;
        }
      },
      async aDetruire(abandon) {
        return [...photos.values()]
          .filter((p) => p.effaceLe || (!p.souvenirId && p.creeLe < abandon))
          .map(({ id }) => ({ id }));
      },
      async oublier(ids) {
        for (const id of ids) photos.delete(id);
      },
    },

    souvenirs: {
      async parCouple(coupleId) {
        return (souvenirs.get(coupleId) ?? []).map(avecPhotos);
      },
      async parId(coupleId, id) {
        const trouve = (souvenirs.get(coupleId) ?? []).find((s) => s.id === id);
        return trouve ? avecPhotos(trouve) : undefined;
      },
      async enregistrer(coupleId, souvenir) {
        const liste = (souvenirs.get(coupleId) ?? []).filter(
          (s) => s.id !== souvenir.id,
        );
        liste.push(copie(souvenir));
        souvenirs.set(coupleId, liste);
      },
      async supprimer(coupleId, id) {
        souvenirs.set(
          coupleId,
          (souvenirs.get(coupleId) ?? []).filter((s) => s.id !== id),
        );
      },
      async effacerPourCouple(coupleId) {
        souvenirs.delete(coupleId);
      },
    },

    presence: {
      async statuts(coupleId) {
        return copie(statuts.get(coupleId) ?? []);
      },
      async positions(coupleId) {
        return copie(positions.get(coupleId) ?? []);
      },
      async definirPosition(coupleId, position) {
        // Écrasement : une seule ligne par personne, aucun historique.
        const liste = (positions.get(coupleId) ?? []).filter(
          (p) => p.partenaireId !== position.partenaireId,
        );
        liste.push(copie(position));
        positions.set(coupleId, liste);
      },
      async definirStatut(coupleId, statut) {
        const liste = statuts.get(coupleId) ?? [];
        const ancien = liste.find((s) => s.partenaireId === statut.partenaireId);
        const fusionne = { ...(ancien ?? {}), ...copie(statut) };
        statuts.set(coupleId, [
          ...liste.filter((s) => s.partenaireId !== statut.partenaireId),
          fusionne,
        ]);
      },
      async definirHumeur(coupleId, partenaireId, code, motScelle, quand) {
        const liste = statuts.get(coupleId) ?? [];
        const existant = liste.find((s) => s.partenaireId === partenaireId);
        if (existant) {
          existant.humeurCode = code;
          existant.motHumeurScelle = motScelle;
          existant.humeurMajLe = quand;
        } else {
          liste.push({
            partenaireId,
            majLe: quand,
            humeurCode: code,
            motHumeurScelle: motScelle,
            humeurMajLe: quand,
          });
        }
        statuts.set(coupleId, liste);
      },
      async retirerStatut(coupleId, partenaireId) {
        statuts.set(
          coupleId,
          (statuts.get(coupleId) ?? []).flatMap((s) => {
            if (s.partenaireId !== partenaireId) return [s];
            if (!s.humeurCode) return [];
            const { code: _code, noteScellee: _note, ...reste } = s;
            return [reste];
          }),
        );
      },
      async retirerHumeur(coupleId, partenaireId) {
        statuts.set(
          coupleId,
          (statuts.get(coupleId) ?? []).flatMap((s) => {
            if (s.partenaireId !== partenaireId) return [s];
            if (!s.code) return [];
            const {
              humeurCode: _code,
              motHumeurScelle: _mot,
              humeurMajLe: _quand,
              ...reste
            } = s;
            return [reste];
          }),
        );
      },
      async checkIns(coupleId) {
        return copie(
          (checkIns.get(coupleId) ?? []).sort((a, b) =>
            b.faitLe.localeCompare(a.faitLe),
          ),
        );
      },
      async ajouterCheckIn(coupleId, checkIn) {
        const liste = checkIns.get(coupleId) ?? [];
        liste.push(copie(checkIn));
        checkIns.set(coupleId, liste);
      },
      async supprimerCheckIn(coupleId, id) {
        checkIns.set(
          coupleId,
          (checkIns.get(coupleId) ?? []).filter((c) => c.id !== id),
        );
      },
      async alertes(coupleId) {
        return copie(
          (alertes.get(coupleId) ?? []).sort((a, b) =>
            b.emiseLe.localeCompare(a.emiseLe),
          ),
        );
      },
      async enregistrerAlerte(coupleId, alerte) {
        const liste = (alertes.get(coupleId) ?? []).filter(
          (a) => a.id !== alerte.id,
        );
        liste.push(copie(alerte));
        alertes.set(coupleId, liste);
      },
      async alerteParId(coupleId, id) {
        const trouve = (alertes.get(coupleId) ?? []).find((a) => a.id === id);
        return trouve ? copie(trouve) : undefined;
      },
      async effacerPourCouple(coupleId) {
        positions.delete(coupleId);
        statuts.delete(coupleId);
        checkIns.delete(coupleId);
        alertes.delete(coupleId);
      },
    },

    confidences: {
      async parCouple(coupleId) {
        return copie(
          (confidences.get(coupleId) ?? []).sort((a, b) =>
            (b.envoyeeLe ?? b.creeLe).localeCompare(a.envoyeeLe ?? a.creeLe),
          ),
        );
      },
      async parId(coupleId, id) {
        const trouve = (confidences.get(coupleId) ?? []).find((c) => c.id === id);
        return trouve ? copie(trouve) : undefined;
      },
      async enregistrer(coupleId, confidence) {
        const liste = confidences.get(coupleId) ?? [];
        const index = liste.findIndex((c) => c.id === confidence.id);
        if (index >= 0) liste[index] = copie(confidence);
        else liste.push(copie(confidence));
        confidences.set(coupleId, liste);
      },
      async masquees(coupleId, partenaireId) {
        return (confidences.get(coupleId) ?? [])
          .map((c) => c.id)
          .filter((id) => masquees.has(`${id}|${partenaireId}`));
      },
      async masquer(id, partenaireId, masquee) {
        const cle = `${id}|${partenaireId}`;
        if (masquee) masquees.add(cle);
        else masquees.delete(cle);
      },
      async effacerPourCouple(coupleId) {
        confidences.delete(coupleId);
      },
    },

    cycle: {
      async partage(coupleId) {
        const trouve = partagesCycle.get(coupleId);
        return trouve ? copie(trouve) : undefined;
      },
      async definirPartage(coupleId, partage) {
        partagesCycle.set(coupleId, copie(partage));
      },
      async regles(coupleId) {
        return copie(
          (regles.get(coupleId) ?? []).sort((a, b) =>
            b.debutLe.localeCompare(a.debutLe),
          ),
        );
      },
      async ajouterRegles(coupleId, entree) {
        const liste = regles.get(coupleId) ?? [];
        const index = liste.findIndex((r) => r.debutLe === entree.debutLe);
        if (index >= 0) liste[index] = copie(entree);
        else liste.push(copie(entree));
        regles.set(coupleId, liste);
      },
      async supprimerRegles(coupleId, id) {
        regles.set(
          coupleId,
          (regles.get(coupleId) ?? []).filter((r) => r.id !== id),
        );
      },
      async symptomes(coupleId) {
        return copie(
          (symptomes.get(coupleId) ?? []).sort((a, b) =>
            b.date.localeCompare(a.date),
          ),
        );
      },
      async noterSymptome(coupleId, symptome) {
        const liste = (symptomes.get(coupleId) ?? []).filter(
          (s) => !(s.date === symptome.date && s.type === symptome.type),
        );
        liste.push(copie(symptome));
        symptomes.set(coupleId, liste);
      },
      async retirerSymptome(coupleId, id) {
        symptomes.set(
          coupleId,
          (symptomes.get(coupleId) ?? []).filter((s) => s.id !== id),
        );
      },
      async journees(coupleId) {
        return copie(
          (journeesCycle.get(coupleId) ?? []).sort((a, b) =>
            b.date.localeCompare(a.date),
          ),
        );
      },
      async noterJournee(coupleId, journee) {
        const liste = (journeesCycle.get(coupleId) ?? []).filter(
          (j) => j.date !== journee.date,
        );
        if (!journeeVide(journee)) liste.push(copie(journee));
        journeesCycle.set(coupleId, liste);
      },
      async effacerPourCouple(coupleId) {
        partagesCycle.delete(coupleId);
        regles.delete(coupleId);
        symptomes.delete(coupleId);
        journeesCycle.delete(coupleId);
      },
    },

    profils: {
      async parCouple(coupleId) {
        return [...(profils.get(coupleId)?.values() ?? [])].map(
          ({ portrait, ...reste }) => ({
            ...reste,
            ...(portrait ? { photoVersion: portrait.version } : {}),
          }),
        );
      },
      async photo(coupleId, partenaireId) {
        const portrait = profils.get(coupleId)?.get(partenaireId)?.portrait;
        return portrait && copie(portrait);
      },
      async definirFiche(coupleId, partenaireId, fiche) {
        const profil = profilDe(coupleId, partenaireId);
        for (const champ of ['anniversaireScelle', 'motScelle'] as const) {
          const valeur = fiche[champ];
          if (valeur === null) delete profil[champ];
          else if (valeur !== undefined) profil[champ] = valeur;
        }
      },
      async definirPhoto(coupleId, partenaireId, photo) {
        profilDe(coupleId, partenaireId).portrait = copie(photo);
      },
      async retirerPhoto(coupleId, partenaireId) {
        delete profils.get(coupleId)?.get(partenaireId)?.portrait;
      },
      async versionCouverture(coupleId) {
        return couvertures.get(coupleId)?.version;
      },
      async couverture(coupleId) {
        const trouvee = couvertures.get(coupleId);
        return trouvee && copie(trouvee);
      },
      async definirCouverture(coupleId, couverture) {
        couvertures.set(coupleId, copie(couverture));
      },
      async retirerCouverture(coupleId) {
        couvertures.delete(coupleId);
      },
      async definirPrenom(coupleId, partenaireId, prenom, initiales) {
        const trouve = couples.get(coupleId);
        if (!trouve) return;
        const [a, b] = trouve.couple.partenaires;
        const renommer = (p: typeof a) =>
          p.id === partenaireId ? { ...p, prenom, initiales } : p;
        couples.set(coupleId, {
          ...trouve,
          couple: { ...trouve.couple, partenaires: [renommer(a), renommer(b)] },
        });
      },
      async effacerPourCouple(coupleId) {
        profils.delete(coupleId);
        couvertures.delete(coupleId);
      },
    },

    appareils: {
      async parPartenaire(partenaireId) {
        return copie(appareils.filter((a) => a.partenaireId === partenaireId));
      },
      async enregistrer(appareil) {
        const index = appareils.findIndex(
          (a) => a.jetonPush === appareil.jetonPush,
        );
        if (index >= 0) appareils[index] = copie(appareil);
        else appareils.push(copie(appareil));
      },
      async supprimerParJeton(jetonPush) {
        const index = appareils.findIndex((a) => a.jetonPush === jetonPush);
        if (index >= 0) appareils.splice(index, 1);
      },
      async effacerDeLaSession(partenaireId, session) {
        for (let i = appareils.length - 1; i >= 0; i--) {
          const a = appareils[i]!;
          if (a.partenaireId === partenaireId && a.session === session)
            appareils.splice(i, 1);
        }
      },
      async effacerSaufSession(partenaireId, session) {
        for (let i = appareils.length - 1; i >= 0; i--) {
          const a = appareils[i]!;
          if (a.partenaireId !== partenaireId) continue;
          if (!session || a.session !== session) appareils.splice(i, 1);
        }
      },
      async effacerPourPartenaire(partenaireId) {
        for (let i = appareils.length - 1; i >= 0; i--) {
          if (appareils[i]!.partenaireId === partenaireId) appareils.splice(i, 1);
        }
      },
    },
  };
}
