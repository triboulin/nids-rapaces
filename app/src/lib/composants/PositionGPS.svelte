<script>
	// Relevé GPS : garde la meilleure précision obtenue pendant la mesure (sous couvert forestier,
	// les premières positions sont souvent imprécises).
	import { onDestroy } from 'svelte';

	let { onposition } = $props();

	let mesure = $state(false);
	let meilleure = $state(null);
	let erreur = $state('');
	let id = null;
	let minuteur = null;

	function demarrer() {
		if (!navigator.geolocation) {
			erreur = 'Pas de GPS disponible sur cet appareil.';
			return;
		}
		erreur = '';
		meilleure = null;
		mesure = true;
		id = navigator.geolocation.watchPosition(
			(p) => {
				const c = p.coords;
				if (!meilleure || c.accuracy < meilleure.precisionM) {
					meilleure = { lat: +c.latitude.toFixed(6), lon: +c.longitude.toFixed(6), precisionM: Math.round(c.accuracy) };
				}
			},
			(e) => {
				erreur = e.code === 1 ? 'Autorisez l’accès à la position dans les réglages du navigateur.' : 'Position indisponible.';
				arreter();
			},
			{ enableHighAccuracy: true, maximumAge: 0, timeout: 60000 }
		);
		minuteur = setTimeout(arreter, 60000);
	}

	function arreter() {
		if (id != null) navigator.geolocation.clearWatch(id);
		id = null;
		clearTimeout(minuteur);
		mesure = false;
	}

	function utiliser() {
		onposition({ ...meilleure, source: 'gps' });
		arreter();
		meilleure = null;
	}

	onDestroy(arreter);
</script>

<div class="gps">
	{#if !mesure}
		<button type="button" class="secondaire" onclick={demarrer}>◎ Relever ma position GPS</button>
	{:else}
		<div class="mesure">
			{#if meilleure}
				Précision actuelle : <strong>± {meilleure.precisionM} m</strong>
				{#if meilleure.precisionM > 25}<span class="discret">(patientez, elle s’améliore souvent)</span>{/if}
			{:else}
				Recherche du signal GPS…
			{/if}
		</div>
		<div class="actions">
			<button type="button" onclick={utiliser} disabled={!meilleure}>Utiliser cette position</button>
			<button type="button" class="secondaire" onclick={arreter}>Annuler</button>
		</div>
	{/if}
	{#if erreur}<div class="alerte erreur">{erreur}</div>{/if}
</div>

<style>
	.mesure {
		padding: 0.5rem 0;
	}
	.actions {
		margin: 0.3rem 0;
	}
</style>
