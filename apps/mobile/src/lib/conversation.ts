/**
 * Logique du fil de conversation, sans dépendance native.
 *
 * Isolée ici pour être testable : l'ordre des lignes d'une liste inversée se
 * trompe facilement, et une erreur ne se voit qu'à l'écran.
 */
import { cleDuJour, jourLisible } from './temps';

// ── Identité des messages ──────────────────────────────────────────────

/** Un message affiché avant que le serveur ne l'ait confirmé. */
export const estProvisoire = (id: string): boolean => id.startsWith('local-');

/**
 * Identifiant du serveur → clé sous laquelle la bulle est déjà à l'écran.
 *
 * Sans elle, la confirmation de l'envoi changeait la clé de la ligne : la
 * bulle était détruite puis refaite, et la liste perdait son point d'ancrage.
 */
const clesDAffichage = new Map<string, string>();

export function cleDeLigne(id: string): string {
  return clesDAffichage.get(id) ?? id;
}

export function oublierLesClesDeLigne(): void {
  clesDAffichage.clear();
}

// ── Lignes de la liste ─────────────────────────────────────────────────

interface MessageDuFil {
  id: string;
  auteurId: string;
  type: string;
  envoyeLe: string;
}

export type LigneDuFil<M> =
  | { sorte: 'jour'; cle: string; libelle: string }
  | {
      sorte: 'message';
      cle: string;
      message: M;
      suiteDuPrecedent: boolean;
      dernierDuGroupe: boolean;
    };

/**
 * Transforme le fil (du plus ancien au plus récent) en lignes pour une liste
 * **inversée** : la plus récente en tête.
 *
 * Le séparateur d'un jour vient donc *après* ses messages dans le tableau, ce
 * qui le place au-dessus d'eux à l'écran.
 */
export function construireLignes<M extends MessageDuFil>(
  fil: readonly M[],
  maintenant: Date = new Date(),
): LigneDuFil<M>[] {
  const lignes: LigneDuFil<M>[] = [];
  const jours = fil.map((m) => cleDuJour(m.envoyeLe));
  const separateursPoses = new Set<string>();

  /** Deux voisins forment un même bloc : auteur, jour et nature identiques. */
  const seSuivent = (i: number, j: number): boolean => {
    const a = fil[i];
    const b = fil[j];
    return (
      !!a &&
      !!b &&
      a.auteurId === b.auteurId &&
      a.type === b.type &&
      jours[i] === jours[j]
    );
  };

  // Un envoi resté en souffrance se tient au bas du fil : il prend le jour de
  // ce qui le précède, sans quoi « Hier » reviendrait sous « Aujourd'hui ».
  fil.forEach((message, i) => {
    const precedent = fil[i - 1];
    if (precedent && estProvisoire(message.id)) {
      if (Date.parse(message.envoyeLe) < Date.parse(precedent.envoyeLe)) {
        jours[i] = jours[i - 1]!;
      }
    }
  });

  fil.forEach((message, i) => {
    const jour = jours[i]!;
    if (jour !== jours[i - 1]) {
      // L'horloge du téléphone peut placer un envoi un autre jour que ses
      // voisins : le même jour reviendrait deux fois, avec la même clé.
      const cle = separateursPoses.has(jour)
        ? `jour-${jour}-${cleDeLigne(message.id)}`
        : `jour-${jour}`;
      separateursPoses.add(jour);
      lignes.push({
        sorte: 'jour',
        cle,
        libelle: jourLisible(message.envoyeLe, maintenant),
      });
    }

    lignes.push({
      sorte: 'message',
      cle: cleDeLigne(message.id),
      message,
      suiteDuPrecedent: seSuivent(i - 1, i),
      dernierDuGroupe: !seSuivent(i, i + 1),
    });
  });

  return lignes.reverse();
}

export interface Citation {
  /** Message cité, pour pouvoir y retourner. */
  messageId: string;
  auteurEstMoi: boolean;
  texte: string;
}

/** Ce qu'affiche chaque bulle qui répond à une autre, par identifiant. */
export function construireCitations<
  M extends { id: string; auteurId: string; repondA?: string; illisible: boolean },
>(
  fil: readonly M[],
  moiId: string | undefined,
  apercu: (message: M) => string,
  /** Messages cités dont la page n'est pas chargée. */
  annexes: ReadonlyMap<string, M> = new Map(),
): Map<string, Citation> {
  const parId = new Map([...annexes, ...fil.map((m) => [m.id, m] as const)]);
  const table = new Map<string, Citation>();

  for (const message of fil) {
    const source = message.repondA ? parId.get(message.repondA) : undefined;
    // Le message cité peut dater d'avant une réinstallation et rester
    // illisible : on n'affiche pas un rappel vide.
    if (!source || source.illisible) continue;
    table.set(message.id, {
      messageId: source.id,
      auteurEstMoi: source.auteurId === moiId,
      texte: apercu(source),
    });
  }
  return table;
}

// ── Cache des enveloppes ───────────────────────────────────────────────

interface Scelle {
  id: string;
  enveloppe: string;
  luLe?: string;
  retireLe?: string;
  reactions?: readonly {
    partenaireId: string;
    emojiScelle: string;
    majLe: string;
  }[];
  vocal?: { dureeS: number };
  /** Message pas encore confirmé par le serveur. */
  envoi?: { etat: string };
}

/** Rien de visible n'a changé entre ces deux versions d'un message. */
export function memeMessage(a: Scelle, b: Scelle): boolean {
  if (a === b) return true;
  const ra = a.reactions ?? [];
  const rb = b.reactions ?? [];
  return (
    a.id === b.id &&
    (a.luLe ?? '') === (b.luLe ?? '') &&
    (a.retireLe ?? '') === (b.retireLe ?? '') &&
    a.vocal?.dureeS === b.vocal?.dureeS &&
    a.envoi?.etat === b.envoi?.etat &&
    ra.length === rb.length &&
    ra.every(
      (r, i) =>
        r.partenaireId === rb[i]!.partenaireId &&
        r.majLe === rb[i]!.majLe &&
        r.emojiScelle === rb[i]!.emojiScelle,
    ) &&
    a.enveloppe === b.enveloppe
  );
}

export interface PageRecue<M> {
  /** Les plus récents, du plus ancien au plus récent. */
  messages: readonly M[];
  /** Curseur vers les plus anciens. Absent : cette page est tout le fil. */
  suite?: string;
  /** Messages plus anciens qui ont changé depuis la dernière lecture. */
  modifies?: readonly M[];
  modifiesTronques?: boolean;
}

export interface FilEnCache<M> {
  messages: M[];
  /** Curseur vers ce qui n'est pas chargé. Absent : tout l'est. */
  curseur?: string | undefined;
}

/**
 * Range la dernière page du serveur dans le cache.
 *
 * - Ce qui est plus ancien que la page reste, **si** le serveur a dit ce qui y
 *   avait changé et si la page le rejoint. Sinon il manquerait des messages au
 *   milieu, ou un texte retiré resterait lisible : on oublie, et la suite se
 *   rechargera en remontant.
 * - Un message inchangé garde son objet, et une lecture sans nouveauté rend
 *   **le même tableau** : ni rendu, ni réécriture du stockage.
 * - Un envoi en vol ou en échec survit, sauf si le serveur le connaît déjà :
 *   son enveloppe, tirée au hasard, le désigne sans ambiguïté.
 * - Un message poussé pendant la lecture survit aussi : la réponse, partie
 *   avant lui, l'aurait effacé jusqu'à la relecture suivante.
 */
export function fusionnerPage<M extends Scelle & { envoyeLe: string }>(
  page: PageRecue<M>,
  cache: FilEnCache<M>,
  options: { connusAvant: ReadonlySet<string>; changementsDemandes: boolean },
): FilEnCache<M> {
  const actuels = cache.messages;
  const recus = actuels.filter((m) => !estProvisoire(m.id));
  const idsPage = new Set(page.messages.map((m) => m.id));
  const premierCommun = recus.findIndex((m) => idsPage.has(m.id));

  // La page doit **commencer** par un message connu. En partager un plus récent
  // ne suffit pas : poussé juste avant la lecture, il cacherait le trou.
  const garderLesAnciens =
    premierCommun > 0 &&
    recus[premierCommun]!.id === page.messages[0]!.id &&
    page.suite !== undefined &&
    options.changementsDemandes &&
    !page.modifiesTronques;

  const parId = new Map(recus.map((m) => [m.id, m]));
  const reprendre = (m: M): M => {
    const connu = parId.get(m.id);
    return connu && memeMessage(connu, m) ? connu : m;
  };

  const modifies = new Map((page.modifies ?? []).map((m) => [m.id, m]));
  const anciens = garderLesAnciens
    ? recus.slice(0, premierCommun).map((m) => reprendre(modifies.get(m.id) ?? m))
    : [];

  const finDePage = page.messages.at(-1)?.envoyeLe ?? '';
  const pousses = recus
    .slice(Math.max(premierCommun, 0))
    .filter(
      (m) =>
        !idsPage.has(m.id) &&
        !options.connusAvant.has(m.id) &&
        m.envoyeLe >= finDePage,
    );

  const messages = [...anciens, ...page.messages.map(reprendre), ...pousses];
  const parEnveloppe = new Map(messages.map((m) => [m.enveloppe, m.id]));
  for (const m of actuels) {
    if (!estProvisoire(m.id)) continue;
    const idReel = parEnveloppe.get(m.enveloppe);
    if (idReel) clesDAffichage.set(idReel, m.id);
    else messages.push(m);
  }

  const identique =
    messages.length === actuels.length &&
    messages.every((m, i) => m === actuels[i]);
  return {
    messages: identique ? actuels : messages,
    curseur: garderLesAnciens ? cache.curseur : page.suite,
  };
}

/** Place une page plus ancienne au-dessus de ce qu'on a. */
export function ajouterAnciens<M extends { id: string }>(
  messages: M[],
  anciens: readonly M[],
): M[] {
  const connus = new Set(messages.map((m) => m.id));
  const nouveaux = anciens.filter((m) => !connus.has(m.id));
  return nouveaux.length > 0 ? [...nouveaux, ...messages] : messages;
}

/** Ajoute un message reçu, au-dessus des envois encore en souffrance. */
export function ajouterRecu<M extends { id: string }>(messages: M[], recu: M): M[] {
  const envois = messages.filter((m) => estProvisoire(m.id));
  if (envois.length === 0) return [...messages, recu];
  return [...messages.filter((m) => !estProvisoire(m.id)), recu, ...envois];
}

/**
 * Remplace l'envoi provisoire par le message confirmé, sans doublon.
 *
 * Si l'envoi n'est plus là et que le vrai non plus, c'est que le fil a été vidé
 * entre-temps — déconnexion, séparation : la réponse tardive n'y remet rien.
 */
export function confirmerEnvoi<M extends Scelle>(
  messages: M[],
  idProvisoire: string,
  confirme: M,
): M[] {
  if (!messages.some((m) => m.id === idProvisoire)) return messages;
  const reste = messages.filter((m) => m.id !== idProvisoire);
  if (reste.some((m) => m.id === confirme.id)) return reste;
  clesDAffichage.set(confirme.id, idProvisoire);
  return ajouterRecu(reste, confirme);
}

// ── Ouverture progressive ──────────────────────────────────────────────

interface Ouvert<S, L> {
  source: S;
  lisible: L;
}

export interface Lecture<L> {
  /** Du plus ancien au plus récent, sans trou jusqu'au dernier message. */
  fil: L[];
  /** Faux tant que des messages plus anciens restent à ouvrir. */
  complet: boolean;
}

/**
 * Ouvre les messages **en partant du plus récent**, et retient ce qui l'est.
 *
 * Tout déchiffrer avant d'afficher figeait l'écran le temps de parcourir
 * l'historique, alors qu'on n'en regarde que la fin. On rend donc tout de
 * suite les derniers, et le reste s'ajoute au-dessus, hors de la vue.
 *
 * Le clair ne vit qu'ici, en mémoire ; `vider` l'efface.
 */
export function creerOuvreur<S extends Scelle, L, C>(
  ouvrir: (source: S, cle: C, precedent?: Ouvert<S, L>) => L,
) {
  const ouverts = new Map<string, Ouvert<S, L>>();
  let cleDuCache: C | undefined;
  let dernier: L[] = [];
  /** Plus ancien message rendu : le fil ne raccourcit jamais sous les yeux. */
  let plusAncien: string | undefined;

  const vider = () => {
    ouverts.clear();
    dernier = [];
    plusAncien = undefined;
    cleDuCache = undefined;
  };

  const accorder = (cle: C) => {
    // Ce qui était ouvert avec une autre clé ne vaut plus.
    if (cle === cleDuCache) return;
    vider();
    cleDuCache = cle;
  };

  const ouvrirUn = (source: S, cle: C): L => {
    const connu = ouverts.get(source.id);
    if (connu && memeMessage(connu.source, source)) return connu.lisible;
    const lisible = ouvrir(source, cle, connu);
    ouverts.set(source.id, { source, lisible });
    return lisible;
  };

  /** Rend le fil, en n'ouvrant pas plus de `budget` messages inconnus. */
  const lire = (messages: readonly S[], cle: C, budget: number): Lecture<L> => {
    accorder(cle);
    const envers: L[] = [];
    let reste = budget;
    const plancher = messages.findIndex((m) => m.id === plusAncien);

    for (let i = messages.length - 1; i >= 0; i--) {
      const source = messages[i]!;
      const horsBudget = !ouverts.has(source.id) && reste-- <= 0;
      if (horsBudget && (plancher < 0 || i < plancher)) break;
      envers.push(ouvrirUn(source, cle));
    }

    const complet = envers.length === messages.length;
    plusAncien = messages[messages.length - envers.length]?.id;
    // Les envois provisoires et les messages d'un autre fil ne s'accumulent pas.
    if (complet && ouverts.size > messages.length + 100) {
      const presents = new Set(messages.map((m) => m.id));
      for (const id of ouverts.keys()) if (!presents.has(id)) ouverts.delete(id);
    }

    const fil = envers.reverse();
    const inchange =
      fil.length === dernier.length && fil.every((l, i) => l === dernier[i]);
    if (!inchange) dernier = fil;
    return { fil: dernier, complet };
  };

  /**
   * Ouvre la suite pendant `dureeMs` au plus, puis rend la main.
   * Vrai quand il ne reste rien.
   */
  const avancer = (messages: readonly S[], cle: C, dureeMs: number): boolean => {
    accorder(cle);
    const fin = Date.now() + dureeMs;
    for (let i = messages.length - 1; i >= 0; i--) {
      const source = messages[i]!;
      if (ouverts.has(source.id)) continue;
      ouvrirUn(source, cle);
      if (Date.now() >= fin) return false;
    }
    return true;
  };

  return { lire, avancer, vider };
}
