// Journal des saisies, des connexions et des exports, lu par les administrateurs (Administration → Journal).
//
// Les entrées sont écrites par l'appareil : c'est un suivi d'usage entre membres, pas une preuve.
// Les règles d'accès imposent l'identité et l'heure du serveur, et empêchent de modifier une entrée.
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { usage } from './usage.js';

const CLE = 'nids.journal'; // { session, jour } : dernière connexion et dernier jour notés sur cet appareil
const DIX_MINUTES = 10 * 60 * 1000;

export function nomAppareil(ua = navigator.userAgent) {
	if (/iPhone/.test(ua)) return 'iPhone';
	if (/iPad/.test(ua)) return 'iPad';
	if (/Android/.test(ua)) return 'Android';
	if (/Windows/.test(ua)) return 'Windows';
	if (/Mac OS X|Macintosh/.test(ua)) return 'Mac';
	if (/Linux/.test(ua)) return 'Linux';
	return 'Autre';
}

/**
 * Que noter à l'ouverture ? 'connexion' si la personne vient de s'identifier, 'ouverture' la première fois
 * de la journée avec une session déjà ouverte, null sinon.
 * `session` identifie la connexion en cours, `connecteLe` est son heure (ms).
 */
export function evenementOuverture(precedent, { session, connecteLe, jour, maintenant }) {
	if (precedent?.session !== session) {
		// appareil déjà connecté avant l'arrivée du journal : ce n'est pas une nouvelle connexion
		return precedent || maintenant - connecteLe < DIX_MINUTES ? 'connexion' : 'ouverture';
	}
	return precedent.jour !== jour ? 'ouverture' : null;
}

function noter(nomCollection, profil, champs) {
	const uid = auth.currentUser?.uid;
	if (!uid || !profil) return;
	usage.ajouter('ecritures');
	// Hors ligne, l'entrée part au retour du réseau : `le` garde l'heure de l'appareil, `recu` celle du serveur.
	// Un échec ne doit jamais gêner l'utilisateur.
	addDoc(collection(db, nomCollection), {
		uid,
		nom: profil.nom || profil.email || '',
		appareil: nomAppareil(),
		le: new Date().toISOString(),
		recu: serverTimestamp(),
		...champs
	}).catch((e) => console.warn('Journal non enregistré', e));
}

export async function noterOuverture(profil) {
	try {
		const u = auth.currentUser;
		if (!u) return;
		// heure d'identification propre à cet appareil (lastSignInTime, lui, est commun à tous les appareils)
		const connecteLe = Date.parse((await u.getIdTokenResult()).authTime);
		const session = `${u.uid}:${connecteLe}`;
		const jour = new Date().toLocaleDateString('en-CA');
		const precedent = JSON.parse(localStorage.getItem(CLE) || 'null');
		const type = evenementOuverture(precedent, { session, connecteLe, jour, maintenant: Date.now() });
		if (!type) return;
		localStorage.setItem(CLE, JSON.stringify({ session, jour }));
		noter('journalConnexions', profil, { type });
	} catch (e) {
		console.warn('Journal non enregistré', e); // hors ligne avec une session à renouveler, par exemple
	}
}

/** type : 'excel' (base ou sélection de nids), 'requete' (tableau croisé) ou 'sauvegarde' */
export function noterExport(profil, type, detail) {
	noter('journalExports', profil, { type, detail: detail.slice(0, 200) });
}

/**
 * type : voir firestore.rules (journalSaisies). `detail` est une fonction : une erreur dans le texte
 * ne doit pas empêcher la saisie. À appeler avant l'écriture, tant que les anciennes valeurs sont là.
 * L'entrée part à côté de la saisie, pas dans le même lot : un journal refusé ne fait jamais perdre une saisie.
 */
export function noterSaisie(profil, type, nid, detail) {
	try {
		const texte = detail();
		noter('journalSaisies', profil, {
			type,
			...(nid ? { nidId: nid.id, nidCode: nid.code } : {}),
			detail: texte.length > 500 ? `${texte.slice(0, 499)}…` : texte
		});
	} catch (e) {
		console.warn('Journal non enregistré', e);
	}
}
