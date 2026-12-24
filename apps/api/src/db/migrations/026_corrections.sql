-- Corriger et retirer ce qui a été mal saisi (pôles ①, ② et ⑤).

-- Effacer ce que les deux ont écrit demande l'accord des deux : l'un propose,
-- la ligne attend l'autre. Une proposition, au plus, par axe ou par parcours.
ALTER TABLE axes ADD COLUMN IF NOT EXISTS suppression_par TEXT;
ALTER TABLE axes ADD COLUMN IF NOT EXISTS suppression_le TIMESTAMPTZ
  CHECK ((suppression_par IS NULL) = (suppression_le IS NULL));

ALTER TABLE parcours_engages ADD COLUMN IF NOT EXISTS arret_par TEXT;
ALTER TABLE parcours_engages ADD COLUMN IF NOT EXISTS arret_le TIMESTAMPTZ
  CHECK ((arret_par IS NULL) = (arret_le IS NULL));

-- Une confidence masquée ne l'est que chez la personne qui l'a masquée.
--
-- Une table à part, et non une colonne de `confidences` : la ligne d'une
-- confidence se rend aux deux, export compris, et l'autre n'a pas à découvrir
-- qu'on a rangé son texte.
CREATE TABLE IF NOT EXISTS confidences_masquees (
  confidence_id TEXT        NOT NULL REFERENCES confidences(id) ON DELETE CASCADE,
  partenaire_id TEXT        NOT NULL,
  masquee_le    TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (confidence_id, partenaire_id)
);

-- Statut et humeur partagent une ligne : pour retirer l'un sans perdre l'autre,
-- le statut doit pouvoir manquer. Une ligne sans les deux n'a plus lieu d'être.
ALTER TABLE statuts ALTER COLUMN code DROP NOT NULL;
ALTER TABLE statuts ADD CONSTRAINT statuts_un_signal
  CHECK (code IS NOT NULL OR humeur_code IS NOT NULL);
