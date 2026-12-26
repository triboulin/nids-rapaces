<script>
	import { onDestroy, onMount } from 'svelte';
	import { collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
	import { db } from '#lib/firebase.js';
	import { donnees } from '#lib/donnees.svelte.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import { ADRESSE_RETOURS, INDICES, NIVEAUX, ROLES, CONFIG_DEFAUT } from '#lib/constantes.js';
	import { COLLECTIONS_SAUVEGARDE, lireSauvegarde, restaurer, sauvegarder } from '#lib/export.js';

	import Consommation from '#lib/composants/Consommation.svelte';
	import Journal from '#lib/composants/Journal.svelte';

	let onglet = $state('comptes');
	let utilisateurs = $state([]);
	let invitations = $state([]);
	const stops = [];

	onMount(() => {
		if (!donnees.estAdmin) return;
		stops.push(
			onSnapshot(doc(db, 'config', 'retours'), (s) => {
				if (s.exists()) retours = { adresse: s.data().adresse || ADRESSE_RETOURS, cle: s.data().cle || '' };
			})
		);
		stops.push(onSnapshot(collection(db, 'users'), (s) => (utilisateurs = s.docs.map((d) => ({ ...d.data(), uid: d.id })))));
		stops.push(onSnapshot(collection(db, 'invitations'), (s) => (invitations = s.docs.map((d) => ({ ...d.data(), id: d.id })))));
	});
	onDestroy(() => stops.forEach((f) => f()));

	// ---------------------------------------------------------------- comptes
	let inv = $state({ email: '', nom: '', role: 'participant', personne: '' });

	async function inviter(e) {
		e.preventDefault();
		const email = inv.email.trim().toLowerCase();
		if (!email.includes('@')) return;
		try {
			await setDoc(doc(db, 'invitations', email), {
				email,
				nom: inv.nom.trim() || null,
				role: inv.role,
				personne: inv.personne || null,
				createdAt: new Date().toISOString(),
				createdBy: donnees.utilisateur.uid
			});
			notifications.succes(`Invitation créée pour ${email}. Prévenez la personne : elle crée son compte avec cette adresse.`);
			inv = { email: '', nom: '', role: 'participant', personne: '' };
		} catch (err) {
			notifications.erreur(err.message);
		}
	}

	// Une invitation créée à la main dans la console Firebase reçoit souvent un identifiant aléatoire :
	// l'appli la cherche par adresse e-mail et ne la trouve pas.
	const adresseInvitation = (i) => (i.email || '').trim().toLowerCase();
	const malEnregistree = (i) => i.id !== adresseInvitation(i);

	async function reparer(i) {
		const email = adresseInvitation(i);
		if (!email.includes('@') || !ROLES[i.role]) return notifications.erreur('Adresse ou rôle invalide : annulez cette invitation et recréez-la.');
		try {
			const b = writeBatch(db);
			// une invitation correcte existe déjà : on la garde telle quelle
			if (!invitations.some((x) => x.id === email)) {
				b.set(doc(db, 'invitations', email), {
					email,
					nom: i.nom || null,
					role: i.role,
					personne: i.personne || null,
					createdAt: new Date().toISOString(),
					createdBy: donnees.utilisateur.uid
				});
			}
			b.delete(doc(db, 'invitations', i.id));
			await b.commit();
			notifications.succes(`Invitation réparée : ${email} peut maintenant activer son compte.`);
		} catch (err) {
			notifications.erreur(err.message);
		}
	}

	async function changerRole(u, role) {
		if (u.uid === donnees.utilisateur.uid && role !== 'admin' && !confirm('Vous allez perdre vos droits d’administration. Continuer ?'))
			return;
		await updateDoc(doc(db, 'users', u.uid), { role });
		notifications.afficher(`${u.nom} : ${ROLES[role]}`);
	}

	async function changerPersonne(u, personne) {
		await updateDoc(doc(db, 'users', u.uid), { personne: personne || null });
	}

	async function changerTesteur(u, testeur) {
		try {
			await updateDoc(doc(db, 'users', u.uid), { testeur });
			notifications.afficher(testeur ? `${u.nom} voit maintenant le bouton de retours` : `${u.nom} ne voit plus le bouton de retours`);
		} catch (e) {
			notifications.erreur(e.message);
		}
	}

	async function retirerAcces(u) {
		if (!confirm(`Retirer l’accès de ${u.nom} (${u.email}) ? Ses saisies sont conservées.`)) return;
		await deleteDoc(doc(db, 'users', u.uid));
	}

	/** Donne à un compte la propriété des données importées du fichier Excel à son nom */
	async function rattacher(u) {
		const p = u.personne;
		const nids = donnees.nids.filter((n) => n.auteurImport === p && !n.createdBy);
		const obs = donnees.observations.filter((o) => o.auteurImport === p && !o.createdBy);
		if (!nids.length && !obs.length) return notifications.afficher(`Aucune donnée importée à rattacher pour ${p}.`);
		if (!confirm(`Rattacher à ${u.nom} : ${nids.length} nids et ${obs.length} observations importés au nom de ${p} ?`)) return;
		const refs = [
			...nids.map((n) => doc(db, 'nids', n.code)),
			...nids.filter((n) => donnees.coords.get(n.code) && !donnees.coords.get(n.code).createdBy).map((n) => doc(db, 'coords', n.code)),
			...obs.map((o) => doc(db, 'observations', o.id))
		];
		for (let i = 0; i < refs.length; i += 400) {
			const b = writeBatch(db);
			refs.slice(i, i + 400).forEach((r) => b.update(r, { createdBy: u.uid }));
			await b.commit();
		}
		notifications.succes(`${refs.length} documents rattachés à ${u.nom}.`);
	}

	const aRattacher = (u) =>
		u.personne
			? donnees.nids.filter((n) => n.auteurImport === u.personne && !n.createdBy).length +
				donnees.observations.filter((o) => o.auteurImport === u.personne && !o.createdBy).length
			: 0;

	// ---------------------------------------------------------------- paramètres
	let cfg = $state(null);
	$effect(() => {
		if (onglet === 'parametres' && !cfg) {
			const c = $state.snapshot(donnees.config);
			cfg = {
				especes: c.especes.join('\n'),
				personnes: c.personnes.join('\n'),
				nonRevusAnnees: c.nonRevusAnnees,
				categories: Object.fromEntries(
					Object.keys(INDICES).map((k) => [
						k,
						c.codesJeunes.includes(Number(k)) ? 'jeunes' : c.codesCouple.includes(Number(k)) ? 'couple' : 'autre'
					])
				),
				periodes: structuredClone(c.periodesSensibles || {})
			};
		}
	});
	const especesCfg = $derived(cfg ? cfg.especes.split('\n').map((s) => s.trim()).filter(Boolean) : []);
	$effect(() => {
		for (const e of especesCfg) if (!cfg.periodes[e]) cfg.periodes[e] = { debut: '', fin: '', delaiJours: 14 };
	});

	async function changerAccesRequetes(role) {
		try {
			await setDoc(doc(db, 'config', 'app'), { accesRequetes: role }, { merge: true });
			notifications.succes('Accès à la page Requêtes modifié');
		} catch (e) {
			notifications.erreur(e.message);
		}
	}

	// ---------------------------------------------------------------- retours des testeurs
	let retours = $state({ adresse: ADRESSE_RETOURS, cle: '' });
	async function enregistrerRetours() {
		const adresse = retours.adresse.trim().replace(/\/+$/, '');
		const cle = retours.cle.trim();
		if (cle && !/^https:\/\/[^/]+$/.test(adresse)) return notifications.erreur('Adresse attendue : https://… sans rien après le nom.');
		try {
			await setDoc(doc(db, 'config', 'retours'), { adresse, cle });
			notifications.succes(cle ? 'Bouton de retours activé pour les testeurs' : 'Bouton de retours désactivé');
		} catch (e) {
			notifications.erreur(e.message);
		}
	}

	async function enregistrerConfig() {
		const lignes = (t) => [...new Set(t.split('\n').map((s) => s.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
		const periodes = {};
		for (const e of especesCfg) {
			const p = cfg.periodes[e];
			if (p?.debut && p?.fin) {
				if (!/^\d{2}-\d{2}$/.test(p.debut) || !/^\d{2}-\d{2}$/.test(p.fin))
					return notifications.erreur(`${e} : dates au format MM-JJ (ex. 03-15).`);
				periodes[e] = { debut: p.debut, fin: p.fin, delaiJours: Number(p.delaiJours) || 14 };
			}
		}
		const codes = (cat) => Object.entries(cfg.categories).filter(([, v]) => v === cat).map(([k]) => Number(k));
		await setDoc(
			doc(db, 'config', 'app'),
			{
				especes: lignes(cfg.especes),
				personnes: lignes(cfg.personnes),
				nonRevusAnnees: Number(cfg.nonRevusAnnees) || 2,
				codesJeunes: codes('jeunes'),
				codesCouple: codes('couple'),
				periodesSensibles: periodes,
				essences: donnees.config.essences?.length ? $state.snapshot(donnees.config.essences) : CONFIG_DEFAUT.essences
			},
			{ merge: true }
		);
		notifications.succes('Paramètres enregistrés');
	}

	// ---------------------------------------------------------------- sauvegarde
	let dump = $state(null);
	let nomFichier = $state('');
	let collectionsRestaurees = $state([]);
	let mode = $state('fusion');
	let confirmation = $state('');
	let avancement = $state(null);
	let sauvegardeEnCours = $state(false);

	async function telechargerSauvegarde() {
		sauvegardeEnCours = true;
		try {
			const n = await sauvegarder();
			notifications.succes(`Sauvegarde téléchargée (${Object.entries(n).map(([k, v]) => `${k} : ${v}`).join(', ')})`);
		} catch (e) {
			notifications.erreur(`Échec : ${e.message}`);
		} finally {
			sauvegardeEnCours = false;
		}
	}

	async function choisirFichier(e) {
		const fichier = e.currentTarget.files[0];
		if (!fichier) return;
		try {
			dump = lireSauvegarde(await fichier.text());
			nomFichier = fichier.name;
			collectionsRestaurees = Object.keys(dump.collections).filter((c) => !['users', 'invitations'].includes(c));
		} catch (err) {
			dump = null;
			notifications.erreur(err.message);
		}
	}

	async function lancerRestauration() {
		if (confirmation !== 'RESTAURER') return;
		avancement = { fait: 0, total: 1 };
		try {
			const n = await restaurer(dump, {
				collections: $state.snapshot(collectionsRestaurees),
				mode,
				progres: (fait, total) => (avancement = { fait, total })
			});
			notifications.succes(`Restauration terminée : ${n} opérations.`);
			dump = null;
			confirmation = '';
		} catch (e) {
			notifications.erreur(`Échec de la restauration : ${e.message}`);
		} finally {
			avancement = null;
		}
	}
</script>

{#if !donnees.estAdmin}
	<p>Réservé aux administrateurs.</p>
{:else}
	<a class="retour" href="/plus">‹ Plus</a>
	<h1>Administration</h1>
	<div class="onglets">
		<button class={{ 'actif': onglet === 'comptes' }} onclick={() => (onglet = 'comptes')}>Comptes</button>
		<button class={{ 'actif': onglet === 'parametres' }} onclick={() => (onglet = 'parametres')}>Paramètres</button>
		<button class={{ 'actif': onglet === 'sauvegarde' }} onclick={() => (onglet = 'sauvegarde')}>Sauvegarde</button>
		<button class={{ 'actif': onglet === 'consommation' }} onclick={() => (onglet = 'consommation')}>Usage</button>
		<button class={{ 'actif': onglet === 'journal' }} onclick={() => (onglet = 'journal')}>Journal</button>
	</div>

	{#if onglet === 'comptes'}
		<form class="bloc" onsubmit={inviter}>
			<h2 style="margin-top:0">Inviter une personne</h2>
			<label for="i-email">Adresse e-mail</label>
			<input id="i-email" type="email" required bind:value={inv.email} />
			<label for="i-nom">Nom</label>
			<input id="i-nom" type="text" bind:value={inv.nom} />
			<div class="ligne">
				<div>
					<label for="i-role">Rôle</label>
					<select id="i-role" bind:value={inv.role}>
						{#each Object.entries(ROLES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
					</select>
				</div>
				<div>
					<label for="i-pers">Nom dans le fichier importé</label>
					<select id="i-pers" bind:value={inv.personne}>
						<option value="">—</option>
						{#each donnees.config.personnes as p (p)}<option>{p}</option>{/each}
					</select>
				</div>
			</div>
			<p class="discret">
				Lecteur externe : voit tout sauf les positions des nids. Participant : voit tout, saisit, modifie ses propres
				données. Administrateur : tout.
			</p>
			<button type="submit">Créer l’invitation</button>
		</form>

		{#if invitations.length}
			<h2>Invitations en attente ({invitations.length})</h2>
			<ul class="liste">
				{#each invitations as i (i.id)}
					<li>
						<div class="element">
							<div class="titre">{i.email} <span class="pastille">{ROLES[i.role]}</span></div>
							<div class="sous">{i.nom || ''} {i.personne ? `· ${i.personne}` : ''}</div>
							{#if malEnregistree(i)}
								<div class="alerte attention">Invitation mal enregistrée : cette personne ne peut pas activer son compte.</div>
							{/if}
							<div class="actions">
								{#if malEnregistree(i)}<button class="petit" onclick={() => reparer(i)}>Réparer l’invitation</button>{/if}
								<button class="secondaire petit" onclick={() => deleteDoc(doc(db, 'invitations', i.id))}>Annuler l’invitation</button>
							</div>
						</div>
					</li>
				{/each}
			</ul>
		{/if}

		<h2>Comptes actifs ({utilisateurs.length})</h2>
		<ul class="liste">
			{#each [...utilisateurs].sort((a, b) => (a.nom || '').localeCompare(b.nom || '')) as u (u.uid)}
				{const n = $derived(aRattacher(u))}
				<li>
					<div class="element">
						<div class="titre">{u.nom} {#if u.uid === donnees.utilisateur.uid}<span class="pastille">vous</span>{/if}</div>
						<div class="sous">{u.email}</div>
						<div class="ligne">
							<div>
								<label for="r-{u.uid}">Rôle</label>
								<select id="r-{u.uid}" value={u.role} onchange={(e) => changerRole(u, e.currentTarget.value)}>
									{#each Object.entries(ROLES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
								</select>
							</div>
							<div>
								<label for="p-{u.uid}">Nom dans le fichier importé</label>
								<select id="p-{u.uid}" value={u.personne || ''} onchange={(e) => changerPersonne(u, e.currentTarget.value)}>
									<option value="">—</option>
									{#each donnees.config.personnes as p (p)}<option>{p}</option>{/each}
								</select>
							</div>
						</div>
						<label class="case">
							<input type="checkbox" checked={u.testeur === true} onchange={(e) => changerTesteur(u, e.currentTarget.checked)} />
							Testeur : peut signaler un problème avec une capture annotée
						</label>
						<div class="actions">
							{#if n}<button class="petit" onclick={() => rattacher(u)}>Lui rattacher {n} données importées</button>{/if}
							{#if u.uid !== donnees.utilisateur.uid}
								<button class="petit danger" onclick={() => retirerAcces(u)}>Retirer l’accès</button>
							{/if}
						</div>
					</div>
				</li>
			{/each}
		</ul>
		<p class="discret">
			Les données importées du fichier Excel n’appartiennent à personne tant qu’elles ne sont pas rattachées : seuls les
			administrateurs peuvent alors les modifier.
		</p>
	{:else if onglet === 'consommation'}
		<Consommation />
	{:else if onglet === 'journal'}
		<Journal {utilisateurs} />
	{:else if onglet === 'parametres' && cfg}
		<div class="bloc">
			<label for="c-req">Qui voit la page « Requêtes »</label>
			<select id="c-req" value={donnees.config.accesRequetes} onchange={(e) => changerAccesRequetes(e.currentTarget.value)}>
				{#each [...NIVEAUX].reverse() as r (r)}
					<option value={r}>{{ admin: 'Administrateurs seulement', participant: 'Administrateurs et participants', lecteur: 'Tout le monde, lecteurs externes compris' }[r]}</option>
				{/each}
			</select>
			<p class="discret">Enregistré tout de suite.</p>
		</div>
		<div class="bloc">
			<h3 style="margin-top:0">Retours des testeurs</h3>
			<p class="discret">
				Les comptes cochés « Testeur » voient un bouton pour envoyer une capture annotée. Une capture peut montrer la
				position d’un nid : elle arrive sur <a href={retours.adresse} target="_blank" rel="noopener">le serveur de retours</a>, pas dans l’appli.
			</p>
			<label for="r-adr">Adresse du serveur</label>
			<input id="r-adr" type="url" bind:value={retours.adresse} />
			<label for="r-cle">Clé du projet (vide : bouton désactivé)</label>
			<input id="r-cle" type="text" autocomplete="off" bind:value={retours.cle} />
			<div class="actions"><button class="petit" onclick={enregistrerRetours}>Enregistrer les retours</button></div>
		</div>
		<div class="bloc">
			<label for="c-esp">Espèces (une par ligne)</label>
			<textarea id="c-esp" rows="8" bind:value={cfg.especes}></textarea>
			<label for="c-pers">Personnes du groupe (une par ligne, proposées comme observateurs)</label>
			<textarea id="c-pers" rows="8" bind:value={cfg.personnes}></textarea>
			<label for="c-nr">« Non revus » à partir de combien d’années sans observation</label>
			<input id="c-nr" type="number" min="1" max="10" bind:value={cfg.nonRevusAnnees} />
		</div>

		<div class="bloc">
			<h3 style="margin-top:0">Couleur de la carte selon l’indice de reproduction</h3>
			<div class="defilement-h">
				<table>
					<thead><tr><th>Indice</th><th>Jeunes</th><th>Occupé</th><th>Autre</th></tr></thead>
					<tbody>
						{#each Object.entries(INDICES) as [k, v] (k)}
							<tr>
								<td>{k} · {v}</td>
								{#each ['jeunes', 'couple', 'autre'] as c (c)}
									<td><input type="radio" name="cat-{k}" value={c} bind:group={cfg.categories[k]} aria-label="{k} {c}" /></td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<p class="discret">Un nombre de poussins ou de jeunes supérieur à 0 classe toujours en « jeunes ».</p>
		</div>

		<div class="bloc">
			<h3 style="margin-top:0">Alerte de dérangement</h3>
			<p class="discret">Période sensible (format MM-JJ) et délai minimal entre deux observations d’un même nid.</p>
			<div class="defilement-h">
				<table>
					<thead><tr><th>Espèce</th><th>Début</th><th>Fin</th><th>Délai (jours)</th></tr></thead>
					<tbody>
						{#each especesCfg.filter((e) => cfg.periodes[e]) as e (e)}
							<tr>
								<td>{e}</td>
								<td><input type="text" placeholder="03-15" bind:value={cfg.periodes[e].debut} /></td>
								<td><input type="text" placeholder="05-31" bind:value={cfg.periodes[e].fin} /></td>
								<td><input type="number" min="0" max="60" bind:value={cfg.periodes[e].delaiJours} /></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
		<button onclick={enregistrerConfig}>Enregistrer les paramètres</button>
	{:else if onglet === 'sauvegarde'}
		<div class="bloc">
			<h2 style="margin-top:0">Sauvegarde complète</h2>
			<p class="discret">
				Fichier JSON contenant toute la base (nids, positions, observations, états, paramètres, comptes et invitations).
				À conserver en lieu sûr : il contient les positions des nids.
			</p>
			<button onclick={telechargerSauvegarde} disabled={sauvegardeEnCours}>
				{sauvegardeEnCours ? 'Préparation…' : 'Télécharger la sauvegarde'}
			</button>
		</div>

		<div class="bloc">
			<h2 style="margin-top:0">Restaurer</h2>
			<p class="discret">Accepte une sauvegarde de l’appli ou le fichier import.json produit par la migration du fichier Excel.</p>
			<input type="file" accept=".json,application/json" onchange={choisirFichier} />
			{#if dump}
				<p><strong>{nomFichier}</strong> — exporté le {new Date(dump.exporteLe).toLocaleString('fr-FR')}</p>
				{#each COLLECTIONS_SAUVEGARDE.filter((c) => dump.collections[c]) as c (c)}
					<label class="case">
						<input type="checkbox" value={c} bind:group={collectionsRestaurees} />
						{c} ({Object.keys(dump.collections[c]).length})
					</label>
				{/each}
				<label for="mode">Mode</label>
				<select id="mode" bind:value={mode}>
					<option value="fusion">Fusionner : écrire les éléments du fichier, garder les autres</option>
					<option value="remplacement">Remplacer : supprimer aussi ce qui n’est pas dans le fichier</option>
				</select>
				{#if mode === 'remplacement'}
					<div class="alerte attention">
						Tout ce qui a été saisi depuis cette sauvegarde dans les collections cochées sera supprimé. Téléchargez une
						sauvegarde de l’état actuel avant.
					</div>
				{/if}
				<label for="conf">Tapez RESTAURER pour confirmer</label>
				<input id="conf" type="text" bind:value={confirmation} autocomplete="off" />
				{#if avancement}
					<progress max={avancement.total} value={avancement.fait} style="width:100%"></progress>
				{:else}
					<div class="actions">
						<button class="danger" onclick={lancerRestauration} disabled={confirmation !== 'RESTAURER' || !collectionsRestaurees.length}>
							Restaurer
						</button>
					</div>
				{/if}
			{/if}
		</div>
	{/if}
{/if}

<style>
	.retour {
		text-decoration: none;
		font-size: 0.9rem;
	}
	.onglets {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-bottom: 0.8rem;
	}
	.onglets button {
		flex: 1 0 auto;
		padding: 0.5rem 0.6rem;
		background: var(--blanc);
		color: var(--vert);
	}
	.onglets button.actif {
		background: var(--vert);
		color: var(--blanc);
	}
	td input[type='text'],
	td input[type='number'] {
		min-width: 70px;
	}
</style>
