<script>
	// Commentaires épinglés des testeurs (SitePing, serveur privé triboulin/retours). Rien n'est chargé pour les autres
	// membres ; le serveur vérifie de son côté le droit « testeur » avec le jeton de connexion de la personne.
	import { donnees } from '#lib/donnees.svelte.js';
	import { auth } from '#lib/firebase.js';
	import { ADRESSE_RETOURS } from '#lib/constantes.js';

	const testeur = $derived(donnees.profil?.testeur === true);
	const nom = $derived(donnees.profil?.nom || 'Testeur');
	const email = $derived(donnees.profil?.email || '');
	const admin = $derived(donnees.estAdmin);

	// Le bouton se place en bas à droite, sur la barre d'onglets : on le remonte au-dessus
	const STYLE = `.sp-fab--bottom-right, .sp-radial--bottom-right {
		bottom: calc(var(--nav-h) + 1rem + env(safe-area-inset-bottom)) !important;
		right: 0.9rem !important;
	}`;

	/** Lance le widget en ajoutant notre style à son contenu isolé, inaccessible une fois créé */
	function lancer(initSiteping, options) {
		const origine = Element.prototype.attachShadow;
		Element.prototype.attachShadow = function (o) {
			const racine = origine.call(this, o);
			if (this.localName === 'siteping-widget') {
				const style = document.createElement('style');
				style.textContent = STYLE;
				racine.append(style);
			}
			return racine;
		};
		try {
			return initSiteping(options);
		} finally {
			Element.prototype.attachShadow = origine;
		}
	}

	$effect(() => {
		if (!testeur) return;
		const identity = { name: nom, email };
		const estAdmin = admin;
		let widget = null;
		let arrete = false;
		let enCours = false;

		async function charger() {
			if (widget || enCours || !navigator.onLine) return;
			enCours = true;
			try {
				const { initSiteping } = await import('@siteping/widget');
				if (arrete) return;
				widget = lancer(initSiteping, {
					endpoint: `${ADRESSE_RETOURS}/api/siteping`,
					projectName: 'nids-rapaces',
					headers: async () => ({ Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` }),
					identity,
					locale: 'fr',
					accentColor: '#2f4f3a',
					forceShow: true,
					enableRightClickComment: true,
					// un administrateur trie l'ensemble, un testeur commente la page qu'il regarde
					// un commentaire résolu garderait sinon une coche sur la page ; il reste visible dans le panneau
					showClosedMarkers: false,
					defaultPanelScope: estAdmin ? 'all' : 'page',
					onError: (e) => console.warn('Commentaires des testeurs', e)
				});
			} catch (e) {
				// appli utilisable sans : nouvel essai au retour du réseau
				console.warn('Commentaires des testeurs indisponibles', e);
			} finally {
				enCours = false;
			}
		}
		charger();
		addEventListener('online', charger);
		return () => {
			arrete = true;
			removeEventListener('online', charger);
			// droit retiré ou déconnexion : tout disparaît aussitôt
			widget?.destroy();
		};
	});
</script>
