import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';

/**
 * Ouvre la section demandée par l'adresse : `/pratique?section=projets`.
 *
 * Un onglet reste monté une fois visité : lire le paramètre à la création de
 * l'état n'aurait d'effet qu'à la première visite. Il est effacé sitôt suivi,
 * sinon le même lien, touché une seconde fois, ne changerait plus rien.
 */
export function useSectionDemandee<T extends string>(
  sections: readonly { cle: T }[],
  ouvrir: (cle: T) => void,
): void {
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string }>();

  useEffect(() => {
    if (!section) return;
    const connue = sections.find((s) => s.cle === section);
    if (connue) ouvrir(connue.cle);
    router.setParams({ section: undefined });
  }, [section, sections, ouvrir, router]);
}
