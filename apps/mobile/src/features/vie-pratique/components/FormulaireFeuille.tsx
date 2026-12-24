import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Bouton, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';

interface Props {
  children: ReactNode;
  libelle: string;
  complet: boolean;
  /** Vrai si c'est enregistré. Sinon rien ne se ferme et la saisie reste. */
  onValider: () => Promise<boolean>;
  onFini: () => void;
  onAnnuler: () => void;
  erreur?: string | undefined;
}

/**
 * Le pied commun des formulaires en feuille : l'envoi, son attente, son échec.
 *
 * Le formulaire ne se ferme qu'une fois l'envoi réussi. Il se vidait avant même
 * que la requête ne parte, et un réseau absent emportait ce qu'on avait écrit.
 */
export function FormulaireFeuille({
  children,
  libelle,
  complet,
  onValider,
  onFini,
  onAnnuler,
  erreur,
}: Props) {
  const [enCours, setEnCours] = useState(false);
  const occupe = useRef(false);
  const clavier = useHauteurClavier();

  const valider = async () => {
    if (occupe.current || !complet) return;
    occupe.current = true;
    setEnCours(true);
    try {
      if (await onValider()) onFini();
    } finally {
      occupe.current = false;
      setEnCours(false);
    }
  };

  return (
    <View style={fixes.champs}>
      {children}
      {erreur ? (
        <Texte
          variante="petit"
          style={styles.erreur}
          accessibilityLiveRegion="polite"
        >
          {erreur}
        </Texte>
      ) : null}
      <Bouton
        libelle={libelle}
        enCours={enCours}
        disabled={!complet}
        onPress={() => void valider()}
      />
      <Bouton
        libelle="Annuler"
        ton="discret"
        disabled={enCours}
        onPress={onAnnuler}
      />
      <View style={{ height: clavier }} />
    </View>
  );
}

/**
 * La feuille est posée en bas : le clavier la recouvre, et Android ne
 * redimensionne plus la fenêtre depuis le bord-à-bord. On réserve sa hauteur.
 */
function useHauteurClavier(): number {
  const [hauteur, setHauteur] = useState(0);
  useEffect(() => {
    const montre = Keyboard.addListener('keyboardDidShow', (e) =>
      setHauteur(e.endCoordinates.height),
    );
    const cache = Keyboard.addListener('keyboardDidHide', () => setHauteur(0));
    return () => {
      montre.remove();
      cache.remove();
    };
  }, []);
  return hauteur;
}

const fixes = StyleSheet.create({ champs: { gap: espacements.sm } });
const styles = stylesDynamiques(({ colors }: Theme) => ({
  erreur: { color: colors.tendresse },
}));
