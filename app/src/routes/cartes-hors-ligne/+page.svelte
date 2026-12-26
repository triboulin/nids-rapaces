<script>
	import { onMount } from 'svelte';
	import { donnees } from '#lib/donnees.svelte.js';
	import { COUCHES, estimationMo, nombreTuilesEnCache, telecharger, tuilesEmprises, viderTuiles } from '#lib/tuiles.js';
	import { EMPRISE_DEPT, empriseAutour, tuilesEmprise } from '#lib/geo.js';
	import { estActif } from '#lib/regles.js';
	import { valeursDistinctes } from '#lib/filtres.js';
	import { notifications } from '#lib/notifications.svelte.js';

	let zone = $state('departement');
	let couches = $state(['plan']);
	let commune = $state('');
	let rayon = $state(300);
	let zoomMax = $state(16);
	let enCache = $state(0);
	let stockage = $state(null);
	let progres = $state(null);
	let controleur = null;

	const vue = JSON.parse(localStorage.getItem('nids71.vue') || 'null');
	const communes = $derived(valeursDistinctes(donnees.nids, 'commune'));

	const nidsZone = $derived(
		donnees.nids.filter(
			(n) =>
				estActif(n) &&
				donnees.coords.has(n.code) &&
				(zone === 'nids' || (zone === 'acontroler' && n.aControler) || (zone === 'commune' && n.commune === commune))
		)
	);

	const tuiles = $derived.by(() => {
		if (zone === 'departement') return tuilesEmprise(EMPRISE_DEPT, 8, 12);
		if (zone === 'vue') return vue ? tuilesEmprise(vue.emprise, Math.max(8, vue.zoom - 2), zoomMax) : [];
		const emprises = nidsZone.map((n) => {
			const c = donnees.coords.get(n.code);
			return empriseAutour(c.lat, c.lon, rayon);
		});
		return tuilesEmprises(emprises, 13, zoomMax);
	});
	const mo = $derived(estimationMo(tuiles.length, couches));

	async function rafraichir() {
		enCache = await nombreTuilesEnCache();
		if (navigator.storage?.estimate) stockage = await navigator.storage.estimate();
	}

	onMount(rafraichir);

	async function lancer() {
		if (!couches.length || !tuiles.length) return;
		if (mo > 300 && !confirm(`Environ ${mo} Mo à télécharger. Continuer ?`)) return;
		// Demande au navigateur de ne pas effacer ces données en cas de manque de place
		await navigator.storage?.persist?.();
		controleur = new AbortController();
		progres = { fait: 0, total: 1, erreurs: 0 };
		const r = await telecharger(tuiles, $state.snapshot(couches), {
			signal: controleur.signal,
			progres: (fait, total, erreurs) => (progres = { fait, total, erreurs })
		});
		const arrete = controleur.signal.aborted;
		controleur = null;
		progres = null;
		await rafraichir();
		if (arrete) notifications.afficher('Téléchargement interrompu');
		else if (r.erreurs) notifications.erreur(`Terminé avec ${r.erreurs} tuile(s) en échec : relancez pour compléter.`);
		else notifications.succes(`Cartes enregistrées (${r.total} tuiles).`);
	}

	async function vider() {
		if (!confirm('Supprimer toutes les cartes enregistrées sur cet appareil ?')) return;
		await viderTuiles();
		await rafraichir();
	}

	const fmtMo = (o) => `${Math.round(o / 1024 / 1024)} Mo`;
</script>

<a class="retour" href="/plus">‹ Plus</a>
<h1>Cartes hors ligne</h1>
<p class="discret">
	Les fonds IGN consultés sont gardés automatiquement. Pour partir sur le terrain sans réseau, téléchargez la zone à
	l’avance, de préférence en Wi-Fi.
</p>

<div class="bloc">
	<label for="zone">Zone</label>
	<select id="zone" bind:value={zone}>
		<option value="departement">Tout le département (vue d’ensemble, sans détail)</option>
		<option value="nids">Autour de tous les nids</option>
		<option value="acontroler">Autour des nids « à contrôler »</option>
		<option value="commune">Autour des nids d’une commune</option>
		<option value="vue" disabled={!vue}>Zone affichée en dernier sur la carte</option>
	</select>
	{#if zone === 'commune'}
		<label for="commune">Commune</label>
		<select id="commune" bind:value={commune}>
			<option value="">—</option>
			{#each communes as c (c)}<option>{c}</option>{/each}
		</select>
	{/if}
	{#if ['nids', 'acontroler', 'commune'].includes(zone)}
		<p class="discret">{nidsZone.length} nid{nidsZone.length > 1 ? 's' : ''} concerné{nidsZone.length > 1 ? 's' : ''}.</p>
		<label for="rayon">Rayon autour de chaque nid : {rayon} m</label>
		<input id="rayon" type="range" min="100" max="1500" step="100" bind:value={rayon} />
	{/if}
	{#if zone !== 'departement'}
		<label for="zoom">Niveau de détail maximal : {zoomMax}</label>
		<input id="zoom" type="range" min="13" max="18" step="1" bind:value={zoomMax} />
		<p class="discret">16 suffit pour se repérer en forêt ; 17-18 pour voir les arbres sur les photos aériennes (beaucoup plus lourd).</p>
	{/if}

	<p class="titre-champ">Fonds à télécharger</p>
	{#each Object.entries(COUCHES) as [id, c] (id)}
		<label class="case"><input type="checkbox" value={id} bind:group={couches} /> {c.nom}</label>
	{/each}

	<p>
		<strong>{tuiles.length.toLocaleString('fr-FR')} tuiles</strong> par fond, environ <strong>{mo} Mo</strong>
	</p>

	{#if progres}
		<progress max={progres.total} value={progres.fait}></progress>
		<p class="discret">{progres.fait} / {progres.total}{progres.erreurs ? ` · ${progres.erreurs} échecs` : ''}</p>
		<button class="secondaire" onclick={() => controleur?.abort()}>Arrêter</button>
	{:else}
		<button onclick={lancer} disabled={!couches.length || !tuiles.length || !navigator.onLine}>Télécharger</button>
		{#if !navigator.onLine}<p class="discret">Nécessite du réseau.</p>{/if}
	{/if}
</div>

<div class="bloc">
	<p>{enCache.toLocaleString('fr-FR')} tuiles enregistrées sur cet appareil.</p>
	{#if stockage}
		<p class="discret">Espace utilisé par l’appli : {fmtMo(stockage.usage)} sur {fmtMo(stockage.quota)} disponibles.</p>
	{/if}
	<button class="secondaire" onclick={vider} disabled={!enCache}>Supprimer les cartes enregistrées</button>
</div>

<style>
	.titre-champ {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--gris);
		margin: 0.8rem 0 0.25rem;
	}
	.retour {
		text-decoration: none;
		font-size: 0.9rem;
	}
	progress {
		width: 100%;
		height: 18px;
	}
	input[type='range'] {
		width: 100%;
	}
</style>
