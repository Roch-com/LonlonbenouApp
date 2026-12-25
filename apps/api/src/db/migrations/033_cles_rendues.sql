-- Pôle ① — les anciennes clés, rendues par l'autre à qui a tout perdu.
--
-- Scellées sur le téléphone de l'autre pour la clé en vigueur de cette personne :
-- le serveur ne peut pas les ouvrir. Dans la même ligne que cette clé, car une
-- nouvelle clé redemande un nouvel accord.
ALTER TABLE cles_publiques ADD COLUMN IF NOT EXISTS rendues TEXT
  CHECK (rendues IS NULL OR rendues LIKE 'm1.%');
