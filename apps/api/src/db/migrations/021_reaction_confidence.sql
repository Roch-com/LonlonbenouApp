-- Pôle ② — réagir à une confidence reçue.
--
-- Une colonne et non une table : une confidence n'a qu'un destinataire, donc
-- au plus une réaction. L'emoji est scellé comme le texte — savoir laquelle de
-- ses lettres a fait pleurer quelqu'un est aussi intime que la lettre.
ALTER TABLE confidences
  ADD COLUMN IF NOT EXISTS reaction_scellee TEXT
    CHECK (reaction_scellee IS NULL OR reaction_scellee LIKE 'm1.%');
ALTER TABLE confidences ADD COLUMN IF NOT EXISTS reaction_le TIMESTAMPTZ;
