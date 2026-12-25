import { describe, expect, it } from 'vitest';
import { LONGUEUR_NONCE } from '../privacy/coffre';
import { ouvrirLesClesRendues, scellerLesClesRendues } from './clesRendues';

const cle = (n: number) => new Uint8Array(32).fill(n);
const NONCE = new Uint8Array(LONGUEUR_NONCE).fill(6);

describe('les clés rendues', () => {
  const enveloppe = scellerLesClesRendues(cle(1), NONCE, [cle(2), cle(3)]);

  it('s’ouvrent chez l’autre, même s’il a changé de clé depuis', () => {
    expect(ouvrirLesClesRendues([cle(1)], enveloppe)).toEqual([cle(2), cle(3)]);
    expect(ouvrirLesClesRendues([cle(9), cle(1)], enveloppe)).toHaveLength(2);
  });

  it('ne livrent rien à une autre clé, ni si le contenu est faux', () => {
    expect(ouvrirLesClesRendues([cle(9)], enveloppe)).toEqual([]);
    expect(ouvrirLesClesRendues([cle(1)], 'm1.abime')).toEqual([]);
    const courte = scellerLesClesRendues(cle(1), NONCE, [new Uint8Array(5)]);
    expect(ouvrirLesClesRendues([cle(1)], courte)).toEqual([]);
  });
});
