import { useState } from 'react';
import { View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { controlerNomEspace, propositionsNomEspace } from '@lonlonbenu/shared';
import { Bouton, Carte, Champ, Ecran, EnTete, Puce, Texte } from '@/components/ui';
import { espacements, rayons } from '@/design/theme';
import { Marque } from '@/components/chrome/Marque';
import { useTheme } from '@/design/ThemeProvider';
import { usePortrait } from '@/lib/portraits';
import { ChoixPortrait } from '../components/ChoixPortrait';
import { EtapeAppairage } from '../components/EtapeAppairage';
import { EtapePartagesInitiaux } from '../components/EtapePartagesInitiaux';
import { useMoi, useSession } from '../stores/sessionStore';
import { useSessionServeur } from '../stores/sessionServeurStore';

type Etape = 'prenoms' | 'photo' | 'invitation' | 'espace' | 'partages' | 'fin';

const ORDRE: Etape[] = [
  'prenoms',
  'photo',
  'invitation',
  'espace',
  'partages',
  'fin',
];

/**
 * Pôle ⑥ — Onboarding conjoint.
 *
 * L'ordre n'est pas arbitraire : on se nomme, on se relie, on nomme l'espace,
 * **puis** on règle les partages. Demander les partages avant que le couple
 * existe reviendrait à faire consentir dans le vide.
 */
export function OnboardingEcran() {
  const sombre = useTheme().mode === 'sombre';
  const couple = useSession((e) => e.couple);
  const maPhoto = usePortrait(useMoi().id);
  const definirPrenoms = useSession((e) => e.definirPrenoms);
  const definirNomEspace = useSession((e) => e.definirNomEspace);
  const renommerLEspace = useSessionServeur((e) => e.renommerLEspace);
  const terminerOnboarding = useSession((e) => e.terminerOnboarding);

  const [etape, setEtape] = useState<Etape>('prenoms');
  const [prenomA, setPrenomA] = useState(couple.partenaires[0].prenom);
  const [prenomB, setPrenomB] = useState(couple.partenaires[1].prenom);
  const [nom, setNom] = useState('');
  const [messageNom, setMessageNom] = useState<string>();

  const avancer = () => {
    const suivante = ORDRE[ORDRE.indexOf(etape) + 1];
    if (suivante) setEtape(suivante);
  };

  const validerPrenoms = () => {
    definirPrenoms(prenomA, prenomB);
    avancer();
  };

  const validerNom = () => {
    const controle = controlerNomEspace(nom);
    if (!controle.valide) {
      setMessageNom(controle.message);
      return;
    }
    definirNomEspace(nom);
    // Et au serveur : sans cela le nom restait sur ce téléphone, et l'autre
    // voyait « Notre espace » sans jamais savoir pourquoi.
    void renommerLEspace(nom);
    avancer();
  };

  return (
    <Ecran>
      <Progression etape={etape} />

      {etape === 'prenoms' ? (
        <>
          {/* La toute première chose que voit quelqu'un qui ouvre l'app. Le
              nom seul ne lui dit rien : la marque empilée le présente — le
              sceau, le nom, puis la devise qui traduit LONLONBENU. Elle
              remplace l'en-tête au lieu de s'ajouter à lui, qui répéterait le
              nom deux fois de suite. */}
          <View style={styles.accueil}>
            <Marque
              taille={84}
              disposition="empilee"
              avecDevise
              surFondSombre={sombre}
            />
            <Texte variante="corpsDoux" style={styles.accueilTexte}>
              Commençons par vos deux prénoms.
            </Texte>
          </View>
          <Carte>
            <View style={styles.champs}>
              <Champ etiquette="Vous" value={prenomA} onChangeText={setPrenomA} />
              <Champ
                etiquette="Votre partenaire"
                value={prenomB}
                onChangeText={setPrenomB}
              />
            </View>
          </Carte>
          <Bouton
            libelle="Continuer"
            onPress={validerPrenoms}
            disabled={!prenomA.trim() || !prenomB.trim()}
          />
        </>
      ) : null}

      {etape === 'photo' ? (
        <>
          <EnTete surtitre="Étape 2" titre="Votre photo" />
          <ChoixPortrait taille={144} />
          <Bouton
            libelle={maPhoto ? 'Continuer' : 'Plus tard'}
            ton={maPhoto ? 'principal' : 'secondaire'}
            onPress={avancer}
          />
          <Bouton
            libelle="Retour"
            ton="discret"
            onPress={() => setEtape('prenoms')}
          />
        </>
      ) : null}

      {etape === 'invitation' ? (
        <>
          <EnTete surtitre="Étape 3" titre="Vous relier" />
          <EtapeAppairage onAppaire={avancer} />
          <Bouton
            libelle="Retour"
            ton="discret"
            onPress={() => setEtape('photo')}
          />
        </>
      ) : null}

      {etape === 'espace' ? (
        <>
          <EnTete
            surtitre="Étape 4"
            titre="Nommer votre espace"
            sousTitre="Modifiable à tout moment."
          />
          <Carte>
            <Texte variante="surtitre">Quelques idées</Texte>
            <View style={styles.puces}>
              {propositionsNomEspace(prenomA, prenomB).map((proposition) => (
                <Puce
                  key={proposition}
                  libelle={proposition}
                  active={nom === proposition}
                  onPress={() => {
                    setMessageNom(undefined);
                    setNom(proposition);
                  }}
                />
              ))}
            </View>
            <View style={styles.champs}>
              <Champ
                etiquette="Ou le vôtre"
                value={nom}
                onChangeText={(v) => {
                  setMessageNom(undefined);
                  setNom(v);
                }}
              />
              {messageNom ? <Texte variante="petit">{messageNom}</Texte> : null}
            </View>
          </Carte>
          <Bouton libelle="Continuer" onPress={validerNom} disabled={!nom.trim()} />
        </>
      ) : null}

      {etape === 'partages' ? (
        <>
          <EnTete
            surtitre="Étape 5"
            titre="Ce que vous partagez"
            sousTitre="Rien n’est activé par défaut. Tout est réversible."
          />
          <EtapePartagesInitiaux />
          <Bouton libelle="Continuer" onPress={avancer} />
        </>
      ) : null}

      {etape === 'fin' ? (
        <>
          <EnTete surtitre="C’est prêt" titre="Bonne route à vous deux" />
          <Carte>
            <Texte variante="corps">
              Tout se modifie à tout moment dans « Notre espace ».
            </Texte>
            <Texte variante="corpsDoux" style={styles.mention}>
              Quand un partage change, vous êtes prévenus tous les deux.
            </Texte>
          </Carte>
          <Bouton libelle="Entrer" onPress={terminerOnboarding} />
        </>
      ) : null}
    </Ecran>
  );
}

function Progression({ etape }: { etape: Etape }) {
  const index = ORDRE.indexOf(etape);
  return (
    <View
      style={styles.progression}
      accessibilityLabel={`Étape ${index + 1} sur ${ORDRE.length}`}
    >
      {ORDRE.map((e, i) => (
        <View key={e} style={[styles.jalon, i <= index && styles.jalonFait]} />
      ))}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  accueil: { alignItems: 'center', gap: espacements.lg, paddingVertical: espacements.md },
  accueilTexte: { textAlign: 'center' },
  progression: {
    flexDirection: 'row',
    gap: espacements.xs,
    marginBottom: espacements.md,
  },
  jalon: {
    flex: 1,
    height: 3,
    borderRadius: rayons.rond,
    backgroundColor: colors.fondNuance,
  },
  jalonFait: { backgroundColor: colors.accent },
  champs: { gap: espacements.md, marginTop: espacements.md },
  puces: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacements.xs,
    marginTop: espacements.sm,
  },
  mention: { marginTop: espacements.md },
}));
