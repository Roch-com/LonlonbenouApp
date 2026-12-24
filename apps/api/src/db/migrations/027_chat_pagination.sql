-- Pôle ① — la conversation se lit par pages, et un envoi repris ne double plus.
--
-- ## Ce qui change après coup
--
-- Un téléphone qui ne relit que les derniers messages ignorerait qu'un plus
-- ancien a été retiré entre-temps, et garderait à l'écran un texte que son
-- auteur a voulu effacer. `modifie_le` date le dernier changement (retrait,
-- réaction, lecture) : le téléphone demande « ce qui a bougé depuis ».
--
-- ## L'identifiant du téléphone
--
-- Tiré avant l'envoi et gardé avec le message tant qu'il n'est pas confirmé.
-- Réessayer le lendemain un message que le serveur avait en fait reçu rend le
-- premier, au lieu d'en créer un second. Absent des versions antérieures.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS modifie_le TIMESTAMPTZ;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS id_client TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS messages_id_client
  ON messages (couple_id, auteur_id, id_client)
  WHERE id_client IS NOT NULL;

-- L'ordre des pages. Un message programmé compte à l'heure de sa remise : rangé
-- à celle de son écriture, il tomberait dans une page déjà lue et passerait
-- inaperçu. `COLLATE "C"` rend le départage indépendant de la base.
CREATE INDEX IF NOT EXISTS messages_pages
  ON messages (couple_id, (COALESCE(remettre_le, envoye_le)), id COLLATE "C");

CREATE INDEX IF NOT EXISTS messages_modifies
  ON messages (couple_id, modifie_le)
  WHERE modifie_le IS NOT NULL;

CREATE INDEX IF NOT EXISTS messages_non_lus
  ON messages (couple_id, auteur_id)
  WHERE lu_le IS NULL;
