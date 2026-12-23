import type { CategorieNotification } from './preferences';

/**
 * Ce qui s'affiche sur l'écran verrouillé.
 *
 * Ces phrases transitent par Apple et Google et se lisent sans déverrouiller
 * le téléphone : elles disent où regarder, jamais ce qui a été écrit. Un
 * rappel reste volontairement muet sur son sujet — il peut concerner le cycle,
 * qui n'appartient qu'à la personne concernée.
 */
const PHRASES: Record<CategorieNotification, string> = {
  sos: 'Votre partenaire a besoin d’aide.',
  message: 'Un message vous attend.',
  presence: 'Des nouvelles de votre partenaire.',
  confidence: 'Du nouveau dans vos confidences.',
  croissance: 'Du nouveau dans vos axes.',
  partage: 'Un partage a changé entre vous.',
  rappel: 'Quelque chose vous attend.',
};

export function phrasePoussee(
  categorie: CategorieNotification,
  nombre: number,
): string {
  if (categorie === 'sos') return PHRASES.sos;
  return nombre > 1 ? `${nombre} choses vous attendent.` : PHRASES[categorie];
}

/**
 * Canaux Android. Le serveur les nomme, l'application les crée : partagés ici
 * pour que les deux ne puissent pas diverger — un canal inconnu du téléphone
 * retombe sur le canal par défaut, sans son ni bandeau.
 */
export type CanalPush = 'sos' | 'messages' | 'douces';

export function canalPour(categorie: CategorieNotification): CanalPush {
  if (categorie === 'sos') return 'sos';
  if (categorie === 'message' || categorie === 'confidence') return 'messages';
  return 'douces';
}

const CHEMINS: Record<CategorieNotification, string> = {
  sos: '/',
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
    ? CHEMINS[categorie as CategorieNotification]
    : '/';
}
