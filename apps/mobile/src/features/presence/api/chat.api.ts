/**
 * Accès serveur au chat.
 *
 * Aucune de ces fonctions ne manipule de texte en clair : elles échangent des
 * enveloppes scellées. Le chiffrement et le déchiffrement ont lieu dans le
 * store, avec une clé que le serveur n'a jamais vue.
 */
import { appeler } from '@/lib/api/client';
import type { EtatEnvoi } from '@/lib/envois';

export interface ReactionScellee {
  partenaireId: string;
  emojiScelle: string;
  majLe: string;
}

export interface NoteVocaleScellee {
  audioScelle: string;
  dureeS: number;
}

export interface MessageScelle {
  id: string;
  auteurId: string;
  enveloppe: string;
  envoyeLe: string;
  luLe?: string;
  /** Message retiré par son auteur : l'enveloppe ne contient plus rien. */
  retireLe?: string;
  reactions?: ReactionScellee[];
  /** L'audio ne descend qu'à l'écoute : voir `lireAudio`. */
  vocal?: { dureeS: number; audioScelle?: string };
  /** Message de ce téléphone, pas encore confirmé par le serveur. */
  envoi?: EnvoiLocal;
}

export interface EnvoiLocal {
  /** Le serveur reconnaît à lui un envoi qu'il avait déjà reçu. */
  idClient: string;
  /** Clé publique pour laquelle l'enveloppe a été scellée. */
  clePour: string;
  etat: EtatEnvoi;
  /** Fois où le serveur a répondu de travers à ce message. */
  essais?: number;
  /** La trace d'un appel : elle s'efface au lieu d'attendre. */
  ephemere?: boolean;
}

export interface PageDeChat {
  /** Du plus ancien au plus récent. */
  messages: MessageScelle[];
  /** Curseur vers les plus anciens. Absent : il n'y en a pas. */
  suite?: string;
  /** À redonner dans `depuis`. Absent d'un serveur qui ne pagine pas. */
  instant?: string;
  nonLus?: number;
  epingle?: EpingleServeur;
  annexes?: MessageScelle[];
  modifies?: MessageScelle[];
  modifiesTronques?: boolean;
}

export interface EpingleServeur {
  messageId: string;
  epinglePar: string;
  epingleLe: string;
}

export interface ClesDuCouple {
  mienne?: string;
  autre?: string;
  echangePret: boolean;
  /** Clés que l'autre a quittées. Pour relire seulement. */
  autresAnciennes?: string[];
  /** Reparti·e avec une clé neuve : une partie du passé m'est fermée. */
  mienneChangee?: true;
  /** Clés d'avant que l'autre m'a rendues, scellées. */
  rendues?: string;
  autreRendues?: true;
  /** Date de ma sauvegarde. Absente si je n'en ai pas. */
  secoursLe?: string;
  /**
   * La clé de mes messages est sur un autre téléphone. Posé ici, jamais par le
   * serveur : rien ne s'écrit ni ne s'ouvre tant qu'elle n'est pas revenue.
   */
  ailleurs?: true;
}

export async function publierClePublique(
  coupleId: string,
  clePublique: string,
  remplacer = false,
): Promise<ClesDuCouple> {
  const { cles } = await appeler<{ cles: ClesDuCouple }>(
    `/couples/${coupleId}/chat/cle`,
    { methode: 'PUT', corps: { clePublique, ...(remplacer ? { remplacer } : {}) } },
  );
  return cles;
}

/** Rend à l'autre les clés d'avant. Refusé si sa clé a changé depuis. */
export async function deposerClesRendues(
  coupleId: string,
  cleDeLAutre: string,
  enveloppe: string,
): Promise<ClesDuCouple> {
  const { cles } = await appeler<{ cles: ClesDuCouple }>(
    `/couples/${coupleId}/chat/cles-rendues`,
    { methode: 'PUT', corps: { cleDeLAutre, enveloppe } },
  );
  return cles;
}

/** L'enveloppe de ma clé, à ouvrir avec mon code. */
export async function lireSecours(coupleId: string): Promise<string> {
  return (await appeler<{ enveloppe: string }>(`/couples/${coupleId}/chat/secours`))
    .enveloppe;
}

/** `null` : oublier la sauvegarde. */
export async function deposerSecours(
  coupleId: string,
  clePublique: string,
  enveloppe: string | null,
): Promise<ClesDuCouple> {
  const { cles } = await appeler<{ cles: ClesDuCouple }>(
    `/couples/${coupleId}/chat/secours`,
    { methode: 'PUT', corps: { clePublique, enveloppe } },
  );
  return cles;
}

export async function lireCles(coupleId: string): Promise<ClesDuCouple> {
  const { cles } = await appeler<{ cles: ClesDuCouple }>(
    `/couples/${coupleId}/chat/cles`,
  );
  return cles;
}

/**
 * Une page du fil, la dernière par défaut.
 *
 * Un serveur d'avant la pagination ignore les paramètres et rend tout : la
 * réponse n'a alors pas d'`instant`.
 */
export function lirePage(
  coupleId: string,
  demande: {
    limite: number;
    avant?: string | undefined;
    depuis?: string | undefined;
    avec?: readonly string[];
  },
): Promise<PageDeChat> {
  const parametres = [`limite=${demande.limite}`];
  if (demande.avant) parametres.push(`avant=${encodeURIComponent(demande.avant)}`);
  if (demande.depuis)
    parametres.push(`depuis=${encodeURIComponent(demande.depuis)}`);
  if (demande.avec?.length) parametres.push(`avec=${demande.avec.join(',')}`);
  return appeler<PageDeChat>(`/couples/${coupleId}/chat?${parametres.join('&')}`);
}

/** Quelques messages désignés, sans leur page : une épingle, une citation. */
export async function lireMessagesParIds(
  coupleId: string,
  ids: readonly string[],
): Promise<MessageScelle[]> {
  const { messages } = await appeler<{ messages: MessageScelle[] }>(
    `/couples/${coupleId}/chat/messages?ids=${ids.join(',')}`,
  );
  return messages;
}

export async function lireAudio(coupleId: string, id: string): Promise<string> {
  const { audioScelle } = await appeler<{ audioScelle: string }>(
    `/couples/${coupleId}/chat/messages/${id}/audio`,
  );
  return audioScelle;
}

export async function envoyerEnveloppe(
  coupleId: string,
  enveloppe: string,
  options: {
    idClient: string;
    /** Note vocale accompagnant le message, déjà scellée. */
    vocal?: NoteVocaleScellee | undefined;
  },
): Promise<MessageScelle> {
  const { idClient, vocal } = options;
  const { message } = await appeler<{ message: MessageScelle }>(
    `/couples/${coupleId}/chat`,
    {
      methode: 'POST',
      corps: { enveloppe, idClient, ...(vocal ? { vocal } : {}) },
    },
  );
  return message;
}

export function marquerLusServeur(coupleId: string): Promise<void> {
  return appeler<void>(`/couples/${coupleId}/chat/lecture`, { methode: 'PUT' });
}

/** Retire un message pour les deux. Seul son auteur le peut. */
export async function retirerMessageServeur(
  coupleId: string,
  id: string,
): Promise<MessageScelle> {
  const { message } = await appeler<{ message: MessageScelle }>(
    `/couples/${coupleId}/chat/messages/${id}`,
    { methode: 'DELETE' },
  );
  return message;
}

/** Pose ou remplace sa réaction. Sans emoji, elle est retirée. */
export async function reagirServeur(
  coupleId: string,
  id: string,
  emojiScelle?: string,
): Promise<MessageScelle> {
  const { message } = await appeler<{ message: MessageScelle }>(
    `/couples/${coupleId}/chat/messages/${id}/reaction`,
    { methode: 'PUT', corps: emojiScelle ? { emojiScelle } : {} },
  );
  return message;
}

export async function lireEpingleServeur(
  coupleId: string,
): Promise<EpingleServeur | undefined> {
  const { epingle } = await appeler<{ epingle: EpingleServeur | null }>(
    `/couples/${coupleId}/chat/epingle`,
  );
  return epingle ?? undefined;
}

/** Épingle un message, ou décroche l'épingle si `messageId` est absent. */
export async function epinglerServeur(
  coupleId: string,
  messageId?: string,
): Promise<EpingleServeur | undefined> {
  const { epingle } = await appeler<{ epingle: EpingleServeur | null }>(
    `/couples/${coupleId}/chat/epingle`,
    { methode: 'PUT', corps: messageId ? { messageId } : {} },
  );
  return epingle ?? undefined;
}
