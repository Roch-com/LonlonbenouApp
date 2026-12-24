import { useEffect } from 'react';
import { Linking, View } from 'react-native';
import { Bouton, Carte, ChampDate, EnTete, Puce, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';
import { FrequencesNotifications } from '../components/FrequencesNotifications';
import { LigneInterrupteur } from '../components/LigneInterrupteur';
import {
  estEnPause,
  useNotifications,
  usePreferencesDe,
} from '../stores/notificationsStore';
import { usePush } from '../stores/pushStore';
import { useSessionServeur } from '../stores/sessionServeurStore';
import { useMoi } from '../stores/sessionStore';

const PAUSES = [
  { libelle: '1 heure', minutes: 60 },
  { libelle: '4 heures', minutes: 240 },
  { libelle: 'Jusqu’à demain', minutes: 12 * 60 },
] as const;

/**
 * Pôle ⑥ — les notifications, au même endroit : l'autorisation de ce téléphone
 * puis ce qu'on veut recevoir.
 *
 * L'écran dit ce qui arrivera **avant** d'ouvrir la boîte de dialogue système.
 * Une permission demandée sans contexte se refuse par réflexe, et sur iOS elle
 * ne se redemande plus jamais.
 *
 * Le refus est une réponse valable, pas un problème à réparer. Ces préférences
 * sont personnelles : l'autre n'en est pas informé.
 */
export function NotificationsEcran() {
  const moi = useMoi();
  const preferences = usePreferencesDe(moi.id);
  const { silence } = preferences;
  const definirSilence = useNotifications((e) => e.definirSilence);
  const pauser = useNotifications((e) => e.pauser);
  const reprendre = useNotifications((e) => e.reprendre);

  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Notifications" />

      <CeTelephone />

      <Carte>
        <LigneInterrupteur
          libelle="Silence nocturne"
          detail="Tout vous est remis au réveil, sauf un SOS."
          actif={silence.actif}
          onChanger={(actif) => definirSilence(moi.id, { ...silence, actif })}
        />
        {silence.actif ? (
          <View style={styles.heures}>
            <ChampDate
              etiquette="Début"
              valeur={silence.debut}
              onChanger={(debut) => definirSilence(moi.id, { ...silence, debut })}
              mode="heure"
            />
            <ChampDate
              etiquette="Fin"
              valeur={silence.fin}
              onChanger={(fin) => definirSilence(moi.id, { ...silence, fin })}
              mode="heure"
            />
          </View>
        ) : null}
      </Carte>

      <Carte>
        <Texte variante="surtitre">Pause</Texte>
        {estEnPause(preferences) ? (
          <>
            <Texte variante="corps" style={styles.mention}>
              En pause. Tout vous sera remis à la reprise.
            </Texte>
            <View style={styles.actions}>
              <Bouton
                libelle="Reprendre les notifications"
                onPress={() => reprendre(moi.id)}
              />
            </View>
          </>
        ) : (
          <View style={styles.puces}>
            {PAUSES.map((choix) => (
              <Puce
                key={choix.libelle}
                libelle={choix.libelle}
                onPress={() => pauser(moi.id, choix.minutes)}
              />
            ))}
          </View>
        )}
      </Carte>

      <FrequencesNotifications />
    </EcranModale>
  );
}

/** L'autorisation du système, et ce que le serveur sait de cet appareil. */
function CeTelephone() {
  const permission = usePush((e) => e.permission);
  const inscritLe = usePush((e) => e.inscritLe);
  const factice = usePush((e) => e.factice);
  const erreur = usePush((e) => e.erreur);
  const enCours = usePush((e) => e.enCours);
  const demander = usePush((e) => e.demander);
  const relire = usePush((e) => e.relire);
  const connecte = useSessionServeur((e) => e.etat === 'connecte');

  // L'autorisation a pu changer dans les réglages du téléphone entre-temps.
  useEffect(() => {
    void relire();
  }, [relire]);

  const etat = {
    accordee: inscritLe
      ? 'Activées, même l’app fermée.'
      : connecte
        ? 'Autorisées. L’activation reprendra à la prochaine ouverture.'
        : 'Autorisées. Connectez-vous pour les activer.',
    refusee: 'Non autorisées. Vous retrouverez tout dans l’app, à son ouverture.',
    indisponible: 'Ce téléphone ne les gère pas. Vous retrouverez tout dans l’app.',
    jamais_demandee: 'Pas encore autorisées.',
  }[permission];

  return (
    <Carte>
      <Texte variante="surtitre">Sur ce téléphone</Texte>
      <Texte variante="corps" style={styles.mention}>
        {etat}
      </Texte>
      {permission === 'accordee' || permission === 'jamais_demandee' ? (
        <Texte variante="meta" style={styles.mention}>
          Vous verrez « Un message vous attend », et rien de plus : ni le texte, ni
          un prénom.
        </Texte>
      ) : null}
      {permission === 'accordee' && factice ? (
        <Texte variante="meta" style={styles.mention}>
          Version de test : les notifications n’arrivent pas encore ici. Votre
          téléphone n’est pas en cause.
        </Texte>
      ) : null}
      {permission === 'accordee' && erreur ? (
        <Texte variante="meta" style={styles.mention}>
          Dernière tentative : {erreur}
        </Texte>
      ) : null}

      {permission === 'jamais_demandee' ? (
        <View style={styles.actions}>
          <Bouton
            libelle="Autoriser les notifications"
            enCours={enCours}
            onPress={() => void demander()}
          />
        </View>
      ) : permission === 'refusee' ? (
        <View style={styles.actions}>
          <Bouton
            libelle="Ouvrir les réglages du téléphone"
            ton="secondaire"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      ) : null}
    </Carte>
  );
}

const styles = stylesDynamiques(() => ({
  mention: { marginTop: espacements.sm },
  actions: { marginTop: espacements.md, gap: espacements.sm },
  heures: { flexDirection: 'row', gap: espacements.md, marginTop: espacements.md },
  puces: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacements.xs,
    marginTop: espacements.sm,
  },
}));
