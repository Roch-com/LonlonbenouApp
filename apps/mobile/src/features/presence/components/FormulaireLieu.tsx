import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { STATUTS } from '@lonlonbenu/shared';
import { Bouton, Champ, Puce, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import {
  LIEUX_SUGGERES,
  RAYON_PAR_DEFAUT_M,
  type LieuFavori,
} from '../stores/lieuxStore';

/** Trois tailles : l'immeuble, le quartier proche, un campus. */
const RAYONS_M = [100, 200, 500];

interface Props {
  /** Présent : on corrige. Absent : on enregistre l'endroit où l'on est. */
  lieu?: LieuFavori;
  /** Faux tant qu'aucune position n'a été relevée. */
  possible?: boolean;
  onValider: (lieu: {
    nom: string;
    statut?: string | undefined;
    rayonM: number;
  }) => void;
  onFermer: () => void;
}

/** Le même formulaire pour enregistrer un lieu et pour le corriger. */
export function FormulaireLieu({
  lieu,
  possible = true,
  onValider,
  onFermer,
}: Props) {
  const [nom, setNom] = useState(lieu?.nom ?? '');
  const [statut, setStatut] = useState(lieu?.statut);
  const [rayonM, setRayonM] = useState(lieu?.rayonM ?? RAYON_PAR_DEFAUT_M);

  return (
    <View style={styles.champs}>
      {possible ? null : (
        <Texte variante="petit">En attente d’un premier relevé de position…</Texte>
      )}

      {lieu ? null : (
        <View style={styles.puces}>
          {LIEUX_SUGGERES.map((suggestion) => (
            <Puce
              key={suggestion.nom}
              libelle={suggestion.nom}
              active={nom === suggestion.nom}
              onPress={() => {
                setNom(suggestion.nom);
                setStatut(suggestion.statut);
              }}
            />
          ))}
        </View>
      )}

      <Champ
        etiquette="Nom du lieu"
        value={nom}
        onChangeText={setNom}
        placeholder="Maison, Travail…"
      />

      {/* Un second toucher le retire : un lieu peut n'avoir aucun statut. */}
      <Texte variante="meta">Statut à l’arrivée (facultatif)</Texte>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.defilement}
      >
        {STATUTS.map((s) => (
          <Puce
            key={s.code}
            libelle={s.libelle}
            emoji={s.emoji}
            active={statut === s.code}
            onPress={() => setStatut(statut === s.code ? undefined : s.code)}
          />
        ))}
      </ScrollView>

      <Texte variante="meta">Autour de ce point</Texte>
      <View style={styles.puces}>
        {RAYONS_M.map((m) => (
          <Puce
            key={m}
            libelle={`${m} m`}
            active={rayonM === m}
            onPress={() => setRayonM(m)}
          />
        ))}
      </View>

      <Bouton
        libelle="Enregistrer"
        disabled={!possible || !nom.trim()}
        onPress={() => {
          onValider({ nom, statut, rayonM });
          onFermer();
        }}
      />
      <Bouton libelle="Annuler" ton="discret" onPress={onFermer} />
    </View>
  );
}

const styles = StyleSheet.create({
  champs: { marginTop: espacements.md, gap: espacements.sm },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espacements.xs },
  defilement: { gap: espacements.xs, paddingRight: espacements.md },
});
