// Suivi de la consommation Firestore, pour surveiller le quota gratuit.
//
// Le navigateur n'a pas accès aux compteurs de Google : chaque appareil estime ses lectures et ses écritures,
// et les ajoute de temps en temps au compteur du jour (usage/{jour}). Seuls des totaux sont affichés.
import { doc, increment, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase.js';

export const QUOTAS = { lectures: 50000, ecritures: 20000, stockageMo: 1024 };

const CLE = 'nids.usage'; // compté mais pas encore envoyé
const CLE_SYNC = 'nids.sync'; // dernière fois que l'appareil était synchronisé
const DEMI_HEURE = 30 * 60 * 1000;
const VIDE = { ouvertures: 0, lectures: 0, ecritures: 0 };

/** Les quotas sont remis à zéro à minuit, heure du Pacifique : on compte avec les mêmes jours */
export function jourQuota(date = new Date()) {
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/**
 * Lectures facturées quand une écoute se (re)synchronise : tous les documents si l'appareil était déconnecté
 * depuis plus de 30 minutes, seulement les changements sinon. Une requête compte toujours pour 1 au moins.
 */
export function lecturesSynchro({ taille, changements, derniereSync, maintenant }) {
	const recente = derniereSync && maintenant - derniereSync < DEMI_HEURE;
	return Math.max(1, recente ? changements : taille);
}

class Usage {
	#aJour = new Set(); // collections synchronisées avec le serveur
	#minuteur = null;
	#ouverte = false;
	#dernierEnvoi = 0;

	#lire() {
		try {
			return { ...VIDE, ...JSON.parse(localStorage.getItem(CLE)) };
		} catch {
			return { ...VIDE };
		}
	}

	ajouter(champ, n = 1) {
		if (!n) return;
		const u = this.#lire();
		u[champ] += n;
		localStorage.setItem(CLE, JSON.stringify(u));
		this.#minuteur ??= setTimeout(() => this.envoyer(), this.#dernierEnvoi ? 10 * 60 * 1000 : 15000);
	}

	/** À appeler à chaque réception d'une collection écoutée */
	reception(nom, s) {
		if (s.metadata.fromCache) return void this.#aJour.delete(nom);
		const changements = s.docChanges().filter((c) => !c.doc.metadata.hasPendingWrites).length;
		if (this.#aJour.has(nom)) return this.ajouter('lectures', changements);
		this.#aJour.add(nom);
		const derniereSync = Number(localStorage.getItem(CLE_SYNC)) || 0;
		this.ajouter('lectures', lecturesSynchro({ taille: s.size, changements, derniereSync, maintenant: Date.now() }));
		if (!this.#ouverte) {
			this.#ouverte = true;
			this.ajouter('ouvertures');
		}
	}

	async envoyer() {
		clearTimeout(this.#minuteur);
		this.#minuteur = null;
		const uid = auth.currentUser?.uid;
		const u = this.#lire();
		if (!uid || !navigator.onLine || !(u.lectures || u.ecritures)) return;
		localStorage.removeItem(CLE);
		this.#dernierEnvoi = Date.now();
		const jour = jourQuota();
		try {
			await setDoc(
				doc(db, 'usage', jour),
				{
					jour,
					ouvertures: increment(u.ouvertures),
					// cet envoi coûte lui-même une écriture et la lecture du profil par les règles d'accès
					lectures: increment(u.lectures + 1),
					ecritures: increment(u.ecritures + 1),
					personnes: { [uid]: true }
				},
				{ merge: true }
			);
		} catch (e) {
			console.warn('Compteur d’usage non envoyé', e);
		}
	}

	demarrer() {
		setInterval(() => {
			if (navigator.onLine && this.#aJour.size) localStorage.setItem(CLE_SYNC, String(Date.now()));
		}, 60000);
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState !== 'hidden') return;
			if (this.#aJour.size && navigator.onLine) localStorage.setItem(CLE_SYNC, String(Date.now()));
			if (Date.now() - this.#dernierEnvoi > 5 * 60 * 1000) this.envoyer();
		});
	}

	/** À la déconnexion : la copie locale est effacée, tout sera relu */
	oublier() {
		this.#aJour.clear();
		localStorage.removeItem(CLE_SYNC);
	}
}

export const usage = new Usage();
