<script>
	// Bouton « Signaler » des testeurs (BugPin, hébergé sur le homelab). Rien n'est chargé pour les autres membres :
	// la clé est dans config/retours, que les règles d'accès ne laissent lire qu'aux testeurs et aux administrateurs.
	import { doc, getDoc } from 'firebase/firestore';
	import { db } from '#lib/firebase.js';
	import { donnees } from '#lib/donnees.svelte.js';
	import { usage } from '#lib/usage.js';

	const testeur = $derived(donnees.profil?.testeur === true);
	let charge = false;

	async function charger() {
		if (charge || !navigator.onLine) return;
		charge = true;
		try {
			const s = await getDoc(doc(db, 'config', 'retours'));
			usage.ajouter('lectures');
			const { adresse, cle } = s.data() ?? {};
			if (!adresse || !cle) return void (charge = false);
			const script = document.createElement('script');
			script.src = `${adresse}/widget.js`;
			script.dataset.apiKey = cle;
			script.dataset.language = 'fr';
			script.dataset.reporterName = donnees.profil.nom || '';
			script.dataset.reporterEmail = donnees.profil.email || '';
			// service indisponible : l'appli continue sans, nouvel essai au retour du réseau
			script.onerror = () => {
				script.remove();
				charge = false;
			};
			document.body.append(script);
		} catch (e) {
			charge = false;
			console.warn('Bouton de retours indisponible', e);
		}
	}

	// Le bouton de BugPin se place en bas à droite, sur la barre d'onglets : on le remonte au-dessus
	function remonter() {
		const racine = document.getElementById('bugpin-widget')?.shadowRoot;
		if (!racine) return false;
		const style = document.createElement('style');
		style.textContent =
			// et on le masque quand la fenêtre est ouverte : il recouvrirait « Envoyer » sur un téléphone
			'#bugpin-root:has([role="dialog"]) .fixed.bottom-5.right-5 { display: none; } ' +
			'.fixed.bottom-5.right-5 { bottom: calc(var(--nav-h) + 1.6rem + env(safe-area-inset-bottom)) !important; right: 0.8rem !important; }';
		racine.append(style);
		return true;
	}

	$effect(() => {
		if (!testeur) return;
		charger();
		addEventListener('online', charger);
		const obs = new MutationObserver(() => remonter() && obs.disconnect());
		obs.observe(document.body, { childList: true });
		return () => {
			removeEventListener('online', charger);
			obs.disconnect();
			// droit retiré pendant l'utilisation : le bouton disparaît tout de suite
			document.getElementById('bugpin-widget')?.remove();
		};
	});
</script>
