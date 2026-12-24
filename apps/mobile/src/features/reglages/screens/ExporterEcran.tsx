import { useState } from 'react';
import { Bouton, Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { useChat } from '@/features/presence/stores/chatStore';
import { messageLisible } from '@/lib/api/erreurs';
import { exporterMesDonnees } from '../services/exporter';

/** Pôle ⑥ — portabilité (§8.18 du cahier). */
export function ExporterEcran() {
  const clePubliqueAutre = useChat((e) => e.cles?.autre);
  const [enCours, setEnCours] = useState(false);
  const [retour, setRetour] = useState<string>();

  const exporter = async () => {
    setEnCours(true);
    setRetour(undefined);
    try {
      const chemin = await exporterMesDonnees(clePubliqueAutre);
      if (chemin) setRetour(`Fichier écrit dans ${chemin}`);
    } catch (cause) {
      setRetour(messageLisible(cause));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Exporter mes données" />
      <Carte>
        <Texte variante="corps">
          Tout ce que vous pouvez lire, conversation comprise. Le cycle n’y figure
          que pour la personne qui le suit.
        </Texte>
      </Carte>
      <Bouton
        libelle="Exporter"
        icone="download"
        enCours={enCours}
        onPress={() => void exporter()}
      />
      <Texte variante="meta">
        Le fichier n’est pas chiffré. Choisissez bien où vous le gardez.
      </Texte>
      {retour ? (
        <Texte variante="petit" accessibilityLiveRegion="polite">
          {retour}
        </Texte>
      ) : null}
    </EcranModale>
  );
}
