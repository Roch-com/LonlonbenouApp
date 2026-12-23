-- Pôle ① — un message programmé prévient à son heure, une seule fois.
--
-- Sans cette marque, rien ne distinguerait un message déjà annoncé d'un message
-- échu pendant que le serveur dormait : on annoncerait deux fois, ou jamais.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS annonce_le TIMESTAMPTZ;

-- Ceux dont l'heure est passée avant cette migration sont dans la conversation
-- depuis longtemps : les annoncer aujourd'hui serait un faux signal.
UPDATE messages SET annonce_le = remettre_le
 WHERE remettre_le IS NOT NULL AND remettre_le <= now() AND annonce_le IS NULL;

CREATE INDEX IF NOT EXISTS messages_a_annoncer
  ON messages (remettre_le)
  WHERE remettre_le IS NOT NULL AND annonce_le IS NULL;

-- Pôle ⑤ — photos de l'album (§8.15).
--
-- La base ne porte que l'existence d'une photo ; l'image, scellée par le
-- téléphone, vit dans le stockage d'objets.
--
-- `couple_id` et `souvenir_id` ne référencent rien, à dessein. Une suppression
-- en cascade effacerait la ligne en laissant l'image : plus rien ne saurait
-- qu'elle existe, donc plus rien ne pourrait la détruire. `efface_le` marque ce
-- qui doit disparaître, et la ligne ne part qu'une fois l'image détruite.
CREATE TABLE IF NOT EXISTS photos (
  id          TEXT PRIMARY KEY,
  couple_id   TEXT        NOT NULL,
  souvenir_id TEXT,
  rang        INTEGER     NOT NULL DEFAULT 0,
  octets      INTEGER     NOT NULL CHECK (octets > 0),
  cree_par    TEXT        NOT NULL,
  cree_le     TIMESTAMPTZ NOT NULL,
  efface_le   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS photos_couple ON photos (couple_id);
CREATE INDEX IF NOT EXISTS photos_a_detruire ON photos (cree_le)
  WHERE efface_le IS NOT NULL OR souvenir_id IS NULL;
