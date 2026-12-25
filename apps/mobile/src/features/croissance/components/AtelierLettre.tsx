import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { etatDiffere } from '@lonlonbenu/shared';
import type { Brouillon } from '../stores/confidencesStore';
import { Bouton, Carte, FeuilleActions, Texte } from '@/components/ui';
import { BoutonActions } from '@/components/ui/BoutonActions';
import { espacements } from '@/design/theme';
import { brouillonActuel, useBrouillons } from '@/lib/brouillons';
import { ilYA } from '@/lib/temps';
import { FormulaireLettre, type SaisieLettre } from './FormulaireLettre';

interface Props {
  brouillons: readonly Brouillon[];
  prenomAutre: string;
  /** Faux hors ligne : on peut ecrire, pas encore offrir. */
  envoiPossible: boolean;
  onModifier: (id: string, titre: string, texte: string) => void;
  onEnvoyer: (id: string) => void;
  onSupprimer: (id: string) => void;
  /** Met la lettre de côté pour 24 h, ou lève le délai. */
  onDifferer: (id: string, differer: boolean) => void;
}

/**
 * Les lettres en cours d'écriture. Un brouillon reste privé aussi longtemps qu'on veut :
 * rien ne part sans un geste explicite, et il n'y a aucun compte à rebours.
 */
export function AtelierLettre({
  brouillons,
  prenomAutre,
  envoiPossible,
  onModifier,
  onEnvoyer,
  onSupprimer,
  onDifferer,
}: Props) {
  const [aConfirmer, setAConfirmer] = useState<string | null>(null);

  // Le brouillon reste retenu pendant que la feuille se referme.
  const [choisi, setChoisi] = useState<Brouillon>();
  const [feuille, setFeuille] = useState(false);

  /** Présente : la feuille montre la lettre à reprendre, pas ses actions. */
  const [saisie, setSaisie] = useState<SaisieLettre>();

  const ouvrir = (brouillon: Brouillon, reprendre: boolean) => {
    setChoisi(brouillon);
    setSaisie(reprendre ? repriseDe(brouillon) : undefined);
    setFeuille(true);
  };

  const enregistrer = () => {
    if (choisi && saisie?.texte.trim()) {
      onModifier(choisi.id, saisie.titre, saisie.texte);
    }
    if (choisi) garderLaReprise(choisi.id);
  };

  const nom = (b: Brouillon) => b.titre ?? 'Lettre sans titre';

  return (
    <View style={styles.section}>
      {choisi ? (
        <FeuilleActions
          visible={feuille}
          onFermer={() => {
            // Fermée d'un geste, la feuille garde ce qui a été écrit.
            enregistrer();
            setFeuille(false);
          }}
          titre={nom(choisi)}
          actions={[
            {
              libelle: 'Modifier',
              icone: 'edit-2',
              onPress: () => {
                setSaisie(repriseDe(choisi));
                return false;
              },
            },
            choisi.differeDepuis
              ? {
                  libelle: 'Finalement, la libérer',
                  icone: 'unlock',
                  onPress: () => onDifferer(choisi.id, false),
                }
              : {
                  libelle: 'La garder jusqu’à demain',
                  icone: 'clock',
                  onPress: () => onDifferer(choisi.id, true),
                },
            {
              libelle: 'Supprimer',
              icone: 'trash-2',
              grave: true,
              annulable: true,
              onPress: () => {
                garderLaReprise(choisi.id);
                onSupprimer(choisi.id);
              },
            },
          ]}
          titreFormulaire="Reprendre la lettre"
          formulaire={
            saisie ? (
              <FormulaireLettre
                saisie={saisie}
                onChanger={(suite) => {
                  setSaisie(suite);
                  garderLaReprise(choisi.id, suite);
                }}
                onEnregistrer={enregistrer}
                onFini={() => setFeuille(false)}
                onAnnuler={() => {
                  garderLaReprise(choisi.id);
                  setFeuille(false);
                }}
              />
            ) : undefined
          }
        />
      ) : null}

      {brouillons.map((brouillon) => (
        <Carte key={brouillon.id} discrete>
          <View style={styles.entete}>
            <Texte variante="surtitre" style={styles.mention}>
              Brouillon · pour vous seulement
            </Texte>
            <BoutonActions
              de={nom(brouillon)}
              onPress={() => ouvrir(brouillon, false)}
            />
          </View>
          {brouillon.titre ? (
            <Texte variante="sousTitre" style={styles.titreBrouillon}>
              {brouillon.titre}
            </Texte>
          ) : null}
          <Texte variante="corpsDoux" numberOfLines={3}>
            {brouillon.texte}
          </Texte>
          <Texte variante="meta" style={styles.pied}>
            Commencé {ilYA(brouillon.creeLe)}
          </Texte>

          {/* Le délai de réflexion (§8.6). Ce qui s'écrit à chaud se relit
              rarement pareil le lendemain — l'attente est la fonctionnalité,
              pas une friction. */}
          <Texte variante="meta" style={styles.pied}>
            {etatDiffere(brouillon.differeDepuis).lecture}
          </Texte>

          {aConfirmer === brouillon.id ? (
            <View style={styles.actions}>
              <Texte variante="corps">
                Envoyer cette lettre à {prenomAutre} ? Elle ne pourra plus être
                reprise.
              </Texte>
              <Bouton
                libelle="Oui, l’envoyer"
                onPress={() => {
                  onEnvoyer(brouillon.id);
                  setAConfirmer(null);
                }}
              />
              <Bouton
                libelle="Pas encore"
                ton="discret"
                onPress={() => setAConfirmer(null)}
              />
            </View>
          ) : (
            <View style={styles.actions}>
              <Bouton
                libelle="Reprendre"
                ton="secondaire"
                onPress={() => ouvrir(brouillon, true)}
              />
              <Bouton
                libelle={
                  !etatDiffere(brouillon.differeDepuis).pret
                    ? 'Mise de côté jusqu’à demain'
                    : envoiPossible
                      ? `Envoyer à ${prenomAutre}`
                      : 'Envoi impossible hors ligne'
                }
                onPress={() => setAConfirmer(brouillon.id)}
                disabled={
                  !envoiPossible || !etatDiffere(brouillon.differeDepuis).pret
                }
              />
            </View>
          )}
        </Carte>
      ))}
    </View>
  );
}

const contenuDe = (b: Brouillon): SaisieLettre => ({
  titre: b.titre ?? '',
  texte: b.texte,
});

/**
 * Ce qui se retape dans un brouillon, tant qu'il n'est pas enregistré : si
 * l'application se ferme, on le retrouve en reprenant la lettre.
 */
const cleDeReprise = (id: string) => `lettre.reprise:${id}`;

function garderLaReprise(id: string, saisie?: SaisieLettre): void {
  useBrouillons
    .getState()
    .ecrire(cleDeReprise(id), saisie ? JSON.stringify(saisie) : '');
}

function repriseDe(brouillon: Brouillon): SaisieLettre {
  const garde = brouillonActuel(cleDeReprise(brouillon.id));
  return garde ? (JSON.parse(garde) as SaisieLettre) : contenuDe(brouillon);
}

const styles = StyleSheet.create({
  section: { gap: espacements.md },
  entete: { flexDirection: 'row', alignItems: 'center', gap: espacements.sm },
  mention: { flex: 1, minWidth: 0 },
  titreBrouillon: { marginTop: espacements.xs },
  pied: { marginTop: espacements.xs },
  actions: { gap: espacements.xs, marginTop: espacements.md },
});
