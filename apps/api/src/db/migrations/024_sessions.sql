-- Gestion du compte : appareils connectés et changement d'adresse.

-- Une session est une famille de jetons : tout ce qu'il faut pour la montrer
-- s'écrit au moment de la rotation. Pas de table à tenir à jour à chaque
-- requête, elle empêcherait la base de s'endormir.
ALTER TABLE jetons_rafraichissement ADD COLUMN IF NOT EXISTS appareil TEXT;
CREATE INDEX IF NOT EXISTS jetons_compte ON jetons_rafraichissement (compte_id);

-- Rattache le téléphone à notifier à la session qui l'a inscrit : fermer la
-- session d'un téléphone perdu doit aussi le faire taire. Nul pour les
-- inscriptions antérieures.
ALTER TABLE appareils ADD COLUMN IF NOT EXISTS session TEXT;

-- Changement d'adresse en attente, un seul par compte. Séparé de
-- `reinitialisations` à dessein : le code part à une adresse qui n'est pas
-- encore celle du compte, il ne doit pas pouvoir servir de code de mot de passe.
CREATE TABLE IF NOT EXISTS changements_courriel (
  compte_id    TEXT PRIMARY KEY REFERENCES comptes(id) ON DELETE CASCADE,
  empreinte    TEXT        NOT NULL,
  courriel     TEXT        NOT NULL,
  demandee_le  TIMESTAMPTZ NOT NULL,
  expire_le    TIMESTAMPTZ NOT NULL,
  utilisee_le  TIMESTAMPTZ,
  essais       INTEGER     NOT NULL DEFAULT 0 CHECK (essais >= 0)
);
