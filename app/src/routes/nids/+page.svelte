<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { CATEGORIES, ETATS } from '#lib/constantes.js';
	import { saison } from '#lib/saison.svelte.js';
	import { decrireFiltres, filtrerNids, lireFiltres, versRecherche } from '#lib/filtres.js';
	import { bilanSaison, formatDate } from '#lib/regles.js';
	import { libelleBilan, libelleEspece, libelleLieu, pointsAnnee, texteJeunes, textePoussins } from '#lib/affichage.js';
	import FiltresNids from '#lib/composants/FiltresNids.svelte';
	import Carte from '#lib/composants/Carte.svelte';
	import { exporterExcel } from '#lib/export.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import { maPosition } from '#lib/position.svelte.js';
	import { formatDistance } from '#lib/geo.js';

	let filtres = $state(lireFiltres(page.url));
	const resultats = $derived.by(() => {
		const r = filtrerNids(donnees.nids, filtres, { controlesParNid: donnees.controlesParNid, config: donnees.config, annee: saison.annee });
		if (filtres.tri !== 'proche' || !maPosition.connue) return r;
		return r
			.map((x) => ({ ...x, distance: maPosition.distance(donnees.coords.get(x.nid.id)) }))
			.sort((a, b) => a.distance - b.distance);
	});
	$effect(() => {
		if (filtres.tri === 'proche') maPosition.demander();
	});
	let limite = $state(60);

	// Carte des nids filtrés (participants seulement : les lecteurs n'ont pas les positions)
	let afficherCarte = $state(localStorage.getItem('nids.listeCarte') !== '0');
	const points = $derived(
		donnees.estParticipant && afficherCarte
			? pointsAnnee({
					nids: resultats.map((r) => r.nid),
					coords: donnees.coords,
					controlesParNid: donnees.controlesParNid,
					config: donnees.config,
					annee: saison.annee,
					inactifs: true
				})
			: []
	);
	const sansPosition = $derived(resultats.length - points.length);
	// Tag de la saison, mêmes couleurs que les points de la carte
	// avec le nombre de petits quand il est connu (jeunes à l'envol, sinon poussins)
	function tag(nid, annee) {
		const b = bilanSaison(nid, donnees.controlesParNid.get(nid.id) || [], annee, donnees.config);
		if (!b) return null;
		let texte = libelleBilan(b.categorie, b.vide);
		if (b.jeunes?.n > 0) texte = texteJeunes(b.jeunes.n, b.jeunes.precision);
		else if (b.poussins?.n > 0) texte = textePoussins(b.poussins.n, b.poussins.precision);
		return { texte: `${texte} ${annee}`, couleur: CATEGORIES[b.categorie].couleur, encre: CATEGORIES[b.categorie].texte };
	}

	let exportEnCours = $state(false);
	async function exporter() {
		exportEnCours = true;
		try {
			const r = await exporterExcel({ nids: resultats.map((x) => x.nid), criteres: decrireFiltres(filtres, saison.annee) });
			notifications.succes(`Export prêt : ${r.nids} nid${r.nids > 1 ? 's' : ''}, ${r.controles} contrôle${r.controles > 1 ? 's' : ''}`);
		} catch (e) {
			console.error(e);
			notifications.erreur('Échec de l’export');
		} finally {
			exportEnCours = false;
		}
	}

	function basculerCarte() {
		afficherCarte = !afficherCarte;
		localStorage.setItem('nids.listeCarte', afficherCarte ? '1' : '0');
	}

	$effect(() => {
		const s = versRecherche(filtres);
		goto(`/nids${s}`, { shallow: true, replace: true });
	});
</script>

<div class="entete">
	<h1>Nids <span class="discret">({resultats.length})</span></h1>
	{#if donnees.estParticipant}<a class="bouton" href="/nids/nouveau">+ Nouveau nid</a>{/if}
</div>

<FiltresNids bind:filtres avecTri={false} />

<div class="bascule">
	<label class="tri">
		<span class="discret">Tri :</span>
		<select bind:value={filtres.tri}>
			<option value="code">par code</option>
			{#if donnees.estParticipant}<option value="proche">les plus proches</option>{/if}
			<option value="a_faire">pas encore contrôlés en {saison.annee}</option>
			<option value="commune">par commune</option>
			<option value="recent">contrôle le plus récent</option>
			<option value="ancien">contrôle le plus ancien</option>
		</select>
	</label>
	{#if donnees.estParticipant}
		<button class="lien" onclick={basculerCarte}>{afficherCarte ? 'Masquer la carte' : 'Afficher la carte'}</button>
	{/if}
</div>
{#if resultats.length}
	<button class="secondaire petit export" onclick={exporter} disabled={exportEnCours}>
		{exportEnCours ? 'Préparation…' : `Exporter ${resultats.length > 1 ? `ces ${resultats.length} nids` : 'ce nid'} (Excel)`}
	</button>
{/if}
{#if filtres.tri === 'proche'}
	{#if maPosition.recherche}<p class="discret">Recherche de votre position…</p>
	{:else if maPosition.erreur}<p class="alerte attention">{maPosition.erreur}</p>{/if}
{/if}

{#if donnees.estParticipant}
	{#if afficherCarte && sansPosition > 0}<p class="discret sans-pos">{sansPosition} nid{sansPosition > 1 ? 's' : ''} sans position</p>{/if}
	{#if afficherCarte}
		<div class="carte">
			<Carte {points} hauteur="300px" cleVue={versRecherche(filtres)} onselect={(id) => goto(`/nids/${encodeURIComponent(id)}`)} />
		</div>
	{/if}
{/if}

<ul class="liste">
	{#each resultats.slice(0, limite) as { nid, dernier, distance } (nid.id)}
		<li>
			<a href="/nids/{encodeURIComponent(nid.id)}">
				<div class="titre">
					{nid.code}
					{const t = $derived(tag(nid, saison.annee))}
					{#if t}<span class="pastille tag" style:background={t.couleur} style:color={t.encre}>{t.texte}</span>{/if}
					{#if nid.etat !== 'present'}
						<span class="pastille" style:color={ETATS[nid.etat]?.couleur}>{ETATS[nid.etat]?.libelle}</span>
					{/if}
					{#if nid.aControler}<span class="pastille">à contrôler</span>{/if}
					{#if nid._attente || donnees.coords.get(nid.id)?._attente}
						<span class="pastille attente">non envoyé</span>
					{/if}
				</div>
				<div class="sous">{libelleLieu(nid)}</div>
				<div class="sous">Dernière espèce : {libelleEspece(nid, donnees.controlesParNid.get(nid.id))}</div>
				<div class="sous">
					{dernier ? `Dernier contrôle : ${formatDate(dernier.date, dernier.annee)}` : 'Aucun contrôle'}
					{#if donnees.estParticipant && !nid.aCoordonnees} · sans position{/if}
					{#if distance != null && distance !== Infinity} · <strong>{formatDistance(distance)}</strong>{/if}
				</div>
			</a>
		</li>
	{:else}
		<li class="discret">{donnees.chargees ? 'Aucun nid ne correspond.' : 'Chargement…'}</li>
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
	.bascule {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.8rem;
		margin: 0.4rem 0 0.6rem;
	}
	.tri {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		margin: 0;
		font-weight: normal;
	}
	.tri select {
		width: auto;
		border: none;
		background: transparent;
		padding: 0.2rem 0;
		color: var(--vert);
		font-weight: 600;
	}
	.export {
		margin-bottom: 0.6rem;
	}
	.sans-pos {
		margin: 0 0 0.3rem;
		text-align: right;
		font-size: 0.9rem;
	}
	.lien {
		background: none;
		border: none;
		padding: 0;
		color: var(--vert);
		text-decoration: underline;
		font-weight: 500;
	}
	.carte {
		margin-bottom: 0.8rem;
	}
	.tag {
		color: #fff;
	}
</style>
