import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Bouton, Carte, CarteLien, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useChat } from '@/features/presence/stores/chatStore';
import { useHydratation } from '@/lib/useHydratation';
import { useInvitationSauvegarde } from '../stores/invitationSauvegardeStore';
import { usePush } from '../stores/pushStore';
import { useServeurFaitAutorite } from '../stores/sessionServeurStore';

/** Les messages sont ailleurs, ou n'ont pas encore de sauvegarde. */
export function InvitationSauvegarde() {
  const router = useRouter();
  const connecte = useServeurFaitAutorite();
  const cles = useChat((e) => e.cles);
  const plusTard = useInvitationSauvegarde((e) => e.plusTard);
  const lu = useHydratation(useInvitationSauvegarde);
  const notifications = usePush((e) => e.permission);

  if (!connecte || !cles) return null;

  if (cles.ailleurs) {
    return (
      <CarteLien
        surtitre="Vos messages"
        etiquette="Retrouver vos messages sur ce téléphone"
        onPress={() => router.push('/sauvegarde')}
      >
        <Texte variante="corps" style={styles.texte}>
          Retrouvez-les sur ce téléphone.
        </Texte>
      </CarteLien>
    );
  }

  // Une invitation à la fois : les notifications passent d'abord.
  if (
    !lu ||
    plusTard ||
    cles.secoursLe ||
    !cles.echangePret ||
    notifications === 'jamais_demandee'
  ) {
    return null;
  }

  return (
    <Carte>
      <Texte variante="surtitre">Vos messages</Texte>
      <Texte variante="corps" style={styles.texte}>
        Gardez-les si vous changez de téléphone.
      </Texte>
      <View style={styles.actions}>
        <Bouton
          libelle="Créer mon code"
          onPress={() => router.push('/sauvegarde')}
        />
        <Bouton
          libelle="Plus tard"
          ton="discret"
          onPress={() => useInvitationSauvegarde.setState({ plusTard: true })}
        />
      </View>
    </Carte>
  );
}

const styles = StyleSheet.create({
  texte: { marginTop: espacements.xs },
  actions: { marginTop: espacements.md, gap: espacements.xs },
});
