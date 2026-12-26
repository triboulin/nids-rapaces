<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { CATEGORIES_CARTE } from '#lib/constantes.js';
	import { filtrerNids, lireFiltres, versRecherche } from '#lib/filtres.js';
	import { pointsAnnee } from '#lib/affichage.js';
	import { saison } from '#lib/saison.svelte.js';
	import Carte from '#lib/composants/Carte.svelte';
	import FiltresNids from '#lib/composants/FiltresNids.svelte';

	let filtres = $state(lireFiltres(page.url));
	let panneau = $state(false);

	const visibles = $derived(
		new Set(
			filtrerNids(donnees.nids, filtres, { controlesParNid: donnees.controlesParNid, config: donnees.config, annee: saison.annee }).map(
				(r) => r.nid.code
			)
		)
	);
	const points = $derived(
		pointsAnnee({
			nids: donnees.nids.filter((n) => visibles.has(n.code)),
			coords: donnees.coords,
			controlesParNid: donnees.controlesParNid,
			config: donnees.config,
			annee: saison.annee,
			inactifs: true
		})
	);
	const sansPosition = $derived(visibles.size - points.length);

	$effect(() => {
		goto(`/carte${versRecherche(filtres)}`, { shallow: true, replace: true });
	});
	// Légende repliable (taper dessus) pour libérer la carte ; choix gardé sur l'appareil
	const COURT = { jeunes: 'Jeunes', couple: 'Occupé', autre: 'Non occupé', non_controle: 'Non contrôlé' };
	let legende = $state(localStorage.getItem('nids.legende') !== '0');
	function basculerLegende() {
		legende = !legende;
		localStorage.setItem('nids.legende', legende ? '1' : '0');
	}
</script>

{#if !donnees.estParticipant}
	<div style="padding:1rem">
		<p>La carte n’est pas accessible avec un compte lecteur.</p>
	</div>
{:else}
	<div class="zone">
		<Carte
			{points}
			hauteur="100%"
			sauverVue
			ajuster={false}
			onselect={(code) => goto(`/nids/${encodeURIComponent(code)}`)}
		/>
		<div class="sur-carte">
			<button class="secondaire petit" onclick={() => (panneau = !panneau)}>
				{panneau ? 'Fermer' : 'Filtres'} · {points.length} nids
			</button>
			<button class="legende" onclick={basculerLegende} aria-expanded={legende} title="Afficher ou masquer la légende">
				{#each Object.entries(CATEGORIES_CARTE) as [k, c] (k)}
					<span><span class="point" style:background={c.couleur}></span>{#if legende}{' '}{COURT[k]}{/if}</span>
				{/each}
			</button>
		</div>
		{#if panneau}
			<div class="panneau">
				<FiltresNids bind:filtres avecTri={false} />
				{#if sansPosition > 0}
					<p class="discret">{sansPosition} nid{sansPosition > 1 ? 's' : ''} sans position ne figure{sansPosition > 1 ? 'nt' : ''} pas sur la carte.</p>
				{/if}
				<a class="bouton secondaire petit" href="/cartes-hors-ligne">Télécharger des cartes pour le hors ligne</a>
			</div>
		{/if}
	</div>
{/if}

<style>
	.zone {
		position: relative;
		height: calc(100dvh - var(--haut-h) - var(--nav-h) - env(safe-area-inset-bottom) - env(safe-area-inset-top));
	}
	.zone :global(.carte) {
		border-radius: 0;
		border: none;
	}
	.sur-carte {
		position: absolute;
		left: 56px;
		top: 10px;
		right: 56px;
		z-index: 500;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		pointer-events: none;
	}
	.sur-carte > * {
		pointer-events: auto;
	}
	.legende {
		background: rgb(255 255 255 / 90%);
		border: 1px solid var(--ligne);
		border-radius: 6px;
		padding: 0.35rem 0.5rem;
		font-size: 0.75rem;
		color: var(--texte);
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.5rem;
		min-height: 0;
		font-weight: normal;
	}
	.panneau {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		max-height: 70%;
		overflow: auto;
		background: var(--sable);
		padding: 0.8rem;
		z-index: 600;
		box-shadow: 0 -4px 14px rgb(0 0 0 / 15%);
		border-radius: 12px 12px 0 0;
	}
</style>
