/**
 * Les portraits ouverts, prêts à afficher. Mémoire seulement.
 *
 * `Avatar` est une brique d'interface : il ne connaît ni le profil, ni les
 * clés, ni le serveur. Il regarde ici s'il y a une image pour cette personne,
 * et c'est `profilStore` qui l'y dépose.
 */
import { create } from 'zustand';

interface Portraits {
  /** Image prête pour `<Image>`, par identifiant de partenaire. */
  images: Readonly<Record<string, string>>;
  /** La photo du couple, en couverture de l'accueil. */
  couverture?: string;
}

export const usePortraits = create<Portraits>()(() => ({ images: {} }));

export const usePhotoDuCouple = (): string | undefined =>
  usePortraits((e) => e.couverture);

export const usePortrait = (partenaireId: string): string | undefined =>
  usePortraits((e) => e.images[partenaireId]);
