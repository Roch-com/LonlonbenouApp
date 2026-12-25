import { describe, expect, it } from 'vitest';
import {
  compteCommeEssai,
  delaiDeReprise,
  estPassagere,
  mettreEnAttente,
  prochainEnvoi,
  tropAncien,
  type EtatEnvoi,
} from './envois';

const message = (id: string, etat?: EtatEnvoi, plus = {}) => ({
  id,
  auteurId: 'moi',
  envoyeLe: '2026-12-25T10:00:00.000Z',
  ...(etat ? { envoi: { etat, ...plus } } : {}),
});

describe('les envois qui attendent le réseau', () => {
  it('le plus ancien part d’abord, sans ceux qu’on a laissés en échec', () => {
    const fil = [
      message('recu'),
      message('echec', 'echec'),
      message('un', 'attente'),
      message('deux', 'en_cours'),
    ];
    expect(prochainEnvoi(fil, 'moi')?.id).toBe('un');
  });

  it('un message qui coince laisse passer les suivants, sans être perdu', () => {
    const coince = message('vocal', 'attente', { essais: 5 });
    expect(prochainEnvoi([coince, message('texte', 'attente')], 'moi')?.id).toBe(
      'texte',
    );
    expect(prochainEnvoi([coince], 'moi')?.id).toBe('vocal');
    expect(compteCommeEssai({ genre: 'hors_ligne' })).toBe(false);
    expect(compteCommeEssai({ genre: 'reveil_trop_long' })).toBe(true);
  });

  it('ne fait jamais partir les messages d’un autre compte', () => {
    expect(prochainEnvoi([message('un', 'attente')], 'autre')).toBeUndefined();
  });

  it('une panne met toute la file en attente, dans l’ordre', () => {
    const fil = mettreEnAttente([
      message('recu'),
      message('un', 'en_cours'),
      message('appel', 'en_cours', { ephemere: true }),
      message('echec', 'echec'),
      message('deux', 'en_cours'),
    ]);
    expect(fil.map((m) => [m.id, m.envoi?.etat])).toEqual([
      ['recu', undefined],
      ['un', 'attente'],
      ['echec', 'echec'],
      ['deux', 'attente'],
    ]);
  });

  it('distingue la panne qui passe du refus qui se répéterait', () => {
    expect(estPassagere({ genre: 'hors_ligne' })).toBe(true);
    expect(estPassagere({ genre: 'reveil_trop_long' })).toBe(true);
    expect(estPassagere({ genre: 'serveur', statut: 503 })).toBe(true);
    expect(estPassagere({ genre: 'conflit', statut: 429 })).toBe(true);
    expect(estPassagere({ genre: 'conflit', statut: 409 })).toBe(false);
    expect(estPassagere({ genre: 'serveur', statut: 400 })).toBe(false);
    expect(estPassagere({ genre: 'interdit', statut: 403 })).toBe(false);
    expect(estPassagere(new Error('clé illisible'))).toBe(false);
  });

  it('au-delà d’un jour, c’est à la personne de décider', () => {
    const ecrit = '2026-12-25T10:00:00.000Z';
    expect(tropAncien(ecrit, Date.parse('2026-12-26T09:59:00Z'))).toBe(false);
    expect(tropAncien(ecrit, Date.parse('2026-12-26T10:01:00Z'))).toBe(true);
  });

  it('les essais s’espacent, puis se tiennent à trente secondes', () => {
    expect([0, 1, 4, 50].map(delaiDeReprise)).toEqual([3000, 5000, 30000, 30000]);
  });
});
