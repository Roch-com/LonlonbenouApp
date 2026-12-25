import { useEffect } from 'react';
import { View } from 'react-native';
import type { AxeVisible, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useRouter } from 'expo-router';
import { Bouton, Carte, EtatVide, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import { ConsentementServeur } from '@/features/reglages/components/ConsentementServeur';
import {
  useSessionServeur,
  useServeurFaitAutorite,
} from '@/features/reglages/stores/sessionServeurStore';
import { usePartageServeurActif } from '@/features/reglages/stores/partagesServeurStore';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { CarteAxe } from './CarteAxe';
import { NouvelAxe } from './NouvelAxe';
import { useAxes } from '../stores/axesStore';

/**
 * Pôle ② — Axes de croissance. Première tranche adossée au serveur.
 *
 * Les axes n'existent que sur le serveur : c'est lui qui applique le miroir,
 * et lui seul décide de ce qui redescend. L'écran ne fait que rendre ce qu'il
 * reçoit, et dire honnêtement quand ce qu'il montre date d'avant.
 */
export function SectionAxes() {
  const router = useRouter();
  const autre = useAutre();

  const etat = useSessionServeur((e) => e.etat);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const actif = usePartageServeurActif('croissance');
  const connecte = useServeurFaitAutorite();

  const axes = useAxes((e) => e.axes);
  const chargement = useAxes((e) => e.chargement);
  const horsLigne = useAxes((e) => e.horsLigne);
  const erreur = useAxes((e) => e.erreur);
  const synchroniseeLe = useAxes((e) => e.synchroniseeLe);
  const charger = useAxes((e) => e.charger);
  const ouvrirAxe = useAxes((e) => e.ouvrirAxe);
  const contribuer = useAxes((e) => e.contribuer);
  const cloturer = useAxes((e) => e.cloturer);
  const reconnaitreProgres = useAxes((e) => e.reconnaitreProgres);
  const modifier = useAxes((e) => e.modifier);
  const retirerMaPart = useAxes((e) => e.retirerMaPart);
  const supprimer = useAxes((e) => e.supprimer);
  const supprimerSeul = useAxes((e) => e.supprimerSeul);
  const garder = useAxes((e) => e.garder);

  useEffect(() => {
    if (connecte && coupleId && partenaireId) {
      void charger(coupleId, partenaireId);
    }
  }, [connecte, coupleId, partenaireId, charger]);

  if (etat === 'anonyme') {
    return (
      <Carte>
        <Texte variante="titre">Vos axes, à deux</Texte>
        <Texte variante="corpsDoux" style={styles.intro}>
          Connectez-vous pour les partager avec {autre.prenom}.
        </Texte>
        <View style={styles.action}>
          <Bouton
            libelle="Se connecter"
            onPress={() => router.push('/connexion')}
          />
        </View>
      </Carte>
    );
  }

  if (etat === 'connecte' && !coupleId) {
    return (
      <Carte>
        <Texte variante="titre">Il manque {autre.prenom}</Texte>
        <Texte variante="corpsDoux" style={styles.intro}>
          Reliez vos comptes avec un code, une seule fois.
        </Texte>
        <View style={styles.action}>
          <Bouton
            libelle="Relier nos comptes"
            onPress={() => router.push('/appairage')}
          />
        </View>
      </Carte>
    );
  }

  if (!connecte) {
    return (
      <Carte discrete>
        <Texte variante="corpsDoux">Reprise de votre session…</Texte>
      </Carte>
    );
  }

  const enCours = axes.filter((a) => !a.clotureLe);
  const clotures = axes.filter((a) => a.clotureLe);

  const carte = (axe: AxeVisible) => (
    <CarteAxe
      key={axe.id}
      axe={axe}
      autre={autre}
      moiId={partenaireId}
      lectureSeule={horsLigne}
      erreur={erreur}
      onContribuer={(ressenti, besoin) =>
        contribuer(coupleId!, axe.id, ressenti, besoin)
      }
      onModifier={(theme, titre, importance) =>
        modifier(coupleId!, axe.id, theme, titre, importance)
      }
      onRetirerMaPart={() => retirerMaPart(coupleId!, axe.id)}
      onSupprimer={() => supprimer(coupleId!, axe.id)}
      onSupprimerSeul={() => supprimerSeul(coupleId!, partenaireId!, axe.id)}
      onGarder={() => void garder(coupleId!, axe.id)}
      onCloturer={() => void cloturer(coupleId!, axe.id, true)}
      onRouvrir={() => void cloturer(coupleId!, axe.id, false)}
      onReconnaitreProgres={() => void reconnaitreProgres(coupleId!, axe.id)}
    />
  );

  const consentement = (
    <Carte>
      <ConsentementServeur
        coupleId={coupleId!}
        module="croissance"
        prenomAutre={autre.prenom}
        onChange={() => void charger(coupleId!, partenaireId!)}
      />
    </Carte>
  );

  return (
    <View style={styles.section}>
      {/* Une fois accordé des deux côtés, le réglage laisse la place aux axes. */}
      {actif ? null : consentement}

      {horsLigne ? (
        <Carte discrete>
          <Texte variante="petit">
            Hors ligne{synchroniseeLe ? ` · à jour ${ilYA(synchroniseeLe)}` : ''}.
          </Texte>
        </Carte>
      ) : null}

      {erreur ? (
        <Carte discrete>
          <Texte variante="petit" style={styles.erreur}>
            {erreur}
          </Texte>
        </Carte>
      ) : null}

      {!horsLigne ? (
        <NouvelAxe
          prenomAutre={autre.prenom}
          erreur={erreur}
          onOuvrir={(theme, titre, importance) =>
            ouvrirAxe(coupleId!, theme, titre, importance)
          }
        />
      ) : null}

      {chargement && axes.length === 0 ? (
        <Carte discrete>
          <Texte variante="corpsDoux">Lecture des axes…</Texte>
        </Carte>
      ) : null}

      {!chargement && axes.length === 0 && !erreur ? (
        <EtatVide icone="compass">
          Un sujet que vous décidez de regarder à deux, sans reproche.
        </EtatVide>
      ) : null}

      {enCours.map(carte)}

      {clotures.length > 0 ? (
        <>
          <Texte variante="surtitre" style={styles.sousTitre}>
            Axes clôturés
          </Texte>
          {clotures.map(carte)}
        </>
      ) : null}

      {actif ? consentement : null}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  section: { gap: espacements.md },
  intro: { marginTop: espacements.xs },
  action: { marginTop: espacements.lg },
  sousTitre: { marginTop: espacements.md },
  erreur: { color: colors.tendresse },
}));
