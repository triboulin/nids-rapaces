<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { modifierNid } from '#lib/actions.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import FormNid from '#lib/composants/FormNid.svelte';

	const code = $derived(page.params.code);
	const nid = $derived(donnees.nidsParCode.get(code));
	const pos = $derived(donnees.coords.get(code));

	function valider(fiche, position) {
		// La position n'est réécrite que si elle a changé (effacer une position n'est pas prévu)
		const deplace = position && (!pos || position.lat !== pos.lat || position.lon !== pos.lon);
		modifierNid(code, { ...fiche, createdBy: nid.createdBy }, deplace ? position : null, Boolean(pos));
		notifications.afficher('Fiche enregistrée');
		goto(`/nids/${encodeURIComponent(code)}`);
	}
</script>

{#if !nid}
	<p class="discret">Chargement…</p>
{:else if !donnees.peutModifier(nid)}
	<p>Seul l’auteur de ce nid ou un administrateur peut modifier sa fiche et sa position.</p>
	<a href="/nids/{encodeURIComponent(code)}">Retour</a>
{:else}
	<h1>Modifier {code}</h1>
	<FormNid initial={nid} positionInitiale={pos} onvalider={valider} onannuler={() => history.back()} />
{/if}
