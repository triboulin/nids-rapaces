<script>
	import { donnees } from '#lib/donnees.svelte.js';
	import { CERTITUDES, ETATS, STATUTS_BOISEMENT } from '#lib/constantes.js';
	import { valeursDistinctes, FILTRES_VIDES } from '#lib/filtres.js';
	import { saison } from '#lib/saison.svelte.js';

	let { filtres = $bindable(), avecTri = true } = $props();

	const communes = $derived(valeursDistinctes(donnees.nids, 'commune'));
	const decouvreurs = $derived(valeursDistinctes(donnees.nids, 'decouvreurs'));
	const nbActifs = $derived(
		Object.entries(filtres).filter(([k, v]) => k !== 'q' && k !== 'tri' && v && v !== FILTRES_VIDES[k]).length
	);
	let ouvert = $state(false);
</script>

<div class="recherche">
	<input type="search" placeholder="Code, commune, lieu-dit…" bind:value={filtres.q} />
	<button class="secondaire" onclick={() => (ouvert = !ouvert)} aria-expanded={ouvert}>
		Filtres{nbActifs ? ` (${nbActifs})` : ''}
	</button>
</div>

{#if ouvert}
	<div class="bloc filtres">
		<div>
			<label for="f-espece">Espèce</label>
			<select id="f-espece" bind:value={filtres.espece}>
				<option value="">Toutes</option>
				<option value="__inconnue">Inconnue</option>
				{#each donnees.config.especes as e (e)}<option>{e}</option>{/each}
			</select>
		</div>
		<div>
			<label for="f-cert">Certitude de l’espèce</label>
			<select id="f-cert" bind:value={filtres.certitude}>
				<option value="">Toutes</option>
				{#each Object.entries(CERTITUDES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
			</select>
		</div>
		<div>
			<label for="f-etat">État du nid</label>
			<select id="f-etat" bind:value={filtres.etat}>
				<option value="actifs">En place ou à rechercher</option>
				<option value="tous">Tous (y compris disparus)</option>
				{#each Object.entries(ETATS) as [k, v] (k)}<option value={k}>{v.libelle}</option>{/each}
			</select>
		</div>
		<div>
			<label for="f-commune">Commune</label>
			<select id="f-commune" bind:value={filtres.commune}>
				<option value="">Toutes</option>
				{#each communes as c (c)}<option>{c}</option>{/each}
			</select>
		</div>
		<div>
			<label for="f-statut">Statut du boisement</label>
			<select id="f-statut" bind:value={filtres.statut}>
				<option value="">Tous</option>
				{#each Object.entries(STATUTS_BOISEMENT) as [k, v] (k)}<option value={k}>{v}</option>{/each}
			</select>
		</div>
		<div>
			<label for="f-dec">Découvreur</label>
			<select id="f-dec" bind:value={filtres.decouvreur}>
				<option value="">Tous</option>
				{#each decouvreurs as d (d)}<option>{d}</option>{/each}
			</select>
		</div>
		<div>
			<label for="f-bilan">Bilan de la saison {saison.annee}</label>
			<select id="f-bilan" bind:value={filtres.bilan}>
				<option value="">Tous</option>
				<option value="non_controle">Pas encore contrôlé</option>
				<option value="controle">Contrôlé</option>
				<option value="occupe">Occupé (couple ou jeunes)</option>
				<option value="jeunes">Jeunes repérés</option>
				<option value="couple">Couple repéré (sans jeunes)</option>
				<option value="autre">Contrôlé, rien repéré</option>
			</select>
		</div>
		<div>
			<label for="f-actrl">Marqués « à contrôler »</label>
			<select id="f-actrl" bind:value={filtres.aControler}>
				<option value="">Indifférent</option>
				<option value="1">Oui</option>
			</select>
		</div>
		{#if avecTri}
			<div>
				<label for="f-tri">Trier par</label>
				<select id="f-tri" bind:value={filtres.tri}>
					<option value="code">Code</option>
					<option value="commune">Commune</option>
					<option value="recent">Contrôle le plus récent</option>
					<option value="ancien">Contrôle le plus ancien</option>
				</select>
			</div>
		{/if}
		<div class="reinit">
			<button class="secondaire petit" onclick={() => (filtres = { ...FILTRES_VIDES })}>Réinitialiser</button>
		</div>
	</div>
{/if}

<style>
	.recherche {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 0.6rem;
	}
	.recherche input {
		flex: 1;
	}
	.reinit {
		display: flex;
		align-items: end;
		padding-top: 0.6rem;
	}
</style>
