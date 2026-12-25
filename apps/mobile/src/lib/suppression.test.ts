import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  abandonnerLesSuppressions,
  annulerLaSuppression,
  conclure,
  DELAI_ANNULATION_MS,
  detacher,
  ENCORE_LA,
  masquesSous,
  sansMasques,
  supprimerAvecRetour,
  useSuppression,
} from './suppression';

type Ligne = { id: string };
const serveur = (operation = vi.fn(async (): Promise<unknown> => undefined)) => {
  const ecran = { liste: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] as Ligne[] };
  const supprimer = (id: string) =>
    supprimerAvecRetour({
      id,
      libelle: `${id} supprimé`,
      masquer: () => {
        const { reste, remettre } = detacher(ecran.liste, id);
        ecran.liste = reste;
        return () => {
          ecran.liste = remettre(ecran.liste);
        };
      },
      operation,
    });
  const ids = () => ecran.liste.map((l) => l.id).join('');
  return { ids, supprimer, operation };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  abandonnerLesSuppressions();
  vi.useRealTimers();
});

describe('supprimer avec retour', () => {
  it('disparaît tout de suite, et ne part au serveur qu’après le délai', async () => {
    const s = serveur();
    s.supprimer('b');
    expect(s.ids()).toBe('ac');
    await vi.advanceTimersByTimeAsync(DELAI_ANNULATION_MS - 1);
    expect(s.operation).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(s.operation).toHaveBeenCalledTimes(1);
    expect(useSuppression.getState().proposee).toBeUndefined();
  });

  it('annuler remet l’élément à sa place, et rien ne part', async () => {
    const s = serveur();
    s.supprimer('b');
    annulerLaSuppression();
    expect(s.ids()).toBe('abc');
    await vi.advanceTimersByTimeAsync(DELAI_ANNULATION_MS * 2);
    expect(s.operation).not.toHaveBeenCalled();
    expect(sansMasques([{ id: 'b' }])).toHaveLength(1);
  });

  it('une relecture ne le ramène pas, ni pendant le délai ni après', async () => {
    const s = serveur();
    s.supprimer('b');
    expect(sansMasques([{ id: 'a' }, { id: 'b' }])).toEqual([{ id: 'a' }]);
    await conclure();
    expect(sansMasques([{ id: 'b' }])).toEqual([]);
  });

  it('la suivante conclut la précédente ; annuler ne vaut que pour la dernière', async () => {
    const s = serveur();
    s.supprimer('a');
    s.supprimer('b');
    annulerLaSuppression();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.operation).toHaveBeenCalledTimes(1);
    expect(s.ids()).toBe('bc');
  });

  it('deux touchers sur le même élément n’en font qu’un', async () => {
    const s = serveur();
    s.supprimer('a');
    s.supprimer('a');
    await conclure();
    expect(s.operation).toHaveBeenCalledTimes(1);
  });

  it('un échec rend l’élément et le dit', async () => {
    const panne = Object.assign(new Error(), { genre: 'hors_ligne' });
    const s = serveur(vi.fn().mockRejectedValue(panne));
    s.supprimer('b');
    await conclure();
    expect(s.ids()).toBe('abc');
    expect(useSuppression.getState().echec).toBe(panne);
  });

  it('déjà supprimé par l’autre : rien à signaler', async () => {
    const s = serveur(vi.fn().mockRejectedValue({ genre: 'introuvable' }));
    s.supprimer('b');
    await conclure();
    expect(s.ids()).toBe('ac');
    expect(useSuppression.getState().echec).toBeUndefined();
  });

  it('ce que le serveur a gardé peut se réafficher', async () => {
    const s = serveur(vi.fn().mockResolvedValue(ENCORE_LA));
    s.supprimer('b');
    await conclure();
    expect(sansMasques([{ id: 'b' }])).toHaveLength(1);
  });

  it('un téléphone vidé n’envoie plus rien et ne rétablit rien', async () => {
    const s = serveur();
    s.supprimer('b');
    abandonnerLesSuppressions();
    await vi.advanceTimersByTimeAsync(DELAI_ANNULATION_MS);
    expect(s.operation).not.toHaveBeenCalled();
    expect(s.ids()).toBe('ac');
  });
});

describe('une partie d’un élément', () => {
  it('se masque sous son élément, et revient si on se ravise', () => {
    const { supprimer } = serveur();
    supprimer('e1@2027-01-15');
    expect(masquesSous('e1@')).toEqual(['2027-01-15']);
    expect(masquesSous('e2@')).toEqual([]);
    expect(sansMasques([{ id: 'e1' }])).toEqual([{ id: 'e1' }]);
    annulerLaSuppression();
    expect(masquesSous('e1@')).toEqual([]);
  });
});
