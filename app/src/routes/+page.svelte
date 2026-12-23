<script>
	import { goto } from '$app/navigation';
	import { donnees } from '#lib/donnees.svelte.js';
	import { attente } from '#lib/attente.svelte.js';
	import { CATEGORIES, ETATS } from '#lib/constantes.js';
	import {
		anneesSuivies,
		bilanSaison,
		estActif,
		formatDate,
		nidsNonRevus,
		tauxOccupation,
		trierParDate
	} from '#lib/regles.js';
	import { pointsAnnee, libelleEspece } from '#lib/affichage.js';
	import Carte from '#lib/composants/Carte.svelte';
	import { saison } from '#lib/saison.svelte.js';

	const anneeCourante = new Date().getFullYear();
	const annees = $derived.by(() => {
		const a = anneesSuivies(donnees.observations);
		if (!a.includes(anneeCourante)) a.unshift(anneeCourante);
		return a;
	});
	const annee = $derived(saison.annee);

	const actifs = $derived(donnees.nids.filter(estActif));
	const bilans = $derived(
		donnees.nids
			.map((n) => bilanSaison(n, donnees.controlesParNid.get(n.code) || [], annee, donnees.config))
			.filter(Boolean)
	);
	const stats = $derived({
		suivis: actifs.length,
		controles: donnees.observations.filter((o) => o.annee === annee).length,
		nidsControles: bilans.length,
		couples: bilans.filter((b) => b.occupe).length,
		jeunes: bilans.filter((b) => b.categorie === 'jeunes').length,
		envol: bilans.reduce((s, b) => s + (b.jeunes?.n || 0), 0)
	});
	const taux = $derived(
		tauxOccupation(donnees.nids, donnees.observations, donnees.config, annees.filter((a) => a <= annee).slice(0, 5))
	);
	const points = $derived(
		pointsAnnee({
			nids: donnees.nids,
			coords: donnees.coords,
			controlesParNid: donnees.controlesParNid,
			config: donnees.config,
			annee
		})
	);
	const nonRevus = $derived(
		nidsNonRevus(donnees.nids, donnees.observations, anneeCourante, donnees.config.nonRevusAnnees)
	);
	const derniersControles = $derived(
		[...donnees.observations].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 8)
	);
	const derniersNids = $derived(
		[...donnees.nids]
			.filter((n) => !n.auteurImport || n.createdBy)
			.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
			.slice(0, 5)
	);
	const pct = (c) => (c.controles ? Math.round((100 * c.occupes) / c.controles) : null);
	let voirTousNonRevus = $state(false);
</script>

<div class="entete">
	<h1>Synthèse</h1>
</div>

{#if attente.nombre > 0}
	<div class="alerte attention" id="attente">
		<strong>{attente.nombre} saisie{attente.nombre > 1 ? 's' : ''} en attente d’envoi.</strong>
		Elles sont enregistrées sur cet appareil et partiront automatiquement au retour du réseau.
	</div>
{/if}

{#if !donnees.chargees}
	<p class="discret">Chargement des données…</p>
{:else}
	<div class="grille-stats">
		<a class="stat" href="/nids"><div class="valeur">{stats.suivis}</div><div class="libelle">nids suivis (en place ou à rechercher)</div></a>
		<a class="stat" href="/nids?bilan=controle"><div class="valeur">{stats.nidsControles}</div><div class="libelle">nids contrôlés en {annee} ({stats.controles} observations)</div></a>
		<a class="stat" href="/nids?bilan=occupe">
			<div class="valeur">{stats.nidsControles ? Math.round((100 * stats.couples) / stats.nidsControles) : 0} %</div>
			<div class="libelle">des nids contrôlés sont occupés ({stats.couples})</div>
		</a>
		<a class="stat" href="/nids?bilan=jeunes">
			<div class="valeur">{stats.jeunes}</div>
			<div class="libelle">nids avec jeunes{stats.envol ? `, ${stats.envol} jeune${stats.envol > 1 ? 's' : ''} à l’envol notés` : ''}</div>
		</a>
	</div>

	{#if donnees.estParticipant}
		<h2>Carte de la saison {annee}</h2>
		<div class="legende">
			{#each Object.entries(CATEGORIES) as [k, c] (k)}
				<span><span class="point" style:background={c.couleur} style:opacity={k === 'autre' ? 0.6 : 1}></span> {c.libelle}</span>
			{/each}
		</div>
		<Carte {points} hauteur="340px" onselect={(code) => goto(`/nids/${encodeURIComponent(code)}`)} />
	{/if}

	<h2>Taux d’occupation par espèce</h2>
	<p class="discret">Nids occupés (couple ou jeunes repérés) / nids contrôlés dans l’année.</p>
	<div class="defilement-h">
		<table>
			<thead>
				<tr>
					<th>Espèce</th>
					{#each taux.annees as a (a)}<th>{a}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each taux.lignes as l (l.espece)}
					<tr>
						<td>{l.espece}</td>
						{#each taux.annees as a (a)}
							{const c = $derived(l.parAnnee[a])}
							<td>
								{#if c.controles}
									<strong>{pct(c)} %</strong><br /><span class="discret">{c.occupes}/{c.controles}</span>
								{:else}<span class="discret">—</span>{/if}
							</td>
						{/each}
					</tr>
				{/each}
				<tr class="total">
					<td>Toutes espèces</td>
					{#each taux.annees as a (a)}
						{const c = $derived(taux.total[a])}
						<td>
							{#if c.controles}<strong>{pct(c)} %</strong><br /><span class="discret">{c.occupes}/{c.controles}</span>{:else}—{/if}
						</td>
					{/each}
				</tr>
			</tbody>
		</table>
	</div>

	<h2>Dernières observations saisies</h2>
	<ul class="liste">
		{#each derniersControles as o (o.id)}
			{const n = $derived(donnees.nidsParCode.get(o.nidId))}
			<li>
				<a href="/observations/{o.id}">
					<div class="titre">
						{o.nidId}
						{#if o._attente}<span class="pastille attente">non envoyé</span>{/if}
					</div>
					<div class="sous">
						{formatDate(o.date, o.annee)} · {o.espece || (n ? libelleEspece(n) : '')} · {(o.observateurs || []).join(', ')}
					</div>
				</a>
			</li>
		{:else}
			<li class="discret">Aucune observation.</li>
		{/each}
	</ul>

	{#if derniersNids.length}
		<h2>Derniers nids créés</h2>
		<ul class="liste">
			{#each derniersNids as n (n.code)}
				<li>
					<a href="/nids/{encodeURIComponent(n.code)}">
						<div class="titre">
							{n.code}
							{#if n._attente}<span class="pastille attente">non envoyé</span>{/if}
						</div>
						<div class="sous">{n.commune} · {libelleEspece(n)} · créé le {formatDate(n.createdAt)}</div>
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	<h2>Non revus depuis {donnees.config.nonRevusAnnees} ans ou plus ({nonRevus.length})</h2>
	<ul class="liste">
		{#each voirTousNonRevus ? nonRevus : nonRevus.slice(0, 8) as r (r.nid.code)}
			<li>
				<a href="/nids/{encodeURIComponent(r.nid.code)}">
					<div class="titre">
						{r.nid.code}
						<span class="pastille" style:color={ETATS[r.nid.etat]?.couleur}>{ETATS[r.nid.etat]?.libelle}</span>
					</div>
					<div class="sous">
						{r.nid.commune} · {libelleEspece(r.nid)} ·
						{r.dernier ? `dernier contrôle : ${formatDate(r.dernier.date, r.dernier.annee)}` : 'jamais contrôlé dans l’appli'}
					</div>
				</a>
			</li>
		{/each}
	</ul>
	{#if nonRevus.length > 8}
		<button class="secondaire petit" onclick={() => (voirTousNonRevus = !voirTousNonRevus)}>
			{voirTousNonRevus ? 'Réduire' : `Voir les ${nonRevus.length}`}
		</button>
	{/if}
{/if}

<style>
	.entete {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.6rem;
	}
	.legende {
		display: flex;
		gap: 1rem;
		flex-wrap: wrap;
		font-size: 0.85rem;
		margin-bottom: 0.4rem;
	}
	tr.total td {
		font-weight: 600;
		background: var(--vert-clair);
	}
</style>
