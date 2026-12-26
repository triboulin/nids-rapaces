import {
	GoogleAuthProvider,
	browserPopupRedirectResolver,
	signInWithPopup,
	signInWithRedirect,
	createUserWithEmailAndPassword,
	sendEmailVerification,
	sendPasswordResetEmail,
	signInWithEmailAndPassword,
	signOut
} from 'firebase/auth';
import { clearIndexedDbPersistence, deleteDoc, doc, getDoc, setDoc, terminate } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { attente } from './attente.svelte.js';
import { usage } from './usage.js';
import { donnees } from './donnees.svelte.js';

const MESSAGES = {
	'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
	'auth/wrong-password': 'E-mail ou mot de passe incorrect.',
	'auth/user-not-found': 'E-mail ou mot de passe incorrect.',
	'auth/invalid-email': 'Adresse e-mail invalide.',
	'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse : utilisez « Se connecter ».',
	'auth/weak-password': 'Mot de passe trop court (8 caractères minimum).',
	'auth/too-many-requests': 'Trop de tentatives. Réessayez dans quelques minutes.',
	'auth/network-request-failed': 'Pas de réseau. La première connexion doit se faire en ligne.',
	'auth/operation-not-allowed': 'La connexion Google n’est pas encore activée par l’administrateur.',
	'auth/unauthorized-domain': 'Connexion Google impossible depuis cette adresse.'
};

/** Fenêtre fermée par l'utilisateur : pas un message d'erreur */
export const ABANDON = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

export function messageErreur(e) {
	return MESSAGES[e?.code] || e?.message || 'Erreur inconnue';
}

export function connexion(email, motDePasse) {
	return signInWithEmailAndPassword(auth, email.trim(), motDePasse);
}

/**
 * Connexion avec un compte Google : pas de mot de passe ni d'e-mail de confirmation.
 * Le compte n'a accès à rien sans invitation pour son adresse Gmail.
 */
export async function connexionGoogle() {
	const fournisseur = new GoogleAuthProvider();
	fournisseur.setCustomParameters({ prompt: 'select_account' });
	try {
		return await signInWithPopup(auth, fournisseur, browserPopupRedirectResolver);
	} catch (e) {
		// fenêtres bloquées (certaines applis installées) : on passe par une redirection
		if (e?.code === 'auth/popup-blocked' || e?.code === 'auth/operation-not-supported-in-this-environment') {
			return signInWithRedirect(auth, fournisseur, browserPopupRedirectResolver);
		}
		throw e;
	}
}

export async function creerCompte(email, motDePasse) {
	if (motDePasse.length < 8) throw { code: 'auth/weak-password' };
	const { user } = await createUserWithEmailAndPassword(auth, email.trim(), motDePasse);
	await sendEmailVerification(user);
	return user;
}

export function renvoyerVerification() {
	return sendEmailVerification(auth.currentUser);
}

export function motDePasseOublie(email) {
	return sendPasswordResetEmail(auth, email.trim());
}

/**
 * Crée le profil à partir de l'invitation (le rôle est imposé par l'invitation, vérifié par les règles).
 * Retourne false s'il n'y a pas d'invitation pour cette adresse.
 */
export async function activerInvitation(nom) {
	const u = auth.currentUser;
	const email = u.email.toLowerCase();
	const inv = await getDoc(doc(db, 'invitations', email));
	if (!inv.exists()) return false;
	const { role, personne = null, nom: nomInvitation } = inv.data();
	donnees.activation = true;
	try {
		await setDoc(doc(db, 'users', u.uid), {
			email,
			nom: nom?.trim() || nomInvitation || email,
			role,
			personne,
			createdAt: new Date().toISOString()
		});
	} finally {
		donnees.activation = false;
	}
	await deleteDoc(doc(db, 'invitations', email));
	return true;
}

/** Déconnexion : efface aussi la copie locale des données sur l'appareil */
export async function deconnexion() {
	if (navigator.onLine) await Promise.race([usage.envoyer(), new Promise((ok) => setTimeout(ok, 2000))]);
	await signOut(auth);
	attente.vider();
	usage.oublier();
	try {
		await terminate(db);
		await clearIndexedDbPersistence(db);
	} catch (e) {
		console.warn(e);
	}
	location.href = '/';
}
