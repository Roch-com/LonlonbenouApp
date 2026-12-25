import type { CategorieNotification } from './preferences';

/**
 * Ce qui peut sonner. Un appel n'est pas une catégorie réglable : « groupé » ou
 * « une fois par jour » n'aurait aucun sens pour lui. Il suit donc le réglage
 * des messages, et ne laisse rien en file s'il ne peut pas sonner.
 *
 * Une connexion depuis un téléphone inconnu ne se règle pas non plus : la faire
 * taire servirait surtout à celui qui vient d'entrer.
 */
export type RubriquePush = CategorieNotification | 'appel' | 'connexion';

/**
 * Ce qui s'affiche sur l'écran verrouillé.
 *
 * Ces phrases transitent par Apple et Google et se lisent sans déverrouiller
 * le téléphone : elles disent où regarder, jamais ce qui a été écrit. Un
 * rappel reste volontairement muet sur son sujet — il peut concerner le cycle,
 * qui n'appartient qu'à la personne concernée.
 */
const PHRASES: Record<RubriquePush, string> = {
  appel: 'Votre partenaire vous appelle.',
  connexion: 'Nouvelle connexion à votre compte.',
  sos: 'Votre partenaire a besoin d’aide.',
  message: 'Un message vous attend.',
  presence: 'Des nouvelles de votre partenaire.',
  confidence: 'Du nouveau dans vos confidences.',
  croissance: 'Du nouveau dans vos axes.',
  partage: 'Un partage a changé entre vous.',
  rappel: 'Quelque chose vous attend.',
};

export function phrasePoussee(categorie: RubriquePush, nombre: number): string {
  if (categorie === 'sos' || categorie === 'appel' || categorie === 'connexion') {
    return PHRASES[categorie];
  }
  return nombre > 1 ? `${nombre} choses vous attendent.` : PHRASES[categorie];
}

/**
 * Canaux Android. Le serveur les nomme, l'application les crée : partagés ici
 * pour que les deux ne puissent pas diverger — un canal inconnu du téléphone
 * retombe sur le canal par défaut, sans son ni bandeau.
 */
export type CanalPush = 'sos' | 'appels' | 'messages' | 'douces';

export function canalPour(categorie: RubriquePush): CanalPush {
  if (categorie === 'sos') return 'sos';
  if (categorie === 'appel') return 'appels';
  // Le canal des messages, pour son bandeau : un nouveau canal n'existerait pas
  // sur les téléphones qui n'ont pas encore la mise à jour.
  if (
    categorie === 'message' ||
    categorie === 'confidence' ||
    categorie === 'connexion'
  ) {
    return 'messages';
  }
  return 'douces';
}

const CHEMINS: Record<RubriquePush, string> = {
  sos: '/',
  // L'écran d'appel se pose de lui-même s'il sonne encore ; sinon, c'est dans
  // la conversation que l'appel manqué a laissé sa trace.
  appel: '/chat',
  connexion: '/appareils',
  message: '/chat',
  presence: '/presence',
  confidence: '/croissance?section=confidences',
  croissance: '/croissance?section=axes',
  partage: '/nous',
  rappel: '/',
};

/** Écran à ouvrir quand on touche la notification. L'accueil à défaut. */
export function cheminPour(categorie: unknown): string {
  return typeof categorie === 'string' && Object.hasOwn(CHEMINS, categorie)
    ? CHEMINS[categorie as RubriquePush]
    : '/';
}
