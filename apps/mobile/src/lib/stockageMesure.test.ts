import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ecrireCeQuiAttend, stockageMesure } from './stockageMesure';

interface Etat {
  messages: string[];
}

function monter() {
  const base = {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
    removeItem: vi.fn(async () => undefined),
  };
  return { base, stockage: stockageMesure<Etat>(base, 1000) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('stockageMesure', () => {
  it('groupe les écritures et garde la dernière', async () => {
    const { base, stockage } = monter();
    void stockage.setItem('n', { state: { messages: ['a'] } });
    void stockage.setItem('n', { state: { messages: ['b'] } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(base.setItem).toHaveBeenCalledTimes(1);
    expect(base.setItem).toHaveBeenCalledWith('n', { state: { messages: ['b'] } });
  });

  it('ignore un état dont rien de persisté n’a bougé', async () => {
    const { base, stockage } = monter();
    const messages = ['a'];
    void stockage.setItem('n', { state: { messages } });
    await vi.advanceTimersByTimeAsync(1000);
    void stockage.setItem('n', { state: { messages } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(base.setItem).toHaveBeenCalledTimes(1);
  });

  it('n’écrit plus rien après un effacement', async () => {
    const { base, stockage } = monter();
    void stockage.setItem('n', { state: { messages: ['a'] } });
    void stockage.removeItem('n');
    await vi.advanceTimersByTimeAsync(5000);
    expect(base.setItem).not.toHaveBeenCalled();
    expect(base.removeItem).toHaveBeenCalledTimes(1);
  });

  it('écrit sans attendre le délai quand on le demande', async () => {
    const { base, stockage } = monter();
    void stockage.setItem('n', { state: { messages: ['a'] } });
    await ecrireCeQuiAttend();
    expect(base.setItem).toHaveBeenCalledTimes(1);
    // Et pas une seconde fois à l'échéance.
    await vi.advanceTimersByTimeAsync(5000);
    expect(base.setItem).toHaveBeenCalledTimes(1);
  });

  it('efface après une écriture déjà partie, jamais avant', async () => {
    const ordre: string[] = [];
    const base = {
      getItem: async () => null,
      setItem: () =>
        new Promise<void>((finir) =>
          setTimeout(() => {
            ordre.push('ecrit');
            finir();
          }, 500),
        ),
      removeItem: async () => void ordre.push('efface'),
    };
    const stockage = stockageMesure<Etat>(base, 1000);
    void stockage.setItem('n', { state: { messages: ['a'] } });
    await vi.advanceTimersByTimeAsync(1100);
    void stockage.removeItem('n');
    await vi.advanceTimersByTimeAsync(1000);
    expect(ordre).toEqual(['ecrit', 'efface']);
  });
});
