import { describe, expect, it, vi } from 'vitest';
import { LONGUEUR_NONCE } from '../privacy/coffre';
import { ouvrirOctets, scellerOctets } from '../memoire/photos';
import { rattacherLesPrecedentes } from './anciennesCles';
import {
  deriverCleDeMessages,
  ouvrirMessage,
  ouvrirMessageDuMoment,
  paireDepuisAlea,
  scellerMessage,
} from './boutEnBout';

const paire = (n: number) => paireDepuisAlea(new Uint8Array(32).fill(n));
const NONCE = new Uint8Array(LONGUEUR_NONCE).fill(4);
const [LUI, ELLE_AVANT, ELLE] = [paire(1), paire(2), paire(3)];

const avant = deriverCleDeMessages(ELLE_AVANT.cleePrivee, LUI.clePublique);
const ancienMessage = scellerMessage(avant, NONCE, 'écrit avant');
const cleDeLui = () => deriverCleDeMessages(LUI.cleePrivee, ELLE.clePublique);
const precedentes = () => [
  deriverCleDeMessages(LUI.cleePrivee, ELLE_AVANT.clePublique),
];

describe('après un changement de clé', () => {
  it('celui qui a gardé son téléphone lit encore messages et photos', () => {
    const cle = cleDeLui();
    expect(() => ouvrirMessage(cle, ancienMessage)).toThrow();
    rattacherLesPrecedentes(cle, precedentes);

    expect(ouvrirMessage(cle, ancienMessage)).toBe('écrit avant');
    const photo = scellerOctets(avant, NONCE, Uint8Array.of(1, 2, 3));
    expect([...ouvrirOctets(cle, photo)]).toEqual([1, 2, 3]);
  });

  it('ne dérive rien tant que la clé en vigueur suffit', () => {
    const cle = cleDeLui();
    const demande = vi.fn(precedentes);
    rattacherLesPrecedentes(cle, demande);
    ouvrirMessage(cle, scellerMessage(cle, NONCE, 'nouveau'));
    expect(demande).not.toHaveBeenCalled();
  });

  it('refuse une enveloppe abîmée, et l’ancienne clé pour un appel', () => {
    const cle = cleDeLui();
    rattacherLesPrecedentes(cle, precedentes);
    expect(() =>
      ouvrirMessage(cle, scellerMessage(new Uint8Array(32).fill(8), NONCE, 'x')),
    ).toThrow();
    expect(() => ouvrirMessageDuMoment(cle, ancienMessage)).toThrow();
  });

  it('ne rend rien à celle qui a perdu sa clé', () => {
    const cle = deriverCleDeMessages(ELLE.cleePrivee, LUI.clePublique);
    rattacherLesPrecedentes(cle, () => [
      deriverCleDeMessages(ELLE.cleePrivee, ELLE_AVANT.clePublique),
    ]);
    expect(() => ouvrirMessage(cle, ancienMessage)).toThrow();
  });
});
