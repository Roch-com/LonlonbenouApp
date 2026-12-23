import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FeuilleModale, LigneMenu, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import type { Attente } from '@/features/reglages/hooks/useAttentes';

interface Props {
  visible: boolean;
  onFermer: () => void;
  attentes: Attente[];
}

/** Ce qu'ouvre la cloche : chaque ligne mène à ce qu'elle annonce. */
export function FeuilleAttentes({ visible, onFermer, attentes }: Props) {
  const router = useRouter();

  /** Fermer d'abord : sinon la feuille se referme par-dessus l'écran ouvert. */
  const aller = (ouvrir: () => void) => {
    onFermer();
    setTimeout(ouvrir, 60);
  };

  return (
    <FeuilleModale visible={visible} onFermer={onFermer} titre="Ce qui vous attend">
      <View style={styles.liste}>
        {attentes.length === 0 ? (
          <Texte variante="corpsDoux" style={styles.vide}>
            Vous êtes à jour. Rien ne vous attend.
          </Texte>
        ) : (
          attentes.map((a) => (
            <LigneMenu
              key={a.cle}
              icone={a.icone}
              libelle={a.titre}
              detail={a.detail}
              onPress={() => aller(a.ouvrir)}
            />
          ))
        )}
        <LigneMenu
          icone="sliders"
          libelle="Régler mes notifications"
          onPress={() => aller(() => router.push('/notifications'))}
        />
      </View>
    </FeuilleModale>
  );
}

const styles = StyleSheet.create({
  liste: { gap: espacements.xxs },
  vide: { paddingVertical: espacements.md },
});
