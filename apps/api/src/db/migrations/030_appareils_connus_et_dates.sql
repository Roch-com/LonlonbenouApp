-- Alerte de nouvel appareil (§8.18) et date isolée d'une série (§8.9).

-- Les téléphones qu'un compte a déjà utilisés. Seule l'empreinte de leur
-- identifiant est gardée. Séparée des sessions : se déconnecter ne rend pas son
-- propre téléphone inconnu, alors que fermer la session d'un autre, si.
CREATE TABLE IF NOT EXISTS appareils_connus (
  compte_id TEXT NOT NULL REFERENCES comptes(id) ON DELETE CASCADE,
  empreinte TEXT NOT NULL,
  session   TEXT NOT NULL,
  PRIMARY KEY (compte_id, empreinte)
);

-- Les dates sorties d'une série, `YYYY-MM-DD` : supprimées seules, ou devenues
-- un événement à part.
ALTER TABLE evenements ADD COLUMN IF NOT EXISTS dates_retirees TEXT[];
