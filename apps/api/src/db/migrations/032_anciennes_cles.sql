-- Pôle ① — les clés publiques qu'une personne n'utilise plus.
--
-- Quand elle repart avec une clé neuve, l'autre a toujours sa propre moitié
-- privée : il lui manque seulement l'ancienne clé publique pour continuer à
-- lire ce qu'ils s'étaient écrit. Rien de secret ici.
--
-- Dans la même ligne que la clé en vigueur : l'effacer efface aussi l'historique.
ALTER TABLE cles_publiques
  ADD COLUMN IF NOT EXISTS anciennes TEXT[] NOT NULL DEFAULT '{}';
