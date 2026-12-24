import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Bouton, ChampDate } from '@/components/ui';
import { espacements } from '@/design/theme';

/**
 * Une date qu'on peut aussi retirer. Le sélecteur du système ne sait que
 * choisir : sans ce bouton, une échéance posée l'était pour toujours.
 */
export function DateFacultative(props: ComponentProps<typeof ChampDate>) {
  return (
    <View style={styles.bloc}>
      <ChampDate {...props} />
      {props.valeur ? (
        <View style={styles.retirer}>
          <Bouton
            libelle={props.mode === 'heure' ? 'Retirer l’heure' : 'Retirer la date'}
            ton="discret"
            pleineLargeur={false}
            onPress={() => props.onChanger('')}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: espacements.xxs },
  retirer: { alignSelf: 'flex-end' },
});
