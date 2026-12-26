// File des saisies pas encore confirmées par le serveur.
//
// Les données elles-mêmes sont conservées par le cache local de Firestore (qui les renvoie
// automatiquement au retour du réseau, même après fermeture de l'appli). Cette liste, gardée
// dans le localStorage, sert à savoir ce qui reste à envoyer et à prévenir l'utilisateur
// quand tout est parti.
import { waitForPendingWrites } from 'firebase/firestore';
import { db } from './firebase.js';
import { usage } from './usage.js';
import { notifications } from './notifications.svelte.js';

const CLE = 'nids.attente';

function lire() {
	try {
		return JSON.parse(localStorage.getItem(CLE)) || [];
	} catch {
		return [];
	}
}

class Attente {
	liste = $state(lire());
	enLigne = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
	#envoyeesDepuisHorsLigne = 0;

	get nombre() {
		return this.liste.length;
	}

	#sauver() {
		localStorage.setItem(CLE, JSON.stringify(this.liste));
	}

	/**
	 * Suit une écriture Firestore. `promesse` se résout quand le serveur a confirmé l'écriture
	 * (immédiatement en ligne, au retour du réseau sinon). `ecritures` : nombre de documents écrits.
	 */
	suivre(promesse, libelle, ecritures = 1) {
		usage.ajouter('ecritures', ecritures);
		const id = crypto.randomUUID();
		const debut = Date.now();
		this.liste.push({ id, libelle, debut });
		this.#sauver();
		promesse
			.then(() => {
				this.#retirer(id);
				if (Date.now() - debut > 2500) this.#envoyeesDepuisHorsLigne++;
				this.#signalerSiVide();
			})
			.catch((e) => {
				this.#retirer(id);
				console.error(e);
				notifications.erreur(
					e?.code === 'permission-denied'
						? `Saisie refusée par le serveur (droits insuffisants) : ${libelle}`
						: `Échec de l'envoi : ${libelle}`
				);
			});
		return promesse;
	}

	#retirer(id) {
		this.liste = this.liste.filter((x) => x.id !== id);
		this.#sauver();
	}

	#signalerSiVide() {
		if (this.liste.length === 0 && this.#envoyeesDepuisHorsLigne > 0) {
			const n = this.#envoyeesDepuisHorsLigne;
			this.#envoyeesDepuisHorsLigne = 0;
			notifications.succes(
				`${n} saisie${n > 1 ? 's' : ''} envoyée${n > 1 ? 's' : ''} en ligne. Plus rien en attente.`
			);
		}
	}

	/** Au démarrage : des saisies d'une session précédente attendent peut-être encore */
	demarrer() {
		const restantes = lire();
		if (restantes.length) {
			waitForPendingWrites(db).then(() => {
				const n = restantes.length;
				// on ne retire que celles de la session précédente
				const ids = new Set(restantes.map((x) => x.id));
				this.liste = this.liste.filter((x) => !ids.has(x.id));
				this.#sauver();
				notifications.succes(
					`${n} saisie${n > 1 ? 's' : ''} hors ligne envoyée${n > 1 ? 's' : ''}. Plus rien en attente.`
				);
			});
		}
		addEventListener('online', () => (this.enLigne = true));
		addEventListener('offline', () => (this.enLigne = false));
	}

	vider() {
		this.liste = [];
		this.#sauver();
	}
}

export const attente = new Attente();
