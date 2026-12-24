import { useEffect } from 'react';

/**
 * L'erreur d'avant ne concerne pas la feuille qu'on ouvre, et la sienne
 * n'a plus de sens une fois refermée.
 */
export function useErreurDeFeuille(oublier: () => void): void {
  useEffect(() => {
    oublier();
    return oublier;
  }, [oublier]);
}
