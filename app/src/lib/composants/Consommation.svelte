<script>
	// Consommation du quota gratuit Firestore (onglet Usage de l'administration)
	import { onMount } from 'svelte';
	import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
	import { db } from '#lib/firebase.js';
	import { donnees } from '#lib/donnees.svelte.js';
	import { jourQuota, QUOTAS, usage } from '#lib/usage.js';

	let jours = $state(null);
	let erreur = $state('');

	async function charger() {
		erreur = '';
		try {
			await usage.envoyer(); // compter aussi ce que cet appareil vient de consommer
			const s = await getDocs(query(collection(db, 'usage'), orderBy('jour', 'desc'), limit(30)));
			usage.ajouter('lectures', Math.max(1, s.size));
			jours = s.docs.map((d) => ({ ...d.data(), personnes: Object.keys(d.data().personnes || {}) }));
		} catch (e) {
			erreur = `Compteurs indisponibles : ${e.message}`;
		}
	}
	onMount(charger);

	const nb = (n) => Math.round(n).toLocaleString('fr-FR');
	const part = (n, q) => (100 * n) / q;
	const texte = (p) => (p > 0 && p < 1 ? '< 1 %' : `${Math.round(p)} %`);
	const auj = $derived(jours?.find((j) => j.jour === jourQuota()) ?? { ouvertures: 0, lectures: 0, ecritures: 0, personnes: [] });
	const pic = $derived(jours?.length ? jours.reduce((a, b) => (b.lectures > a.lectures ? b : a)) : null);
	const personnes = $derived(new Set((jours || []).flatMap((j) => j.personnes)).size);

	// Une ouverture relit au plus toute la base
	const documents = $derived(donnees.nids.length + donnees.coords.size + donnees.observations.length + donnees.etats.length + 1);
	const ouverturesPossibles = $derived(Math.floor(QUOTAS.lectures / documents));
	// Taille approchée : contenu en JSON, doublé pour tenir compte des index
	const mo = $derived(
		(2 * JSON.stringify([donnees.nids, [...donnees.coords.values()], donnees.observations, donnees.etats]).length) / 1024 / 1024
	);
	const jauges = $derived([
		{ nom: 'Lectures aujourd’hui', p: part(auj.lectures, QUOTAS.lectures), detail: `${nb(auj.lectures)} sur ${nb(QUOTAS.lectures)}` },
		{ nom: 'Écritures aujourd’hui', p: part(auj.ecritures, QUOTAS.ecritures), detail: `${nb(auj.ecritures)} sur ${nb(QUOTAS.ecritures)}` },
		{ nom: 'Stockage', p: part(mo, QUOTAS.stockageMo), detail: `environ ${mo.toFixed(1).replace('.', ',')} Mo sur 1 Go` }
	]);
</script>

<div class="bloc">
	<h2 style="margin-top:0">Quota gratuit</h2>
	{#if erreur}<div class="alerte erreur">{erreur}</div>{/if}
	{#each jauges as j (j.nom)}
		<div class="jauge">
			<div class="entete"><span>{j.nom}</span><strong>{texte(j.p)}</strong></div>
			<div class="piste"><div class={{ 'plein': true, 'haut': j.p >= 80 }} style:width="{Math.min(100, j.p)}%"></div></div>
			<div class="discret">{j.detail}</div>
		</div>
	{/each}
	<p>
		La base compte {nb(documents)} documents : le quota permet environ <strong>{nb(ouverturesPossibles)} ouvertures complètes par jour</strong>,
		tous membres confondus. Rouvrir l’appli dans la demi-heure ne relit que les changements.
	</p>
	<p class="discret">Au-delà, l’appli ne se met plus à jour jusqu’à la remise à zéro, vers 9 h du matin.</p>
</div>

<div class="bloc">
	<h2 style="margin-top:0">30 derniers jours d’usage</h2>
	{#if !jours}
		<p class="discret">{erreur ? '—' : 'Chargement…'}</p>
	{:else if !jours.length}
		<p class="discret">Le comptage vient de commencer : rien à afficher pour l’instant.</p>
	{:else}
		<p>
			{personnes} personne{personnes > 1 ? 's' : ''} active{personnes > 1 ? 's' : ''}. Jour le plus chargé :
			{pic.jour.split('-').reverse().join('/')}, {texte(part(pic.lectures, QUOTAS.lectures))} du quota de lectures.
		</p>
		<div class="defilement-h">
			<table>
				<thead><tr><th>Jour</th><th>Personnes</th><th>Ouvertures</th><th>Lectures</th><th>Écritures</th></tr></thead>
				<tbody>
					{#each jours as j (j.jour)}
						<tr>
							<td>{j.jour.split('-').reverse().join('/')}</td>
							<td>{j.personnes.length}</td>
							<td>{nb(j.ouvertures)}</td>
							<td>{nb(j.lectures)} <span class="discret">({texte(part(j.lectures, QUOTAS.lectures))})</span></td>
							<td>{nb(j.ecritures)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<div class="actions"><button class="secondaire petit" onclick={charger}>Actualiser</button></div>
	<p class="discret">
		Chiffres estimés par les appareils à partir de la version 1.2 de l’appli. Un jour va de 9 h à 9 h, comme le quota.
		Les chiffres exacts sont dans la
		<a href="https://console.firebase.google.com/project/rapaces71/firestore/databases/-default-/usage" target="_blank" rel="noopener">console Firebase</a>.
	</p>
</div>

<style>
	.jauge {
		margin-bottom: 0.9rem;
	}
	.entete {
		display: flex;
		justify-content: space-between;
	}
	.piste {
		height: 10px;
		border-radius: 5px;
		background: var(--vert-clair);
		overflow: hidden;
		margin: 0.2rem 0;
	}
	.plein {
		height: 100%;
		min-width: 2px;
		background: var(--vert);
	}
	.plein.haut {
		background: var(--rouge);
	}
</style>
