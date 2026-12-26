<script>
	// Bandeau affiché seulement à l'ancienne adresse de l'appli
	import { ancienneAdresse, NOUVELLE_ADRESSE } from '#lib/adresse.js';
	import { attente } from '#lib/attente.svelte.js';

	const ancienne = ancienneAdresse(location.hostname);
</script>

{#if ancienne}
	<div class="alerte attention" role="status">
		<strong>L’appli a déménagé.</strong>
		{#if attente.nombre > 0}
			Vous avez {attente.nombre} saisie{attente.nombre > 1 ? 's' : ''} pas encore envoyée{attente.nombre > 1 ? 's' : ''} : restez ici
			avec du réseau jusqu’à ce que tout soit parti, puis passez à la nouvelle adresse.
		{:else}
			Nouvelle adresse : <a href="https://{NOUVELLE_ADRESSE}/">{NOUVELLE_ADRESSE}</a>. Reconnectez-vous là-bas, installez l’appli
			depuis cette page, puis supprimez l’ancienne icône.
		{/if}
	</div>
{/if}
