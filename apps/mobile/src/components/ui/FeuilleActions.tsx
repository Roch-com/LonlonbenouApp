import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, polices, rayons } from '@/design/theme';
import { Bouton } from './Bouton';
import { FeuilleModale } from './FeuilleModale';
import { Texte } from './Texte';

export interface ActionFeuille {
  libelle: string;
  icone: keyof typeof Feather.glyphMap;
  /** Irréversible : une question est posée avant d'agir. */
  grave?: boolean;
  /** Suivie du bandeau « Annuler » : sans conséquence à dire, pas de question. */
  annulable?: boolean;
  /** La question. Par défaut : « Supprimer « titre » ? » avec le libellé. */
  question?: string;
  /** Une ligne sous la question, si la conséquence n'est pas évidente. */
  consequence?: string;
  /**
   * La feuille se ferme une fois l'action finie. Rendre `false` la garde
   * ouverte : l'envoi a échoué, ou l'action ouvre un formulaire sur place.
   */
  onPress: () => void | boolean | Promise<void | boolean>;
}

interface Props {
  visible: boolean;
  onFermer: () => void;
  /** Le nom de l'élément : c'est lui que la question de confirmation cite. */
  titre: string;
  sousTitre?: string;
  actions: readonly ActionFeuille[];
  /** Le détail de l'élément, au-dessus des actions. */
  children?: ReactNode;
  /**
   * Remplace détail et actions, dans la même feuille. Deux `Modal` qui
   * s'échangent laissent iOS avec un écran bloqué : on n'en ouvre qu'une.
   */
  formulaire?: ReactNode;
  titreFormulaire?: string;
  /** Affichée dans la feuille : derrière elle, personne ne la verrait. */
  erreur?: string | undefined;
}

/**
 * La fiche d'un élément : ce qu'il est, et ce qu'on peut en faire.
 *
 * Une action grave demande une seconde réponse, qui nomme l'élément, ou laisse
 * le temps d'annuler. Rien de ce que le couple a écrit ne disparaît sur un
 * effleurement.
 */
export function FeuilleActions({
  visible,
  onFermer,
  titre,
  sousTitre,
  actions,
  children,
  formulaire,
  titreFormulaire,
  erreur,
}: Props) {
  const colors = useCouleurs();
  const [aConfirmer, setAConfirmer] = useState<ActionFeuille>();
  const [enCours, setEnCours] = useState<string>();
  const occupe = useRef(false);

  // Une feuille rouverte ne doit pas reprendre sur la question de la fois
  // précédente, qui portait peut-être sur un autre élément.
  useEffect(() => {
    if (!visible) setAConfirmer(undefined);
  }, [visible, titre]);

  const executer = async (action: ActionFeuille) => {
    // La référence, pas l'état : deux touchers rapprochés passent avant le
    // prochain rendu, et une suppression partirait deux fois.
    if (occupe.current) return;
    occupe.current = true;
    setEnCours(action.libelle);
    try {
      if ((await action.onPress()) !== false) onFermer();
    } finally {
      occupe.current = false;
      setEnCours(undefined);
      setAConfirmer(undefined);
    }
  };

  const message = erreur ? (
    <Texte variante="petit" style={styles.erreur} accessibilityLiveRegion="polite">
      {erreur}
    </Texte>
  ) : null;

  if (formulaire) {
    return (
      <FeuilleModale
        visible={visible}
        onFermer={onFermer}
        titre={titreFormulaire ?? titre}
      >
        {formulaire}
      </FeuilleModale>
    );
  }

  if (aConfirmer) {
    return (
      <FeuilleModale
        visible={visible}
        onFermer={onFermer}
        titre={aConfirmer.question ?? `${aConfirmer.libelle} « ${titre} » ?`}
        {...(aConfirmer.consequence ? { sousTitre: aConfirmer.consequence } : {})}
      >
        <View style={styles.confirmation}>
          <Bouton
            libelle={aConfirmer.libelle}
            ton="urgence"
            enCours={!!enCours}
            onPress={() => void executer(aConfirmer)}
          />
          <Bouton
            libelle="Garder"
            ton="discret"
            disabled={!!enCours}
            onPress={() => setAConfirmer(undefined)}
          />
        </View>
      </FeuilleModale>
    );
  }

  return (
    <FeuilleModale
      visible={visible}
      onFermer={onFermer}
      titre={titre}
      {...(sousTitre ? { sousTitre } : {})}
    >
      {children ? <View style={styles.detail}>{children}</View> : null}
      {message}
      <View style={styles.actions}>
        {actions.map((action) => (
          <Pressable
            key={action.libelle}
            accessibilityRole="button"
            accessibilityLabel={action.libelle}
            accessibilityState={{
              disabled: !!enCours,
              busy: enCours === action.libelle,
            }}
            disabled={!!enCours}
            onPress={() =>
              demande(action) ? setAConfirmer(action) : void executer(action)
            }
            style={({ pressed }) => [
              styles.action,
              pressed && styles.pressee,
              !!enCours && styles.inactive,
            ]}
          >
            <Feather
              name={action.icone}
              size={20}
              color={action.grave ? colors.urgence : colors.accentFonce}
            />
            <Texte
              variante="corps"
              numberOfLines={2}
              style={[styles.libelle, action.grave && styles.grave]}
            >
              {action.libelle}
            </Texte>
          </Pressable>
        ))}
      </View>
    </FeuilleModale>
  );
}

const demande = (action: ActionFeuille): boolean =>
  !!action.grave && (!action.annulable || !!action.consequence);

const styles = stylesDynamiques(({ colors }: Theme) => ({
  detail: { gap: espacements.sm, marginBottom: espacements.md },
  actions: { gap: espacements.xxs },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.md,
    minHeight: Math.max(chrome.toucheMin, 48),
    paddingHorizontal: espacements.xs,
    borderRadius: rayons.md,
  },
  pressee: { backgroundColor: colors.effleurement },
  inactive: { opacity: 0.5 },
  libelle: { flex: 1, minWidth: 0, fontFamily: polices.corpsMoyen },
  grave: { color: colors.urgence },
  confirmation: { gap: espacements.xs },
  erreur: { color: colors.tendresse, marginBottom: espacements.sm },
}));
