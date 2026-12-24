-- Pôle ③ — l'agenda qui revient (§8.9) et le budget du foyer (§8.11).

-- Une seule ligne par série : les dates suivantes se calculent depuis `debut`.
-- `NULL` : l'événement n'a lieu qu'une fois, comme tous ceux déjà écrits.
ALTER TABLE evenements ADD COLUMN IF NOT EXISTS repetition TEXT
  CHECK (repetition IS NULL OR repetition IN ('semaine', 'mois', 'annee'));

-- Le budget mensuel n'existait que dans le champ de saisie : il se perdait en
-- quittant l'écran, et l'autre ne le voyait jamais. Scellé, comme tout montant.
ALTER TABLE reglages_finances ADD COLUMN IF NOT EXISTS budget_scelle TEXT
  CHECK (budget_scelle IS NULL OR budget_scelle LIKE 'm1.%');
