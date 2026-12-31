<script>
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { changerEtat } from '#lib/actions.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import { CATEGORIES, CERTITUDES, ETATS, INDICES, OUI_NON, STATUTS_BOISEMENT, TAILLES } from '#lib/constantes.js';
	import {
		anneesSuivies,
		aujourdhui,
		bilanSaison,
		derniereOccupation,
		especesObservees,
		formatDate,
		formatEffectif,
		trierParDate
	} from '#lib/regles.js';
	import { versLambert93 } from '#lib/geo.js';
	import { libelleBilan, libelleEspece, texteJeunes, textePoussins } from '#lib/affichage.js';
	import Carte from '#lib/composants/Carte.svelte';

	const id = $derived(page.params.id);
	const nid = $derived(donnees.nidsParId.get(id));
	const pos = $derived(donnees.coords.get(id));
	const controles = $derived(trierParDate(donnees.controlesParNid.get(id) || []));
	const bilans = $derived(
		anneesSuivies(controles)
			.map((a) => bilanSaison(nid, controles, a, donnees.config))
			.filter(Boolean)
	);
	const especes = $derived(especesObservees(controles));
	const historique = $derived(
		donnees.etats.filter((e) => e.nidId === id).sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
	);
	const l93 = $derived(pos ? versLambert93(pos.lat, pos.lon) : null);
	const essence = $derived(donnees.config.essences.find((e) => e.code === nid?.arbre)?.nom || nid?.arbre);

	let formEtat = $state(false);
	let nouvelEtat = $state('present');
	let commentaireEtat = $state('');
	let dateEtat = $state(aujourdhui());

	function ouvrirEtat() {
		nouvelEtat = nid.etat;
		commentaireEtat = '';
		dateEtat = aujourdhui();
		formEtat = true;
	}

	function validerEtat(e) {
		e.preventDefault();
		changerEtat(id, nouvelEtat, commentaireEtat, dateEtat);
		formEtat = false;
		notifications.afficher(`État enregistré : ${ETATS[nouvelEtat].libelle}`);
	}

	function copierPosition() {
		navigator.clipboard?.writeText(`${pos.lat}, ${pos.lon}`);
		notifications.afficher('Coordonnées copiées');
	}
</script>

{#if !nid}
	<p class="discret">{donnees.chargees ? `Nid « ${id} » introuvable.` : 'Chargement…'}</p>
	<a href="/nids">Retour à la liste</a>
{:else}
	<a class="retour" href="/nids">‹ Nids</a>
	<h1>
		{nid.code}
		{#if nid._attente || pos?._attente}<span class="pastille attente">non envoyé</span>{/if}
	</h1>
	<p class="resume">
		<span class="pastille" style:color={ETATS[nid.etat]?.couleur}>{ETATS[nid.etat]?.libelle}</span>
		<span>Dernière espèce : <strong>{libelleEspece(nid, controles)}</strong></span>
	</p>
	<p class="discret">{[nid.commune, nid.lieuDit, nid.boisement].filter(Boolean).join(' · ')}</p>

	{#if donnees.estParticipant}
		<div class="actions">
			<a class="bouton" href="/observations/nouvelle?nid={encodeURIComponent(id)}">+ Contrôle</a>
			{#if pos}<a class="bouton secondaire" href="/nids/{encodeURIComponent(id)}/guidage">Me guider</a>{/if}
		</div>
		<div class="liens">
			<button class="lien" onclick={ouvrirEtat}>Changer l’état</button>
			{#if donnees.peutModifier(nid)}
				<a href="/nids/{encodeURIComponent(id)}/modifier">Modifier la fiche</a>
			{/if}
		</div>
	{/if}

	{#if formEtat}
		<form class="bloc" onsubmit={validerEtat}>
			<div class="ligne">
				<div>
					<label for="etat">Nouvel état</label>
					<select id="etat" bind:value={nouvelEtat}>
						{#each Object.entries(ETATS) as [k, v] (k)}<option value={k}>{v.libelle}</option>{/each}
					</select>
				</div>
				<div>
					<label for="date-etat">Constaté le</label>
					<input id="date-etat" type="date" bind:value={dateEtat} max={aujourdhui()} required />
				</div>
			</div>
			<label for="com-etat">Commentaire</label>
			<input id="com-etat" type="text" bind:value={commentaireEtat} placeholder="ex. nid tombé après la tempête" />
			<div class="actions">
				<button type="submit">Enregistrer</button>
				<button type="button" class="secondaire" onclick={() => (formEtat = false)}>Annuler</button>
			</div>
		</form>
	{/if}

	{#if pos}
		<Carte points={[]} marqueur={pos} centre={[pos.lat, pos.lon]} zoom={16} hauteur="240px" />
		<p class="discret coords">
			{pos.lat.toFixed(6)}, {pos.lon.toFixed(6)}
			· L93 {Math.round(l93.x)} / {Math.round(l93.y)}
			{#if pos.precisionM}· précision ± {Math.round(pos.precisionM)} m{/if}
			<button class="secondaire petit" onclick={copierPosition}>Copier</button>
		</p>
	{:else if donnees.estParticipant}
		<p class="alerte attention">Ce nid n’a pas de position enregistrée.</p>
	{/if}

	<h2>Bilan par saison</h2>
	{#if bilans.length}
		<ul class="liste bilans-mobile">
			{#each bilans as b (b.annee)}
				<li>
					<div class="element">
						<div class="titre">
							{b.annee}
							<span class="pastille tag" style:background={CATEGORIES[b.categorie].couleur} style:color={CATEGORIES[b.categorie].texte}>{libelleBilan(b.categorie, b.vide)}</span>
						</div>
						<div class="sous">
							{[
								b.espece,
								b.indiceMax ? `indice max ${b.indiceMax}` : null,
								b.poussins ? textePoussins(b.poussins.n, b.poussins.precision) : null,
								b.jeunes ? texteJeunes(b.jeunes.n, b.jeunes.precision) : null,
								`${b.nbControles} contrôle${b.nbControles > 1 ? 's' : ''}`
							]
								.filter(Boolean)
								.join(' · ')}
						</div>
					</div>
				</li>
			{/each}
		</ul>
		<div class="defilement-h bilans-large">
			<table>
				<thead>
					<tr><th>Saison</th><th>Bilan</th><th>Espèce</th><th>Indice max</th><th>Poussins</th><th>Jeunes envolés</th><th>Obs.</th></tr>
				</thead>
				<tbody>
					{#each bilans as b (b.annee)}
						<tr>
							<td>{b.annee}</td>
							<td><span class="point" style:background={CATEGORIES[b.categorie].couleur}></span> {libelleBilan(b.categorie, b.vide)}</td>
							<td>{b.espece || '—'}</td>
							<td>{b.indiceMax ?? '—'}</td>
							<td>{b.poussins ? formatEffectif(b.poussins.n, b.poussins.precision) : '—'}</td>
							<td>{b.jeunes ? formatEffectif(b.jeunes.n, b.jeunes.precision) : '—'}</td>
							<td>{b.nbControles}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<p class="discret">Aucun contrôle.</p>
	{/if}
	<p class="discret">Dernière année occupée connue : {derniereOccupation(nid, controles, donnees.config) ?? '—'}</p>

	<h2>Contrôles ({controles.length})</h2>
	<ul class="liste">
		{#each controles as o (o.id)}
			<li>
				<a href="/observations/{o.id}">
					<div class="titre">
						{formatDate(o.date, o.annee)}
						{#if o.indiceRepro}<span class="pastille" title={INDICES[o.indiceRepro]}>indice {o.indiceRepro}</span>{/if}
						{#if o.nonOccupe}<span class="pastille">nid vide</span>{/if}
						{#if o._attente}<span class="pastille attente">non envoyé</span>{/if}
					</div>
					<div class="sous">
						{[o.espece, textePoussins(o.nbPoussins, o.nbPoussinsPrecision), texteJeunes(o.nbJeunesEnvol, o.nbJeunesEnvolPrecision), (o.observateurs || []).join(', ')]
							.filter(Boolean)
							.join(' · ')}
					</div>
					{#if o.remarque}<div class="sous">{o.remarque}</div>{/if}
				</a>
			</li>
		{/each}
	</ul>

	<h2>Fiche</h2>
	<div class="bloc">
		<dl class="fiche">
			{#if nid.code !== nid.id}<dt>Ancien code</dt><dd>{nid.id}</dd>{/if}
			<dt>Espèces observées</dt>
			<dd>{especes.map((e) => `${e.espece} (${e.annees.join(', ')})`).join(' · ') || '—'}</dd>
			{#if nid.espece}
				<dt>Espèce du fichier d’origine</dt>
				<dd>{nid.espece} ({CERTITUDES[nid.certitudeEspece]?.toLowerCase() || '—'}, sans date)</dd>
			{/if}
			<dt>Commune</dt><dd>{nid.commune || '—'}</dd>
			<dt>Lieu-dit</dt><dd>{nid.lieuDit || '—'}</dd>
			<dt>Nom du boisement</dt><dd>{nid.boisement || '—'}</dd>
			<dt>Statut du boisement</dt><dd>{STATUTS_BOISEMENT[nid.statutBoisement] || '—'}</dd>
			<dt>Parcelle</dt><dd>{nid.parcelle || '—'}</dd>
			<dt>Arbre porteur</dt><dd>{essence || '—'}</dd>
			<dt>Taille du nid</dt><dd>{TAILLES[nid.taille] || '—'}</dd>
			<dt>Hauteur</dt><dd>{nid.hauteurM != null ? `${nid.hauteurM} m` : '—'}</dd>
			<dt>Topographie</dt><dd>{nid.topographie || '—'}</dd>
			<dt>Orientation</dt><dd>{nid.orientation || '—'}</dd>
			<dt>Lierre</dt><dd>{OUI_NON[nid.lierre] || '—'}</dd>
			<dt>Indices d’occupation à la découverte du nid</dt><dd>{OUI_NON[nid.occupationDecouverte] || '—'}</dd>
			<dt>Découvert par</dt><dd>{(nid.decouvreurs || []).join(', ') || nid.decouvreurTexte || '—'}</dd>
			<dt>{!nid.dateDecouverte && nid.anneeDecouverte ? 'Découvert en' : 'Découvert le'}</dt><dd>{nid.dateDecouverte ? formatDate(nid.dateDecouverte) : nid.anneeDecouverte || nid.dateDecouverteTexte || '—'}</dd>
			<dt>À contrôler</dt><dd>{nid.aControler ? 'Oui' : 'Non'}</dd>
			<dt>Remarque</dt><dd>{nid.remarque || '—'}</dd>
		</dl>
	</div>

	<h2>Historique des états</h2>
	<ul class="liste">
		{#each historique as e (e.id)}
			<li>
				<div class="element">
					<div class="titre">
						{formatDate(e.date)} — {ETATS[e.etat]?.libelle ?? e.etat}
						{#if e._attente}<span class="pastille attente">non envoyé</span>{/if}
					</div>
					<div class="sous">{[e.commentaire, e.par].filter(Boolean).join(' · ')}</div>
				</div>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.retour {
		text-decoration: none;
		font-size: 0.9rem;
	}
	h1 {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.resume {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		margin: 0;
	}
	.liens {
		display: flex;
		align-items: center;
		gap: 1.2rem;
		margin: -0.2rem 0 0.8rem;
	}
	.lien {
		background: none;
		border: none;
		padding: 0;
		color: var(--vert);
		text-decoration: underline;
		font: inherit;
		font-weight: 500;
	}
	.tag {
		color: #fff;
	}
	.bilans-large {
		display: none;
	}
	@media (min-width: 800px) {
		.bilans-large {
			display: block;
		}
		.bilans-mobile {
			display: none;
		}
	}
	.coords {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
