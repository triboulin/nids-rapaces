<script>
	// Légende de la couche BD Forêt : seulement les types visibles à l'écran.
	// Posée sur la carte plein écran ; sous les petites cartes, qu'elle cacherait.
	import L from 'leaflet';
	import { COUCHES } from '#lib/tuiles.js';

	let { types, fond = 'plan', chargement = false, surCarte = false } = $props();

	// Repliable pour libérer la carte ; choix gardé sur l'appareil
	let ouverte = $state(localStorage.getItem('nids.legendeForet') !== '0');
	function basculer() {
		ouverte = !ouverte;
		localStorage.setItem('nids.legendeForet', ouverte ? '1' : '0');
	}

	const groupes = $derived([...new Set(types.map((t) => t.groupe))].map((g) => [g, types.filter((t) => t.groupe === g)]));

	// Toucher ou faire défiler la légende ne doit pas agir sur la carte
	function isoler(element) {
		L.DomEvent.disableClickPropagation(element);
		L.DomEvent.disableScrollPropagation(element);
	}
</script>

<div class={['legende-foret', surCarte ? 'sur-carte' : 'dessous']} {@attach surCarte && isoler}>
	<button type="button" onclick={basculer} aria-expanded={ouverte} title="Afficher ou masquer la légende des forêts">
		Forêts <span aria-hidden="true">{ouverte ? '▾' : '▸'}</span>
	</button>
	{#if ouverte}
		<div class="liste">
			{#each groupes as [groupe, liste] (groupe)}
				<div class="groupe">{groupe}</div>
				{#each liste as t (t.couleur)}
					<div class="type">
						<span class="carre" style:background={COUCHES[fond]?.teinteForet}><span style:background={t.couleur} style:opacity={COUCHES.foret.opacite}></span></span>
						{t.nom}
					</div>
				{/each}
			{:else}
				<div>{chargement ? 'Chargement…' : 'Pas de forêt affichée ici'}</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.legende-foret {
		display: flex;
		flex-direction: column;
		background: rgb(255 255 255 / 92%);
		border: 1px solid var(--ligne);
		border-radius: 6px;
		color: var(--texte);
		font-size: 0.75rem;
		line-height: 1.35;
		cursor: default;
	}
	.sur-carte {
		position: absolute;
		left: 10px;
		bottom: 36px; /* au-dessus de l'échelle */
		z-index: 900;
		max-width: min(62%, 230px);
		max-height: calc(55% - 36px);
	}
	.dessous {
		margin-top: 0.4rem;
	}
	.dessous .liste {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem 0.8rem;
	}
	.dessous .groupe {
		flex-basis: 100%;
		margin-top: 0.1rem;
	}
	button {
		flex: none;
		justify-content: space-between;
		gap: 0.5rem;
		min-height: 32px;
		padding: 0.2rem 0.5rem;
		border: none;
		background: none;
		color: inherit;
		font-size: inherit;
		font-weight: 700;
	}
	.liste {
		overflow-y: auto;
		padding: 0 0.5rem 0.4rem;
	}
	.groupe {
		margin-top: 0.25rem;
		color: var(--gris);
		font-weight: 600;
	}
	.groupe:first-child {
		margin-top: 0;
	}
	.type {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	/* même transparence que la couche, sur la teinte du fond : les couleurs correspondent à la carte */
	.carre {
		flex: none;
		width: 16px;
		height: 12px;
		border: 1px solid rgb(0 0 0 / 35%);
	}
	.carre span {
		display: block;
		height: 100%;
	}
</style>
