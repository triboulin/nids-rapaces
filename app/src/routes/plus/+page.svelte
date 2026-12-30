<script>
	import { onMount } from 'svelte';
	import { donnees } from '#lib/donnees.svelte.js';
	import { attente } from '#lib/attente.svelte.js';
	import { deconnexion } from '#lib/auth.js';
	import { exporterExcel } from '#lib/export.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import { ROLES } from '#lib/constantes.js';

	let invite = $state(null);
	let installee = $state(false);
	let exportEnCours = $state(false);
	const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

	onMount(() => {
		installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
		addEventListener('beforeinstallprompt', (e) => {
			e.preventDefault();
			invite = e;
		});
	});

	async function exporter() {
		exportEnCours = true;
		try {
			const r = await exporterExcel();
			notifications.succes(`Export prêt : ${r.nids} nids, ${r.controles} observations`);
		} catch (e) {
			console.error(e);
			notifications.erreur('Échec de l’export');
		} finally {
			exportEnCours = false;
		}
	}

	function seDeconnecter() {
		const n = attente.nombre;
		const msg = n
			? `${n} saisie(s) ne sont pas encore envoyées et seront PERDUES. Se déconnecter quand même ?`
			: 'Se déconnecter ? Les données seront effacées de cet appareil.';
		if (confirm(msg)) deconnexion();
	}
</script>

<h1>Plus</h1>

<div class="bloc">
	<strong>{donnees.profil.nom}</strong><br />
	<span class="discret">{donnees.profil.email} · {ROLES[donnees.role]}</span>
	{#if donnees.profil.personne && donnees.profil.personne !== donnees.profil.nom}
		<br /><span class="discret">Nom utilisé dans les observations : {donnees.profil.personne}</span>
	{/if}
</div>

{#if donnees.peutRequeter}
	<div class="bloc">
		<h2 style="margin-top:0">Requêtes</h2>
		<p class="discret">Croiser les données des nids et des observations dans un tableau, à exporter en Excel.</p>
		<a class="bouton secondaire" href="/requetes">Ouvrir les requêtes</a>
	</div>
{/if}

<div class="bloc" id="attente">
	<h2 style="margin-top:0">Synchronisation</h2>
	<p>
		{attente.enLigne ? 'En ligne.' : 'Hors ligne : les saisies sont gardées sur l’appareil.'}
		{#if !donnees.depuisCache}Données à jour.{:else}Données affichées depuis l’appareil.{/if}
	</p>
	{#if attente.nombre}
		<p><strong>{attente.nombre} saisie{attente.nombre > 1 ? 's' : ''} en attente d’envoi :</strong></p>
		<ul>
			{#each attente.liste as a (a.id)}<li>{a.libelle} <span class="discret">({new Date(a.debut).toLocaleString('fr-FR')})</span></li>{/each}
		</ul>
	{:else}
		<p class="discret">Rien en attente d’envoi.</p>
	{/if}
	{#if donnees.estParticipant}<p class="discret">Les administrateurs voient qui a saisi, modifié ou supprimé quoi, et quand.</p>{/if}
</div>

<div class="bloc">
	<h2 style="margin-top:0">Exporter</h2>
	<p class="discret">
		Classeur Excel complet : nids{donnees.estParticipant ? ' (avec coordonnées)' : ''}, observations, bilans par saison,
		historique des états. Rappel : ces données ne doivent pas sortir du groupe. Les administrateurs voient qui exporte et quand.
	</p>
	<button onclick={exporter} disabled={exportEnCours}>{exportEnCours ? 'Préparation…' : 'Télécharger le fichier Excel'}</button>
</div>

{#if donnees.estParticipant}
	<div class="bloc">
		<h2 style="margin-top:0">Cartes hors ligne</h2>
		<p class="discret">Pré-télécharger les fonds IGN pour consulter la carte sans réseau.</p>
		<a class="bouton secondaire" href="/cartes-hors-ligne">Gérer les cartes hors ligne</a>
	</div>
{/if}

{#if !installee}
	<div class="bloc">
		<h2 style="margin-top:0">Installer l’application</h2>
		{#if invite}
			<button onclick={() => invite.prompt()}>Installer sur cet appareil</button>
		{:else if ios}
			<p>Dans Safari : bouton <strong>Partager</strong> puis <strong>Sur l’écran d’accueil</strong>.</p>
			<p class="discret">Indispensable sur iPhone pour que les données hors ligne soient conservées.</p>
		{:else}
			<p>Menu du navigateur puis <strong>Installer l’application</strong> (ou « Ajouter à l’écran d’accueil »).</p>
		{/if}
	</div>
{/if}

{#if donnees.estAdmin}
	<a class="bouton large" href="/admin">Administration</a>
{/if}

<div class="actions">
	<button class="secondaire" onclick={seDeconnecter}>Se déconnecter</button>
</div>
