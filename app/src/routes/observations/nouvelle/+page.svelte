<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { ajouterControle } from '#lib/actions.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import FormObservation from '#lib/composants/FormObservation.svelte';

	const nidId = page.url.searchParams.get('nid') || '';

	function valider(obs, etat) {
		ajouterControle(obs, etat);
		notifications.afficher(
			navigator.onLine ? 'Observation enregistrée' : 'Observation enregistrée sur l’appareil, envoi au retour du réseau'
		);
		goto(`/nids/${encodeURIComponent(obs.nidId)}`);
	}
</script>

<h1>Nouvelle observation</h1>
{#if donnees.estParticipant}
	<FormObservation creation {nidId} onvalider={valider} onannuler={() => history.back()} />
{:else}
	<p>Votre compte ne permet pas d’ajouter des observations.</p>
{/if}
