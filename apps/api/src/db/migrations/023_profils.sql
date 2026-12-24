-- Pôle ⑥ — le profil de chacun : portrait, anniversaire, un mot.
--
-- Le prénom n'est pas ici : il vit déjà dans `partenaires`.
--
-- ## Tout est scellé, l'anniversaire compris
--
-- La date du couple est en clair parce que le serveur s'en sert. Il n'a aucun
-- usage d'une date de naissance, qui identifie une personne bien au-delà de
-- cette application : il ne la connaît donc pas.
--
-- ## Le portrait en base
--
-- Un carré de 512 pixels par personne, deux par couple : le même calcul que
-- pour les notes vocales. `photo_version` change à chaque nouveau portrait, et
-- évite de retélécharger celui qu'un téléphone a déjà.
CREATE TABLE IF NOT EXISTS profils (
  couple_id           TEXT        NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  partenaire_id       TEXT        NOT NULL,
  photo_scellee       TEXT        CHECK (photo_scellee LIKE 'm1.%' AND length(photo_scellee) <= 400000),
  photo_version       TEXT,
  anniversaire_scelle TEXT        CHECK (anniversaire_scelle LIKE 'm1.%' AND length(anniversaire_scelle) <= 2000),
  mot_scelle          TEXT        CHECK (mot_scelle LIKE 'm1.%' AND length(mot_scelle) <= 2000),
  maj_le              TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (couple_id, partenaire_id),
  CHECK ((photo_scellee IS NULL) = (photo_version IS NULL))
);
