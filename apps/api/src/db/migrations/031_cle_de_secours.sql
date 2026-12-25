-- Pôle ① — la clé des messages, gardée scellée pour changer de téléphone.
--
-- L'enveloppe est fermée sur le téléphone par un code que le serveur ne voit
-- jamais. Dans la même ligne que la clé publique à dessein : remplacer la clé,
-- ou l'effacer, emporte la sauvegarde qui n'ouvrirait plus rien.
ALTER TABLE cles_publiques ADD COLUMN IF NOT EXISTS secours_scelle TEXT
  CHECK (secours_scelle IS NULL OR secours_scelle LIKE 'lb1.%');
ALTER TABLE cles_publiques ADD COLUMN IF NOT EXISTS secours_le TIMESTAMPTZ;

-- Une clé publiée ne se remplace plus en silence. Celles des couples séparés
-- restaient en place : elles bloqueraient un nouveau départ, alors que les
-- téléphones ont déjà détruit la moitié privée.
DELETE FROM cles_publiques k
 WHERE NOT EXISTS (
   SELECT 1 FROM partenaires p JOIN couples c ON c.id = p.couple_id
    WHERE p.id = k.partenaire_id AND c.dissocie_le IS NULL);
