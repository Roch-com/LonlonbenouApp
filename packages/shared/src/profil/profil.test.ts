import { describe, expect, it } from 'vitest';
import {
  imageDepuisBase64,
  imageEnBase64,
  initialesDuPrenom,
  LONGUEUR_MAX_PRENOM,
  nettoyerPrenom,
  ouvrirPortrait,
  scellerPortrait,
} from '../index';

const cle = new Uint8Array(32).fill(7);
const nonce = new Uint8Array(24).fill(3);
const image = (taille: number) =>
  Uint8Array.from({ length: taille }, (_, i) => (i * 31) % 256);

describe('portrait scellé', () => {
  it('s’ouvre avec la clé du couple, à toute longueur', () => {
    for (const taille of [1, 2, 3, 4, 1000, 9001]) {
      const enveloppe = scellerPortrait(cle, nonce, image(taille));
      expect(enveloppe.startsWith('m1.')).toBe(true);
      expect(ouvrirPortrait(cle, enveloppe)).toEqual(image(taille));
    }
  });

  it('reste fermé avec une autre clé, ou altéré', () => {
    const enveloppe = scellerPortrait(cle, nonce, image(100));
    expect(() => ouvrirPortrait(new Uint8Array(32), enveloppe)).toThrow();
    expect(() => ouvrirPortrait(cle, `${enveloppe.slice(0, -4)}AAAA`)).toThrow();
    expect(() => ouvrirPortrait(cle, 'm1.retire.retire')).toThrow();
    expect(() => ouvrirPortrait(cle, 'en clair')).toThrow();
  });

  it('fait l’aller-retour en base64 comme la plateforme', () => {
    const octets = image(500);
    expect(imageEnBase64(octets)).toBe(Buffer.from(octets).toString('base64'));
    expect(imageDepuisBase64(imageEnBase64(octets))).toEqual(octets);
  });
});

describe('prénom', () => {
  it('est nettoyé et borné', () => {
    expect(nettoyerPrenom('  Anne   Lise ')).toBe('Anne Lise');
    expect(nettoyerPrenom('   ')).toBeUndefined();
    expect(nettoyerPrenom('a'.repeat(80))).toHaveLength(LONGUEUR_MAX_PRENOM);
  });

  it('donne son initiale, accents compris', () => {
    expect(initialesDuPrenom('élodie')).toBe('É');
    expect(initialesDuPrenom('')).toBe('?');
  });
});
