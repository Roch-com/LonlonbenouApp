-- Pôle ⑤ — vidéos de l'album (§8.15).
--
-- Une vidéo vit dans la même table qu'une photo : même dépôt, même souvenir,
-- même destruction. Sa durée la distingue. Elle est en clair, comme celle des
-- notes vocales : elle s'affiche avant qu'on ait rien téléchargé.
ALTER TABLE photos ADD COLUMN IF NOT EXISTS duree_s INTEGER
  CHECK (duree_s IS NULL OR duree_s BETWEEN 1 AND 60);
