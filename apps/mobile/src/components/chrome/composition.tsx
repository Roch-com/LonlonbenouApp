import {
  Children,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react';
import { EnTete, Texte } from '@/components/ui';
import { Apparition } from './Apparition';

type PropsEnTete = ComponentProps<typeof EnTete>;

/**
 * Sépare le titre d'un écran de son contenu.
 *
 * Chaque écran déclare son `EnTete` en premier, là où on le lit dans le code.
 * Le cadre le remonte sur la couverture ; seul le sous-titre reste dans le
 * défilement, pour que la barre fixe ne mange pas un petit écran.
 */
export function separerEnTete(children: ReactNode): {
  enTete?: PropsEnTete;
  contenu: ReactNode[];
} {
  const enfants = Children.toArray(children);
  const premier = enfants[0];
  if (isValidElement(premier) && premier.type === EnTete) {
    return {
      enTete: (premier as ReactElement<PropsEnTete>).props,
      contenu: enfants.slice(1),
    };
  }
  return { contenu: enfants };
}

/**
 * Chaque bloc de premier niveau entre à son tour. La cascade se lit comme un
 * écran qui se compose, là où un affichage simultané donne l'impression d'un
 * saut.
 */
export function enCascade(enfants: ReactNode[], sousTitre?: string): ReactNode {
  const blocs = enfants.map((enfant, rang) =>
    isValidElement(enfant) ? (
      <Apparition key={enfant.key ?? rang} rang={rang}>
        {enfant}
      </Apparition>
    ) : (
      enfant
    ),
  );
  return sousTitre
    ? [
        <Texte key="sous-titre" variante="corpsDoux">
          {sousTitre}
        </Texte>,
        ...blocs,
      ]
    : blocs;
}
