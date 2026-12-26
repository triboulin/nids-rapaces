<script>
	// Guidage à pied vers le nid : distance, direction (flèche orientée avec la boussole du téléphone).
	import { onDestroy, onMount } from 'svelte';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { capDeg, distanceM, formatDistance, pointCardinal } from '#lib/geo.js';
	import Carte from '#lib/composants/Carte.svelte';

	const id = $derived(page.params.id);
	const code = $derived(donnees.codeNid(id));
	const cible = $derived(donnees.coords.get(id));

	let moi = $state(null);
	let cap = $state(null); // orientation du téléphone (0 = nord)
	let erreur = $state('');
	let boussoleDemandee = $state(false);
	let suivi = null;

	const distance = $derived(moi && cible ? distanceM(moi.lat, moi.lon, cible.lat, cible.lon) : null);
	const direction = $derived(moi && cible ? capDeg(moi.lat, moi.lon, cible.lat, cible.lon) : null);
	const rotation = $derived(direction == null ? 0 : cap == null ? direction : direction - cap);
	const precisionMoi = $derived(moi?.precision ?? null);
	const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

	function surOrientation(e) {
		if (e.webkitCompassHeading != null) cap = e.webkitCompassHeading;
		else if (e.absolute && e.alpha != null) {
			const angleEcran = screen.orientation?.angle || 0;
			cap = (360 - e.alpha + angleEcran) % 360;
		}
	}

	async function activerBoussole() {
		boussoleDemandee = true;
		try {
			if (typeof DeviceOrientationEvent?.requestPermission === 'function') {
				const r = await DeviceOrientationEvent.requestPermission();
				if (r !== 'granted') {
					erreur = 'Boussole refusée : la flèche indique la direction par rapport au nord.';
					return;
				}
			}
			addEventListener('deviceorientationabsolute', surOrientation);
			addEventListener('deviceorientation', surOrientation);
		} catch {
			erreur = 'Boussole indisponible sur cet appareil.';
		}
	}

	onMount(() => {
		if (!navigator.geolocation) {
			erreur = 'Pas de GPS disponible.';
			return;
		}
		suivi = navigator.geolocation.watchPosition(
			(p) => (moi = { lat: p.coords.latitude, lon: p.coords.longitude, precision: p.coords.accuracy }),
			(e) => (erreur = e.code === 1 ? 'Autorisez l’accès à la position.' : 'Position indisponible pour le moment.'),
			{ enableHighAccuracy: true, maximumAge: 2000 }
		);
		// Android n'a pas besoin d'autorisation : on active directement
		if (typeof DeviceOrientationEvent?.requestPermission !== 'function') activerBoussole();
	});

	onDestroy(() => {
		if (suivi != null) navigator.geolocation.clearWatch(suivi);
		removeEventListener('deviceorientationabsolute', surOrientation);
		removeEventListener('deviceorientation', surOrientation);
	});

	const lienNavigation = $derived(
		cible
			? ios
				? `https://maps.apple.com/?daddr=${cible.lat},${cible.lon}&dirflg=w`
				: `geo:${cible.lat},${cible.lon}?q=${cible.lat},${cible.lon}(${encodeURIComponent(code)})`
			: '#'
	);
</script>

<a class="retour" href="/nids/{encodeURIComponent(id)}">‹ {code}</a>
<h1>Vers {code}</h1>

{#if !cible}
	<p>Ce nid n’a pas de position.</p>
{:else}
	<div class="boussole">
		<div class={['fleche', { 'sans-boussole': cap == null }]} style:transform="rotate({rotation}deg)">
			<svg viewBox="0 0 100 100" width="180" height="180" aria-hidden="true">
				<path d="M50 6 L78 80 L50 64 L22 80 Z" fill="#2f4f3a" />
			</svg>
		</div>
		<div class="distance">{formatDistance(distance)}</div>
		{#if direction != null}
			<div class="discret">
				Direction {Math.round(direction)}° ({pointCardinal(direction)})
				{#if precisionMoi}· votre position ± {Math.round(precisionMoi)} m{/if}
			</div>
		{:else}
			<div class="discret">Recherche de votre position…</div>
		{/if}
		{#if cap == null}
			<p class="discret">
				Sans boussole, la flèche est orientée par rapport au <strong>nord</strong> : tenez le haut du téléphone vers le nord.
			</p>
			{#if !boussoleDemandee || ios}
				<button class="secondaire" onclick={activerBoussole}>Activer la boussole</button>
			{/if}
		{/if}
		{#if precisionMoi && distance != null && precisionMoi > distance}
			<div class="alerte attention">Vous êtes dans la marge d’erreur du GPS : cherchez à vue.</div>
		{/if}
	</div>

	{#if erreur}<div class="alerte erreur">{erreur}</div>{/if}

	<Carte points={[]} marqueur={cible} centre={[cible.lat, cible.lon]} zoom={17} hauteur="260px" />
	<div class="actions">
		<a class="bouton secondaire" href={lienNavigation}>Ouvrir dans l’appli de navigation</a>
	</div>
{/if}

<style>
	.retour {
		text-decoration: none;
		font-size: 0.9rem;
	}
	.boussole {
		text-align: center;
		margin: 0.5rem 0 1rem;
	}
	.fleche {
		display: inline-block;
		transition: transform 0.3s ease-out;
	}
	.distance {
		font-size: 2.6rem;
		font-weight: 800;
		color: var(--vert);
	}
</style>
