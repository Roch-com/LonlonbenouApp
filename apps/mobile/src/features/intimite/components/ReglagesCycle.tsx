import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  DUREE_CYCLE_MAX,
  DUREE_CYCLE_MIN,
  definitionNiveauCycle,
  niveauxDisponibles,
  OUVERTURES_CYCLE,
  ouverturesPossibles,
  type Theme,
} from '@lonlonbenu/shared';
import { Bouton, Carte, FeuilleModale, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, rayons } from '@/design/theme';
import { useCycle } from '../stores/cycleStore';
import type { VuePorteuse } from '../api/cycle.api';

interface Props {
  coupleId: string;
  moiId: string;
  vue: VuePorteuse;
  lectureSeule?: boolean;
}

/** Tout ce que la personne concernée décide : partage, durée, modes, arrêt. */
export function ReglagesCycle({ coupleId, moiId, vue, lectureSeule }: Props) {
  const colors = useCouleurs();
  const definirNiveau = useCycle((e) => e.definirNiveau);
  const definirOuverture = useCycle((e) => e.definirOuverture);
  const definirDuree = useCycle((e) => e.definirDuree);
  const definirDesirEnfant = useCycle((e) => e.definirDesirEnfant);
  const definirRappels = useCycle((e) => e.definirRappels);
  const arreter = useCycle((e) => e.arreter);

  const [confirmation, setConfirmation] = useState(false);
  const [duree, setDuree] = useState(
    vue.dureeDeclaree ?? vue.etat?.estimations.dureeCycle ?? 28,
  );

  return (
    <>
      <Carte>
        <Texte variante="surtitre">Ce que voit mon partenaire</Texte>
        <Texte variante="petit" style={styles.mention}>
          Vous seule en décidez. En changer n’envoie aucune notification.
        </Texte>
        <View accessibilityRole="radiogroup" style={styles.niveaux}>
          {niveauxDisponibles().map((niveau) => {
            const actif = vue.niveau === niveau.code;
            return (
              <Pressable
                key={niveau.code}
                accessibilityRole="radio"
                accessibilityState={{ checked: actif, disabled: !!lectureSeule }}
                disabled={actif || lectureSeule}
                onPress={() => void definirNiveau(coupleId, moiId, niveau.code)}
                style={({ pressed }) => [
                  styles.niveau,
                  actif && styles.niveauActif,
                  pressed && styles.presse,
                ]}
              >
                <Feather
                  name={actif ? 'check-circle' : 'circle'}
                  size={20}
                  color={actif ? colors.accent : colors.texteVoile}
                />
                <View style={styles.texte}>
                  <Texte variante="corps">{niveau.libelle}</Texte>
                  <Texte variante="petit">{niveau.ceQueLautreVoit}</Texte>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.separateur} />
        <Texte variante="surtitre">J’ouvre aussi</Texte>
        {ouverturesPossibles(vue.niveau) ? (
          <View style={styles.ouvertures}>
            {OUVERTURES_CYCLE.map(({ code, libelle, ceQueLautreVoit }) => (
              <Interrupteur
                key={code}
                titre={libelle}
                detail={ceQueLautreVoit}
                valeur={!!vue.ouvertures?.includes(code)}
                desactive={lectureSeule}
                onChanger={(actif) =>
                  void definirOuverture(coupleId, moiId, code, actif)
                }
              />
            ))}
          </View>
        ) : (
          <Texte variante="petit" style={styles.mention}>
            Dates, fertilité, symptômes, envies : possible à partir de «{' '}
            {definitionNiveauCycle('phases').libelle} ».
          </Texte>
        )}
      </Carte>

      <Carte>
        <Interrupteur
          titre="Désir d’enfant"
          detail="Affiche la fenêtre fertile et vos tests d’ovulation. Votre partenaire n’en est pas informé·e."
          valeur={!!vue.desirEnfant}
          desactive={lectureSeule}
          onChanger={(actif) => void definirDesirEnfant(coupleId, moiId, actif)}
        />
        <View style={styles.separateur} />
        <Interrupteur
          titre="Rappels privés"
          detail="Un mot discret, chez vous seule, qui ne nomme jamais le cycle."
          valeur={!!vue.rappels}
          desactive={lectureSeule}
          onChanger={(actif) => void definirRappels(coupleId, moiId, actif)}
        />
      </Carte>

      <Carte>
        <Texte variante="surtitre">La durée de mon cycle</Texte>
        <Texte variante="petit" style={styles.mention}>
          {vue.dureeDeclaree
            ? `Durée indiquée par vous : ${vue.dureeDeclaree} jours.`
            : 'Calculée sur vos cycles saisis.'}
        </Texte>
        <View style={styles.pas}>
          <Pas
            icone="minus"
            libelle="Un jour de moins"
            desactive={lectureSeule || duree <= DUREE_CYCLE_MIN}
            onPress={() => setDuree((d) => d - 1)}
          />
          <Texte variante="affiche" style={styles.valeur}>
            {duree} jours
          </Texte>
          <Pas
            icone="plus"
            libelle="Un jour de plus"
            desactive={lectureSeule || duree >= DUREE_CYCLE_MAX}
            onPress={() => setDuree((d) => d + 1)}
          />
        </View>
        <View style={styles.actions}>
          <Bouton
            libelle="Utiliser cette durée"
            ton="secondaire"
            disabled={lectureSeule || vue.dureeDeclaree === duree}
            onPress={() => void definirDuree(coupleId, moiId, duree)}
          />
          {vue.dureeDeclaree ? (
            <Bouton
              libelle="Revenir au calcul"
              ton="discret"
              disabled={lectureSeule}
              onPress={() => void definirDuree(coupleId, moiId, undefined)}
            />
          ) : null}
        </View>
      </Carte>

      <Bouton
        libelle="Arrêter le suivi"
        ton="discret"
        disabled={lectureSeule}
        onPress={() => setConfirmation(true)}
      />

      <FeuilleModale
        visible={confirmation}
        onFermer={() => setConfirmation(false)}
        titre="Arrêter le suivi ?"
        sousTitre="Tout votre carnet sera effacé définitivement. Votre partenaire n’en sera pas notifié·e."
      >
        <View style={styles.actions}>
          <Bouton
            libelle="Garder mon carnet"
            onPress={() => setConfirmation(false)}
          />
          <Bouton
            libelle="Tout effacer"
            ton="urgence"
            onPress={() => {
              setConfirmation(false);
              void arreter(coupleId, moiId);
            }}
          />
        </View>
      </FeuilleModale>
    </>
  );
}

function Interrupteur({
  titre,
  detail,
  valeur,
  desactive,
  onChanger,
}: {
  titre: string;
  detail: string;
  valeur: boolean;
  desactive?: boolean;
  onChanger: (actif: boolean) => void;
}) {
  const colors = useCouleurs();
  return (
    <View style={styles.interrupteur}>
      <View style={styles.texte}>
        <Texte variante="corps">{titre}</Texte>
        <Texte variante="petit">{detail}</Texte>
      </View>
      <Switch
        accessibilityLabel={titre}
        value={valeur}
        disabled={desactive}
        onValueChange={onChanger}
        trackColor={{ false: colors.bordureNette, true: colors.accent }}
        thumbColor={colors.fondEleve}
      />
    </View>
  );
}

function Pas({
  icone,
  libelle,
  desactive,
  onPress,
}: {
  icone: 'minus' | 'plus';
  libelle: string;
  desactive?: boolean;
  onPress: () => void;
}) {
  const colors = useCouleurs();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={libelle}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.boutonPas,
        desactive && styles.eteint,
        pressed && styles.presse,
      ]}
    >
      <Feather name={icone} size={20} color={colors.accent} />
    </Pressable>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  mention: { marginTop: espacements.xs },
  niveaux: { marginTop: espacements.md, gap: espacements.xs },
  niveau: {
    flexDirection: 'row',
    gap: espacements.sm,
    padding: espacements.sm,
    borderRadius: rayons.md,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  niveauActif: {
    borderColor: colors.accent,
    backgroundColor: colors.effleurement,
  },
  presse: { backgroundColor: colors.effleurement },
  texte: { flex: 1, minWidth: 0, gap: espacements.xxs },
  ouvertures: { gap: espacements.md, marginTop: espacements.sm },
  interrupteur: { flexDirection: 'row', alignItems: 'center', gap: espacements.md },
  separateur: {
    height: 1,
    backgroundColor: colors.bordure,
    marginVertical: espacements.md,
  },
  pas: { flexDirection: 'row', alignItems: 'center', marginTop: espacements.md },
  valeur: { flex: 1, textAlign: 'center' },
  boutonPas: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    borderRadius: rayons.rond,
    borderWidth: 1,
    borderColor: colors.bordureNette,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eteint: { opacity: 0.4 },
  actions: { gap: espacements.sm, marginTop: espacements.md },
}));
