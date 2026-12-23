import { describe, expect, it } from 'vitest';
import { encoderBase64, LONGUEUR_NONCE } from '../privacy/coffre';
import { imageEnBase64, ouvrirOctets, scellerOctets } from './photos';

const cle = new Uint8Array(32).fill(7);
const nonce = new Uint8Array(LONGUEUR_NONCE).fill(3);
const image = Uint8Array.from({ length: 5000 }, (_, i) => i % 256);

describe('photos scellées', () => {
  it('se rouvrent à l’identique avec la clé du couple', () => {
    expect(ouvrirOctets(cle, scellerOctets(cle, nonce, image))).toEqual(image);
  });

  it('restent fermées pour toute autre clé', () => {
    const scelle = scellerOctets(cle, nonce, image);
    expect(() => ouvrirOctets(new Uint8Array(32).fill(8), scelle)).toThrow();
  });

  it('s’affichent : même base64 que l’encodeur des messages', () => {
    for (const taille of [0, 1, 2, 3, 5000]) {
      const morceau = image.subarray(0, taille);
      expect(imageEnBase64(morceau)).toBe(encoderBase64(morceau));
    }
  });

  it('trahissent une altération et refusent un fichier tronqué', () => {
    const scelle = scellerOctets(cle, nonce, image);
    scelle[200]! ^= 1;
    expect(() => ouvrirOctets(cle, scelle)).toThrow();
    expect(() => ouvrirOctets(cle, new Uint8Array(4))).toThrow();
  });
});
