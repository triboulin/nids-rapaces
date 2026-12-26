// État partagé de l'application : utilisateur connecté, profil, et copie locale des données.
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { auth, db, configuree } from './firebase.js';
import { CONFIG_DEFAUT, NIVEAUX } from './constantes.js';
import { parNid } from './regles.js';
import { usage } from './usage.js';
import { noterOuverture } from './journal.js';

function avecMeta(d) {
	return { ...d.data(), id: d.id, _attente: d.metadata.hasPendingWrites };
}

class Donnees {
	// authentification
	pret = $state(false); // l'état de connexion est connu
	utilisateur = $state(null);
	profil = $state(undefined); // undefined = en cours, null = pas de profil
	// données
	nids = $state([]);
	coords = $state(new Map());
	observations = $state([]);
	etats = $state([]);
	configDoc = $state(null);
	chargees = $state(false);
	depuisCache = $state(true);

	config = $derived({ ...CONFIG_DEFAUT, ...(this.configDoc || {}) });
	// L'identifiant d'un nid (son premier code) ne change jamais : contrôles, position et historique y sont rattachés.
	// Le code affiché, lui, peut être modifié.
	nidsParId = $derived(new Map(this.nids.map((n) => [n.id, n])));
	controlesParNid = $derived(parNid(this.observations));
	role = $derived(this.profil?.role ?? null);
	estParticipant = $derived(this.role === 'participant' || this.role === 'admin');
	estAdmin = $derived(this.role === 'admin');
	peutRequeter = $derived(this.role != null && NIVEAUX.indexOf(this.role) >= NIVEAUX.indexOf(this.config.accesRequetes));
	nbEnAttenteLocales = $derived(
		this.nids.filter((n) => n._attente).length +
			this.observations.filter((o) => o._attente).length +
			[...this.coords.values()].filter((c) => c._attente).length
	);

	codeNid(id) {
		return this.nidsParId.get(id)?.code ?? id;
	}

	#desabonnements = [];
	#ouvertureNotee = false;
	// Compte en cours d'activation (voir activerInvitation)
	activation = false;

	demarrer() {
		// Mode démo, uniquement en développement : données d'un fichier de sauvegarde, en lecture seule
		if (import.meta.env.DEV && import.meta.env.VITE_DEMO) return this.#demarrerDemo(import.meta.env.VITE_DEMO);
		if (!configuree) {
			this.pret = true;
			return;
		}
		usage.demarrer();
		onAuthStateChanged(auth, (u) => {
			this.utilisateur = u;
			this.pret = true;
			this.#arreter();
			this.profil = undefined;
			if (u && u.emailVerified) this.#suivreProfil(u);
			else this.profil = null;
		});
	}

	/** Relit l'utilisateur (après vérification de l'e-mail par exemple) */
	async rafraichirUtilisateur() {
		const u = auth.currentUser;
		if (!u) return;
		await u.reload();
		await u.getIdToken(true);
		this.utilisateur = auth.currentUser;
		if (auth.currentUser.emailVerified) {
			this.#arreter();
			this.#suivreProfil(auth.currentUser);
		}
	}

	#suivreProfil(u) {
		const stop = onSnapshot(
			doc(db, 'users', u.uid),
			{ includeMetadataChanges: true },
			(s) => {
				// Profil créé à l'instant mais pas encore reçu par le serveur : il refuserait la lecture des données.
				// On attend sa confirmation, qui déclenche un nouvel appel.
				if (this.activation && s.metadata.hasPendingWrites) return;
				const avant = this.profil?.role;
				this.profil = s.exists() ? { ...s.data(), uid: u.uid } : null;
				if (this.profil && this.profil.role !== avant) this.#suivreDonnees();
				// profil confirmé par le serveur : les règles d'accès accepteront l'entrée du journal
				if (this.profil && !this.#ouvertureNotee && !s.metadata.fromCache) {
					this.#ouvertureNotee = true;
					noterOuverture(this.profil);
				}
			},
			(e) => {
				console.error(e);
				this.profil = null;
			}
		);
		this.#desabonnements.push(stop);
	}

	#abonnementsDonnees = [];
	#relance = null;
	#essais = 0;

	#suivreDonnees() {
		this.#abonnementsDonnees.forEach((f) => f());
		this.#abonnementsDonnees = [];
		clearTimeout(this.#relance);
		this.#relance = null;
		const opts = { includeMetadataChanges: true };
		// Une écoute en erreur est définitivement arrêtée par Firestore : on se réabonne, quelques fois au plus
		const err = (e) => {
			console.error(e);
			if (this.#relance || this.#essais >= 5) return;
			this.#relance = setTimeout(() => {
				this.#relance = null;
				if (this.profil) this.#suivreDonnees();
			}, 1000 * 2 ** this.#essais++);
		};
		const suivre = (nom, cb) =>
			this.#abonnementsDonnees.push(onSnapshot(collection(db, nom), opts, (s) => (usage.reception(nom, s), cb(s)), err));

		suivre('nids', (s) => {
			this.nids = s.docs.map(avecMeta);
			this.depuisCache = s.metadata.fromCache;
			this.chargees = true;
		});
		suivre('observations', (s) => (this.observations = s.docs.map(avecMeta)));
		suivre('etats', (s) => (this.etats = s.docs.map(avecMeta)));
		// Les lecteurs externes n'ont pas accès aux coordonnées (refusé aussi côté serveur)
		if (this.profil.role !== 'lecteur') {
			suivre('coords', (s) => (this.coords = new Map(s.docs.map((d) => [d.id, avecMeta(d)]))));
		} else {
			this.coords = new Map();
		}
		this.#abonnementsDonnees.push(
			onSnapshot(doc(db, 'config', 'app'), (s) => (this.configDoc = s.exists() ? s.data() : null), err)
		);
	}

	async #demarrerDemo(fichier) {
		const d = await (await fetch(fichier)).json();
		const c = d.collections;
		const role = new URLSearchParams(location.search).get('role') || localStorage.getItem('demo.role') || 'admin';
		localStorage.setItem('demo.role', role);
		this.utilisateur = { uid: 'demo', email: 'demo@exemple.fr', emailVerified: true };
		this.profil = { uid: 'demo', nom: 'Démo', email: 'demo@exemple.fr', role, personne: null };
		const liste = (o) => Object.entries(o || {}).map(([id, v]) => ({ ...v, id }));
		this.nids = liste(c.nids);
		this.observations = liste(c.observations);
		this.etats = liste(c.etats);
		this.coords = role === 'lecteur' ? new Map() : new Map(liste(c.coords).map((x) => [x.id, x]));
		this.configDoc = c.config?.app ?? null;
		this.chargees = true;
		this.depuisCache = false;
		this.pret = true;
	}

	#arreter() {
		this.#ouvertureNotee = false;
		clearTimeout(this.#relance);
		this.#relance = null;
		this.#essais = 0;
		this.#desabonnements.forEach((f) => f());
		this.#desabonnements = [];
		this.#abonnementsDonnees.forEach((f) => f());
		this.#abonnementsDonnees = [];
		this.nids = [];
		this.observations = [];
		this.etats = [];
		this.coords = new Map();
		this.chargees = false;
	}

	/** Nom affiché de l'utilisateur, utilisé comme observateur par défaut */
	get monNom() {
		return this.profil?.personne || this.profil?.nom || this.utilisateur?.email || '';
	}

	peutModifier(objet) {
		return this.estAdmin || (this.estParticipant && objet?.createdBy === this.utilisateur?.uid);
	}
}

export const donnees = new Donnees();
