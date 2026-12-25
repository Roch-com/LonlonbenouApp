import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { stockage } from '@/lib/stockage';

/** « Plus tard » est une réponse : l'accueil n'en reparle plus. */
export const useInvitationSauvegarde = create<{ plusTard: boolean }>()(
  persist((): { plusTard: boolean } => ({ plusTard: false }), {
    name: 'lonlonbenu.sauvegarde',
    storage: stockage,
  }),
);
