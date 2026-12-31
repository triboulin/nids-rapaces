<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { CATEGORIES } from '#lib/constantes.js';
	import { anneesSuivies, categorieControle, cleDate, formatDate } from '#lib/regles.js';
	import { valeursDistinctes } from '#lib/filtres.js';
	import { saison } from '#lib/saison.svelte.js';
	import { resumeObservation } from '#lib/affichage.js';

	// Par défaut, la saison choisie dans la barre du haut ; « toutes » montre tout l'historique
	const VIDES = { q: '', toutes: '', du: '', au: '', espece: '', observateur: '', commune: '', bilan: '', miennes: '' };
	let f = $state(Object.fromEntries(Object.entries(VIDES).map(([k, v]) => [k, page.url.searchParams.get(k) ?? v])));
	let ouvert = $state(false);
	let limite = $state(60);

	const annees = $derived([...new Set([saison.courante, ...anneesSuivies(donnees.observations)])].sort((a, b) => b - a));
	const choixSaison = $derived(f.toutes ? 'toutes' : String(saison.annee));
	function changerSaison(v) {
		if (v === 'toutes') f.toutes = '1';
		else {
			f.toutes = '';
			saison.choisir(v);
		}
	}
	const observateurs = $derived(valeursDistinctes(donnees.observations, 'observateurs'));
	const communes = $derived(valeursDistinctes(donnees.nids, 'commune'));
	const nbFiltres = $derived(Object.entries(f).filter(([k, v]) => k !== 'q' && k !== 'toutes' && v).length);

	const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

	// Toutes saisons confondues : la saison s'applique ensuite, pour pouvoir dire ce qu'elle masque
	const trouves = $derived.by(() => {
		const q = norm(f.q).trim();
		const uid = donnees.utilisateur?.uid;
		return donnees.observations
			.filter((o) => {
				const n = donnees.nidsParId.get(o.nidId);
				if (f.du && (!o.date || o.date < f.du)) return false;
				if (f.au && (!o.date || o.date > f.au)) return false;
				if (f.espece && o.espece !== f.espece) return false;
				if (f.observateur && !(o.observateurs || []).includes(f.observateur)) return false;
				if (f.commune && n?.commune !== f.commune) return false;
				if (f.bilan && categorieControle(o, donnees.config) !== f.bilan) return false;
				if (f.miennes && o.createdBy !== uid) return false;
				if (q) {
					const t = norm([n?.code ?? o.nidId, o.remarque, o.espece, n?.commune, n?.boisement, ...(o.observateurs || [])].join(' '));
					if (!q.split(/\s+/).every((m) => t.includes(m))) return false;
				}
				return true;
			})
			.sort((a, b) => cleDate(b).localeCompare(cleDate(a)) || donnees.codeNid(a.nidId).localeCompare(donnees.codeNid(b.nidId)));
	});
	const resultats = $derived(f.toutes ? trouves : trouves.filter((o) => o.annee === saison.annee));

	$effect(() => {
		const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
		const s = p.toString();
		goto(`/observations${s ? `?${s}` : ''}`, { shallow: true, replace: true });
	});
</script>

<div class="entete">
	<h1>Contrôles <span class="discret">({resultats.length})</span></h1>
	{#if donnees.estParticipant}<a class="bouton" href="/observations/nouvelle">+ Contrôle</a>{/if}
</div>

<div class="recherche">
	<select class="saison-obs" value={choixSaison} onchange={(e) => changerSaison(e.currentTarget.value)} aria-label="Saison">
		{#each annees as a (a)}<option value={String(a)}>{a}</option>{/each}
		<option value="toutes">Toutes</option>
	</select>
	<input type="search" placeholder="Nid, remarque…" bind:value={f.q} />
	<button class="secondaire" onclick={() => (ouvert = !ouvert)}>Filtres{nbFiltres ? ` (${nbFiltres})` : ''}</button>
</div>

{#if ouvert}
	<div class="bloc filtres">
		<div><label for="o-du">Du</label><input id="o-du" type="date" bind:value={f.du} /></div>
		<div><label for="o-au">Au</label><input id="o-au" type="date" bind:value={f.au} /></div>
		<div>
			<label for="o-esp">Espèce observée</label>
			<select id="o-esp" bind:value={f.espece}>
				<option value="">Toutes</option>
				{#each donnees.config.especes as e (e)}<option>{e}</option>{/each}
			</select>
		</div>
		<div>
			<label for="o-obs">Observateur</label>
			<select id="o-obs" bind:value={f.observateur}>
				<option value="">Tous</option>
				{#each observateurs as o (o)}<option>{o}</option>{/each}
			</select>
		</div>
		<div>
			<label for="o-com">Commune du nid</label>
			<select id="o-com" bind:value={f.commune}>
				<option value="">Toutes</option>
				{#each communes as c (c)}<option>{c}</option>{/each}
			</select>
		</div>
		<div>
			<label for="o-bilan">Résultat</label>
			<select id="o-bilan" bind:value={f.bilan}>
				<option value="">Tous</option>
				{#each Object.entries(CATEGORIES) as [k, c] (k)}<option value={k}>{c.bilan}</option>{/each}
			</select>
		</div>
		{#if donnees.estParticipant}
			<div>
				<label for="o-mien">Auteur</label>
				<select id="o-mien" bind:value={f.miennes}>
					<option value="">Tout le monde</option>
					<option value="1">Mes saisies</option>
				</select>
			</div>
		{/if}
		<div style="display:flex;align-items:end;padding-top:.6rem">
			<button class="secondaire petit" onclick={() => (f = { ...VIDES, toutes: f.toutes })}>Réinitialiser</button>
		</div>
	</div>
{/if}

<ul class="liste">
	{#each resultats.slice(0, limite) as o (o.id)}
		{const cat = $derived(categorieControle(o, donnees.config))}
		<li>
			<a href="/observations/{o.id}">
				<div class="titre">
					<span class="point" style:background={CATEGORIES[cat].couleur}></span>
					{donnees.codeNid(o.nidId)}
					<span class="discret">{formatDate(o.date, o.annee)}</span>
					{#if o._attente}<span class="pastille attente">non envoyé</span>{/if}
				</div>
				<div class="sous">
					{resumeObservation(o)}
				</div>
				{#if o.remarque}<div class="sous">{o.remarque}</div>{/if}
			</a>
		</li>
	{:else}
		<li class="discret">
			{#if !donnees.chargees}Chargement…
			{:else if trouves.length}
				Aucun contrôle en {saison.annee}.
				<button class="secondaire petit" onclick={() => changerSaison('toutes')}>Voir les autres saisons ({trouves.length})</button>
			{:else}Aucun contrôle.{/if}
		</li>
	{/each}
</ul>
{#if resultats.length > limite}
	<button class="secondaire large" onclick={() => (limite += 100)}>Afficher plus</button>
{/if}

<style>
	.entete {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		margin-bottom: 0.9rem;
	}
	.entete h1 {
		margin: 0;
	}
	.recherche {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 0.6rem;
	}
	.recherche input {
		flex: 1;
		min-width: 0;
	}
	.saison-obs {
		width: auto;
		flex: 0 0 auto;
	}
</style>
