import { describe, expect, it } from 'vitest';
import { ALPHABET_CODE } from '../onboarding/invitation';
import { LONGUEUR_NONCE } from '../privacy/coffre';
import { paireDepuisAlea } from './boutEnBout';
import {
  ALEA_CODE_SECOURS,
  codeSecoursComplet,
  codeSecoursDepuisAlea,
  formaterCodeSecours,
  ouvrirLaPaire,
  scellerLaPaire,
} from './secours';

const PAIRE = paireDepuisAlea(new Uint8Array(32).fill(9));
const NONCE = new Uint8Array(LONGUEUR_NONCE).fill(3);
const CODE = codeSecoursDepuisAlea(
  Uint8Array.from({ length: ALEA_CODE_SECOURS }, (_, i) => (i * 37 + 11) % 256),
);
const enveloppe = scellerLaPaire(CODE, 'gaelle', NONCE, PAIRE);

describe('la clé de secours', () => {
  it('rend la même paire avec le bon code, recopié à la main', () => {
    expect(ouvrirLaPaire(CODE, 'gaelle', enveloppe)).toEqual(PAIRE);
    const recopie = ` ${formaterCodeSecours(CODE).toLowerCase().replaceAll(' ', '-')} `;
    expect(ouvrirLaPaire(recopie, 'gaelle', enveloppe)).toEqual(PAIRE);
  });

  it('ne s’ouvre ni avec un autre code, ni pour un autre compte, ni abîmée', () => {
    const autre = (CODE[0] === 'A' ? 'C' : 'A') + CODE.slice(1);
    expect(ouvrirLaPaire(autre, 'gaelle', enveloppe)).toBeUndefined();
    expect(ouvrirLaPaire(CODE, 'rochambeau', enveloppe)).toBeUndefined();
    expect(ouvrirLaPaire(CODE, 'gaelle', 'lb1.abime')).toBeUndefined();
    expect(ouvrirLaPaire('', 'gaelle', enveloppe)).toBeUndefined();
  });

  it('ne laisse voir ni la clé ni le code', () => {
    expect(enveloppe).not.toContain(PAIRE.cleePrivee);
    expect(enveloppe).not.toContain(CODE);
  });

  it('tire vingt caractères sans ambiguïté, lisibles par quatre', () => {
    expect(CODE).toHaveLength(20);
    expect([...CODE].every((c) => ALPHABET_CODE.includes(c))).toBe(true);
    expect(
      formaterCodeSecours(CODE)
        .split(' ')
        .map((g) => g.length),
    ).toEqual([4, 4, 4, 4, 4]);
    expect(formaterCodeSecours('abcde')).toBe('ABCD E');
    expect(codeSecoursComplet(formaterCodeSecours(CODE))).toBe(true);
    expect(codeSecoursComplet(CODE.slice(1))).toBe(false);
    expect(() => codeSecoursDepuisAlea(new Uint8Array(20))).toThrow();
  });
});
