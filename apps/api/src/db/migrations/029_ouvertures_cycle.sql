-- Pôle ④ — ce que la personne concernée ouvre à l'autre, en plus du niveau.
--
-- Vide par défaut : personne ne voit davantage après cette migration qu'avant.
-- Seule la personne concernée y écrit, comme pour le niveau.
ALTER TABLE cycle_partage ADD COLUMN IF NOT EXISTS ouvertures TEXT[] NOT NULL DEFAULT '{}'
  CHECK (ouvertures <@ ARRAY['dates','fertilite','symptomes','intimite']::TEXT[]);

-- L'envie d'intimité du jour, dite par elle. N'atteint l'autre que si
-- l'ouverture « intimite » est posée, et pour le jour même seulement.
ALTER TABLE cycle_journees ADD COLUMN IF NOT EXISTS intimite TEXT
  CHECK (intimite IN ('envie','tendresse','repos'));
