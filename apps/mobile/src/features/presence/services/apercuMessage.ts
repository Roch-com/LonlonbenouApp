import { dureeLisible } from '@lonlonbenu/shared';
import type { MessageLisible } from '../hooks/useLecturesDechiffrees';

/**
 * Ce qu'on montre d'un message qu'on cite, épingle ou auquel on répond.
 *
 * Une note vocale n'a pas de texte : sans ce détour, l'aperçu serait vide et
 * ressemblerait à un défaut d'affichage.
 */
export function apercuDuMessage(message: MessageLisible): string {
  if (message.retire) return 'Ce message a été retiré';
  if (message.vocal) return `Note vocale · ${dureeLisible(message.vocal.dureeS)}`;
  if (message.illisible) return 'Message d’avant vos clés actuelles';
  return message.texte;
}
