import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  LONGUEUR_MAX_MOT,
  LONGUEUR_MAX_PRENOM,
  type Theme,
} from '@lonlonbenu/shared';
import {
  Avatar,
  Bouton,
  Carte,
  Champ,
  ChampDate,
  EnTete,
  Texte,
} from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';
import { usePortrait } from '@/lib/portraits';
import { dateLongue } from '@/lib/temps';
import { useHydratation } from '@/lib/useHydratation';
import { useAnniversaireAgenda } from '../hooks/useAnniversaireAgenda';
import { ChoixPortrait } from '../components/ChoixPortrait';
import { LigneInterrupteur } from '../components/LigneInterrupteur';
import { PortraitEnGrand } from '../components/PortraitEnGrand';
import { useProfil } from '../stores/profilStore';
import { useAutre, useMoi } from '../stores/sessionStore';
import { useSessionServeur } from '../stores/sessionServeurStore';

const TAILLE = 144;

/**
 * Pôle ⑥ — un profil : le mien, ou celui de l'autre (`/profil?de=autre`).
 *
 * Les deux montrent la même chose, dans les mêmes conditions. Seule différence :
 * on n'écrit que sur le sien.
 */
export function ProfilEcran() {
  const { de } = useLocalSearchParams<{ de?: string }>();
  // Le formulaire part de ce qui est enregistré : il attend que ce soit relu.
  const pret = useHydratation(useProfil);

  // Rattrape un changement que le canal aurait manqué.
  useEffect(() => {
    if (pret) void useProfil.getState().synchroniser();
  }, [pret]);

  if (de === 'autre') return <ProfilDeLAutre />;
  return pret ? (
    <MonProfil />
  ) : (
    <EcranModale section="Mon profil" retour>
      {null}
    </EcranModale>
  );
}

function ProfilDeLAutre() {
  const autre = useAutre();
  const image = usePortrait(autre.id);
  const { anniversaire, mot } = useProfil((e) => e.autre);
  const [enGrand, setEnGrand] = useState(false);

  return (
    <EcranModale section="Profil" retour>
      <EnTete titre={autre.prenom} />

      <View style={styles.portrait}>
        <Pressable
          onPress={() => setEnGrand(true)}
          disabled={!image}
          accessibilityRole={image ? 'button' : 'image'}
          accessibilityLabel={
            image
              ? `Voir la photo de ${autre.prenom} en grand`
              : `${autre.prenom}, sans photo`
          }
        >
          <Avatar partenaire={autre} taille={TAILLE} />
        </Pressable>
        {mot ? (
          <Texte variante="corps" style={styles.mot}>
            « {mot} »
          </Texte>
        ) : null}
      </View>

      {anniversaire ? (
        <Carte>
          <Texte variante="surtitre">Anniversaire</Texte>
          <Texte variante="corps" style={styles.valeur}>
            {dateLongue(anniversaire)}
          </Texte>
        </Carte>
      ) : null}

      {image ? (
        <PortraitEnGrand
          visible={enGrand}
          image={image}
          prenom={autre.prenom}
          onFermer={() => setEnGrand(false)}
        />
      ) : null}
    </EcranModale>
  );
}

function MonProfil() {
  const moi = useMoi();
  const fiche = useProfil((e) => e.moi);
  const enAttente = useProfil((e) => Object.keys(e.aPublier).length > 0);
  const modifier = useProfil((e) => e.modifier);
  const agenda = useAnniversaireAgenda();
  const relies = useSessionServeur((e) => !!e.coupleId);

  const [prenom, setPrenom] = useState(moi.prenom);
  const [anniversaire, setAnniversaire] = useState(fiche.anniversaire ?? '');
  const [mot, setMot] = useState(fiche.mot ?? '');

  // Ce que le serveur rapporte remplace la saisie seulement s'il a changé.
  useEffect(() => setPrenom(moi.prenom), [moi.prenom]);
  useEffect(() => setAnniversaire(fiche.anniversaire ?? ''), [fiche.anniversaire]);
  useEffect(() => setMot(fiche.mot ?? ''), [fiche.mot]);

  const change =
    prenom.trim() !== moi.prenom ||
    anniversaire !== (fiche.anniversaire ?? '') ||
    mot.trim() !== (fiche.mot ?? '');

  return (
    <EcranModale retour>
      <EnTete titre="Mon profil" />

      <ChoixPortrait taille={TAILLE} />

      <Carte>
        <View style={styles.champs}>
          <Champ
            etiquette="Prénom"
            value={prenom}
            onChangeText={setPrenom}
            maxLength={LONGUEUR_MAX_PRENOM}
            autoCapitalize="words"
            accessibilityLabel="Prénom"
          />
          <View>
            <ChampDate
              etiquette="Anniversaire"
              valeur={anniversaire}
              onChanger={setAnniversaire}
              placeholder="Facultatif"
              maximum={new Date()}
            />
            {anniversaire ? (
              <Pressable
                onPress={() => setAnniversaire('')}
                accessibilityRole="button"
                accessibilityLabel="Retirer mon anniversaire"
                style={styles.retirer}
              >
                <Texte variante="petit">Retirer</Texte>
              </Pressable>
            ) : null}
          </View>
          <Champ
            etiquette="Un mot sur moi"
            value={mot}
            onChangeText={setMot}
            placeholder="Facultatif"
            maxLength={LONGUEUR_MAX_MOT}
            multiline
            accessibilityLabel="Un mot sur moi"
          />
        </View>
      </Carte>

      <Bouton
        libelle="Enregistrer"
        disabled={!change || !prenom.trim()}
        onPress={() => {
          agenda.suivre(prenom.trim(), anniversaire);
          modifier(prenom, { anniversaire, mot });
        }}
      />

      {agenda.disponible ? (
        <Carte compacte>
          <LigneInterrupteur
            libelle="Anniversaire dans votre agenda"
            detail="Avec un rappel trois jours avant. L’année n’y figure pas."
            actif={agenda.actif}
            desactive={agenda.enCours}
            onChanger={agenda.basculer}
          />
        </Carte>
      ) : null}

      <Texte variante="meta" style={styles.mention}>
        {!relies
          ? 'Gardé sur ce téléphone jusqu’à ce que vous soyez reliés.'
          : enAttente
            ? 'En attente d’envoi.'
            : 'Visible de vous deux seuls.'}
      </Texte>
    </EcranModale>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  portrait: {
    alignItems: 'center',
    gap: espacements.md,
    paddingVertical: espacements.md,
  },
  mot: { textAlign: 'center', fontStyle: 'italic' },
  valeur: { marginTop: espacements.xs },
  champs: { gap: espacements.md },
  retirer: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: espacements.xs,
  },
  mention: { textAlign: 'center' },
}));
