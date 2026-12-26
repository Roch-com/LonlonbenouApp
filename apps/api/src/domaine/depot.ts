/**
 * Ports de persistance.
 *
 * Les types métier viennent **tous** de `@lonlonbenu/shared` : le serveur ne
 * redéfinit aucun modèle. C'est la condition pour que les invariants écrits et
 * testés côté mobile soient exactement ceux que le serveur applique, plutôt que
 * deux implémentations qui divergent au premier correctif.
 */

import type {
  ActiviteBrute,
  SouvenirScelle,
  AxeCroissance,
  CategorieNotification,
  Confidence,
  Couple,
  Evenement,
  Initiative,
  Invitation,
  ModuleSensible,
  PartageReciproque,
  JourneeCycle,
  PartageCycle,
  FactureScellee,
  ParcoursEngage,
  PartenaireId,
  ReponsesLangages,
  PreferencesNotifications,
  Projet,
  Regles,
  Remise,
  Symptome,
} from '@lonlonbenu/shared';

export interface CoupleServeur {
  id: string;
  couple: Couple;
  partages: Record<string, PartageReciproque>;
  /** Une fois posée, cette date coupe tout accès, des deux côtés. */
  dissocieLe?: string;
}

export interface InvitationServeur {
  id: string;
  invitation: Invitation;
  /** Couple créé à la consommation. */
  coupleId?: string;
  /** Prénom de qui invite. Effacé dès que l'invitation a servi. */
  emetteurPrenom?: string;
}

export interface NotificationServeur {
  id: string;
  destinataireId: PartenaireId;
  categorie: CategorieNotification;
  texte: string;
  emiseLe: string;
  remise: Remise;
  raison: string;
  /** Renseigné dès que le transport a réellement poussé la notification. */
  expedieeLe?: string;
}

/**
 * Message tel que le serveur le connaît : une enveloppe scellée et des
 * métadonnées de routage. **Il n'existe aucun champ de texte en clair**, et
 * c'est volontaire — on ne peut pas divulguer ce qu'on n'a pas de place pour
 * stocker.
 */
export interface MessageScelle {
  id: string;
  auteurId: PartenaireId;
  /** `m1.<nonce>.<scellé>` — opaque pour le serveur. */
  enveloppe: string;
  envoyeLe: string;
  luLe?: string;
  /**
   * Message programmé (§8.3) : instant de remise. Tant qu’il n’est pas
   * atteint, le message n’apparaît dans aucune conversation — pas même celle
   * de son auteur, qui le retrouve à part et peut encore l’annuler.
   */
  remettreLe?: string;
  /**
   * Message retiré par son auteur. L'enveloppe est vidée, la ligne reste :
   * les deux voient « Ce message a été retiré » à sa place.
   *
   * Effacer la ligne ferait disparaître un message du milieu d'une
   * conversation sans laisser de trace, et l'autre se demanderait s'il a rêvé.
   */
  retireLe?: string;
  /** Réactions, scellées comme le reste. Une par personne au maximum. */
  reactions?: readonly ReactionScellee[];
  /**
   * Note vocale, quand le message en porte une.
   *
   * L'audio est scellé ; seule la durée reste en clair, pour que l'interface
   * dessine la barre sans déchiffrer ce qu'on ne va peut-être pas écouter.
   */
  vocal?: NoteVocaleScellee;
}

/** Place d'un message dans la conversation : sa date, puis son identifiant. */
export interface PositionMessage {
  /** Remise pour un message programmé, envoi pour les autres. ISO 8601. */
  date: string;
  id: string;
}

/**
 * Message servi par page : l'audio reste au serveur, seule la durée descend.
 * Il se demande à part, au moment d'écouter.
 */
export type MessageAllege = Omit<MessageScelle, 'vocal'> & {
  vocal?: { dureeS: number };
};

/** Un message programmé arrivé à son heure. Ni texte ni enveloppe. */
export interface ProgrammeEchu {
  id: string;
  coupleId: string;
  auteurId: PartenaireId;
  dejaLu: boolean;
}

export interface PhotoServeur {
  id: string;
  coupleId: string;
  /** Absent tant que le souvenir qui la porte n'est pas enregistré. */
  souvenirId?: string;
  /** Présente pour une vidéo : sa durée. */
  dureeS?: number;
  /** Poids des deux tailles réunies. */
  octets: number;
  creePar: PartenaireId;
  creeLe: string;
}

export interface NoteVocaleScellee {
  /** `m1.<nonce>.<scellé>` : l'audio encodé. */
  audioScelle: string;
  dureeS: number;
}

export interface ReactionScellee {
  partenaireId: PartenaireId;
  /** `m1.<nonce>.<scellé>` : l'emoji choisi. */
  emojiScelle: string;
  majLe: string;
}

/** Le message épinglé d'une conversation. Un seul à la fois. */
export interface EpingleServeur {
  messageId: string;
  epinglePar: PartenaireId;
  epingleLe: string;
}

/**
 * Statut et humeur partagent une ligne : deux signaux déclaratifs, une seule
 * personne, la même règle de réciprocité. Les séparer aurait dupliqué le
 * contrôle d'accès sans rien clarifier.
 */
export interface StatutServeur {
  partenaireId: PartenaireId;
  /** Absent quand la personne n'a posé qu'une humeur, ou a retiré son statut. */
  code?: string;
  /** Précision libre, scellée elle aussi : c'est du texte écrit par la personne. */
  noteScellee?: string;
  majLe: string;
  humeurCode?: string;
  motHumeurScelle?: string;
  humeurMajLe?: string;
}

/**
 * Position d’un partenaire, telle que le serveur la détient : une enveloppe et
 * un horodatage. Il ne sait pas l’ouvrir, donc pas où se trouve la personne.
 */
/** Une réponse à la question du jour. Le serveur ne l’ouvre pas. */
export interface ReponseCompliciteServeur {
  jour: string;
  partenaireId: PartenaireId;
  texteScelle: string;
  reponduLe: string;
}

/** Réglages du module finances. Les parts sont scellées : elles disent les revenus. */
export interface ReglagesFinancesServeur {
  actif: boolean;
  devise: string;
  reglesScellees?: string;
  /** Budget mensuel du foyer, scellé comme tout montant. */
  budgetScelle?: string;
  majLe: string;
}

/** Une dépense telle que le serveur la détient : une enveloppe et une date. */
export interface DepenseScellee {
  id: string;
  jour: string;
  contenuScelle: string;
  creePar: PartenaireId;
  creeLe: string;
}

/** Enveloppe d'un projet. Le serveur range un budget, il n'en connaît pas la hauteur. */
export interface BudgetProjetScelle {
  projetId: string;
  montantScelle: string;
  majLe: string;
}

export interface PositionServeur {
  partenaireId: PartenaireId;
  /** `m1.<nonce>.<scellé>` — opaque pour le serveur. */
  positionScellee: string;
  majLe: string;
}

export interface CheckInServeur {
  id: string;
  partenaireId: PartenaireId;
  /** Lieu et mot sont scellés : ils disent où l'on est et ce qu'on ressent. */
  lieuScelle: string;
  motScelle?: string;
  faitLe: string;
}

export interface AlerteServeur {
  id: string;
  partenaireId: PartenaireId;
  lieuScelle?: string;
  messageScelle?: string;
  etat: 'actif' | 'resolu';
  emiseLe: string;
  vueLe?: string;
  resolueLe?: string;
}

/** Ce que le serveur sait d'un profil. Le prénom, lui, est avec le couple. */
export interface ProfilServeur {
  partenaireId: PartenaireId;
  /** Change à chaque nouveau portrait. Absente : pas de portrait. */
  photoVersion?: string;
  /** `m1.<nonce>.<scellé>` tous les deux. */
  anniversaireScelle?: string;
  motScelle?: string;
}

/** Absent : inchangé. `null` : effacé. */
export interface FicheProfil {
  anniversaireScelle?: string | null;
  motScelle?: string | null;
}

export interface PortraitScelle {
  version: string;
  photoScellee: string;
}

/** La photo du couple : une seule, que l'un comme l'autre peut changer. */
export interface CouvertureScellee extends PortraitScelle {
  poseePar: PartenaireId;
}

export interface Appareil {
  partenaireId: PartenaireId;
  jetonPush: string;
  plateforme: 'ios' | 'android';
  /** Session qui l'a inscrit : la fermer doit aussi le faire taire. */
  session?: string;
}

/**
 * Lit, change et réécrit d'un seul tenant. `undefined` si l'élément n'existe
 * plus, ou si le changement rend lui-même `undefined`.
 *
 * `enregistrerX` crée au besoin : l'appeler après une lecture ferait
 * réapparaître ce que l'autre vient de supprimer. Toute modification passe donc
 * par ici.
 *
 * `avec` s'écrit dans la même transaction, seulement si le changement a lieu :
 * une date détachée d'une série ne doit ni se perdre, ni exister deux fois.
 */
export type Changer<T> = (
  coupleId: string,
  id: string,
  changement: (actuel: T) => T | undefined,
  avec?: T,
) => Promise<T | undefined>;

/** Au-delà, les plus vieilles s'oublient. */
export const ANCIENNES_CLES_MAX = 20;

export interface CleDeSecours {
  enveloppe: string;
  creeLe: string;
}

export interface Depot {
  couples: {
    parId(coupleId: string): Promise<CoupleServeur | undefined>;
    parPartenaire(partenaireId: PartenaireId): Promise<CoupleServeur | undefined>;
    /** Couples encore actifs. Le planificateur de rappels les balaie. */
    actifs(): Promise<CoupleServeur[]>;
    enregistrer(couple: CoupleServeur): Promise<void>;
  };
  axes: {
    parCouple(coupleId: string): Promise<AxeCroissance[]>;
    parId(coupleId: string, axeId: string): Promise<AxeCroissance | undefined>;
    enregistrer(coupleId: string, axe: AxeCroissance): Promise<void>;
    /**
     * Retire la part d'une personne, seulement si elle est seule. Faux si
     * l'autre a écrit entre-temps : le miroir vient de s'ouvrir.
     */
    retirerContribution(
      coupleId: string,
      axeId: string,
      partenaireId: PartenaireId,
    ): Promise<boolean>;
    supprimer(coupleId: string, axeId: string): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  invitations: {
    parId(id: string): Promise<InvitationServeur | undefined>;
    enregistrer(entree: InvitationServeur): Promise<void>;
  };
  notifications: {
    preferences(partenaireId: PartenaireId): Promise<PreferencesNotifications>;
    definirPreferences(
      partenaireId: PartenaireId,
      preferences: PreferencesNotifications,
    ): Promise<void>;
    ajouter(notification: NotificationServeur): Promise<void>;
    /**
     * Notifications en attente d'expédition, les plus anciennes d'abord :
     * celles que `deciderRemise` a mises de côté, et celles qu'il a laissé
     * passer mais que le fournisseur push a refusées — un échec de transport
     * ne doit pas faire disparaître ce qui devait être dit.
     */
    enAttente(partenaireId: PartenaireId): Promise<NotificationServeur[]>;
    marquerExpediees(ids: readonly string[], quand: string): Promise<void>;
    /** Qui a quelque chose en attente. Le réveil ne regarde que ceux-là. */
    destinatairesEnAttente(): Promise<PartenaireId[]>;
    journal(partenaireId: PartenaireId): Promise<NotificationServeur[]>;
  };
  viePratique: {
    evenements(coupleId: string): Promise<Evenement[]>;
    enregistrerEvenement(coupleId: string, evenement: Evenement): Promise<void>;
    changerEvenement: Changer<Evenement>;
    /** Faux si l'événement n'existait pas. */
    supprimerEvenement(coupleId: string, id: string): Promise<boolean>;
    projets(coupleId: string): Promise<Projet[]>;
    projetParId(coupleId: string, id: string): Promise<Projet | undefined>;
    enregistrerProjet(coupleId: string, projet: Projet): Promise<void>;
    changerProjet: Changer<Projet>;
    /** Emporte ses jalons et son enveloppe. */
    supprimerProjet(coupleId: string, id: string): Promise<boolean>;
    initiatives(coupleId: string): Promise<Initiative[]>;
    initiativeParId(coupleId: string, id: string): Promise<Initiative | undefined>;
    enregistrerInitiative(coupleId: string, initiative: Initiative): Promise<void>;
    changerInitiative: Changer<Initiative>;
    supprimerInitiative(coupleId: string, id: string): Promise<boolean>;
    /** Clés des rappels déjà émis : c'est ce qui rend le planificateur idempotent. */
    rappelsEmis(coupleId: string): Promise<string[]>;
    noterRappelsEmis(coupleId: string, cles: readonly string[]): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  chat: {
    /**
     * Clés publiques d'échange. Le serveur n'en détient jamais de privée : il
     * ne peut donc pas déchiffrer, seulement acheminer.
     */
    clePublique(partenaireId: PartenaireId): Promise<string | undefined>;
    /**
     * Dépose la clé d'une personne. Une clé différente déjà en place n'est
     * écrasée que si `remplacer` est vrai : sa sauvegarde part avec elle, et
     * elle rejoint les anciennes.
     * Rend la clé en vigueur.
     */
    definirClePublique(
      partenaireId: PartenaireId,
      cle: string,
      remplacer?: boolean,
    ): Promise<string>;
    /** Celles d'avant, de la plus ancienne à la plus récente. */
    anciennesCles(partenaireId: PartenaireId): Promise<string[]>;
    /** Clés d'avant que l'autre lui a rendues, scellées pour sa clé en vigueur. */
    clesRendues(partenaireId: PartenaireId): Promise<string | undefined>;
    /** Faux si `clePublique` n'est plus celle de la personne. */
    definirClesRendues(
      partenaireId: PartenaireId,
      clePublique: string,
      enveloppe: string,
    ): Promise<boolean>;
    /** La clé et tout ce qui s'y rattache. */
    effacerClePublique(partenaireId: PartenaireId): Promise<void>;
    /** Sa clé privée, scellée par un code que le serveur ignore. */
    secours(partenaireId: PartenaireId): Promise<CleDeSecours | undefined>;
    /** Faux si `clePublique` n'est plus celle de la personne. */
    definirSecours(
      partenaireId: PartenaireId,
      clePublique: string,
      secours: CleDeSecours | undefined,
    ): Promise<boolean>;
    /** Messages scellés, du plus ancien au plus récent. */
    messages(coupleId: string): Promise<MessageScelle[]>;
    /**
     * Faux si un message porte déjà cet `idClient` : rien n'est alors écrit.
     */
    ajouter(
      coupleId: string,
      message: MessageScelle,
      idClient?: string,
    ): Promise<boolean>;
    parIdClient(
      coupleId: string,
      auteurId: PartenaireId,
      idClient: string,
    ): Promise<MessageScelle | undefined>;
    /*
     * Lectures partielles. Toutes ignorent un message programmé dont l'heure
     * n'est pas venue : `maintenant` n'est pas facultatif, à dessein.
     */
    /** Les plus récents avant `avant`, rendus du plus ancien au plus récent. */
    page(
      coupleId: string,
      options: { limite: number; avant?: PositionMessage; maintenant: string },
    ): Promise<MessageAllege[]>;
    parIds(
      coupleId: string,
      ids: readonly string[],
      maintenant: string,
    ): Promise<MessageAllege[]>;
    /** Retirés, lus ou réagis depuis cet instant. */
    modifiesDepuis(
      coupleId: string,
      depuis: string,
      limite: number,
      maintenant: string,
    ): Promise<MessageAllege[]>;
    nombreNonLus(
      coupleId: string,
      lecteurId: PartenaireId,
      maintenant: string,
    ): Promise<number>;
    /** L'audio scellé d'une note vocale. */
    audio(
      coupleId: string,
      messageId: string,
      maintenant: string,
    ): Promise<string | undefined>;
    /** Messages programmés dont l'heure est venue et que rien n'a annoncés. */
    programmesAAnnoncer(maintenant: string): Promise<ProgrammeEchu[]>;
    marquerAnnonce(id: string, quand: string): Promise<void>;
    /** Heure du prochain message programmé, tous couples confondus. */
    prochainProgramme(apres: string): Promise<string | undefined>;
    /** Retire un message. Réservé à l’annulation d’un envoi programmé. */
    supprimer(coupleId: string, id: string): Promise<void>;
    messageParId(coupleId: string, id: string): Promise<MessageScelle | undefined>;
    /** Vide l'enveloppe et pose `retireLe`. La ligne, elle, reste. */
    retirer(coupleId: string, id: string, quand: string): Promise<void>;
    /** Pose ou remplace la réaction d'une personne sur un message. */
    reagir(
      coupleId: string,
      messageId: string,
      reaction: ReactionScellee,
    ): Promise<void>;
    /** Retire sa propre réaction. */
    retirerReaction(
      coupleId: string,
      messageId: string,
      partenaireId: PartenaireId,
      quand: string,
    ): Promise<void>;
    epingle(coupleId: string): Promise<EpingleServeur | undefined>;
    /** Épingler remplace : un seul message épinglé à la fois. */
    epingler(coupleId: string, epingle: EpingleServeur): Promise<void>;
    desepingler(coupleId: string): Promise<void>;
    marquerLus(
      coupleId: string,
      lecteurId: PartenaireId,
      quand: string,
    ): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  /**
   * Signal d'activité. Une ligne par personne, écrasée à chaque battement :
   * aucun historique n'est conservé, volontairement.
   */
  activite: {
    parCouple(coupleId: string): Promise<ActiviteBrute[]>;
    signaler(coupleId: string, activite: ActiviteBrute): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  /** Pôle ② — questions de complicité. */
  complicite: {
    reponses(coupleId: string, jour: string): Promise<ReponseCompliciteServeur[]>;
    repondre(coupleId: string, reponse: ReponseCompliciteServeur): Promise<void>;
    /** Seulement si elle est seule ce jour-là. Faux sinon. */
    retirer(
      coupleId: string,
      jour: string,
      partenaireId: PartenaireId,
    ): Promise<boolean>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  /**
   * Pôle ④ — Complicité & connexion : langages de l'amour.
   *
   * Une ligne par personne. Les choix sont en clair — voir la migration 014,
   * qui explique pourquoi le miroir l'exige ici.
   */
  connexion: {
    langages(coupleId: string): Promise<ReponsesLangages[]>;
    definirLangages(coupleId: string, reponses: ReponsesLangages): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  /**
   * Pôle ② — parcours guidés engagés par le couple.
   *
   * Le catalogue lui-même n'est pas ici : c'est du contenu éditorial, versionné
   * avec l'application. On ne conserve que l'avancement et les réponses.
   */
  parcours: {
    engages(coupleId: string): Promise<ParcoursEngage[]>;
    parId(
      coupleId: string,
      parcoursId: string,
    ): Promise<ParcoursEngage | undefined>;
    enregistrer(coupleId: string, engage: ParcoursEngage): Promise<void>;
    abandonner(coupleId: string, parcoursId: string): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  /** Pôle ③ — finances partagées, scellées. */
  finances: {
    reglages(coupleId: string): Promise<ReglagesFinancesServeur | undefined>;
    definirReglages(
      coupleId: string,
      reglages: ReglagesFinancesServeur,
    ): Promise<void>;
    depenses(coupleId: string): Promise<DepenseScellee[]>;
    depenseParId(coupleId: string, id: string): Promise<DepenseScellee | undefined>;
    enregistrerDepense(coupleId: string, depense: DepenseScellee): Promise<void>;
    changerDepense: Changer<DepenseScellee>;
    supprimerDepense(coupleId: string, id: string): Promise<void>;
    /** Factures récurrentes. Échéance en clair, libellé et montant scellés. */
    factures(coupleId: string): Promise<FactureScellee[]>;
    factureParId(coupleId: string, id: string): Promise<FactureScellee | undefined>;
    enregistrerFacture(coupleId: string, facture: FactureScellee): Promise<void>;
    changerFacture: Changer<FactureScellee>;
    supprimerFacture(coupleId: string, id: string): Promise<boolean>;
    /** Enveloppes de projet, scellées elles aussi. */
    budgets(coupleId: string): Promise<BudgetProjetScelle[]>;
    definirBudget(coupleId: string, budget: BudgetProjetScelle): Promise<void>;
    supprimerBudget(coupleId: string, projetId: string): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  /**
   * Pôle ⑤ — photos de l'album. La ligne survit à la suppression jusqu'à ce que
   * l'image soit réellement détruite : c'est elle qui sait qu'il en reste une.
   */
  photos: {
    ajouter(photo: PhotoServeur): Promise<void>;
    /** Celles du couple parmi ces identifiants, hors photos effacées. */
    parIds(coupleId: string, ids: readonly string[]): Promise<PhotoServeur[]>;
    /** Octets occupés par le couple, hors photos effacées. */
    poids(coupleId: string): Promise<number>;
    rattacher(souvenirId: string, ids: readonly string[]): Promise<void>;
    /** Celles retirées d'un souvenir qui, lui, reste. */
    effacer(ids: readonly string[], quand: string): Promise<void>;
    effacerPourSouvenir(souvenirId: string, quand: string): Promise<void>;
    effacerPourCouple(coupleId: string, quand: string): Promise<void>;
    /** Les effacées, et celles restées sans souvenir depuis avant `abandon`. */
    aDetruire(abandon: string): Promise<{ id: string }[]>;
    oublier(ids: readonly string[]): Promise<void>;
  };
  /** Pôle ⑤ — souvenirs et lieux visités, scellés. */
  souvenirs: {
    parCouple(coupleId: string): Promise<SouvenirScelle[]>;
    parId(coupleId: string, id: string): Promise<SouvenirScelle | undefined>;
    enregistrer(coupleId: string, souvenir: SouvenirScelle): Promise<void>;
    supprimer(coupleId: string, id: string): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  presence: {
    statuts(coupleId: string): Promise<StatutServeur[]>;
    /** Dernière position connue de chacun. Aucun historique n’est conservé. */
    positions(coupleId: string): Promise<PositionServeur[]>;
    definirPosition(coupleId: string, position: PositionServeur): Promise<void>;
    definirStatut(coupleId: string, statut: StatutServeur): Promise<void>;
    definirHumeur(
      coupleId: string,
      partenaireId: PartenaireId,
      code: string,
      motScelle: string | undefined,
      quand: string,
    ): Promise<void>;
    /** L'un sans l'autre : ils partagent une ligne, pas un sort. */
    retirerStatut(coupleId: string, partenaireId: PartenaireId): Promise<void>;
    retirerHumeur(coupleId: string, partenaireId: PartenaireId): Promise<void>;
    checkIns(coupleId: string): Promise<CheckInServeur[]>;
    ajouterCheckIn(coupleId: string, checkIn: CheckInServeur): Promise<void>;
    supprimerCheckIn(coupleId: string, id: string): Promise<void>;
    alertes(coupleId: string): Promise<AlerteServeur[]>;
    enregistrerAlerte(coupleId: string, alerte: AlerteServeur): Promise<void>;
    alerteParId(coupleId: string, id: string): Promise<AlerteServeur | undefined>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  confidences: {
    /**
     * Toutes les confidences du couple. Le dépôt ne stocke **que des
     * confidences envoyées** : un brouillon ne parvient jamais jusqu'ici.
     */
    parCouple(coupleId: string): Promise<Confidence[]>;
    parId(coupleId: string, id: string): Promise<Confidence | undefined>;
    enregistrer(coupleId: string, confidence: Confidence): Promise<void>;
    /** Identifiants que cette personne a rangés hors de sa vue. */
    masquees(coupleId: string, partenaireId: PartenaireId): Promise<string[]>;
    masquer(
      id: string,
      partenaireId: PartenaireId,
      masquee: boolean,
      quand: string,
    ): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  cycle: {
    /** Réglage de partage du couple, s'il existe. */
    partage(coupleId: string): Promise<PartageCycle | undefined>;
    definirPartage(coupleId: string, partage: PartageCycle): Promise<void>;
    /** Règles saisies, de la plus récente à la plus ancienne. */
    regles(coupleId: string): Promise<Regles[]>;
    ajouterRegles(coupleId: string, regles: Regles): Promise<void>;
    supprimerRegles(coupleId: string, id: string): Promise<void>;
    symptomes(coupleId: string): Promise<Symptome[]>;
    /** Remplace le symptôme du même jour et du même type, s'il existe. */
    noterSymptome(coupleId: string, symptome: Symptome): Promise<void>;
    retirerSymptome(coupleId: string, id: string): Promise<void>;
    /** Journées notées, de la plus récente à la plus ancienne. */
    journees(coupleId: string): Promise<JourneeCycle[]>;
    /** Remplace la journée de même date ; une journée vide est effacée. */
    noterJournee(coupleId: string, journee: JourneeCycle): Promise<void>;
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  /** Pôle ⑥ — profil de chacun. */
  profils: {
    /** Sans les portraits : ils ne se lisent qu'un par un. */
    parCouple(coupleId: string): Promise<ProfilServeur[]>;
    photo(
      coupleId: string,
      partenaireId: PartenaireId,
    ): Promise<PortraitScelle | undefined>;
    definirFiche(
      coupleId: string,
      partenaireId: PartenaireId,
      fiche: FicheProfil,
      quand: string,
    ): Promise<void>;
    definirPhoto(
      coupleId: string,
      partenaireId: PartenaireId,
      photo: PortraitScelle,
      quand: string,
    ): Promise<void>;
    retirerPhoto(
      coupleId: string,
      partenaireId: PartenaireId,
      quand: string,
    ): Promise<void>;
    /** Sans l'image : la version suffit à savoir s'il faut la redemander. */
    versionCouverture(coupleId: string): Promise<string | undefined>;
    couverture(coupleId: string): Promise<CouvertureScellee | undefined>;
    definirCouverture(
      coupleId: string,
      couverture: CouvertureScellee,
      quand: string,
    ): Promise<void>;
    retirerCouverture(coupleId: string): Promise<void>;
    /** Le prénom seul : réécrire tout le couple écraserait un partage basculé au même instant. */
    definirPrenom(
      coupleId: string,
      partenaireId: PartenaireId,
      prenom: string,
      initiales: string,
    ): Promise<void>;
    /** Les deux profils et la couverture. */
    effacerPourCouple(coupleId: string): Promise<void>;
  };
  appareils: {
    parPartenaire(partenaireId: PartenaireId): Promise<Appareil[]>;
    enregistrer(appareil: Appareil): Promise<void>;
    /**
     * Délie un appareil unique. Appelé quand FCM ou APNs répond que le jeton
     * n'existe plus : app désinstallée, jeton révoqué. Sans ça, on pousserait
     * indéfiniment vers un appareil qui n'écoute plus.
     */
    supprimerParJeton(jetonPush: string): Promise<void>;
    /** Fermeture d'une session : son téléphone ne doit plus rien recevoir. */
    effacerDeLaSession(partenaireId: PartenaireId, session: string): Promise<void>;
    /**
     * Fermeture de toutes les autres. Emporte aussi les inscriptions sans
     * session connue : l'appareil présent se réinscrit seul, un téléphone perdu
     * non.
     */
    effacerSaufSession(partenaireId: PartenaireId, session?: string): Promise<void>;
    effacerPourPartenaire(partenaireId: PartenaireId): Promise<void>;
  };
}

export const MODULES_SENSIBLES: readonly ModuleSensible[] = [
  'position',
  'cycle',
  'croissance',
  'score',
  'confidences',
  'activite',
];
