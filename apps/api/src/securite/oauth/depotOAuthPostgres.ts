import type pg from 'pg';
import type {
  CodeAutorisation,
  Compte,
  DepotOAuth,
  JetonRafraichissement,
} from './depotOAuth.ts';

function iso(valeur: Date | null): string | undefined {
  return valeur ? valeur.toISOString() : undefined;
}

export function creerDepotOAuthPostgres(pool: pg.Pool): DepotOAuth {
  return {
    comptes: {
      async parCourriel(courriel) {
        const { rows } = await pool.query(
          'SELECT id, courriel, verificateur FROM comptes WHERE courriel = $1',
          [courriel.trim().toLowerCase()],
        );
        return rows[0] as Compte | undefined;
      },
      async parId(id) {
        const { rows } = await pool.query(
          'SELECT id, courriel, verificateur FROM comptes WHERE id = $1',
          [id],
        );
        return rows[0] as Compte | undefined;
      },
      async enregistrer(compte) {
        await pool.query(
          `INSERT INTO comptes (id, courriel, verificateur)
                VALUES ($1, $2, $3::jsonb)
           ON CONFLICT (id) DO UPDATE
                  SET courriel = EXCLUDED.courriel,
                      verificateur = EXCLUDED.verificateur`,
          [compte.id, compte.courriel, JSON.stringify(compte.verificateur)],
        );
      },
      async supprimer(id) {
        await pool.query(
          `WITH jetons AS (
             DELETE FROM jetons_rafraichissement WHERE compte_id = $1
           )
           DELETE FROM comptes WHERE id = $1`,
          [id],
        );
      },
    },

    codes: {
      async parCode(code) {
        const { rows } = await pool.query<{
          code: string;
          compte_id: string;
          client_id: string;
          defi_pkce: string;
          portee: string;
          expire_le: Date;
          consomme_le: Date | null;
        }>('SELECT * FROM codes_autorisation WHERE code = $1', [code]);

        const ligne = rows[0];
        if (!ligne) return undefined;
        return {
          code: ligne.code,
          compteId: ligne.compte_id,
          clientId: ligne.client_id,
          defiPkce: ligne.defi_pkce,
          portee: ligne.portee,
          expireLe: ligne.expire_le.toISOString(),
          consommeLe: iso(ligne.consomme_le),
        } satisfies CodeAutorisation;
      },
      async enregistrer(code) {
        await pool.query(
          `INSERT INTO codes_autorisation
             (code, compte_id, client_id, defi_pkce, methode_pkce, portee, expire_le, consomme_le)
           VALUES ($1, $2, $3, $4, 'S256', $5, $6, $7)
           ON CONFLICT (code) DO UPDATE SET consomme_le = EXCLUDED.consomme_le`,
          [
            code.code,
            code.compteId,
            code.clientId,
            code.defiPkce,
            code.portee,
            code.expireLe,
            code.consommeLe ?? null,
          ],
        );
      },
    },

    rafraichissements: {
      async parEmpreinte(empreinte) {
        const { rows } = await pool.query<{
          empreinte: string;
          famille: string;
          compte_id: string;
          client_id: string;
          portee: string;
          appareil: string | null;
          emis_le: Date;
          expire_le: Date;
          utilise_le: Date | null;
          revoque_le: Date | null;
        }>('SELECT * FROM jetons_rafraichissement WHERE empreinte = $1', [
          empreinte,
        ]);

        const ligne = rows[0];
        if (!ligne) return undefined;
        return {
          empreinte: ligne.empreinte,
          famille: ligne.famille,
          compteId: ligne.compte_id,
          clientId: ligne.client_id,
          portee: ligne.portee,
          ...(ligne.appareil ? { appareil: ligne.appareil } : {}),
          emisLe: ligne.emis_le.toISOString(),
          expireLe: ligne.expire_le.toISOString(),
          utiliseLe: iso(ligne.utilise_le),
          revoqueLe: iso(ligne.revoque_le),
        } satisfies JetonRafraichissement;
      },
      async enregistrer(jeton) {
        await pool.query(
          `INSERT INTO jetons_rafraichissement
             (empreinte, famille, compte_id, client_id, portee, emis_le, expire_le, utilise_le, revoque_le, appareil)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (empreinte) DO UPDATE
                  SET utilise_le = EXCLUDED.utilise_le,
                      revoque_le = EXCLUDED.revoque_le`,
          [
            jeton.empreinte,
            jeton.famille,
            jeton.compteId,
            jeton.clientId,
            jeton.portee,
            jeton.emisLe,
            jeton.expireLe,
            jeton.utiliseLe ?? null,
            jeton.revoqueLe ?? null,
            jeton.appareil ?? null,
          ],
        );
      },
      async revoquerLaFamille(famille, quand) {
        await pool.query(
          'UPDATE jetons_rafraichissement SET revoque_le = $2 WHERE famille = $1 AND revoque_le IS NULL',
          [famille, quand],
        );
      },
      async sessions(compteId, maintenant) {
        const { rows } = await pool.query<{
          famille: string;
          appareil: string | null;
          ouverte_le: Date;
          active_le: Date;
        }>(
          `SELECT j.famille, j.appareil, j.emis_le AS active_le,
                  (SELECT min(k.emis_le) FROM jetons_rafraichissement k
                    WHERE k.famille = j.famille) AS ouverte_le
             FROM jetons_rafraichissement j
            WHERE j.compte_id = $1
              AND j.utilise_le IS NULL
              AND j.revoque_le IS NULL
              AND j.expire_le > $2
            ORDER BY j.emis_le DESC`,
          [compteId, maintenant],
        );
        return rows.map((ligne) => ({
          famille: ligne.famille,
          ...(ligne.appareil ? { appareil: ligne.appareil } : {}),
          ouverteLe: ligne.ouverte_le.toISOString(),
          activeLe: ligne.active_le.toISOString(),
        }));
      },
      async dejaServi(compteId, saufFamille) {
        const { rows } = await pool.query(
          `SELECT 1 FROM jetons_rafraichissement
            WHERE compte_id = $1 AND famille <> $2 LIMIT 1`,
          [compteId, saufFamille],
        );
        return rows.length > 0;
      },
    },

    appareilsConnus: {
      async connait(compteId, empreinte) {
        const { rows } = await pool.query(
          'SELECT 1 FROM appareils_connus WHERE compte_id = $1 AND empreinte = $2',
          [compteId, empreinte],
        );
        return rows.length > 0;
      },
      async retenir(compteId, empreinte, session) {
        await pool.query(
          `INSERT INTO appareils_connus (compte_id, empreinte, session)
                VALUES ($1, $2, $3)
           ON CONFLICT (compte_id, empreinte) DO UPDATE
                  SET session = EXCLUDED.session
                WHERE appareils_connus.session <> EXCLUDED.session`,
          [compteId, empreinte, session],
        );
      },
      async oublierDeLaSession(compteId, session) {
        await pool.query(
          'DELETE FROM appareils_connus WHERE compte_id = $1 AND session = $2',
          [compteId, session],
        );
      },
      async oublierSaufSession(compteId, session) {
        await pool.query(
          'DELETE FROM appareils_connus WHERE compte_id = $1 AND ($2::text IS NULL OR session <> $2)',
          [compteId, session ?? null],
        );
      },
    },

    reinitialisations: {
      async parEmpreinte(empreinte) {
        const { rows } = await pool.query<{
          empreinte: string;
          compte_id: string;
          demandee_le: Date;
          expire_le: Date;
          utilisee_le: Date | null;
          essais: number;
        }>(
          `SELECT empreinte, compte_id, demandee_le, expire_le, utilisee_le, essais
             FROM reinitialisations WHERE empreinte = $1`,
          [empreinte],
        );
        const ligne = rows[0];
        if (!ligne) return undefined;
        return {
          empreinte: ligne.empreinte,
          compteId: ligne.compte_id,
          demandeeLe: ligne.demandee_le.toISOString(),
          expireLe: ligne.expire_le.toISOString(),
          ...(ligne.utilisee_le
            ? { utiliseeLe: ligne.utilisee_le.toISOString() }
            : {}),
          essais: ligne.essais,
        };
      },

      async enregistrer(demande) {
        await pool.query(
          `INSERT INTO reinitialisations
                 (empreinte, compte_id, demandee_le, expire_le, utilisee_le, essais)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (empreinte) DO UPDATE
                  SET utilisee_le = EXCLUDED.utilisee_le,
                      essais = EXCLUDED.essais`,
          [
            demande.empreinte,
            demande.compteId,
            demande.demandeeLe,
            demande.expireLe,
            demande.utiliseeLe ?? null,
            demande.essais,
          ],
        );
      },

      async invaliderPour(compteId, quand) {
        await pool.query(
          `UPDATE reinitialisations SET utilisee_le = $2
            WHERE compte_id = $1 AND utilisee_le IS NULL`,
          [compteId, quand],
        );
      },
    },

    changementsCourriel: {
      async pour(compteId) {
        const { rows } = await pool.query<{
          compte_id: string;
          empreinte: string;
          courriel: string;
          demandee_le: Date;
          expire_le: Date;
          utilisee_le: Date | null;
          essais: number;
        }>(
          `SELECT compte_id, empreinte, courriel, demandee_le, expire_le,
                  utilisee_le, essais
             FROM changements_courriel WHERE compte_id = $1`,
          [compteId],
        );
        const ligne = rows[0];
        if (!ligne) return undefined;
        return {
          compteId: ligne.compte_id,
          empreinte: ligne.empreinte,
          courriel: ligne.courriel,
          demandeeLe: ligne.demandee_le.toISOString(),
          expireLe: ligne.expire_le.toISOString(),
          ...(ligne.utilisee_le
            ? { utiliseeLe: ligne.utilisee_le.toISOString() }
            : {}),
          essais: ligne.essais,
        };
      },

      async enregistrer(changement) {
        await pool.query(
          `INSERT INTO changements_courriel
                 (compte_id, empreinte, courriel, demandee_le, expire_le, utilisee_le, essais)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (compte_id) DO UPDATE
                  SET empreinte = EXCLUDED.empreinte,
                      courriel = EXCLUDED.courriel,
                      demandee_le = EXCLUDED.demandee_le,
                      expire_le = EXCLUDED.expire_le,
                      utilisee_le = EXCLUDED.utilisee_le,
                      essais = EXCLUDED.essais`,
          [
            changement.compteId,
            changement.empreinte,
            changement.courriel,
            changement.demandeeLe,
            changement.expireLe,
            changement.utiliseeLe ?? null,
            changement.essais,
          ],
        );
      },
    },

    revocations: {
      async revoquer(cle, expireLe) {
        await pool.query(
          `INSERT INTO jetons_revoques (jti, expire_le) VALUES ($1, $2)
           ON CONFLICT (jti) DO NOTHING`,
          [cle, expireLe],
        );
      },
      async estRevoque(cles) {
        const { rows } = await pool.query(
          'SELECT 1 FROM jetons_revoques WHERE jti = ANY($1::text[]) LIMIT 1',
          [cles],
        );
        return rows.length > 0;
      },
    },
  };
}
