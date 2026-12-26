import { useState } from 'react';
import { View } from 'react-native';
import type {
  ContenuSouvenir,
  Initiative,
  Projet,
  SorteSouvenir,
  Souvenir,
  Theme,
} from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Bouton, Champ, ChampDate, Puce, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useViePratique } from '@/features/vie-pratique/stores/viePratiqueStore';
import { useSouvenirs } from '../stores/souvenirsStore';
import type { MediaChoisi } from '../services/photos';
import { ChoixPhotos } from './ChoixPhotos';

const aujourdhui = () => new Date().toISOString().slice(0, 10);

export interface SaisieSouvenir {
  jour: string;
  titre: string;
  note?: string | undefined;
  origine?: ContenuSouvenir['origine'];
  /** Photos déjà rangées, à retirer. */
  retirees: readonly string[];
  /** Fichiers de ce téléphone, à ajouter. */
  ajoutees: readonly MediaChoisi[];
}

interface Props {
  sorte: SorteSouvenir;
  /** Présent : on corrige. Absent : on ajoute. */
  souvenir?: Souvenir;
  /** Ce qu'il adviendra de la position, pour un lieu qu'on ajoute. */
  mention?: string;
  /** Rend faux si rien n'est parti : la saisie reste alors en place. */
  onValider: (saisie: SaisieSouvenir) => Promise<boolean>;
  onFermer: () => void;
}

/**
 * Le même formulaire pour garder un souvenir et pour le corriger.
 *
 * ## Le rattachement, facultatif
 *
 * Le §8.15 veut l'album « organisé par projets, initiatives et dates clés ».
 * Un souvenir peut donc pointer vers un projet ou une sortie — sans y être
 * obligé : la plupart des moments qu'on garde n'appartiennent à rien d'autre
 * qu'à eux-mêmes, et exiger un classement ferait renoncer à les noter.
 *
 * ## La date passe par le sélecteur
 *
 * Un souvenir se saisit souvent des jours après coup. Le sélecteur évite la
 * corvée du format et interdit les dates futures : on n'enregistre pas un
 * souvenir de quelque chose qui n'a pas eu lieu.
 */
export function FormulaireSouvenir({
  sorte,
  souvenir,
  mention,
  onValider,
  onFermer,
}: Props) {
  const photosPossibles = useSouvenirs((e) => e.photosPossibles);
  const progres = useSouvenirs((e) => e.progres);
  const projets = useViePratique((e) => e.projets);
  const initiatives = useViePratique((e) => e.initiatives);

  const [titre, setTitre] = useState(souvenir?.contenu.titre ?? '');
  const [note, setNote] = useState(souvenir?.contenu.note ?? '');
  const [jour, setJour] = useState(souvenir?.jour ?? aujourdhui());
  const [origine, setOrigine] = useState(souvenir?.contenu.origine);
  const [retirees, setRetirees] = useState<string[]>([]);
  const [ajoutees, setAjoutees] = useState<MediaChoisi[]>([]);
  const [enCours, setEnCours] = useState(false);

  const existantes = (souvenir?.photos ?? []).filter((p) => !retirees.includes(p));
  const pourUnLieu = sorte === 'lieu';

  const valider = async () => {
    setEnCours(true);
    const ok = await onValider({
      jour,
      titre: titre.trim(),
      note: note.trim() || undefined,
      origine,
      retirees,
      ajoutees,
    });
    setEnCours(false);
    if (ok) onFermer();
  };

  return (
    <View style={styles.champs}>
      <Champ
        etiquette={pourUnLieu ? 'Quel endroit ?' : 'Quoi ?'}
        value={titre}
        onChangeText={setTitre}
        placeholder={pourUnLieu ? 'La plage de Lomé…' : 'Notre premier voyage…'}
      />

      <ChampDate
        etiquette="Quand ?"
        valeur={jour}
        onChanger={setJour}
        // On n'enregistre pas le souvenir de ce qui n'a pas eu lieu.
        maximum={new Date()}
      />

      <Champ
        etiquette="Un mot (facultatif)"
        value={note}
        onChangeText={setNote}
        multiline
      />

      {photosPossibles ? (
        <ChoixPhotos
          choisies={ajoutees}
          onChanger={setAjoutees}
          existantes={existantes}
          onRetirerExistante={(id) => setRetirees((r) => [...r, id])}
          fige={enCours}
        />
      ) : null}

      <Rattachement
        projets={projets}
        initiatives={initiatives}
        initial={souvenir?.contenu.origine}
        choisi={origine}
        onChoisir={setOrigine}
      />

      {mention ? <Texte variante="meta">{mention}</Texte> : null}

      <Bouton
        libelle={souvenir ? 'Enregistrer' : 'Garder ce souvenir'}
        enCours={enCours}
        disabled={!titre.trim()}
        onPress={() => void valider()}
      />
      {progres ? <Texte variante="meta">{progres}…</Texte> : null}
      <Bouton
        libelle="Annuler"
        ton="discret"
        disabled={enCours}
        onPress={onFermer}
      />
    </View>
  );
}

/**
 * Rattachement facultatif à un projet ou une sortie.
 *
 * Ne s'affiche pas quand il n'y a rien à quoi rattacher : proposer une liste
 * vide donnerait l'impression qu'il manque quelque chose à remplir.
 *
 * Un second appui sur le même choix le retire — sans quoi un rattachement posé
 * par erreur ne se déferait qu'en fermant le formulaire.
 */
function Rattachement({
  projets,
  initiatives,
  initial,
  choisi,
  onChoisir,
}: {
  projets: readonly Projet[];
  initiatives: readonly Initiative[];
  /** Déjà posé : reste proposé même si le projet a été archivé depuis. */
  initial: ContenuSouvenir['origine'];
  choisi: ContenuSouvenir['origine'];
  onChoisir: (origine: ContenuSouvenir['origine']) => void;
}) {
  const dejaPose = (sorte: 'projet' | 'initiative', id: string) =>
    initial?.sorte === sorte && initial.id === id;
  const ouverts = projets.filter((p) => !p.archiveLe || dejaPose('projet', p.id));
  const vecues = initiatives.filter(
    (i) => i.etat === 'vecue' || dejaPose('initiative', i.id),
  );
  if (ouverts.length === 0 && vecues.length === 0) return null;

  const basculer = (sorte: 'projet' | 'initiative', id: string) =>
    onChoisir(
      choisi?.sorte === sorte && choisi.id === id ? undefined : { sorte, id },
    );

  return (
    <View style={styles.rattachement}>
      <Texte variante="meta">Lié à (facultatif)</Texte>
      <View style={styles.puces}>
        {ouverts.map((projet) => (
          <Puce
            key={projet.id}
            libelle={projet.titre}
            active={choisi?.sorte === 'projet' && choisi.id === projet.id}
            onPress={() => basculer('projet', projet.id)}
          />
        ))}
        {vecues.map((initiative) => (
          <Puce
            key={initiative.id}
            libelle={initiative.titre}
            active={choisi?.sorte === 'initiative' && choisi.id === initiative.id}
            onPress={() => basculer('initiative', initiative.id)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  champs: { gap: espacements.sm, marginTop: espacements.md },
  rattachement: { gap: espacements.xs },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espacements.xs },
}));
