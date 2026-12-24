import { useUpdates } from 'expo-updates';
import { misesAJourActives } from '../services/miseAJour';
import { decisionActuelle, useMisesAJour } from '../stores/miseAJourStore';

/** L'état des mises à jour, tel que les écrans le montrent. */
export function useMiseAJour() {
  // `useUpdates` voit aussi ce qu'expo-updates télécharge seul au démarrage.
  const { isUpdatePending, isDownloading, downloadedUpdate } = useUpdates();
  const annonce = useMisesAJour((e) => e.annonce);
  const reporteeLe = useMisesAJour((e) => e.reporteeLe);

  const decision = decisionActuelle({
    ...(annonce ? { annonce } : {}),
    ...(reporteeLe ? { reporteeLe } : {}),
  });
  const prete = misesAJourActives && isUpdatePending;

  return {
    decision,
    /** Une mise à jour mineure est téléchargée, il ne manque que le redémarrage. */
    prete,
    // Un retour au paquet d'origine n'a pas d'identifiant.
    idPrete: downloadedUpdate?.updateId ?? 'retour',
    telechargement: misesAJourActives && isDownloading,
    enAttente: prete || decision.sorte !== 'rien',
  };
}
