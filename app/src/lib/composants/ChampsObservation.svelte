<script>
	// Champs d'une observation (sans le nid ni la date), communs à « Nouvelle observation » et « Nouveau nid »
	import { donnees } from '#lib/donnees.svelte.js';
	import { INDICES, PRECISIONS_EFFECTIF } from '#lib/constantes.js';
	import { valeursDistinctes } from '#lib/filtres.js';

	let { f = $bindable(), apresEspece } = $props();
	let nouvelObservateur = $state('');

	const personnes = $derived(
		[...new Set([...donnees.config.personnes, ...valeursDistinctes(donnees.observations, 'observateurs')])].sort()
	);

	/** Appelée aussi à la validation, pour un nom tapé mais pas ajouté */
	export function ajouterObservateur() {
		const n = nouvelObservateur.trim();
		if (n && !f.observateurs.includes(n)) f.observateurs.push(n);
		nouvelObservateur = '';
	}
</script>

<div class="bloc">
	<label for="obs">Observateurs</label>
	<div class="puces">
		{#each f.observateurs as o, i (o)}
			<button type="button" class="petit secondaire" onclick={() => f.observateurs.splice(i, 1)}>{o} ✕</button>
		{/each}
	</div>
	<div class="ligne">
		<input id="obs" type="text" list="liste-obs" bind:value={nouvelObservateur} placeholder="Ajouter un nom (texte libre)" autocomplete="off"
			onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), ajouterObservateur())} />
		<button type="button" class="secondaire" style="flex:0 0 auto" onclick={ajouterObservateur}>Ajouter</button>
	</div>
	<datalist id="liste-obs">{#each personnes as p (p)}<option value={p}></option>{/each}</datalist>

	<label for="espece">Espèce observée</label>
	<select id="espece" bind:value={f.espece} disabled={f.nonOccupe}>
		<option value="">{f.nonOccupe ? 'Aucune (nid vide)' : 'Indéterminée'}</option>
		{#each donnees.config.especes as e (e)}<option>{e}</option>{/each}
	</select>
	{@render apresEspece?.()}
</div>

<div class="bloc">
	<label for="indice">Indice de reproduction</label>
	<select id="indice" bind:value={f.indiceRepro} disabled={f.nonOccupe}>
		<option value="">— Aucun —</option>
		{#each Object.entries(INDICES) as [k, v] (k)}<option value={k}>{k} · {v}</option>{/each}
	</select>
	<label class="case">
		<input type="checkbox" bind:checked={f.nonOccupe} onchange={() => f.nonOccupe && ((f.indiceRepro = ''), (f.espece = ''))} />
		Nid non occupé / vide
	</label>
	<div class="ligne">
		<div>
			<label for="pous">Poussins</label>
			<input id="pous" type="number" min="0" max="10" inputmode="numeric" bind:value={f.nbPoussins} />
		</div>
		<div>
			<label for="pous-p">Précision</label>
			<select id="pous-p" bind:value={f.nbPoussinsPrecision}>
				{#each Object.entries(PRECISIONS_EFFECTIF) as [k, v] (k)}<option value={k}>{v}</option>{/each}
			</select>
		</div>
	</div>
	<div class="ligne">
		<div>
			<label for="jeunes">Jeunes à l’envol</label>
			<input id="jeunes" type="number" min="0" max="10" inputmode="numeric" bind:value={f.nbJeunesEnvol} />
		</div>
		<div>
			<label for="jeunes-p">Précision</label>
			<select id="jeunes-p" bind:value={f.nbJeunesEnvolPrecision}>
				{#each Object.entries(PRECISIONS_EFFECTIF) as [k, v] (k)}<option value={k}>{v}</option>{/each}
			</select>
		</div>
	</div>
	<label for="rem">Remarques</label>
	<textarea id="rem" bind:value={f.remarque}></textarea>
</div>

<style>
	.puces {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-bottom: 0.4rem;
	}
</style>
