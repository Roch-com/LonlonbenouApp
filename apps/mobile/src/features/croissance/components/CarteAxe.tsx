import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import {
  definitionImportance,
  definitionTheme,
  etatAxe,
  LIBELLES_ETAT_AXE,
  peutRetirerSaPart,
  peutSupprimerSeul,
  type AxeVisible,
  type NiveauImportance,
  type Partenaire,
  type ThemeAxe,
} from '@lonlonbenu/shared';
import {
  Bouton,
  Carte,
  Champ,
  FeuilleActions,
  Jeton,
  Texte,
  type ActionFeuille,
} from '@/components/ui';
import { BoutonActions } from '@/components/ui/BoutonActions';
import { espacements, rayons } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import { FormulaireAxe } from './FormulaireAxe';
import { PropositionEnAttente } from './PropositionEnAttente';

interface Props {
  axe: AxeVisible;
  autre: Partenaire;
  /** Aucune écriture possible : hors ligne, le serveur ne peut rien recevoir. */
  lectureSeule?: boolean;
  /** Rend faux si rien n'est parti : la saisie reste alors en place. */
  onContribuer: (ressenti: string, besoin: string) => Promise<boolean>;
  onModifier: (
    theme: ThemeAxe,
    titre: string,
    importance?: NiveauImportance,
  ) => Promise<boolean>;
  onRetirerMaPart: () => Promise<boolean>;
  /** Supprime, ou le propose si l'autre y a laissé quelque chose. */
  onSupprimer: () => Promise<boolean>;
  /** Supprime l'axe que personne d'autre n'a rempli. */
  onSupprimerSeul: () => boolean;
  onGarder: () => void;
  erreur?: string | undefined;
  onCloturer: () => void;
  onRouvrir: () => void;
  /** Reconnaître le progrès de l'autre (§8.5). Absent sur ses propres axes. */
  onReconnaitreProgres: () => void;
  /** Identifiant du lecteur, pour savoir qui a ouvert l'axe. */
  moiId?: string;
}

export function CarteAxe({
  axe,
  autre,
  lectureSeule,
  onContribuer,
  onModifier,
  onRetirerMaPart,
  onSupprimer,
  onSupprimerSeul,
  onGarder,
  erreur,
  onCloturer,
  onRouvrir,
  onReconnaitreProgres,
  moiId,
}: Props) {
  const theme = definitionTheme(axe.theme);
  const cloture = !!axe.clotureLe;
  const reconnaissances = axe.reconnaissances ?? [];
  const jaiReconnu = reconnaissances.some((r) => r.partenaireId === moiId);
  // §8.5 : « l'autre ne peut que reconnaître un progrès ». On ne se décerne
  // pas le sien — la valeur du geste tient à ce qu'il vient d'en face.
  const peutReconnaitre =
    !!moiId && axe.ouvertPar !== moiId && !jaiReconnu && !cloture;

  // Le serveur ne renvoie que ce que j'ai le droit de voir : ma contribution
  // est celle qu'il a marquée comme mienne, et s'il y en a une seconde, c'est
  // que le miroir est complet. Rien à recouper avec une identité locale.
  const mienne = axe.contributions.find((c) => c.estLaMienne);
  const sienne = axe.contributions.find((c) => !c.estLaMienne);

  const [ouverte, setOuverte] = useState(false);
  const [enEdition, setEnEdition] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [feuille, setFeuille] = useState(false);
  const [correction, setCorrection] = useState(false);
  const [ressenti, setRessenti] = useState(mienne?.ressenti ?? '');
  const [besoin, setBesoin] = useState(mienne?.besoin ?? '');

  const commencerEdition = () => {
    setRessenti(mienne?.ressenti ?? '');
    setBesoin(mienne?.besoin ?? '');
    setEnEdition(true);
    setOuverte(true);
  };

  const valider = async () => {
    setEnvoi(true);
    const ok = await onContribuer(ressenti, besoin);
    setEnvoi(false);
    if (ok) setEnEdition(false);
  };

  const ouvertParMoi = axe.ouvertPar === moiId;
  const seul = !!moiId && peutSupprimerSeul(axe, axe.lautreAContribue, moiId);

  const ouvrirLaFeuille = () => {
    setCorrection(false);
    setFeuille(true);
  };

  const actions: ActionFeuille[] = [
    {
      libelle: 'Modifier',
      icone: 'edit-2',
      onPress: () => {
        setCorrection(true);
        return false;
      },
    },
  ];
  // Seulement tant que personne ne l'a lue : après, elle se corrige.
  if (moiId && mienne && !axe.lautreAContribue && peutRetirerSaPart(axe, moiId)) {
    actions.push({
      libelle: 'Retirer ma part',
      icone: 'rotate-ccw',
      grave: true,
      question: `Retirer votre part de « ${axe.titre} » ?`,
      onPress: onRetirerMaPart,
    });
  }
  if (!axe.suppression) {
    actions.push(
      seul
        ? {
            libelle: 'Supprimer',
            icone: 'trash-2',
            grave: true,
            annulable: true,
            onPress: onSupprimerSeul,
          }
        : {
            libelle: 'Proposer de supprimer',
            icone: 'trash-2',
            grave: true,
            question: `Proposer de supprimer « ${axe.titre} » ?`,
            consequence: `Rien ne s’efface sans l’accord de ${autre.prenom}.`,
            onPress: onSupprimer,
          },
    );
  }

  return (
    <Carte>
      <View style={styles.rangeeTitre}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: ouverte }}
          onPress={() => setOuverte((o) => !o)}
          style={styles.touche}
        >
          <Jeton emoji={theme.emoji} />
          <Texte variante="titre" style={styles.titre}>
            {axe.titre}
          </Texte>
        </Pressable>
        {lectureSeule ? null : (
          <BoutonActions de={axe.titre} onPress={ouvrirLaFeuille} />
        )}
      </View>

      {/* Le titre porte déjà le bouton : un second, identique, encombrerait
          les lecteurs d'écran. */}
      <Pressable
        accessible={false}
        onPress={() => setOuverte((o) => !o)}
        style={styles.entete}
      >
        <Texte variante="meta">
          {theme.libelle} · ouvert {ilYA(axe.ouvertLe)}
          {axe.importance
            ? ` · ${definitionImportance(axe.importance).libelle.toLowerCase()}`
            : ''}
        </Texte>
        <View style={styles.badges}>
          {/* Clos, l'état et le résumé diraient deux fois la même chose. */}
          {[
            LIBELLES_ETAT_AXE[etatAxe(axe)],
            ...(axe.clotureLe ? [] : [resume(axe, autre.prenom)]),
          ].map((texte) => (
            <View key={texte} style={styles.badge}>
              <Texte variante="meta" style={styles.badgeTexte}>
                {texte}
              </Texte>
            </View>
          ))}
        </View>
      </Pressable>

      {axe.suppression ? (
        <PropositionEnAttente
          demande={axe.suppression}
          moiId={moiId}
          prenomAutre={autre.prenom}
          quoi="supprimer cet axe"
          desactive={lectureSeule}
          onAccepter={() => void onSupprimer()}
          onGarder={onGarder}
        />
      ) : null}

      <FeuilleActions
        visible={feuille}
        onFermer={() => setFeuille(false)}
        titre={axe.titre}
        actions={actions}
        titreFormulaire="Modifier l’axe"
        formulaire={
          correction ? (
            <FormulaireAxe
              axe={axe}
              avecImportance={ouvertParMoi}
              onValider={onModifier}
              onFermer={() => setFeuille(false)}
              erreur={erreur}
            />
          ) : undefined
        }
        erreur={erreur}
      />

      {ouverte ? (
        <View style={styles.corps}>
          {/* Mon côté — toujours accessible, toujours modifiable. */}
          <View style={styles.cote}>
            <Texte variante="surtitre">Mon côté</Texte>

            {enEdition ? (
              <View style={styles.formulaire}>
                <Champ
                  etiquette="Ce que je vis"
                  placeholder="Sans accuser : ce que je ressens."
                  value={ressenti}
                  onChangeText={setRessenti}
                  multiline
                />
                <Champ
                  etiquette="Ce dont j’aurais besoin"
                  placeholder="Une demande concrète, pas un reproche."
                  value={besoin}
                  onChangeText={setBesoin}
                  multiline
                />
                <Bouton
                  libelle={mienne ? 'Mettre à jour' : 'Déposer ma part'}
                  enCours={envoi}
                  onPress={() => void valider()}
                  disabled={!ressenti.trim() && !besoin.trim()}
                />
                <Bouton
                  libelle="Annuler"
                  ton="discret"
                  onPress={() => setEnEdition(false)}
                />
              </View>
            ) : mienne ? (
              <View style={styles.contenu}>
                <Texte variante="corps">{mienne.ressenti}</Texte>
                {mienne.besoin ? (
                  <Texte variante="corpsDoux" style={styles.besoin}>
                    Besoin : {mienne.besoin}
                  </Texte>
                ) : null}
                <Texte variante="meta">Déposé {ilYA(mienne.majLe)}</Texte>
                {!lectureSeule ? (
                  <Bouton
                    libelle="Modifier ma part"
                    ton="secondaire"
                    onPress={commencerEdition}
                  />
                ) : null}
              </View>
            ) : (
              <View style={styles.contenu}>
                <Texte variante="corpsDoux">
                  Vous n’avez pas encore écrit votre part.
                </Texte>
                {!lectureSeule ? (
                  <Bouton libelle="Écrire ma part" onPress={commencerEdition} />
                ) : null}
              </View>
            )}
          </View>

          {/* Le côté de l'autre — couvert tant que le miroir n'est pas complet. */}
          <View style={styles.cote}>
            <Texte variante="surtitre">Le côté de {autre.prenom}</Texte>

            {sienne ? (
              <View style={styles.contenu}>
                <Texte variante="corps">{sienne.ressenti}</Texte>
                {sienne.besoin ? (
                  <Texte variante="corpsDoux" style={styles.besoin}>
                    Besoin : {sienne.besoin}
                  </Texte>
                ) : null}
                <Texte variante="meta">Déposé {ilYA(sienne.majLe)}</Texte>
              </View>
            ) : (
              <View style={styles.couvert}>
                <Texte variante="corpsDoux">
                  {axe.lautreAContribue
                    ? `${autre.prenom} a écrit. Vous le découvrirez dès que vous aurez écrit aussi.`
                    : `${autre.prenom} n’a pas encore écrit.`}
                </Texte>
              </View>
            )}
          </View>

          {reconnaissances.length > 0 ? (
            <Texte variante="petit" style={styles.progres}>
              {jaiReconnu
                ? 'Vous avez reconnu un progrès sur cet axe.'
                : `${autre.prenom} a reconnu un progrès sur cet axe.`}
            </Texte>
          ) : null}

          {peutReconnaitre && !lectureSeule ? (
            <Bouton
              libelle="Reconnaître un progrès"
              ton="secondaire"
              onPress={onReconnaitreProgres}
            />
          ) : null}

          {axe.etat === 'complet' && !cloture && !lectureSeule ? (
            <Bouton
              libelle="Nous avons avancé, clôturer cet axe"
              ton="secondaire"
              onPress={onCloturer}
            />
          ) : null}
          {cloture && !lectureSeule ? (
            <Bouton libelle="Rouvrir cet axe" ton="discret" onPress={onRouvrir} />
          ) : null}
        </View>
      ) : null}
    </Carte>
  );
}

function resume(axe: AxeVisible, prenomAutre: string): string {
  if (axe.clotureLe) return 'Clôturé';
  switch (axe.etat) {
    case 'complet':
      return 'Vos deux parts sont visibles';
    case 'en_attente_de_lautre':
      return `En attente de ${prenomAutre}`;
    case 'en_attente_de_moi':
      return `${prenomAutre} a écrit · à vous`;
    default:
      return 'Personne n’a encore écrit';
  }
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  entete: { gap: espacements.xxs, marginTop: espacements.xxs },
  touche: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.sm,
  },
  rangeeTitre: { flexDirection: 'row', alignItems: 'center', gap: espacements.sm },
  titre: { flex: 1, minWidth: 0 },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacements.xs,
    marginTop: espacements.xs,
  },
  badge: {
    paddingVertical: espacements.xxs,
    paddingHorizontal: espacements.sm,
    borderRadius: rayons.rond,
    backgroundColor: colors.fondNuance,
  },
  progres: { color: colors.accent },
  badgeTexte: { color: colors.accentFonce },
  corps: {
    marginTop: espacements.lg,
    paddingTop: espacements.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.bordure,
    gap: espacements.lg,
  },
  cote: { gap: espacements.sm },
  formulaire: { gap: espacements.sm },
  contenu: { gap: espacements.sm },
  besoin: { fontStyle: 'italic' },
  couvert: {
    padding: espacements.md,
    borderRadius: rayons.md,
    backgroundColor: colors.fondNuance,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.bordure,
  },
}));
