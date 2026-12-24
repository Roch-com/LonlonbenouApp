import { ScrollView, StyleSheet } from 'react-native';
import { NOTES_SUGGEREES } from '@lonlonbenu/shared';
import { Carte, EnTete, Puce, Texte } from '@/components/ui';
import { EcranOnglet } from '@/components/chrome/EcranOnglet';
import { espacements } from '@/design/theme';
import { useMoi } from '@/features/reglages/stores/sessionStore';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { CarteCycle } from '@/features/intimite/components/CarteCycle';
import { InvitationNotifications } from '@/features/reglages/components/InvitationNotifications';
import { useRelectureAccueil } from '../hooks/useRelectureAccueil';
import { BandeauSos } from '../components/BandeauSos';
import { CarteDuPartenaire } from '../components/CarteDuPartenaire';
import { AccesRapides } from '../components/AccesRapides';
import { CompteurCarte } from '../components/CompteurCarte';
import { BandeauAccueil } from '../components/BandeauAccueil';
import { SelecteurStatut } from '../components/SelecteurStatut';
import { useChat } from '../stores/chatStore';

/** Pôle ① — Tableau de bord / Accueil (P0). */
export function AccueilEcran() {
  const moi = useMoi();
  const envoyer = useChat((e) => e.envoyer);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  useRelectureAccueil();

  return (
    <EcranOnglet section="Accueil" heros={<CompteurCarte enTete />}>
      <EnTete surtitre={salutation()} titre={moi.prenom} />

      <BandeauSos />

      <AccesRapides />

      <BandeauAccueil />

      <InvitationNotifications />

      <CarteDuPartenaire />

      <SelecteurStatut />

      <CarteCycle />

      <Carte compacte>
        <Texte variante="surtitre">Une note douce</Texte>
        <Texte variante="petit" style={styles.intro}>
          Un mot en un geste, sans ouvrir la conversation.
        </Texte>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.puces}
        >
          {NOTES_SUGGEREES.map((note) => (
            <Puce
              key={note}
              libelle={note}
              onPress={() =>
                coupleId && partenaireId
                  ? void envoyer(coupleId, partenaireId, note, 'note_douce')
                  : undefined
              }
            />
          ))}
        </ScrollView>
      </Carte>
    </EcranOnglet>
  );
}

function salutation(maintenant: Date = new Date()): string {
  const h = maintenant.getHours();
  if (h < 6) return 'Bonne nuit';
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bel après-midi';
  return 'Bonsoir';
}

const styles = StyleSheet.create({
  intro: { marginBottom: espacements.sm },
  puces: { gap: espacements.xs, paddingRight: espacements.md },
});
