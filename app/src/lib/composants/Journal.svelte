<script>
	// Journal des saisies, des connexions et des exports (administration)
	import { onMount } from 'svelte';
	import { collection, deleteDoc, getDocs, limit, orderBy, query, startAfter, Timestamp, where } from 'firebase/firestore';
	import { db } from '#lib/firebase.js';
	import { donnees } from '#lib/donnees.svelte.js';
	import { usage } from '#lib/usage.js';

	let { utilisateurs = [] } = $props();

	const PAGE = 50;
	const CONSERVATION_JOURS = 366; // les règles refusent d'effacer une entrée de moins de 365 jours
	const JOURNAUX = {
		journalSaisies: { titre: 'Saisies', vide: 'Aucune saisie enregistrée pour l’instant.' },
		journalConnexions: { titre: 'Connexions', vide: 'Aucune connexion enregistrée pour l’instant.' },
		journalExports: { titre: 'Exports', vide: 'Aucun export enregistré pour l’instant.' }
	};
	const TYPES = {
		nid_cree: 'Nouveau nid',
		nid_modifie: 'Nid modifié',
		nid_etat: 'Changement d’état',
		obs_creee: 'Nouvelle observation',
		obs_modifiee: 'Observation modifiée',
		obs_supprimee: 'Observation supprimée',
		rattachement: 'Données importées rattachées',
		restauration: 'Restauration d’une sauvegarde',
		connexion: 'Connexion',
		ouverture: 'Ouverture de l’appli',
		excel: 'Export Excel',
		requete: 'Export d’une requête',
		sauvegarde: 'Sauvegarde complète'
	};

	let journaux = $state({
		journalSaisies: { lignes: null, suite: null, erreur: '' },
		journalConnexions: { lignes: null, suite: null, erreur: '' },
		journalExports: { lignes: null, suite: null, erreur: '' }
	});
	const curseurs = {};

	async function charger(nom, suivante = false) {
		const j = journaux[nom];
		j.erreur = '';
		try {
			const s = await getDocs(
				query(collection(db, nom), orderBy('recu', 'desc'), ...(suivante ? [startAfter(curseurs[nom])] : []), limit(PAGE))
			);
			usage.ajouter('lectures', Math.max(1, s.size));
			const lignes = s.docs.map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }));
			j.lignes = suivante ? [...j.lignes, ...lignes] : lignes;
			j.suite = s.size === PAGE;
			curseurs[nom] = s.docs.at(-1);
		} catch (e) {
			j.erreur = `Journal indisponible : ${e.message}`;
		}
	}

	/** Les entrées de plus d'un an sont effacées, par petits lots, quand un administrateur ouvre le journal */
	async function purger(nom) {
		try {
			const avant = Timestamp.fromMillis(Date.now() - CONSERVATION_JOURS * 86400000);
			const s = await getDocs(query(collection(db, nom), where('recu', '<', avant), limit(200)));
			usage.ajouter('lectures', Math.max(1, s.size));
			await Promise.all(s.docs.map((d) => deleteDoc(d.ref)));
			usage.ajouter('ecritures', s.size);
		} catch (e) {
			console.warn('Purge du journal', e);
		}
	}

	onMount(() => {
		for (const nom of Object.keys(JOURNAUX)) charger(nom).then(() => purger(nom));
	});

	const noms = $derived(new Map(utilisateurs.map((u) => [u.uid, u.nom])));
	const quand = (d) => d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
	/** Fait hors ligne : l'heure de l'appareil est nettement antérieure à la réception */
	const horsLigne = (l) => l.recu.toMillis() - Date.parse(l.le) > 5 * 60 * 1000;
</script>

{#each Object.entries(JOURNAUX) as [nom, { titre, vide }] (nom)}
	{const j = $derived(journaux[nom])}
	<div class="bloc">
		<h2 style="margin-top:0">{titre}</h2>
		{#if j.erreur}<div class="alerte erreur">{j.erreur}</div>{/if}
		{#if !j.lignes}
			<p class="discret">{j.erreur ? '—' : 'Chargement…'}</p>
		{:else if !j.lignes.length}
			<p class="discret">{vide}</p>
		{:else}
			<div class="defilement-h">
				<table>
					<thead><tr><th>Date</th><th>Personne</th><th>Action</th><th>Appareil</th></tr></thead>
					<tbody>
						{#each j.lignes as l (l.id)}
							<tr>
								<td>
									{quand(horsLigne(l) ? new Date(l.le) : l.recu.toDate())}
									{#if horsLigne(l)}<div class="discret">reçu le {quand(l.recu.toDate())}</div>{/if}
								</td>
								<td>{noms.get(l.uid) || l.nom}</td>
								<td class={{ 'large': nom === 'journalSaisies' }}>
									{TYPES[l.type] ?? l.type}{#if l.nidId}&nbsp;: <a href="/nids/{encodeURIComponent(l.nidId)}">{donnees.nidsParId.get(l.nidId)?.code ?? l.nidCode}</a>{/if}
									{#if l.detail}<div class="discret">{l.detail}</div>{/if}
								</td>
								<td>{l.appareil}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
		<div class="actions">
			<button class="secondaire petit" onclick={() => charger(nom)}>Actualiser</button>
			{#if j.suite}<button class="secondaire petit" onclick={() => charger(nom, true)}>Voir plus</button>{/if}
		</div>
	</div>
{/each}
<p class="discret">
	Les saisies faites avant l’arrivée de ce journal n’y figurent pas. Une position modifiée est signalée, sans les coordonnées.
	« Connexion » : la personne s’est identifiée. « Ouverture » : première ouverture de la journée sur un appareil déjà connecté.
	Les tentatives de personnes sans invitation n’apparaissent pas. Entrées effacées au bout d’un an.
</p>

<style>
	/* sur téléphone, le tableau défile plutôt que d'écraser le détail des saisies */
	td.large {
		min-width: 16rem;
	}
</style>
