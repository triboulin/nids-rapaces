// Toutes les écritures. Elles ne sont jamais attendues par l'interface : en mode hors ligne,
// la promesse ne se résout qu'au retour du réseau, alors que la donnée est déjà visible localement.
import { collection, doc, writeBatch, deleteField } from 'firebase/firestore';
import { db, auth } from './firebase.js';
import { attente } from './attente.svelte.js';
import { donnees } from './donnees.svelte.js';
import { aujourdhui } from './regles.js';
import { noterSaisie } from './journal.js';
import {
	detailEtat,
	detailModificationNid,
	detailModificationObservation,
	detailNouveauNid,
	detailObservation
} from './saisies.js';

const maintenant = () => new Date().toISOString();
const uid = () => auth.currentUser?.uid ?? null;
const journal = (type, nidId, detail, code = donnees.codeNid(nidId)) =>
	noterSaisie(donnees.profil, type, { id: nidId, code }, detail);

function nettoyer(obj) {
	const r = {};
	for (const [k, v] of Object.entries(obj)) {
		if (k.startsWith('_') || k === 'id') continue;
		r[k] = v === undefined ? null : v;
	}
	return r;
}

function entreeEtat(nidId, etat, commentaire, date) {
	return {
		nidId,
		etat,
		date: date || aujourdhui(),
		commentaire: commentaire || null,
		par: donnees.monNom,
		createdBy: uid(),
		createdAt: maintenant()
	};
}

function entreeObservation(obs) {
	return {
		...nettoyer(obs),
		createdBy: uid(),
		saisiPar: donnees.monNom,
		auteurImport: null,
		createdAt: maintenant(),
		updatedAt: maintenant(),
		updatedBy: uid()
	};
}

/** Création d'un nid (fiche + coordonnées + état initial, et première observation en option) ; son premier code devient son identifiant définitif */
export function creerNid(fiche, position, obs = null) {
	const b = writeBatch(db);
	const code = fiche.code;
	b.set(doc(db, 'nids', code), {
		...nettoyer(fiche),
		aCoordonnees: Boolean(position),
		etatDate: aujourdhui(),
		createdBy: uid(),
		saisiPar: donnees.monNom,
		auteurImport: null,
		createdAt: maintenant(),
		updatedAt: maintenant(),
		updatedBy: uid()
	});
	if (position) {
		b.set(doc(db, 'coords', code), { ...position, createdBy: uid(), updatedAt: maintenant() });
	}
	b.set(doc(collection(db, 'etats')), entreeEtat(code, fiche.etat, 'Création du nid'));
	if (obs) b.set(doc(collection(db, 'observations')), entreeObservation(obs));
	journal('nid_cree', code, () => detailNouveauNid(fiche, position), code);
	if (obs) journal('obs_creee', code, () => detailObservation(obs), code);
	return attente.suivre(b.commit(), `Nouveau nid ${code}`, 2 + (position ? 1 : 0) + (obs ? 1 : 0));
}

/** Modification de la fiche (et éventuellement de la position) par son auteur ou un admin */
export function modifierNid(id, fiche, position, positionExistante) {
	const b = writeBatch(db);
	const { createdBy, saisiPar, auteurImport, createdAt, etat, etatDate, etatCommentaire, updatedAt, updatedBy, ...reste } =
		nettoyer(fiche);
	b.update(doc(db, 'nids', id), {
		...reste,
		aCoordonnees: Boolean(position) || Boolean(positionExistante),
		updatedAt: maintenant(),
		updatedBy: uid()
	});
	if (position) {
		if (positionExistante) {
			b.update(doc(db, 'coords', id), { ...position, updatedAt: maintenant() });
		} else {
			b.set(doc(db, 'coords', id), { ...position, createdBy: fiche.createdBy ?? uid(), updatedAt: maintenant() });
		}
	}
	const avant = donnees.nidsParId.get(id);
	journal('nid_modifie', id, () => detailModificationNid(avant, reste, Boolean(position), Boolean(positionExistante)), fiche.code);
	return attente.suivre(b.commit(), `Modification du nid ${fiche.code}`, position ? 2 : 1);
}

/** Changement d'état : ouvert à tous les participants, historisé */
export function changerEtat(id, etat, commentaire, date) {
	const b = writeBatch(db);
	b.update(doc(db, 'nids', id), {
		etat,
		etatDate: date || aujourdhui(),
		etatCommentaire: commentaire || null,
		updatedAt: maintenant(),
		updatedBy: uid()
	});
	b.set(doc(collection(db, 'etats')), entreeEtat(id, etat, commentaire, date));
	const avant = donnees.nidsParId.get(id);
	journal('nid_etat', id, () => detailEtat(avant, etat, commentaire));
	return attente.suivre(b.commit(), `État du nid ${donnees.codeNid(id)}`, 2);
}

/** Ajout d'un contrôle, avec changement d'état du nid en option */
export function ajouterControle(obs, nouvelEtat) {
	const b = writeBatch(db);
	const ref = doc(collection(db, 'observations'));
	b.set(ref, entreeObservation(obs));
	if (nouvelEtat) {
		b.update(doc(db, 'nids', obs.nidId), {
			etat: nouvelEtat.etat,
			etatDate: obs.date,
			etatCommentaire: nouvelEtat.commentaire || null,
			updatedAt: maintenant(),
			updatedBy: uid()
		});
		b.set(doc(collection(db, 'etats')), entreeEtat(obs.nidId, nouvelEtat.etat, nouvelEtat.commentaire, obs.date));
	}
	journal('obs_creee', obs.nidId, () => detailObservation(obs, nouvelEtat));
	attente.suivre(b.commit(), `Contrôle du nid ${donnees.codeNid(obs.nidId)}`, nouvelEtat ? 3 : 1);
	return ref.id;
}

export function modifierControle(id, obs) {
	const b = writeBatch(db);
	const { createdBy, saisiPar, auteurImport, createdAt, updatedAt, updatedBy, ...reste } = nettoyer(obs);
	b.update(doc(db, 'observations', id), { ...reste, updatedAt: maintenant(), updatedBy: uid() });
	const avant = donnees.observations.find((o) => o.id === id);
	journal('obs_modifiee', obs.nidId, () => detailModificationObservation(avant, reste));
	return attente.suivre(b.commit(), `Modification d'un contrôle du nid ${donnees.codeNid(obs.nidId)}`);
}

export function supprimerControle(id, nidId) {
	const b = writeBatch(db);
	b.delete(doc(db, 'observations', id));
	const avant = donnees.observations.find((o) => o.id === id);
	journal('obs_supprimee', nidId, () => (avant ? detailObservation(avant) : ''));
	return attente.suivre(b.commit(), `Suppression d'un contrôle du nid ${donnees.codeNid(nidId)}`);
}

export { deleteField };
