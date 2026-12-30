// Textes du journal des saisies : ce qui a été ajouté, modifié ou supprimé, en une ligne.
// Jamais de coordonnées ici : une position modifiée est seulement signalée.
import { ETATS, OUI_NON, STATUTS_BOISEMENT, TAILLES } from './constantes.js';
import { libelleLieu, resumeObservation, texteJeunes, textePoussins } from './affichage.js';
import { formatDate } from './regles.js';

const liste = (v) => (v || []).join(', ');
const ouiNon = (v) => (v ? 'oui' : 'non');
const parmi = (choix) => (v) => choix[v] ?? v;

const CHAMPS_NID = {
	code: ['code'],
	commune: ['commune'],
	lieuDit: ['lieu-dit'],
	boisement: ['boisement'],
	statutBoisement: ['statut du boisement', parmi(STATUTS_BOISEMENT)],
	parcelle: ['parcelle'],
	arbre: ['arbre'],
	hauteurM: ['hauteur (m)'],
	taille: ['taille', parmi(TAILLES)],
	lierre: ['lierre', parmi(OUI_NON)],
	topographie: ['topographie'],
	orientation: ['orientation'],
	occupationDecouverte: ['occupation à la découverte', parmi(OUI_NON)],
	decouvreurs: ['découvert par', liste],
	dateDecouverte: ['découvert le', (v) => formatDate(v)],
	aControler: ['à contrôler en priorité', ouiNon],
	remarque: ['remarque']
};
const CHAMPS_OBSERVATION = {
	date: ['date', (v) => formatDate(v)],
	observateurs: ['observateurs', liste],
	espece: ['espèce'],
	indiceRepro: ['indice'],
	nonOccupe: ['nid non occupé', ouiNon],
	remarque: ['remarque']
};

const court = (t) => (t.length > 80 ? `${t.slice(0, 79)}…` : t);
const vide = (v) => v == null || v === '' || v === false || (Array.isArray(v) && !v.length);
const lignes = (...parties) => parties.filter(Boolean).join(' · ');

function differences(champs, avant, apres) {
	const res = [];
	for (const [k, [libelle, texte = String]] of Object.entries(champs)) {
		if (!(k in apres)) continue;
		const [a, b] = [avant?.[k], apres[k]];
		if ((vide(a) && vide(b)) || JSON.stringify(a) === JSON.stringify(b)) continue;
		const dire = (v) => (vide(v) && v !== false ? 'vide' : court(texte(v)));
		res.push(`${libelle} : ${dire(typeof b === 'boolean' ? Boolean(a) : a)} → ${dire(b)}`);
	}
	return res;
}

const effectif = (titre, a, b) => (a === b ? null : `${titre} : ${a ?? 'vide'} → ${b ?? 'vide'}`);
const texteEtat = (etat, commentaire) => `état : ${ETATS[etat]?.libelle ?? etat}${commentaire ? ` (${court(commentaire)})` : ''}`;
const dateObservation = (o) => (o.date ? `observation du ${formatDate(o.date)}` : `observation de ${o.annee}`);

export function detailNouveauNid(fiche, position) {
	return lignes(libelleLieu(fiche), texteEtat(fiche.etat), position ? null : 'sans position');
}

/** `deplace` : une nouvelle position est enregistrée ; `avaitPosition` : il y en avait déjà une */
export function detailModificationNid(avant, apres, deplace, avaitPosition) {
	return (
		lignes(...differences(CHAMPS_NID, avant, apres), deplace && (avaitPosition ? 'position déplacée' : 'position ajoutée')) ||
		'enregistré sans changement'
	);
}

export function detailEtat(avant, etat, commentaire) {
	const ancien = avant && ETATS[avant.etat]?.libelle;
	return `${ancien ? `${ancien} → ` : ''}${ETATS[etat]?.libelle ?? etat}${commentaire ? ` (${court(commentaire)})` : ''}`;
}

export function detailObservation(o, nouvelEtat) {
	return lignes(
		dateObservation(o),
		resumeObservation(o),
		o.remarque && `remarque : ${court(o.remarque)}`,
		nouvelEtat && texteEtat(nouvelEtat.etat, nouvelEtat.commentaire)
	);
}

export function detailModificationObservation(avant, apres) {
	const o = avant ?? apres;
	const changements = [
		...differences(CHAMPS_OBSERVATION, avant, apres),
		effectif(
			'poussins',
			textePoussins(avant?.nbPoussins, avant?.nbPoussinsPrecision),
			textePoussins(apres.nbPoussins, apres.nbPoussinsPrecision)
		),
		effectif(
			'jeunes',
			texteJeunes(avant?.nbJeunesEnvol, avant?.nbJeunesEnvolPrecision),
			texteJeunes(apres.nbJeunesEnvol, apres.nbJeunesEnvolPrecision)
		)
	];
	return lignes(dateObservation(o), lignes(...changements) || 'enregistrée sans changement');
}
