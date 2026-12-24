import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  definitionCategorieDepense,
  definitionDevise,
  depensesDuMois,
  equilibre,
  lectureBudget,
  montantLisible,
  NOMS_MOIS,
  parCategorie,
  type Theme,
} from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { BoutonAjout } from '@/components/chrome';
import { Bouton, Carte, EtatVide, Pictogramme, Texte } from '@/components/ui';
import { dateLongue, enTitre, jourLocal } from '@/lib/temps';
import { chrome, espacements, rayons } from '@/design/theme';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { usePersonnes } from '../hooks/usePersonnes';
import {
  useBudgetDuMois,
  useDepensesLisibles,
  useFinances,
  useReglesPartage,
} from '../stores/financesStore';
import { AjoutComptes, type SorteAjout } from './AjoutComptes';
import { Entree } from './Entree';
import { FicheBudget } from './FicheBudget';
import { FicheDepense } from './FicheDepense';
import { ReglagesFinances } from './ReglagesFinances';
import { SectionFactures } from './SectionFactures';

/** « 2026-01 » décalé d'autant de mois. */
function decalerMois(mois: string, pas: number): string {
  const total = Number(mois.slice(0, 4)) * 12 + Number(mois.slice(5, 7)) - 1 + pas;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/**
 * Pôle ③ — Finances partagées (§8.11).
 *
 * ## Ce que l'écran met en avant, et dans quel ordre
 *
 * Le solde d'abord, les totaux ensuite. C'est délibéré : ce qui aide un couple,
 * c'est de savoir combien l'un doit rendre à l'autre, pas de comparer qui a
 * dépensé le plus. Mettre les totaux individuels en tête ferait de cet écran un
 * tableau de comparaison, ce que le §8.8 refuse pour le score et qui serait
 * encore plus corrosif appliqué à l'argent.
 *
 * ## Le mot du solde
 *
 * « L'équilibre penche un peu » plutôt que « vous devez ». Il s'agit d'avances
 * faites l'un pour l'autre, pas d'une dette : la formulation doit rappeler que
 * c'est du même argent commun qu'il s'agit.
 */
export function SectionFinances() {
  const [coupleId, moiId] = useIdentifiants();
  const { moi, autre, tous, prenomDe } = usePersonnes();

  const reglages = useFinances((e) => e.reglages);
  const erreur = useFinances((e) => e.erreur);
  const basculerModule = useFinances((e) => e.basculerModule);
  const depenses = useDepensesLisibles();
  const regles = useReglesPartage();
  const budget = useBudgetDuMois();

  const [ajout, setAjout] = useState<SorteAjout>();
  const [ouverte, setOuverte] = useState<string>();
  const [budgetOuvert, setBudgetOuvert] = useState(false);
  /** Mois passés remontés depuis le mois courant. */
  const [recul, setRecul] = useState(0);

  const devise = definitionDevise(reglages.devise);
  const mois = decalerMois(jourLocal().slice(0, 7), -recul);

  const duMois = useMemo(
    () =>
      depensesDuMois(depenses, mois).sort((a, b) => b.jour.localeCompare(a.jour)),
    [depenses, mois],
  );
  const bilan = useMemo(
    () => equilibre(duMois, [tous[0].id, tous[1].id], regles),
    [duMois, tous, regles],
  );
  const totaux = useMemo(() => parCategorie(duMois), [duMois]);
  const totalDuMois = totaux.reduce((somme, t) => somme + t.total, 0);
  const lecture = recul === 0 ? lectureBudget(totalDuMois, budget) : undefined;

  if (!coupleId || !moiId) return null;

  const carteErreur = erreur ? (
    <Carte discrete>
      <Texte variante="petit" style={styles.erreur}>
        {erreur}
      </Texte>
    </Carte>
  ) : null;

  if (!reglages.actif) {
    return (
      <View style={styles.section}>
        <Carte>
          <Texte variante="surtitre">Nos comptes</Texte>
          <Texte variante="corpsDoux" style={styles.intro}>
            Vos dépenses communes, et qui a avancé quoi.
          </Texte>
          <Texte variante="meta" style={styles.intro}>
            Montants chiffrés, lisibles de vous deux seuls.
          </Texte>
          <View style={styles.actions}>
            <Bouton
              libelle="Activer nos comptes"
              ton="secondaire"
              onPress={() => void basculerModule(coupleId, moiId, true)}
            />
          </View>
        </Carte>
        {carteErreur}
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <BoutonAjout
        libelle="Ajouter à nos comptes"
        onPress={() => setAjout('depense')}
      />

      <View style={styles.ligne}>
        <Fleche
          sens="left"
          libelle="Mois précédent"
          onPress={() => setRecul((r) => r + 1)}
        />
        <Texte variante="sousTitre" style={styles.mois}>
          {enTitre(`${NOMS_MOIS[Number(mois.slice(5)) - 1]} ${mois.slice(0, 4)}`)}
        </Texte>
        <Fleche
          sens="right"
          libelle="Mois suivant"
          inactive={recul === 0}
          onPress={() => setRecul((r) => Math.max(0, r - 1))}
        />
      </View>

      {carteErreur}

      {duMois.length === 0 ? (
        <>
          <EtatVide icone="credit-card">Aucune dépense notée.</EtatVide>
          <Bouton
            libelle="Noter une dépense"
            ton="secondaire"
            onPress={() => setAjout('depense')}
          />
        </>
      ) : (
        <Carte>
          <Texte variante="surtitre">Où en est l’équilibre</Texte>
          {bilan.regularisation ? (
            <>
              <Texte variante="affiche" style={styles.solde}>
                {montantLisible(bilan.regularisation.montant, devise)}
              </Texte>
              <Texte variante="corpsDoux">
                {bilan.regularisation.de === moi.id
                  ? `Vous avez moins avancé que ${autre.prenom}.`
                  : `${autre.prenom} a moins avancé que vous.`}
              </Texte>
              <Texte variante="meta" style={styles.intro}>
                Des avances, pas une dette.
              </Texte>
            </>
          ) : (
            <Texte variante="corpsDoux" style={styles.intro}>
              Le compte est juste.
            </Texte>
          )}
        </Carte>
      )}

      <Carte>
        <Texte variante="surtitre">Total du mois</Texte>
        <Texte variante="sousTitre" style={styles.intro}>
          {montantLisible(totalDuMois, devise)}
        </Texte>

        {recul === 0 ? (
          <View style={styles.liste}>
            <Entree
              icone="target"
              titre={budget ? 'Budget du mois' : 'Fixer un budget'}
              {...(budget ? { valeur: montantLisible(budget, devise) } : {})}
              onOuvrir={() => setBudgetOuvert(true)}
            />
          </View>
        ) : null}

        {lecture ? (
          <View
            style={[styles.budget, lecture.etat === 'depasse' && styles.depasse]}
          >
            <Texte variante="petit">{lecture.lecture}</Texte>
          </View>
        ) : null}

        {totaux.length > 0 ? (
          <View style={styles.liste}>
            {totaux.map(({ categorie, total }) => (
              <View key={categorie} style={styles.ligne}>
                <Pictogramme
                  emoji={definitionCategorieDepense(categorie).emoji}
                  taille={20}
                />
                <Texte variante="corps" style={styles.ligneTexte}>
                  {definitionCategorieDepense(categorie).libelle}
                </Texte>
                <Texte variante="corps">{montantLisible(total, devise)}</Texte>
              </View>
            ))}
          </View>
        ) : null}
      </Carte>

      {duMois.length > 0 ? (
        <Carte>
          <Texte variante="surtitre">Le détail</Texte>
          <View style={styles.liste}>
            {duMois.map((depense) => {
              const payeur = prenomDe(depense.payePar);
              return (
                <Entree
                  key={depense.id}
                  emoji={definitionCategorieDepense(depense.categorie).emoji}
                  titre={depense.libelle}
                  valeur={montantLisible(depense.montant, devise)}
                  detail={`${dateLongue(depense.jour)}${
                    payeur ? ` · avancé par ${payeur}` : ''
                  }`}
                  onOuvrir={() => setOuverte(depense.id)}
                />
              );
            })}
          </View>
        </Carte>
      ) : null}

      <SectionFactures onAjouter={() => setAjout('facture')} />

      <ReglagesFinances />

      {ajout ? (
        <AjoutComptes depart={ajout} onFermer={() => setAjout(undefined)} />
      ) : null}
      {ouverte ? (
        <FicheDepense
          key={ouverte}
          id={ouverte}
          onFermer={() => setOuverte(undefined)}
        />
      ) : null}
      {budgetOuvert ? (
        <FicheBudget onFermer={() => setBudgetOuvert(false)} />
      ) : null}
    </View>
  );
}

function Fleche({
  sens,
  libelle,
  inactive = false,
  onPress,
}: {
  sens: 'left' | 'right';
  libelle: string;
  inactive?: boolean;
  onPress: () => void;
}) {
  const colors = useCouleurs();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={libelle}
      accessibilityState={{ disabled: inactive }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.fleche,
        pressed && styles.pressee,
        inactive && styles.inactive,
      ]}
    >
      <Feather name={`chevron-${sens}`} size={20} color={colors.texte} />
    </Pressable>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  section: { gap: espacements.md },
  intro: { marginTop: espacements.xs },
  solde: { marginTop: espacements.md },
  actions: { marginTop: espacements.lg },
  mois: { flex: 1, minWidth: 0, textAlign: 'center' },
  fleche: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressee: { backgroundColor: colors.effleurement },
  inactive: { opacity: 0.3 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espacements.sm },
  ligneTexte: { flex: 1, minWidth: 0 },
  liste: { marginTop: espacements.md, gap: espacements.md },
  budget: {
    marginTop: espacements.md,
    padding: espacements.md,
    borderRadius: rayons.md,
    backgroundColor: colors.fondNuance,
  },
  depasse: { backgroundColor: colors.tendresseDouce },
  erreur: { color: colors.tendresse },
}));
