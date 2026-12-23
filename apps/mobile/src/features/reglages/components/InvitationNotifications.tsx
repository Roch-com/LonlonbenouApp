import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { CarteLien, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { usePush } from '../stores/pushStore';
import { useServeurFaitAutorite } from '../stores/sessionServeurStore';

/**
 * Signale que les notifications n'ont jamais été autorisées ici.
 *
 * La demande vivait au fond des réglages : la plupart des téléphones ne
 * l'avaient jamais vue, et ne recevaient donc rien. Un refus est une réponse :
 * la carte disparaît alors, et ne revient pas.
 */
export function InvitationNotifications() {
  const router = useRouter();
  const connecte = useServeurFaitAutorite();
  const permission = usePush((e) => e.permission);
  const relue = usePush((e) => e.relue);
  const relire = usePush((e) => e.relire);

  useEffect(() => {
    void relire();
  }, [relire]);

  if (!connecte || !relue || permission !== 'jamais_demandee') return null;

  return (
    <CarteLien
      surtitre="Notifications"
      etiquette="Autoriser les notifications"
      onPress={() => router.push('/notifications')}
    >
      <Texte variante="corps" style={styles.texte}>
        Elles ne sont pas encore autorisées sur ce téléphone : app fermée, rien ne
        vous parvient.
      </Texte>
    </CarteLien>
  );
}

const styles = StyleSheet.create({ texte: { marginTop: espacements.xs } });
