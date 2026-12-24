import { useCallback } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Theme } from '@lonlonbenu/shared';
import { formaterJours, joursEnsemble, prochainJalon } from '@lonlonbenu/shared';
import { Avatar, Couverture, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements, margeEcran, palette, rayons } from '@/design/theme';
import { usePhotoDuCouple } from '@/lib/portraits';
import { dateLongue } from '@/lib/temps';
import { BoutonPhotoDuCouple } from '@/features/reglages/components/BoutonPhotoDuCouple';
import { useSession } from '@/features/reglages/stores/sessionStore';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';

interface Props {
  /** En tête d'accueil : sans arrondi haut, dans le prolongement de la barre. */
  enTete?: boolean;
}

/**
 * Pôle ① — Compteur du couple (P0).
 *
 * ## Ce que la version précédente ratait
 *
 * Un aplat coloré avec du texte posé dessus, sans hiérarchie : le nombre, son
 * unité, la date et le jalon avaient tous à peu près le même poids visuel, et
 * l'œil ne savait pas où se poser. Une couleur vive ne fait pas une belle
 * carte — elle rend seulement plus visible l'absence de structure.
 *
 * ## Ce qui la remplace
 *
 * Trois niveaux, franchement séparés. Le nombre domine, seul, en très grand.
 * La barre de progression donne d'un coup d'œil ce qu'aucun chiffre ne dit :
 * **où l'on en est du prochain jalon**. Le reste passe en retrait.
 *
 * La barre est le vrai apport. « 2 470 jours » est une information close ;
 * « 2 470, et la barre aux neuf dixièmes » raconte quelque chose en cours.
 */
export function CompteurCarte({ enTete }: Props) {
  const router = useRouter();
  const partenaires = useSession((e) => e.couple.partenaires);
  const moiId = useSession((e) => e.moiId);

  /**
   * **Seule la date du serveur compte.**
   *
   * Une date locale de démonstration servait de repli. Elle s'affichait donc à
   * chaque lancement tant que `/moi` n'avait pas répondu — soit jusqu'à
   * quarante secondes quand l'hébergement gratuit doit réveiller le serveur —
   * et le couple voyait « 2 470 jours depuis 2019 » avant de voir sa vraie
   * durée. Corriger la date ne servait à rien : elle revenait à l'ouverture
   * suivante.
   *
   * Un repli inventé est pire qu'une absence : il se présente comme un fait.
   */
  const depuis = useSessionServeur((e) => e.depuis);
  const connecte = useSessionServeur((e) => e.etat === 'connecte');
  const rafraichirLeCouple = useSessionServeur((e) => e.rafraichirLeCouple);

  // La date vit sur le serveur et se change depuis l’autre téléphone.
  // Sans cette relecture, celui qui ne l’a pas saisie devait redémarrer
  // l’application pour la voir arriver.
  useFocusEffect(
    useCallback(() => {
      if (connecte) void rafraichirLeCouple();
    }, [connecte, rafraichirLeCouple]),
  );
  const maintenant = new Date().toISOString();
  const photo = usePhotoDuCouple();

  const forme = [
    styles.surface,
    enTete ? styles.enTete : styles.carte,
    // De quoi voir la photo avant le texte.
    ...(enTete && photo ? [styles.avecPhoto] : []),
  ];
  const raccord = enTete ? { raccord: 'suite' as const, photo } : {};
  const changerLaPhoto = enTete ? <BoutonPhotoDuCouple /> : null;
  const portraits = (
    <View style={styles.portraits}>
      {partenaires.map((p, rang) => (
        <Pressable
          key={p.id}
          onPress={() =>
            router.push(p.id === moiId ? '/profil' : '/profil?de=autre')
          }
          accessibilityRole="button"
          accessibilityLabel={
            p.id === moiId ? 'Mon profil' : `Profil de ${p.prenom}`
          }
          style={rang > 0 && styles.second}
        >
          <Avatar partenaire={p} taille={58} surCouverture />
        </Pressable>
      ))}
    </View>
  );

  // Sans date connue, on le dit plutôt que d'inventer un chiffre.
  if (!depuis) {
    return (
      <Couverture style={forme} filigrane={250} {...raccord}>
        {changerLaPhoto}
        {portraits}
        <Texte variante="corps" style={styles.attente}>
          Ajoutez votre date dans « Notre espace » pour lancer le compteur.
        </Texte>
      </Couverture>
    );
  }

  const jours = joursEnsemble(depuis, maintenant);
  const jalon = prochainJalon(depuis, maintenant);

  // Part du chemin parcourue depuis le jalon précédent. Bornée : un jalon qui
  // vient d'être franchi donnerait sinon une barre vide ou débordante.
  const avancement = Math.min(1, Math.max(0.02, jours / jalon.jour));

  return (
    <Couverture style={forme} filigrane={250} {...raccord}>
      {changerLaPhoto}
      {portraits}

      <Texte
        variante="afficheXl"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.nombre}
      >
        {formaterJours(jours)}
      </Texte>
      <Texte variante="corps" style={styles.clair}>
        jours ensemble
      </Texte>
      <Texte variante="petit" style={styles.doux}>
        depuis le {dateLongue(depuis)}
      </Texte>

      <View style={styles.progression}>
        <View style={styles.rail}>
          <View style={[styles.jauge, { width: `${avancement * 100}%` }]} />
        </View>
        <View style={styles.legende}>
          <Texte variante="meta" style={styles.doux} numberOfLines={1}>
            Prochain cap : {jalon.libelle}
          </Texte>
          <Texte variante="meta" style={styles.doux} numberOfLines={1}>
            dans {jalon.joursRestants} {jalon.joursRestants > 1 ? 'jours' : 'jour'}
          </Texte>
        </View>
      </View>
    </Couverture>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  surface: {
    alignItems: 'center',
    paddingHorizontal: margeEcran,
    paddingBottom: espacements.lg,
  },
  enTete: {
    paddingTop: espacements.sm,
    borderBottomLeftRadius: rayons.xl,
    borderBottomRightRadius: rayons.xl,
  },
  avecPhoto: { paddingTop: 88 },
  carte: { paddingTop: espacements.lg, borderRadius: rayons.lg },
  portraits: { flexDirection: 'row' },
  // Les deux portraits se touchent, comme les deux moitiés du sceau.
  second: { marginLeft: -12 },
  nombre: {
    marginTop: espacements.xs,
    fontSize: 60,
    lineHeight: 66,
    color: colors.surCouverture,
    // Les chiffres elzéviriens de la serif montent et descendent : beaux dans
    // une phrase, bancals quand le nombre est seul.
    fontVariant: ['lining-nums'],
  },
  clair: { color: colors.surCouverture },
  doux: { color: colors.surCouvertureDoux },
  attente: {
    marginTop: espacements.md,
    textAlign: 'center',
    color: colors.surCouverture,
  },
  progression: {
    alignSelf: 'stretch',
    marginTop: espacements.lg,
    gap: espacements.xs,
  },
  rail: {
    height: 4,
    borderRadius: rayons.rond,
    overflow: 'hidden',
    backgroundColor: colors.surCouvertureVoile,
  },
  // L'or est réservé aux jalons : c'en est un.
  jauge: {
    height: '100%',
    borderRadius: rayons.rond,
    backgroundColor: palette.orClair,
  },
  legende: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: espacements.sm,
  },
}));
