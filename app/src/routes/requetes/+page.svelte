<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import { exporterTableau } from '#lib/export.js';
	import { croiser, DIMENSIONS, disponible, EXEMPLES, filtrer, lignesDeBase, MESURES, SOURCES, valeursTriees } from '#lib/requetes.js';

	const VIDE = '__vide'; // « non renseigné » dans l'URL et les listes
	const DEFAUT = { source: 'saisons', ligne: 'espece', colonne: 'arbre', mesure: 'nombre' };

	// La requête est gardée dans l'URL : on peut revenir en arrière ou la partager
	function lireUrl() {
		const p = page.url.searchParams;
		const q = { ...DEFAUT, pourcent: p.get('pourcent') === '1', sansVides: p.has('ligne') ? p.get('sansVides') === '1' : true, filtres: [] };
		if (SOURCES[p.get('source')]) q.source = p.get('source');
		if (DIMENSIONS[p.get('ligne')]) q.ligne = p.get('ligne');
		if (p.has('colonne')) q.colonne = DIMENSIONS[p.get('colonne')] ? p.get('colonne') : '';
		if (MESURES[p.get('mesure')]) q.mesure = p.get('mesure');
		for (const f of p.getAll('f')) {
			const i = f.indexOf(':');
			if (DIMENSIONS[f.slice(0, i)]) q.filtres.push({ dim: f.slice(0, i), valeur: f.slice(i + 1) });
		}
		return q;
	}
	let q = $state(lireUrl());
	let nouveauFiltre = $state('');
	let choix = $state(null); // case ouverte : { titre, lignes }

	const ctx = $derived({ essences: new Map(donnees.config.essences.map((e) => [e.code, e.nom])) });
	const dims = $derived(Object.entries(DIMENSIONS).filter(([, d]) => disponible(d, q.source)));
	const avecEspece = $derived([q.ligne, q.colonne, ...q.filtres.map((f) => f.dim)].includes('espece'));
	const interdite = (m) => m.sansEspece && avecEspece;
	const mesures = $derived(Object.entries(MESURES).filter(([, m]) => disponible(m, q.source)));

	// Un choix devenu impossible (changement de source, espèce ajoutée) revient à une valeur sûre
	function corriger() {
		const ok = (d) => d && disponible(DIMENSIONS[d], q.source);
		if (!ok(q.ligne)) q.ligne = 'espece';
		if (q.colonne && (!ok(q.colonne) || q.colonne === q.ligne)) q.colonne = '';
		q.filtres = q.filtres.filter((f) => ok(f.dim));
		const m = MESURES[q.mesure];
		if (!disponible(m, q.source) || (m.sansEspece && [q.ligne, q.colonne, ...q.filtres.map((f) => f.dim)].includes('espece')))
			q.mesure = 'nombre';
		choix = null;
	}
	corriger();

	const base = $derived(lignesDeBase(q.source, donnees.nids, donnees.observations, donnees.config));
	const filtrees = $derived(
		filtrer(base, q.filtres.filter((f) => f.valeur !== '').map((f) => ({ dim: f.dim, valeur: f.valeur === VIDE ? null : f.valeur })), ctx)
	);
	const resultat = $derived(croiser(filtrees, q, ctx));
	const enPourcent = $derived(q.pourcent && q.mesure === 'nombre' && Boolean(q.colonne));
	const maxi = $derived(Math.max(0, ...resultat.rangees.flatMap((r) => r.cellules.map((c) => c.valeur || 0))));

	$effect(() => {
		const p = new URLSearchParams({ source: q.source, ligne: q.ligne, colonne: q.colonne, mesure: q.mesure });
		if (q.pourcent) p.set('pourcent', '1');
		if (q.sansVides) p.set('sansVides', '1');
		for (const f of q.filtres) if (f.valeur !== '') p.append('f', `${f.dim}:${f.valeur}`);
		goto(`/requetes?${p}`, { shallow: true, replace: true });
	});

	const nom = (v) => v ?? 'Non renseigné';
	const nombre = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
	function afficher(c, total) {
		if (c.valeur == null) return '—';
		if (enPourcent) return total ? `${Math.round((100 * c.valeur) / total)} %` : '—';
		return c.pourcent ? `${Math.round(100 * c.valeur)} %` : nombre(c.valeur);
	}
	const detail = (c) => (enPourcent ? nombre(c.valeur) : c.valeur == null ? null : c.detail);
	const fond = (c) => (c.valeur && maxi ? `color-mix(in srgb, var(--vert) ${Math.round((32 * c.valeur) / maxi)}%, transparent)` : null);

	function ouvrir(c, titre) {
		choix = c.lignes.length ? { titre, lignes: [...c.lignes].sort((a, b) => a.nid.code.localeCompare(b.nid.code) || (b.bilan?.annee ?? 0) - (a.bilan?.annee ?? 0)) } : null;
	}
	function ajouterFiltre() {
		if (nouveauFiltre) q.filtres.push({ dim: nouveauFiltre, valeur: '' });
		nouveauFiltre = '';
	}
	function inverser() {
		if (q.colonne) [q.ligne, q.colonne] = [q.colonne, q.ligne];
		choix = null;
	}
	function exemple(e) {
		q = { ...DEFAUT, ...e, nom: undefined, pourcent: false, sansVides: true, filtres: [] };
		choix = null;
	}

	async function exporter() {
		const val = (c) => (c.valeur == null ? null : c.pourcent ? Math.round(1000 * c.valeur) / 10 : Math.round(100 * c.valeur) / 100);
		const r = $state.snapshot(resultat);
		const entete = (c) => (r.general.pourcent ? `${c} (%)` : c);
		try {
			await exporterTableau(
				[
					[DIMENSIONS[q.ligne].nom, ...r.colonnes.map((c) => entete(nom(c))), entete('Ensemble')],
					...r.rangees.map((l) => [nom(l.valeur), ...l.cellules.map(val), val(l.total)]),
					['Ensemble', ...r.totaux.map(val), val(r.general)]
				],
				[q.ligne, q.colonne].filter(Boolean).join('-')
			);
		} catch (e) {
			console.error(e);
			notifications.erreur('Échec de l’export');
		}
	}
</script>

<a class="retour" href="/plus">‹ Plus</a>
<h1>Requêtes</h1>
{#if !donnees.peutRequeter}
	<p>Cette page est réservée. Un administrateur peut l’ouvrir à d’autres membres dans Administration → Paramètres.</p>
{:else}
	<div class="exemples">
		{#each EXEMPLES as e (e.nom)}<button class="secondaire petit" onclick={() => exemple(e)}>{e.nom}</button>{/each}
	</div>

	<div class="bloc reglages">
		<div>
			<label for="q-source">Compter</label>
			<select id="q-source" bind:value={q.source} onchange={corriger}>
				{#each Object.entries(SOURCES) as [k, s] (k)}<option value={k}>{s.nom}</option>{/each}
			</select>
		</div>
		<div>
			<label for="q-mesure">Résultat</label>
			<select id="q-mesure" bind:value={q.mesure} onchange={corriger}>
				{#each mesures as [k, m] (k)}<option value={k} disabled={interdite(m)}>{m.nom}</option>{/each}
			</select>
		</div>
		<div>
			<label for="q-ligne">Lignes</label>
			<select id="q-ligne" bind:value={q.ligne} onchange={corriger}>
				{#each dims as [k, d] (k)}<option value={k}>{d.nom}</option>{/each}
			</select>
		</div>
		<div>
			<label for="q-colonne">Colonnes</label>
			<select id="q-colonne" bind:value={q.colonne} onchange={corriger}>
				<option value="">Aucune</option>
				{#each dims as [k, d] (k)}{#if k !== q.ligne}<option value={k}>{d.nom}</option>{/if}{/each}
			</select>
		</div>
	</div>
	<p class="discret">
		{SOURCES[q.source].aide}
		{#if avecEspece && q.source === 'saisons'}Le taux d’occupation n’est pas proposé avec l’espèce : un nid vide n’appartient à aucune espèce.{/if}
	</p>

	<div class="filtres-q">
		{#each q.filtres as f, i (i)}
			<div class="filtre">
				<span>{DIMENSIONS[f.dim].nom}</span>
				<select bind:value={f.valeur} onchange={() => (choix = null)} aria-label={DIMENSIONS[f.dim].nom}>
					<option value="">Toutes les valeurs</option>
					{#each valeursTriees(f.dim, base, ctx) as v (v)}<option value={v ?? VIDE}>{nom(v)}</option>{/each}
				</select>
				<button class="secondaire petit" onclick={() => (q.filtres.splice(i, 1), (choix = null))} aria-label="Retirer ce filtre">✕</button>
			</div>
		{/each}
		<select bind:value={nouveauFiltre} onchange={() => (ajouterFiltre(), corriger())} aria-label="Ajouter un filtre">
			<option value="">+ Ajouter un filtre</option>
			{#each dims as [k, d] (k)}<option value={k}>{d.nom}</option>{/each}
		</select>
	</div>

	<div class="options">
		<label class="case"><input type="checkbox" bind:checked={q.sansVides} onchange={() => (choix = null)} /> Masquer les non renseignés</label>
		{#if q.mesure === 'nombre' && q.colonne}
			<label class="case"><input type="checkbox" bind:checked={q.pourcent} /> En % de la ligne</label>
		{/if}
	</div>

	{#if !donnees.chargees}
		<p class="discret">Chargement des données…</p>
	{:else if !resultat.rangees.length}
		<p class="discret">Aucun résultat.</p>
	{:else}
		<div class="defilement-h">
			<table>
				<thead>
					<tr>
						<th>{DIMENSIONS[q.ligne].nom}</th>
						{#each resultat.colonnes as c (c)}<th>{nom(c)}</th>{/each}
						<th>Ensemble</th>
					</tr>
				</thead>
				<tbody>
					{#each resultat.rangees as r (r.valeur)}
						<tr>
							<td>{nom(r.valeur)}</td>
							{#each r.cellules as c, i (i)}
								<td style:background={fond(c)}>{@render contenu(c, r.total.valeur, `${nom(r.valeur)} × ${nom(resultat.colonnes[i])}`)}</td>
							{/each}
							<td class="total">{@render contenu(r.total, r.total.valeur, nom(r.valeur))}</td>
						</tr>
					{/each}
					<tr class="total">
						<td>Ensemble</td>
						{#each resultat.totaux as c, i (i)}<td>{@render contenu(c, resultat.general.valeur, nom(resultat.colonnes[i]))}</td>{/each}
						<td>{@render contenu(resultat.general, resultat.general.valeur, 'Ensemble')}</td>
					</tr>
				</tbody>
			</table>
		</div>
		<p class="discret">
			Touchez une case pour voir les nids. Un nid qui a plusieurs valeurs (deux espèces, par exemple) compte dans chacune, mais une
			seule fois dans « Ensemble ». Sur de petits effectifs, les pourcentages varient beaucoup.
		</p>
		<div class="actions">
			<button class="secondaire" onclick={inverser} disabled={!q.colonne}>Inverser lignes et colonnes</button>
			<button class="secondaire" onclick={exporter}>Exporter en Excel</button>
		</div>
	{/if}

	{#if choix}
		<h2>{choix.titre} ({choix.lignes.length})</h2>
		<ul class="liste">
			{#each choix.lignes as l (`${l.nid.id}-${l.bilan?.annee}`)}
				<li>
					<a href="/nids/{encodeURIComponent(l.nid.id)}">
						<div class="titre">{l.nid.code} {#if l.bilan}<span class="pastille">{l.bilan.annee}</span>{/if}</div>
						<div class="sous">{[l.nid.commune, l.nid.boisement, l.bilan?.espece].filter(Boolean).join(' · ')}</div>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

{#snippet contenu(c, total, titre)}
	{#if c.lignes.length}
		<button class="valeur" onclick={() => ouvrir(c, titre)}>
			<strong>{afficher(c, total)}</strong>
			{#if detail(c)}<span class="discret">{detail(c)}</span>{/if}
		</button>
	{:else}<span class="discret">—</span>{/if}
{/snippet}

<style>
	.exemples,
	.options {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1rem;
	}
	.exemples {
		gap: 0.4rem;
		margin-bottom: 0.8rem;
	}
	.reglages {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.2rem 0.7rem;
		margin-bottom: 0.4rem;
	}
	@media (max-width: 599px) {
		.reglages > :nth-child(-n + 2) {
			grid-column: 1 / -1;
		}
	}
	.filtres-q {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		max-width: 480px;
	}
	.filtre {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.filtre span {
		flex: 0 0 34%;
		font-size: 0.9rem;
	}
	.filtre select {
		flex: 1;
		min-width: 0;
	}
	.valeur {
		display: block;
		width: 100%;
		min-height: 0;
		padding: 0.15rem 0;
		background: none;
		border: none;
		color: inherit;
		text-align: left;
		font-weight: normal;
	}
	.valeur .discret {
		display: block;
	}
	td.total,
	tr.total td {
		background: var(--vert-clair);
	}
</style>
