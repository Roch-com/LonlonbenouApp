-- Pôle ④ — le carnet du cycle.
--
-- Rappels privés : réglage de la personne concernée, éteint par défaut. Il vit
-- sur la même ligne que le niveau, et `estLaPorteuse` en garde l'écriture.
ALTER TABLE cycle_partage ADD COLUMN IF NOT EXISTS rappels BOOLEAN NOT NULL DEFAULT false;

-- Une journée notée : énergie, humeur, flux, test d'ovulation.
--
-- Seules `energie` et `humeur` du jour même peuvent atteindre le partenaire, et
-- seulement au niveau « complet ». `flux` et `test_ovulation` n'entrent dans
-- aucune réponse qui lui soit destinée.
CREATE TABLE IF NOT EXISTS cycle_journees (
  couple_id       TEXT     NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  date_jour       DATE     NOT NULL,
  energie         SMALLINT CHECK (energie BETWEEN 1 AND 3),
  humeur          TEXT     CHECK (humeur IN ('sereine','joyeuse','sensible','tendue','lasse')),
  flux            SMALLINT CHECK (flux BETWEEN 1 AND 3),
  test_ovulation  TEXT     CHECK (test_ovulation IN ('negatif','positif')),
  -- Renoter une journée la remplace.
  PRIMARY KEY (couple_id, date_jour)
);
