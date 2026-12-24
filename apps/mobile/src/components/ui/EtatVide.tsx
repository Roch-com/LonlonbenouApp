import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { espacements } from '@/design/theme';
import { Carte } from './Carte';
import { Jeton } from './Jeton';
import { Texte } from './Texte';

interface Props {
  icone: NonNullable<ComponentProps<typeof Jeton>['icone']>;
  ton?: ComponentProps<typeof Jeton>['ton'];
  children: ReactNode;
}

/**
 * Une rubrique où il n'y a encore rien.
 *
 * C'est la première chose que voit un couple qui commence : elle dit ce qui
 * viendra là, sans jamais présenter le vide comme un manque.
 */
export function EtatVide({ icone, ton, children }: Props) {
  return (
    <Carte discrete style={styles.cadre}>
      <Jeton icone={icone} taille={56} {...(ton ? { ton } : {})} />
      <Texte variante="corpsDoux" style={styles.texte}>
        {children}
      </Texte>
    </Carte>
  );
}

const styles = StyleSheet.create({
  cadre: {
    alignItems: 'center',
    gap: espacements.md,
    paddingVertical: espacements.xl,
  },
  texte: { textAlign: 'center' },
});
