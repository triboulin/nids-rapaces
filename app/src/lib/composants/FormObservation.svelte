<script>
	import { donnees } from '#lib/donnees.svelte.js';
	import { ETATS } from '#lib/constantes.js';
	import { alerteDerangement, aujourdhui, derniereEspece } from '#lib/regles.js';
	import { libelleEspece, pointsAnnee } from '#lib/affichage.js';
	import { saison } from '#lib/saison.svelte.js';
	import Carte from './Carte.svelte';
	import ChampsObservation from './ChampsObservation.svelte';
	import { champsObservation, observationSaisie } from '#lib/saisie-observation.js';
	import { maPosition } from '#lib/position.svelte.js';
	import { formatDistance } from '#lib/geo.js';
	import { estActif } from '#lib/regles.js';
	import { onMount } from 'svelte';

	let { initial = null, nidId = '', creation = false, onvalider, onannuler } = $props();

	// svelte-ignore state_referenced_locally
	let f = $state(champsObservation([donnees.monNom].filter(Boolean), { nidId, ...(initial ? $state.snapshot(initial) : {}) }));
	let champs = $state();

	let changerEtat = $state('');
	let commentaireEtat = $state('');
	let erreur = $state('');
	let choixCarte = $state(false);
	const pointsChoix = $derived(
		choixCarte
			? pointsAnnee({
					nids: donnees.nids,
					coords: donnees.coords,
					controlesParNid: donnees.controlesParNid,
					config: donnees.config,
					annee: saison.annee
				})
			: []
	);
	function choisirNid(id) {
		codeSaisi = donnees.codeNid(id);
		choixCarte = false;
	}

	// Les 3 nids les plus proches de l'utilisateur, pour choisir d'un geste sur le terrain
	const proches = $derived.by(() => {
		if (!creation || !donnees.estParticipant || !maPosition.connue) return [];
		const res = [];
		for (const n of donnees.nids) {
			if (!estActif(n)) continue;
			const d = maPosition.distance(donnees.coords.get(n.id));
			if (d < 5000) res.push({ id: n.id, code: n.code, d });
		}
		return res.sort((a, b) => a.d - b.d).slice(0, 3);
	});
	onMount(async () => {
		// sans redemander l'autorisation : seulement si elle est déjà accordée
		if (!creation || codeSaisi || !donnees.estParticipant) return;
		const p = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
		if (p?.state === 'granted') maPosition.demander();
	});

	// On tape un code, on enregistre l'identifiant du nid ; en modification, le nid ne change pas
	// svelte-ignore state_referenced_locally
	let codeSaisi = $state(f.nidId ? donnees.codeNid(f.nidId) : '');
	const nid = $derived.by(() => {
		if (!creation) return donnees.nidsParId.get(f.nidId);
		const c = codeSaisi.trim();
		return donnees.nids.find((n) => n.code === c) ?? donnees.nidsParId.get(c); // l'ancien code marche encore
	});
	const codes = $derived(donnees.nids.map((n) => n.code).sort());
	const alerte = $derived(
		nid && f.date
			? alerteDerangement({
					nid,
					controles: controlesNid,
					especeSaisie: f.espece,
					dateIso: f.date,
					config: donnees.config,
					idEnCours: initial?.id
				})
			: null
	);

	// Rappelée, mais jamais remplie d'office : l'occupant peut avoir changé depuis
	const controlesNid = $derived(nid ? (donnees.controlesParNid.get(nid.id) || []).filter((o) => !initial || o.id !== initial.id) : []);
	const precedente = $derived(nid ? derniereEspece(nid, controlesNid) : null);

	function valider(e) {
		e.preventDefault();
		erreur = '';
		if (!nid) return (erreur = 'Choisissez un nid existant.');
		if (!f.date) return (erreur = 'Indiquez la date.');
		champs.ajouterObservateur();
		const obs = observationSaisie($state.snapshot(f), nid.id);
		onvalider(obs, changerEtat ? { etat: changerEtat, commentaire: commentaireEtat.trim() } : null);
	}
</script>

<form onsubmit={valider}>
	<div class="bloc">
		<label for="nid">Nid *</label>
		{#if creation}
			<input id="nid" type="text" list="liste-codes" bind:value={codeSaisi} required autocomplete="off" placeholder="Code du nid" />
			<datalist id="liste-codes">{#each codes as c (c)}<option value={c}></option>{/each}</datalist>
			{#if donnees.estParticipant && !nid}
				<div class="proches">
					{#each proches as p (p.id)}
						<button type="button" class="secondaire petit" onclick={() => (codeSaisi = p.code)}>{p.code} · {formatDistance(p.d)}</button>
					{:else}
						{#if maPosition.recherche}
							<span class="discret">Recherche des nids proches…</span>
						{:else if maPosition.connue}
							<span class="discret">Aucun nid à moins de 5 km.</span>
						{:else}
							<button type="button" class="secondaire petit" onclick={() => maPosition.demander()}>◎ Nids proches de moi</button>
						{/if}
					{/each}
				</div>
				{#if maPosition.erreur}<p class="discret">{maPosition.erreur}</p>{/if}
			{/if}
			{#if donnees.estParticipant}
				<button type="button" class="lien-carte" onclick={() => (choixCarte = !choixCarte)}>
					{choixCarte ? 'Fermer la carte' : 'Choisir sur la carte'}
				</button>
				{#if choixCarte}
					<p class="discret">Touchez un nid puis « Choisir ce nid ».</p>
					<Carte points={pointsChoix} hauteur="320px" sauverVue ajuster={false} onselect={choisirNid} libelleSelection="Choisir ce nid" />
				{/if}
			{/if}
		{:else}
			<input id="nid" type="text" value={donnees.codeNid(f.nidId)} readonly />
		{/if}
		{#if nid}
			<p class="discret">{nid.commune} {nid.boisement ? `· ${nid.boisement}` : ''} · {ETATS[nid.etat]?.libelle}</p>
		{:else if codeSaisi}
			<p class="alerte attention">Aucun nid avec ce code.</p>
		{/if}
		<label for="date">Date *</label>
		<input id="date" type="date" bind:value={f.date} max={aujourdhui()} required />
	</div>

	{#if alerte}
		<div class="alerte {alerte.niveau === 'alerte' ? 'attention' : 'info'}">
			{#if alerte.niveau === 'alerte'}<strong>Attention au dérangement</strong><br />{/if}{alerte.message}
		</div>
	{/if}

	<ChampsObservation bind:this={champs} bind:f>
		{#snippet apresEspece()}
			{#if precedente && !f.nonOccupe}
				<p class="discret">
					Dernière espèce connue sur ce nid : {libelleEspece(nid, controlesNid)}.
					{#if f.espece !== precedente.espece}
						<button type="button" class="secondaire petit" onclick={() => (f.espece = precedente.espece)}>Même espèce</button>
					{/if}
				</p>
			{/if}
		{/snippet}
	</ChampsObservation>

	{#if creation && nid}
		<div class="bloc">
			<label for="etat">État du nid constaté</label>
			<select id="etat" bind:value={changerEtat}>
				<option value="">Inchangé ({ETATS[nid.etat]?.libelle})</option>
				{#each Object.entries(ETATS) as [k, v] (k)}{#if k !== nid.etat}<option value={k}>{v.libelle}</option>{/if}{/each}
			</select>
			{#if changerEtat}
				<label for="etat-com">Commentaire sur l’état</label>
				<input id="etat-com" type="text" bind:value={commentaireEtat} />
			{/if}
		</div>
	{/if}

	{#if erreur}<div class="alerte erreur">{erreur}</div>{/if}
	<div class="actions">
		<button type="submit">Enregistrer</button>
		<button type="button" class="secondaire" onclick={onannuler}>Annuler</button>
	</div>
</form>

<style>
	.proches {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.5rem;
	}
	.lien-carte {
		background: none;
		border: none;
		padding: 0.3rem 0;
		color: var(--vert);
		text-decoration: underline;
		font-weight: 500;
	}
</style>
