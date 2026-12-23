<script>
	import { onMount } from 'svelte';
	import { activerInvitation, deconnexion, messageErreur } from '#lib/auth.js';
	import { donnees } from '#lib/donnees.svelte.js';

	let nom = $state('');
	let etape = $state('saisie'); // saisie | aucune | erreur
	let erreur = $state('');
	let enCours = $state(false);

	async function activer(e) {
		e?.preventDefault();
		enCours = true;
		erreur = '';
		try {
			const ok = await activerInvitation(nom);
			if (!ok) etape = 'aucune';
		} catch (err) {
			erreur = messageErreur(err);
		} finally {
			enCours = false;
		}
	}

	onMount(() => {
		if (!navigator.onLine) erreur = 'La première connexion doit se faire avec du réseau.';
	});
</script>

<div class="ecran">
	<div class="boite">
		<h1>Bienvenue</h1>
		{#if etape === 'aucune'}
			<div class="alerte attention">
				Aucune invitation n’a été trouvée pour <strong>{donnees.utilisateur.email}</strong>.
				Demandez à un administrateur de vous inviter avec cette adresse, puis réessayez.
			</div>
			<div class="actions">
				<button onclick={() => (etape = 'saisie')}>Réessayer</button>
				<button class="secondaire" onclick={deconnexion}>Se déconnecter</button>
			</div>
		{:else}
			<p>Dernière étape : comment voulez-vous apparaître dans l’application ?</p>
			<form onsubmit={activer}>
				<label for="nom">Prénom et nom</label>
				<input id="nom" type="text" required bind:value={nom} autocomplete="name" />
				<button class="large" style="margin-top:1rem" disabled={enCours}>Activer mon compte</button>
			</form>
		{/if}
		{#if erreur}<div class="alerte erreur">{erreur}</div>{/if}
	</div>
</div>

<style>
	.ecran {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: 1rem;
	}
	.boite {
		width: 100%;
		max-width: 380px;
	}
</style>
