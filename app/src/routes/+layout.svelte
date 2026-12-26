<script>
	import { saison } from '#lib/saison.svelte.js';
	import { anneesSuivies } from '#lib/regles.js';
	import '../app.css';
	import 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { donnees } from '#lib/donnees.svelte.js';
	import { attente } from '#lib/attente.svelte.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import { configuree } from '#lib/firebase.js';
	import Connexion from '#lib/composants/Connexion.svelte';
	import Activation from '#lib/composants/Activation.svelte';
	import Retours from '#lib/composants/Retours.svelte';
	import Demenagement from '#lib/composants/Demenagement.svelte';
	import { etatConnexion } from '#lib/session.svelte.js';

	let { children } = $props();
	let miseAJour = $state(null);
	// Nouvelle version arrivée pendant une connexion : appliquée une fois la connexion terminée
	let versionDifferee = $state(null);
	let proposer = () => {};
	$effect(() => {
		if (versionDifferee && donnees.pret && !etatConnexion.enCours) {
			const sw = versionDifferee;
			versionDifferee = null;
			proposer(sw);
		}
	});
	const saisons = $derived.by(() => {
		const a = anneesSuivies(donnees.observations);
		if (!a.includes(saison.courante)) a.unshift(saison.courante);
		return a;
	});

	onMount(() => {
		donnees.demarrer();
		attente.demarrer();
		if ('serviceWorker' in navigator && import.meta.env.PROD) {
			// Mise à jour automatique à l'ouverture, au rafraîchissement ou au retour dans l'appli.
			// Le bandeau ne sert plus que si une version arrive pendant une saisie en cours.
			const ouverture = Date.now();
			let cacheeDepuis = null;
			const enSaisie = () => /\/(nouveau|nouvelle|modifier)$|^\/admin/.test(location.pathname);
			proposer = (sw) => {
				if (!sw || !navigator.serviceWorker.controller) return;
				// connexion en cours (ou retour de la page Google pas encore traité) : on attend
				if (!donnees.pret || etatConnexion.enCours) return (versionDifferee = sw);
				if (Date.now() - ouverture < 20000 || !enSaisie()) sw.postMessage('ACTIVER');
				else miseAJour = sw;
			};
			navigator.serviceWorker.register('/sw.js').then((reg) => {
				const surveiller = (sw) =>
					sw?.addEventListener('statechange', () => {
						if (sw.state === 'installed') proposer(sw);
					});
				if (reg.waiting) proposer(reg.waiting);
				reg.addEventListener('updatefound', () => surveiller(reg.installing));
				reg.update().catch(() => {});
				setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
				document.addEventListener('visibilitychange', () => {
					if (document.visibilityState === 'hidden') cacheeDepuis = Date.now();
					else if (cacheeDepuis && Date.now() - cacheeDepuis > 60000) reg.update().catch(() => {});
				});
			});
			let recharge = false;
			navigator.serviceWorker.addEventListener('controllerchange', () => {
				if (!recharge) {
					recharge = true;
					location.reload();
				}
			});
		}
	});

	const onglets = $derived([
		{ href: '/', libelle: 'Synthèse', icone: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
		...(donnees.estParticipant
			? [{ href: '/carte', libelle: 'Carte', icone: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14' }]
			: []),
		{ href: '/nids', libelle: 'Nids', icone: 'M3 14c3 4 15 4 18 0M5 12c3 2 11 2 14 0M9 10a3 2.4 0 1 0 6 0a3 2.4 0 1 0-6 0' },
		{ href: '/observations', libelle: 'Observations', icone: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0' },
		...(donnees.peutRequeter
			? [{ href: '/requetes', libelle: 'Requêtes', icone: 'M3 4h18v16H3zM3 10h18M3 15h18M10 4v16' }]
			: []),
		{ href: '/plus', libelle: 'Plus', icone: 'M4 6h16M4 12h16M4 18h16' }
	]);

	function actif(href) {
		const p = page.url.pathname;
		return href === '/' ? p === '/' : p.startsWith(href);
	}

	const pleineCarte = $derived(page.url.pathname === '/carte');
</script>

{#if !configuree}
	<main>
		<h1>Configuration manquante</h1>
		<p>Le fichier <code>.env</code> avec la configuration Firebase est absent. Voir le README.</p>
	</main>
{:else if !donnees.pret}
	<div class="ecran-attente">Chargement…</div>
{:else if !donnees.utilisateur || !donnees.utilisateur.emailVerified}
	<Demenagement />
	<Connexion />
{:else if donnees.profil === undefined}
	<div class="ecran-attente">Chargement du profil…</div>
{:else if donnees.profil === null}
	<Demenagement />
	<Activation />
{:else}
	<Retours />
	<header class="haut">
		<a class="nom-appli" href="/">Nids rapaces</a>
		<select class="saison" aria-label="Saison" value={saison.annee} onchange={(e) => saison.choisir(e.currentTarget.value)}>
			{#each saisons as a (a)}<option value={a}>Saison {a}</option>{/each}
		</select>
		<div class="etat-sync">
			{#if !attente.enLigne}
				<span class="pastille horsligne" title="Les saisies sont gardées sur l'appareil">Hors ligne</span>
			{/if}
			{#if attente.nombre > 0}
				<a class="pastille attente" href="/plus#attente">
					{attente.nombre} en attente d'envoi
				</a>
			{/if}
		</div>
	</header>

	{#if miseAJour}
		<div class="maj">
			Nouvelle version disponible.
			<button class="petit" onclick={() => miseAJour.postMessage('ACTIVER')}>Mettre à jour</button>
		</div>
	{/if}

	<main class={{ 'plein': pleineCarte }}>
		{#if !pleineCarte}<Demenagement />{/if}
		{@render children()}
		{#if !pleineCarte}
			<footer class="pied">
				Louis Triboulin · <a href="https://github.com/triboulin/nids-rapaces" target="_blank" rel="noopener">{__VERSION_APPLI__}</a>
			</footer>
		{/if}
	</main>

	<nav class={{ 'bas': true, 'serre': onglets.length > 5 }}>
		{#each onglets as o (o.href)}
			<a class={{ 'actif': actif(o.href) }} href={o.href}>
				<svg class="icone" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
					<path d={o.icone} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
				</svg>
				<span>{o.libelle}</span>
			</a>
		{/each}
	</nav>
{/if}

<div class="notifications" aria-live="polite">
	{#each notifications.liste as n (n.id)}
		<button class="notif {n.type}" onclick={() => notifications.fermer(n.id)}>{n.message}</button>
	{/each}
</div>

<style>
	.ecran-attente {
		display: grid;
		place-items: center;
		min-height: 100dvh;
		color: var(--gris);
	}
	.haut {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		height: calc(var(--haut-h) + env(safe-area-inset-top));
		padding: env(safe-area-inset-top) 0.9rem 0;
		background: var(--vert);
		color: var(--blanc);
		display: flex;
		align-items: center;
		justify-content: space-between;
		z-index: 1000;
	}
	.nom-appli {
		color: var(--blanc);
		font-weight: 700;
		text-decoration: none;
		font-size: 1.1rem;
	}
	.etat-sync {
		display: flex;
		gap: 0.4rem;
		margin-left: auto;
	}
	.saison {
		width: auto;
		min-height: 0;
		margin-left: 0.8rem;
		padding: 0.2rem 0.2rem;
		border: none;
		background: var(--vert);
		color: var(--blanc);
		font-weight: 600;
		cursor: pointer;
	}
	/* fond explicite : sinon la liste reprend le vert de la barre, illisible avec un texte noir */
	.saison option {
		background: var(--blanc);
		color: var(--texte);
	}
	.etat-sync .pastille {
		text-decoration: none;
		font-size: 0.78rem;
	}
	.pastille.horsligne {
		background: #ffe3e3;
		color: var(--rouge);
	}
	.pied {
		margin-top: 2rem;
		text-align: center;
		font-size: 0.8rem;
		color: var(--gris);
	}
	.pied a {
		color: inherit;
	}
	.maj {
		position: fixed;
		top: calc(var(--haut-h) + env(safe-area-inset-top));
		left: 0;
		right: 0;
		background: #fff3bf;
		padding: 0.4rem 0.9rem;
		display: flex;
		justify-content: space-between;
		align-items: center;
		z-index: 999;
		font-size: 0.9rem;
	}
	nav.bas {
		position: fixed;
		bottom: 0;
		left: 0;
		right: 0;
		height: calc(var(--nav-h) + env(safe-area-inset-bottom));
		padding-bottom: env(safe-area-inset-bottom);
		background: var(--blanc);
		border-top: 1px solid var(--ligne);
		display: flex;
		z-index: 1000;
	}
	nav.bas a {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		font-size: 0.72rem;
		color: var(--gris);
		text-decoration: none;
	}
	/* 6 onglets sur un petit téléphone */
	@media (max-width: 440px) {
		nav.bas.serre a {
			font-size: 0.62rem;
		}
	}
	nav.bas a.actif {
		color: var(--vert);
		font-weight: 700;
	}
	.notifications {
		position: fixed;
		left: 0.6rem;
		right: 0.6rem;
		bottom: calc(var(--nav-h) + 0.6rem + env(safe-area-inset-bottom));
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		z-index: 2000;
		pointer-events: none;
	}
	.notif {
		pointer-events: auto;
		justify-content: flex-start;
		text-align: left;
		background: #333;
		border-color: #333;
		box-shadow: 0 4px 14px rgb(0 0 0 / 20%);
		font-weight: 500;
	}
	.notif.succes {
		background: #2b8a3e;
		border-color: #2b8a3e;
	}
	.notif.erreur {
		background: var(--rouge);
		border-color: var(--rouge);
	}
</style>
