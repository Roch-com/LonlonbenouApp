-- La photo du couple, en couverture de l'accueil, et le prénom de qui invite.
--
-- ## La couverture
--
-- Elle appartient aux deux : une seule par couple, que l'un comme l'autre peut
-- changer ou retirer. Scellée avec la clé du couple, comme les portraits.
-- `posee_par` dit qui l'a choisie, sans donner à cette personne plus de droits.
CREATE TABLE IF NOT EXISTS couvertures (
  couple_id     TEXT        PRIMARY KEY REFERENCES couples(id) ON DELETE CASCADE,
  photo_scellee TEXT        NOT NULL CHECK (photo_scellee LIKE 'm1.%' AND length(photo_scellee) <= 400000),
  photo_version TEXT        NOT NULL,
  posee_par     TEXT        NOT NULL,
  posee_le      TIMESTAMPTZ NOT NULL
);

-- ## L'invitation
--
-- Le prénom de qui invite n'était rangé nulle part : le couple naissait avec un
-- partenaire sans nom. Nul pour les invitations déjà émises, et effacé dès que
-- l'invitation a servi, puisqu'il vit alors dans `partenaires`.
ALTER TABLE invitations ADD COLUMN IF NOT EXISTS emetteur_prenom TEXT;
