import { describe, expect, it, vi } from 'vitest';
import { couperSurLeServeur } from './coupure';

type Appeler = Parameters<typeof couperSurLeServeur>[0];

const serveur = (coupleId: string | undefined, refus?: Error) => {
  const appels: string[] = [];
  const appeler = vi.fn(async (chemin: string) => {
    appels.push(chemin);
    if (chemin === '/moi') return { coupleId };
    if (refus) throw refus;
    return {};
  });
  return { appels, appeler: appeler as unknown as Appeler };
};

describe('séparer les comptes', () => {
  it('demande la coupure au serveur', async () => {
    const { appels, appeler } = serveur('c1');
    await couperSurLeServeur(appeler);
    expect(appels).toEqual(['/moi', '/couples/c1/dissociation']);
  });

  it('échoue si le serveur ne confirme pas : le téléphone ne doit rien effacer', async () => {
    const coupure = new Error('hors ligne');
    await expect(couperSurLeServeur(serveur('c1', coupure).appeler)).rejects.toBe(
      coupure,
    );
    const muet = (async () => {
      throw coupure;
    }) as unknown as Appeler;
    await expect(couperSurLeServeur(muet)).rejects.toBe(coupure);
  });

  it('accepte une séparation déjà faite', async () => {
    const deja = Object.assign(new Error('x'), { motif: 'deja_dissocie' });
    await expect(
      couperSurLeServeur(serveur('c1', deja).appeler),
    ).resolves.toBeUndefined();
    const { appels, appeler } = serveur(undefined);
    await couperSurLeServeur(appeler);
    expect(appels).toEqual(['/moi']);
  });
});
