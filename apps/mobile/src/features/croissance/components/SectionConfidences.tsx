import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useRouter } from 'expo-router';
import type { Confidence } from '@lonlonbenu/shared';
import { Bouton, Carte, EtatVide, Texte } from '@/components/ui';
import { QuestionDuJour } from './QuestionDuJour';
import { espacements } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import {
  useSessionServeur,
  useServeurFaitAutorite,
} from '@/features/reglages/stores/sessionServeurStore';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { AtelierLettre } from './AtelierLettre';
import { EcrireConfidence } from './EcrireConfidence';
import { CarteConfidence } from './CarteConfidence';
import { useConfidences } from '../stores/confidencesStore';

/**
 * Pôle ② — Espace de confidences, adossé au serveur.
 *
 * Pas d'interrupteur de consentement, à dessein : une confidence n'est pas une
 * observation. Rien ne se lit qui n'ait été donné.
 *
 * Les brouillons restent locaux et **continuent de fonctionner hors ligne** —
 * c'est le seul module où l'absence de réseau n'empêche pas d'écrire. Elle
 * empêche seulement d'envoyer, ce qui est autre chose.
 */
export function SectionConfidences() {
  const router = useRouter();
  const autre = useAutre();

  const etat = useSessionServeur((e) => e.etat);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const connecte = useServeurFaitAutorite();

  const confidences = useConfidences((e) => e.confidences);
  const brouillons = useConfidences((e) => e.brouillons);
  const horsLigne = useConfidences((e) => e.horsLigne);
  const erreur = useConfidences((e) => e.erreur);
  const synchroniseeLe = useConfidences((e) => e.synchroniseeLe);
  const charger = useConfidences((e) => e.charger);
  const offrirGratitude = useConfidences((e) => e.offrirGratitude);
  const commencerLettre = useConfidences((e) => e.commencerLettre);
  const modifierLettre = useConfidences((e) => e.modifierLettre);
  const envoyerLettre = useConfidences((e) => e.envoyerLettre);
  const supprimerBrouillon = useConfidences((e) => e.supprimerBrouillon);
  const differerLettre = useConfidences((e) => e.differerLettre);
  const marquerLue = useConfidences((e) => e.marquerLue);
  const reagir = useConfidences((e) => e.reagir);
  const masquer = useConfidences((e) => e.masquer);

  const [montrerMasquees, setMontrerMasquees] = useState(false);

  useEffect(() => {
    if (connecte && coupleId && partenaireId) {
      void charger(coupleId, partenaireId);
    }
  }, [connecte, coupleId, partenaireId, charger]);

  const visibles = confidences.filter((c) => !c.masquee);
  const masquees = confidences.filter((c) => c.masquee);
  const gratitudes = visibles.filter((c) => c.type === 'gratitude');
  const lettresEchangees = visibles.filter((c) => c.type === 'lettre');

  const carte = (c: Confidence) => (
    <CarteConfidence
      key={c.id}
      confidence={c}
      moiId={partenaireId!}
      prenomAutre={autre.prenom}
      erreur={erreur}
      onLue={() => void marquerLue(coupleId!, partenaireId!, c.id)}
      {...(horsLigne
        ? {}
        : {
            onReagir: (emoji?: string) =>
              reagir(coupleId!, partenaireId!, c.id, emoji),
            onMasquer: (masquee: boolean) =>
              masquer(coupleId!, partenaireId!, c.id, masquee),
          })}
    />
  );

  if (etat === 'anonyme') {
    return (
      <Carte>
        <Texte variante="titre">Vos confidences</Texte>
        <Texte variante="corpsDoux" style={styles.intro}>
          Connectez-vous pour envoyer un merci ou une lettre à {autre.prenom}.
        </Texte>
        <View style={styles.action}>
          <Bouton
            libelle="Se connecter"
            onPress={() => router.push('/connexion')}
          />
        </View>
      </Carte>
    );
  }

  if (etat === 'connecte' && !coupleId) {
    return (
      <Carte>
        <Texte variante="titre">Il manque {autre.prenom}</Texte>
        <Texte variante="corpsDoux" style={styles.intro}>
          Reliez vos comptes avec un code. Vos brouillons sont gardés.
        </Texte>
        <View style={styles.action}>
          <Bouton
            libelle="Relier nos comptes"
            onPress={() => router.push('/appairage')}
          />
        </View>
      </Carte>
    );
  }

  return (
    <View style={styles.section}>
      {/* La question du jour en tête : elle se répond en trente secondes,
          là où une lettre demande de s’asseoir. */}
      <QuestionDuJour />

      {horsLigne ? (
        <Carte discrete>
          <Texte variante="petit">
            Hors ligne{synchroniseeLe ? ` · à jour ${ilYA(synchroniseeLe)}` : ''}.
            Vos brouillons restent accessibles.
          </Texte>
        </Carte>
      ) : null}

      {erreur ? (
        <Carte discrete>
          <Texte variante="petit" style={styles.erreur}>
            {erreur}
          </Texte>
        </Carte>
      ) : null}

      <EcrireConfidence
        prenomAutre={autre.prenom}
        horsLigne={horsLigne}
        erreur={erreur}
        onRemercier={async (texte) =>
          !!coupleId &&
          !!partenaireId &&
          (await offrirGratitude(coupleId, partenaireId, texte))
        }
        onCommencerLettre={(titre, texte) => commencerLettre(titre, texte)}
      />

      {gratitudes.length > 0 ? (
        <View style={styles.liste}>{gratitudes.map(carte)}</View>
      ) : null}

      <Texte variante="surtitre" style={styles.sousTitre}>
        Lettres
      </Texte>

      <AtelierLettre
        brouillons={brouillons}
        prenomAutre={autre.prenom}
        envoiPossible={!horsLigne}
        onModifier={modifierLettre}
        onEnvoyer={(id) => void envoyerLettre(coupleId!, partenaireId!, id)}
        onSupprimer={supprimerBrouillon}
        onDifferer={differerLettre}
      />

      {lettresEchangees.length === 0 ? (
        <EtatVide icone="feather">Aucune lettre échangée pour l’instant.</EtatVide>
      ) : (
        <View style={styles.liste}>{lettresEchangees.map(carte)}</View>
      )}

      {masquees.length > 0 ? (
        <Bouton
          libelle={
            montrerMasquees
              ? 'Refermer les masquées'
              : `Masquées chez moi (${masquees.length})`
          }
          ton="discret"
          onPress={() => setMontrerMasquees((m) => !m)}
        />
      ) : null}
      {masquees.length > 0 && montrerMasquees ? (
        <View style={styles.liste}>{masquees.map(carte)}</View>
      ) : null}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  section: { gap: espacements.md },
  intro: { marginTop: espacements.xs, marginBottom: espacements.md },
  action: { marginTop: espacements.lg },
  liste: { gap: espacements.md },
  sousTitre: { marginTop: espacements.lg },
  erreur: { color: colors.tendresse },
}));
