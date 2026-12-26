<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { modifierControle, supprimerControle } from '#lib/actions.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import { INDICES } from '#lib/constantes.js';
	import { categorieControle, formatDate, formatEffectif } from '#lib/regles.js';
	import { libelleBilan } from '#lib/affichage.js';
	import FormObservation from '#lib/composants/FormObservation.svelte';

	const id = $derived(page.params.id);
	const obs = $derived(donnees.observations.find((o) => o.id === id));
	let edition = $state(false);

	function valider(nouvelle) {
		modifierControle(id, nouvelle);
		edition = false;
		notifications.afficher('Observation modifiée');
	}

	function supprimer() {
		if (!confirm('Supprimer définitivement cette observation ?')) return;
		const nidId = obs.nidId;
		supprimerControle(id, nidId);
		notifications.afficher('Observation supprimée');
		goto(`/nids/${encodeURIComponent(nidId)}`);
	}
</script>

{#if !obs}
	<p class="discret">{donnees.chargees ? 'Observation introuvable.' : 'Chargement…'}</p>
{:else if edition}
	<h1>Modifier l’observation</h1>
	<FormObservation initial={obs} nidId={obs.nidId} onvalider={valider} onannuler={() => (edition = false)} />
{:else}
	<a class="retour" href="/nids/{encodeURIComponent(obs.nidId)}">‹ {donnees.codeNid(obs.nidId)}</a>
	<h1>
		Observation {obs.date ? `du ${formatDate(obs.date)}` : `${obs.annee} (date inconnue)`}
		{#if obs._attente}<span class="pastille attente">non envoyé</span>{/if}
	</h1>
	<div class="bloc">
		<dl class="fiche">
			<dt>Nid</dt><dd><a href="/nids/{encodeURIComponent(obs.nidId)}">{donnees.codeNid(obs.nidId)}</a></dd>
			<dt>Observateurs</dt><dd>{(obs.observateurs || []).join(', ') || '—'}</dd>
			<dt>Espèce</dt><dd>{obs.espece || '—'}</dd>
			<dt>Indice</dt><dd>{obs.indiceRepro ? `${obs.indiceRepro} · ${INDICES[obs.indiceRepro]}` : '—'}</dd>
			{#if obs.nonOccupe}<dt>Nid occupé</dt><dd>Non, nid vide</dd>{/if}
			<dt>Poussins</dt><dd>{formatEffectif(obs.nbPoussins, obs.nbPoussinsPrecision)}</dd>
			<dt>Jeunes à l’envol</dt><dd>{formatEffectif(obs.nbJeunesEnvol, obs.nbJeunesEnvolPrecision)}</dd>
			<dt>Bilan</dt><dd>{libelleBilan(categorieControle(obs, donnees.config), obs.nonOccupe)}</dd>
			<dt>Remarques</dt><dd>{obs.remarque || '—'}</dd>
			<dt>Saisie</dt><dd>{obs.auteurImport ? `importée (${obs.auteurImport})` : formatDate(obs.createdAt)}</dd>
		</dl>
	</div>
	{#if donnees.peutModifier(obs)}
		<div class="actions">
			<button onclick={() => (edition = true)}>Modifier</button>
			<button class="danger" onclick={supprimer}>Supprimer</button>
		</div>
	{:else if donnees.estParticipant}
		<p class="discret">Seul l’auteur de cette observation ou un administrateur peut la modifier.</p>
	{/if}
{/if}

<style>
	.retour {
		text-decoration: none;
		font-size: 0.9rem;
	}
</style>
