<script>
	import { goto } from '$app/navigation';
	import { donnees } from '#lib/donnees.svelte.js';
	import { creerNid } from '#lib/actions.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import FormNid from '#lib/composants/FormNid.svelte';

	function valider(fiche, position, obs) {
		creerNid(fiche, position, obs);
		notifications.afficher(`Nid ${fiche.code} créé${obs ? ', avec une observation' : ''}${navigator.onLine ? '' : ' (sera envoyé au retour du réseau)'}`);
		goto(`/nids/${encodeURIComponent(fiche.code)}`);
	}
</script>

<h1>Nouveau nid</h1>
{#if donnees.estParticipant}
	<FormNid creation onvalider={valider} onannuler={() => history.back()} />
{:else}
	<p>Votre compte ne permet pas de créer des nids.</p>
{/if}
