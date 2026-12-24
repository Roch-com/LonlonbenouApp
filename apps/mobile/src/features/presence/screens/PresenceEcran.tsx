import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useRouter } from 'expo-router';
import { Bouton, EnTete, Texte } from '@/components/ui';
import { EcranOnglet } from '@/components/chrome/EcranOnglet';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { GardeModuleSensible } from '@/features/reglages/components/GardeModuleSensible';
import { CarteProximite } from '../components/CarteProximite';
import { LigneLieuxEtSuivi } from '../components/LigneLieuxEtSuivi';
import { BandeauSos } from '../components/BandeauSos';
import { CarteDuPartenaire } from '../components/CarteDuPartenaire';
import { CheckIn } from '../components/CheckIn';
import { JournalPresences } from '../components/JournalPresences';

/**
 * Pôle ① — Carte & Présence, périmètre P0.
 * Statuts manuels, check-in, SOS. Pas de carte temps réel, pas d'ETA,
 * pas de geofencing : ces briques sont P1 et supposent le partage réciproque
 * de position activé des deux côtés.
 */
export function PresenceEcran() {
  const router = useRouter();
  const autre = useAutre();

  return (
    <EcranOnglet section="Présence">
      <EnTete titre="Où en êtes-vous" />

      {/* Le SOS reste hors du verrou : une urgence ne doit pas attendre la
          saisie d'un code. C'est la même exception que côté serveur, où une
          alerte passe quel que soit l'état du partage. */}
      <BandeauSos />

      <GardeModuleSensible module="presence">
        <CarteProximite />
        <CarteDuPartenaire />
        <CheckIn />
      </GardeModuleSensible>

      {/* Hors du verrou : un suivi en cours se voit toujours. */}
      <LigneLieuxEtSuivi />

      <JournalPresences />

      <Bouton
        libelle="Déclencher un SOS"
        ton="urgence"
        onPress={() => router.push('/sos')}
      />
      <Texte variante="petit" style={styles.mentionSos}>
        Prévient {autre.prenom} immédiatement, et personne d’autre.
      </Texte>
    </EcranOnglet>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  mentionSos: { textAlign: 'center' },
}));
