import { describe, expect, it } from 'vitest';
import type { AxeCroissance } from '../types/croissance';
import { peutRetirerSaReponse } from '../confidences/complicite';
import { nonLues } from '../confidences/confidences';
import type { Confidence } from '../types/confidences';
import { PARCOURS } from '../parcours/catalogue';
import {
  corrigerReponse,
  peutAbandonnerSeul,
  repondreSeance,
  vueParcours,
  type ParcoursEngage,
} from '../parcours/progression';
import { peutRetirerSaPart, peutSupprimerSeul } from './miroir';

const LE = '2026-07-01T10:00:00.000Z';
const part = (partenaireId: string) => ({
  partenaireId,
  ressenti: 'x',
  besoin: 'y',
  majLe: LE,
});
const ax = (...qui: string[]): AxeCroissance => ({
  id: 'x',
  coupleId: 'c',
  theme: 'communication',
  titre: 'Le téléphone à table',
  ouvertPar: 'a',
  ouvertLe: LE,
  contributions: qui.map(part),
});

describe('retirer sa part ou sa réponse', () => {
  // La même règle des deux côtés du miroir, pour les axes et la question.
  for (const [moi, lautre] of [
    ['a', 'b'],
    ['b', 'a'],
  ] as const) {
    it(`${moi} : seulement tant que l’autre n’a pas écrit`, () => {
      expect(peutRetirerSaPart(ax(moi), moi)).toBe(true);
      expect(peutRetirerSaPart(ax(moi, lautre), moi)).toBe(false);
      expect(peutRetirerSaPart(ax(lautre), moi)).toBe(false);
      expect(peutRetirerSaReponse([{ partenaireId: moi }], moi)).toBe(true);
      expect(
        peutRetirerSaReponse([{ partenaireId: moi }, { partenaireId: lautre }], moi),
      ).toBe(false);
      expect(peutRetirerSaReponse([{ partenaireId: lautre }], moi)).toBe(false);
    });
  }
});

describe('supprimer un axe sans demander', () => {
  it('est réservé à qui l’a ouvert, sur un axe où l’autre n’a rien laissé', () => {
    expect(peutSupprimerSeul(ax('a'), false, 'a')).toBe(true);
    expect(peutSupprimerSeul(ax(), false, 'b')).toBe(false);
    expect(peutSupprimerSeul(ax('a'), true, 'a')).toBe(false);
    expect(
      peutSupprimerSeul(
        { ...ax('a'), reconnaissances: [{ partenaireId: 'b', le: LE }] },
        false,
        'a',
      ),
    ).toBe(false);
  });
});

describe('une confidence masquée', () => {
  it('ne compte plus parmi les non lues', () => {
    const c: Confidence = {
      id: '1',
      auteurId: 'a',
      type: 'lettre',
      texte: 'x',
      visibilite: 'couple',
      creeLe: LE,
      envoyeeLe: LE,
    };
    expect(nonLues([c], 'b')).toHaveLength(1);
    expect(nonLues([{ ...c, masquee: true }], 'b')).toHaveLength(0);
  });
});

describe('parcours', () => {
  const parcours = PARCOURS[0]!;
  const seance = parcours.seances[0]!.id;
  const neuf: ParcoursEngage = {
    coupleId: 'c',
    parcoursId: parcours.id,
    engagePar: 'a',
    engageLe: LE,
    avancees: [],
  };
  const repondre = (e: ParcoursEngage, qui: string) => {
    const r = repondreSeance(parcours, e, seance, qui, `s-${qui}`, LE);
    if (!r.ok) throw new Error(r.motif);
    return r.engage;
  };

  it('se corrige tant que la réponse est couverte, puis plus', () => {
    const seul = repondre(neuf, 'a');
    const corrige = corrigerReponse(seul, seance, 'a', 's-neuf', LE);
    expect(corrige.ok && corrige.engage.avancees[0]!.reponses).toMatchObject([
      { partenaireId: 'a', texteScelle: 's-neuf' },
    ]);
    expect(corrigerReponse(seul, seance, 'b', 's', LE)).toMatchObject({
      motif: 'pas_encore_repondu',
    });
    expect(
      corrigerReponse(repondre(seul, 'b'), seance, 'a', 's', LE),
    ).toMatchObject({ motif: 'reponses_ouvertes' });
  });

  it('s’abandonne seul tant que l’autre n’a rien écrit', () => {
    const seul = repondre(neuf, 'a');
    expect(peutAbandonnerSeul(seul, 'a')).toBe(true);
    expect(peutAbandonnerSeul(seul, 'b')).toBe(false);
    expect(vueParcours(parcours, seul, 'b').abandonLibre).toBe(false);
  });

  it('oublie la proposition d’abandon dès qu’on répond', () => {
    const propose = { ...neuf, arret: { par: 'a', le: LE } };
    expect(vueParcours(parcours, propose, 'b').arret).toEqual(propose.arret);
    expect(repondre(propose, 'b').arret).toBeUndefined();
  });
});
