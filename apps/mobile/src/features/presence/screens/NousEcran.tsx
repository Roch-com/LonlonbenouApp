import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useFocusEffect } from 'expo-router';
import { Bouton, Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { espacements } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import { ReglagePartage } from '@/features/reglages/components/ReglagePartage';
import {
  useAutre,
  useMoi,
  useSession,
} from '@/features/reglages/stores/sessionStore';
import { useNotifications } from '@/features/reglages/stores/notificationsStore';
import { ConsentementServeur } from '@/features/reglages/components/ConsentementServeur';
import {
  useNomEspace,
  useSessionServeur,
} from '@/features/reglages/stores/sessionServeurStore';
import { IdentiteEspace } from '@/features/reglages/components/IdentiteEspace';

/**
 * Pôle ⑥ — ce que le couple a en commun : son nom, sa date, ses partages. Le
 * compteur vit sur l'accueil, et là seulement.
 */
export function NousEcran() {
  const moi = useMoi();
  const autre = useAutre();
  const changerDePartenaire = useSession((e) => e.changerDePartenaire);
  const nomEspace = useNomEspace();
  const coupleId = useSessionServeur((e) => e.coupleId);
  const journal = useNotifications((e) => e.journal);
  const marquerLues = useNotifications((e) => e.marquerLues);

  // Le nom et la date se changent aussi depuis l'autre téléphone.
  const rafraichirLeCouple = useSessionServeur((e) => e.rafraichirLeCouple);
  const connecte = useSessionServeur((e) => e.etat === 'connecte');
  useFocusEffect(
    useCallback(() => {
      if (connecte) void rafraichirLeCouple();
    }, [connecte, rafraichirLeCouple]),
  );

  const mesNotifications = journal.filter((n) => n.destinataireId === moi.id);

  return (
    <EcranModale section="Notre espace">
      <EnTete titre={nomEspace} />

      <IdentiteEspace />

      <Carte>
        <Texte variante="surtitre">Ce que vous partagez</Texte>
        {/* Les trois partages vivent sur le serveur dès qu'un compte est
            relié : on affiche l'état qui fait autorité, jamais une copie
            locale. La position et le score étaient restés sur cette copie, si
            bien que chaque téléphone n'y voyait que son propre consentement et
            annonçait à tort que l'autre n'avait rien activé. */}
        <View style={styles.partages}>
          {(['position', 'activite', 'croissance', 'score'] as const).map(
            (module, index) => (
              <View key={module}>
                {index > 0 ? <View style={styles.separateur} /> : null}
                {coupleId ? (
                  <ConsentementServeur
                    coupleId={coupleId}
                    module={module}
                    prenomAutre={autre.prenom}
                  />
                ) : (
                  <ReglagePartage module={module} sansTitre={false} />
                )}
              </View>
            ),
          )}
        </View>
        <Texte variante="meta" style={styles.mention}>
          Il faut votre accord à tous les deux. Chaque changement vous est annoncé.
        </Texte>
      </Carte>

      <Carte>
        <Texte variante="surtitre">Ce qui a changé</Texte>
        {mesNotifications.length === 0 ? (
          <Texte variante="corpsDoux" style={styles.vide}>
            Rien de neuf.
          </Texte>
        ) : (
          <View style={styles.notifications}>
            {mesNotifications.slice(0, 8).map((n) => (
              <View key={n.id} style={styles.notification}>
                <Texte variante="corps">{n.texte}</Texte>
                <Texte variante="meta">
                  {ilYA(n.emiseLe)}
                  {n.remise !== 'envoyee' ? ` · ${n.raison}` : ''}
                </Texte>
              </View>
            ))}
          </View>
        )}
        {mesNotifications.length > 0 ? (
          <View style={styles.action}>
            <Bouton
              libelle="Marquer comme lu"
              ton="discret"
              onPress={() => marquerLues(moi.id)}
            />
          </View>
        ) : null}
      </Carte>

      {/* Outil de développement : il bascule l'identité locale, et n'a rien à
          faire dans l'application livrée. */}
      {__DEV__ ? (
        <Carte discrete>
          <Texte variante="surtitre">Test — couple pilote</Texte>
          <Texte variante="petit" style={styles.vide}>
            Bascule d’un partenaire à l’autre pour vérifier que chaque écran est
            bien symétrique. Absent de l’application livrée.
          </Texte>
          <View style={styles.action}>
            <Bouton
              libelle={`Passer sur ${autre.prenom}`}
              ton="secondaire"
              onPress={changerDePartenaire}
            />
          </View>
        </Carte>
      ) : null}
    </EcranModale>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  partages: { marginTop: espacements.md, gap: espacements.lg },
  separateur: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.bordure,
    marginBottom: espacements.lg,
  },
  mention: { marginTop: espacements.md },
  vide: { marginTop: espacements.sm },
  notifications: { marginTop: espacements.md, gap: espacements.md },
  notification: { gap: espacements.xxs },
  action: { marginTop: espacements.md },
}));
