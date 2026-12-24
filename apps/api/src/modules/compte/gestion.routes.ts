/**
 * Pôle ⑥ — ce que chacun gère seul sur son compte : mot de passe, adresse,
 * appareils connectés.
 *
 * Aucune de ces routes ne prend d'identifiant de personne : tout vient du
 * jeton. Il n'existe donc pas de façon de demander les appareils de l'autre.
 */
import { randomBytes } from 'node:crypto';
import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
  preHandlerHookHandler,
} from 'fastify';
import {
  LONGUEUR_CODE,
  LONGUEUR_MOT_DE_PASSE_MIN,
  codeDepuisAlea,
  expirationReinitialisation,
  formaterCode,
  motDePasseAcceptable,
  normaliserCode,
  verifierLaDemande,
} from '@lonlonbenu/shared';
import type { DepotOAuth } from '../../securite/oauth/depotOAuth.ts';
import {
  normaliserCourriel,
  type ServeurAutorisation,
} from '../../securite/oauth/serveurAutorisation.ts';
import type { Courrier, Message } from '../courrier/courrier.ts';
import {
  empreinteDe,
  memeEmpreinte,
  messageDeRefus,
} from '../courrier/motDePasse.routes.ts';
import { creerFreinEssais } from './essais.ts';
import type { ServiceSessions } from './sessions.service.ts';

const FORME_COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LONGUEUR_MAX_COURRIEL = 254;

const avecCode = (code: string): Omit<Message, 'destinataire'> => ({
  sujet: 'Votre code LONLONBENU',
  corps: [
    'Vous avez demandé à utiliser cette adresse pour votre compte LONLONBENU.',
    '',
    `Votre code : ${formaterCode(code)}`,
    '',
    'Il est valable trente minutes et ne sert qu’une fois.',
    '',
    'Si cette demande ne vient pas de vous, il n’y a rien à faire.',
  ].join('\n'),
});

const ADRESSE_DEJA_PRISE: Omit<Message, 'destinataire'> = {
  sujet: 'Votre adresse et LONLONBENU',
  corps: [
    'Une demande vient d’être faite pour rattacher cette adresse à un compte',
    'LONLONBENU. Elle sert déjà à un autre compte : rien n’a été changé.',
    '',
    'Si cette demande ne vient pas de vous, il n’y a rien à faire.',
  ].join('\n'),
};

const ADRESSE_CHANGEE: Omit<Message, 'destinataire'> = {
  sujet: 'L’adresse de votre compte a changé',
  corps: [
    'Votre compte LONLONBENU utilise désormais une autre adresse. Celle-ci ne',
    'permet plus de s’y connecter.',
    '',
    'Si ce changement ne vient pas de vous, ouvrez LONLONBENU sur votre',
    'téléphone et changez votre mot de passe : les autres appareils seront',
    'déconnectés.',
  ].join('\n'),
};

export function enregistrerRoutesGestionCompte(
  app: FastifyInstance,
  autorisation: ServeurAutorisation,
  depotOAuth: DepotOAuth,
  sessions: ServiceSessions,
  courrier: Courrier,
  authentifier: preHandlerHookHandler,
): void {
  const frein = creerFreinEssais();
  const avecCompte = { preHandler: authentifier };

  /**
   * Redemande le mot de passe. Rend faux après avoir répondu.
   *
   * 403 et non 401 : pour l'application, 401 veut dire « jeton périmé », et
   * elle renouvellerait sa session pour rejouer le même mauvais mot de passe.
   */
  async function motDePasseConfirme(
    compteId: string,
    motDePasse: string,
    reponse: FastifyReply,
  ): Promise<boolean> {
    if (frein.bloque(compteId)) {
      await reponse.code(429).send({
        motif: 'trop_d_essais',
        message: 'Trop de tentatives. Réessayez dans un quart d’heure.',
      });
      return false;
    }
    if (!(await autorisation.motDePasseCorrect(compteId, motDePasse))) {
      frein.noterUnEchec(compteId);
      await reponse.code(403).send({
        motif: 'mot_de_passe_incorrect',
        message: 'Ce n’est pas votre mot de passe actuel.',
      });
      return false;
    }
    frein.oublier(compteId);
    return true;
  }

  /**
   * La session du jeton, ou 401 si le jeton est d'avant qu'elle n'y figure.
   * L'application renouvelle alors son jeton et rejoue : sans savoir quel est
   * « cet appareil », on le déconnecterait avec les autres.
   */
  async function sessionConnue(
    requete: FastifyRequest,
    reponse: FastifyReply,
  ): Promise<string | undefined> {
    const session = requete.identite!.session;
    if (!session) await reponse.code(401).send({ motif: 'session_a_renouveler' });
    return session;
  }

  app.get('/moi/compte', avecCompte, async (requete, reponse) => {
    const compte = await depotOAuth.comptes.parId(requete.identite!.partenaireId);
    if (!compte) return reponse.code(404).send({ motif: 'compte_introuvable' });
    return { courriel: compte.courriel };
  });

  // ------------------------------------------------------------ mot de passe

  // POST et non PUT : la clé d'idempotence ne couvre que les POST, et rejouer
  // ce changement après un délai dépassé refuserait l'ancien mot de passe.
  app.post('/moi/mot-de-passe', avecCompte, async (requete, reponse) => {
    const corps = requete.body as
      { actuel?: unknown; nouveau?: unknown } | undefined;
    if (typeof corps?.actuel !== 'string' || typeof corps.nouveau !== 'string') {
      return reponse.code(400).send({ motif: 'champs_manquants' });
    }
    const session = await sessionConnue(requete, reponse);
    if (!session) return reponse;

    if (!motDePasseAcceptable(corps.nouveau)) {
      return reponse.code(400).send({
        motif: 'mot_de_passe_trop_court',
        message: `${LONGUEUR_MOT_DE_PASSE_MIN} caractères au minimum — c’est ce qui protège tout le reste.`,
      });
    }

    const compteId = requete.identite!.partenaireId;
    if (!(await motDePasseConfirme(compteId, corps.actuel, reponse)))
      return reponse;

    await autorisation.remplacerLeMotDePasse(compteId, corps.nouveau);
    // Un code de réinitialisation encore en circulation rouvrirait le compte.
    await depotOAuth.reinitialisations.invaliderPour(
      compteId,
      new Date().toISOString(),
    );
    return { fermees: await sessions.fermerLesAutres(compteId, session) };
  });

  // ----------------------------------------------------------------- adresse

  /**
   * Première étape : le mot de passe, puis un code à la **nouvelle** adresse.
   * Sans lui, une faute de frappe enfermerait la personne hors de son compte.
   *
   * La réponse est la même si l'adresse sert déjà : c'est le courriel qui le
   * dit, à la seule personne qui peut le lire.
   */
  app.post('/moi/courriel/demandes', avecCompte, async (requete, reponse) => {
    const corps = requete.body as
      { motDePasse?: unknown; courriel?: unknown } | undefined;
    if (
      typeof corps?.motDePasse !== 'string' ||
      typeof corps.courriel !== 'string'
    ) {
      return reponse.code(400).send({ motif: 'champs_manquants' });
    }

    const courriel = normaliserCourriel(corps.courriel);
    if (!FORME_COURRIEL.test(courriel) || courriel.length > LONGUEUR_MAX_COURRIEL) {
      return reponse.code(400).send({
        motif: 'courriel_invalide',
        message: 'Cette adresse semble incomplète.',
      });
    }

    const compteId = requete.identite!.partenaireId;
    if (!(await motDePasseConfirme(compteId, corps.motDePasse, reponse)))
      return reponse;

    const compte = await depotOAuth.comptes.parId(compteId);
    if (compte?.courriel === courriel) {
      return reponse.code(400).send({
        motif: 'meme_courriel',
        message: 'C’est déjà votre adresse.',
      });
    }

    const demandeeLe = new Date().toISOString();
    const code = codeDepuisAlea(randomBytes(LONGUEUR_CODE));
    await depotOAuth.changementsCourriel.enregistrer({
      compteId,
      empreinte: empreinteDe(code),
      courriel,
      demandeeLe,
      expireLe: expirationReinitialisation(demandeeLe),
      essais: 0,
    });

    const dejaPrise = await autorisation.compteExiste(courriel);
    try {
      await courrier.envoyer({
        destinataire: courriel,
        ...(dejaPrise ? ADRESSE_DEJA_PRISE : avecCode(code)),
      });
    } catch (erreur) {
      requete.log.error(
        { err: erreur },
        'code de changement d’adresse non expédié',
      );
      return reponse.code(502).send({ motif: 'courriel_non_expedie' });
    }
    return reponse.code(202).send({ courriel });
  });

  app.post('/moi/courriel', avecCompte, async (requete, reponse) => {
    const corps = requete.body as { code?: unknown } | undefined;
    if (typeof corps?.code !== 'string' || !corps.code) {
      return reponse.code(400).send({ motif: 'champs_manquants' });
    }

    const compteId = requete.identite!.partenaireId;
    const attendu = await depotOAuth.changementsCourriel.pour(compteId);
    const verdict = verifierLaDemande(
      attendu,
      !!attendu &&
        memeEmpreinte(attendu.empreinte, empreinteDe(normaliserCode(corps.code))),
    );
    if (!attendu || !verdict.ok) {
      const motif = verdict.ok ? 'introuvable' : verdict.motif;
      if (attendu && motif === 'code_incorrect') {
        await depotOAuth.changementsCourriel.enregistrer({
          ...attendu,
          essais: attendu.essais + 1,
        });
      }
      return reponse.code(400).send({ motif, message: messageDeRefus(motif) });
    }

    // L'adresse a pu être prise entre la demande et le code.
    if (await autorisation.compteExiste(attendu.courriel)) {
      return reponse.code(409).send({
        motif: 'courriel_deja_pris',
        message: 'Cette adresse sert déjà à un autre compte.',
      });
    }

    const ancien = await depotOAuth.comptes.parId(compteId);
    if (!ancien) return reponse.code(404).send({ motif: 'compte_introuvable' });

    const maintenant = new Date().toISOString();
    await autorisation.remplacerLeCourriel(compteId, attendu.courriel);
    await depotOAuth.changementsCourriel.enregistrer({
      ...attendu,
      utiliseeLe: maintenant,
    });
    // Un code de mot de passe parti vers l'ancienne adresse ne vaut plus rien.
    await depotOAuth.reinitialisations.invaliderPour(compteId, maintenant);

    try {
      await courrier.envoyer({
        destinataire: ancien.courriel,
        ...ADRESSE_CHANGEE,
      });
    } catch (erreur) {
      // Le changement a eu lieu : annoncer un échec serait faux.
      requete.log.error({ err: erreur }, 'avis à l’ancienne adresse non expédié');
    }
    return { courriel: attendu.courriel };
  });

  // --------------------------------------------------------------- appareils

  app.get('/moi/sessions', avecCompte, async (requete, reponse) => {
    const session = await sessionConnue(requete, reponse);
    if (!session) return reponse;
    return {
      sessions: await sessions.lister(requete.identite!.partenaireId, session),
    };
  });

  app.delete('/moi/sessions', avecCompte, async (requete, reponse) => {
    const session = await sessionConnue(requete, reponse);
    if (!session) return reponse;
    return {
      fermees: await sessions.fermerLesAutres(
        requete.identite!.partenaireId,
        session,
      ),
    };
  });

  app.delete('/moi/sessions/:session', avecCompte, async (requete, reponse) => {
    const { session } = requete.params as { session: string };
    const fermee = await sessions.fermer(requete.identite!.partenaireId, session);
    if (!fermee) return reponse.code(404).send({ motif: 'introuvable' });
    return reponse.code(204).send();
  });
}
