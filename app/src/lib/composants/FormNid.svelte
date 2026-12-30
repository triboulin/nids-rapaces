<script>
	import { untrack } from 'svelte';
	import { donnees } from '#lib/donnees.svelte.js';
	import { ETATS, OUI_NON, ORIENTATIONS, STATUTS_BOISEMENT, TAILLES, TOPOGRAPHIES } from '#lib/constantes.js';
	import { aujourdhui, proposerCode } from '#lib/regles.js';
	import { depuisLambert93, versLambert93 } from '#lib/geo.js';
	import { valeursDistinctes } from '#lib/filtres.js';
	import Carte from './Carte.svelte';
	import PositionGPS from './PositionGPS.svelte';
	import ChampsObservation from './ChampsObservation.svelte';
	import { champsObservation, observationSaisie } from '#lib/saisie-observation.js';
	import { communeDuPoint } from '#lib/position.svelte.js';

	let { initial = null, positionInitiale = null, creation = false, onvalider, onannuler } = $props();

	const vide = {
		code: '',
		commune: '',
		lieuDit: '',
		boisement: '',
		statutBoisement: '',
		parcelle: '',
		arbre: '',
		decouvreurs: [donnees.monNom].filter(Boolean),
		dateDecouverte: aujourdhui(),
		taille: '',
		hauteurM: null,
		topographie: '',
		orientation: '',
		lierre: '',
		occupationDecouverte: '',
		remarque: '',
		aControler: false,
		etat: 'present'
	};
	// svelte-ignore state_referenced_locally
	let f = $state({ ...vide, ...(initial ? structuredClone($state.snapshot(initial)) : {}) });
	// svelte-ignore state_referenced_locally
	let position = $state(positionInitiale ? { ...positionInitiale } : null);
	// svelte-ignore state_referenced_locally
	let codeManuel = $state(!creation);
	let saisieL93 = $state(false);
	// Coordonnées tapées : la position n'existe qu'une fois les deux valeurs remplies (la carte refuse un point incomplet)
	// svelte-ignore state_referenced_locally
	let latSaisie = $state(positionInitiale?.lat ?? null);
	// svelte-ignore state_referenced_locally
	let lonSaisie = $state(positionInitiale?.lon ?? null);
	let x93 = $state('');
	let y93 = $state('');
	let nouveauDecouvreur = $state('');
	let erreur = $state('');

	// À la création : première observation, saisie dans le même formulaire (facultative, proposée d'office)
	let avecObservation = $state(true);
	// svelte-ignore state_referenced_locally
	let obs = $state(champsObservation([...f.decouvreurs]));
	let champs = $state();
	// Sa date et ses observateurs suivent ceux de la découverte, tant qu'ils n'ont pas été changés à la main
	// svelte-ignore state_referenced_locally
	let dateAuto = obs.date;
	// svelte-ignore state_referenced_locally
	let observateursAuto = JSON.stringify(obs.observateurs);
	$effect(() => {
		const date = f.dateDecouverte;
		untrack(() => {
			if (date && obs.date === dateAuto) obs.date = dateAuto = date;
		});
	});
	$effect(() => {
		const noms = [...f.decouvreurs];
		untrack(() => {
			if (JSON.stringify(obs.observateurs) !== observateursAuto) return;
			obs.observateurs = noms;
			observateursAuto = JSON.stringify(noms);
		});
	});

	// Codes pris par les autres nids, y compris leur premier code, qui reste leur identifiant après un changement
	const codes = $derived(new Set(donnees.nids.filter((n) => n.id !== initial?.id).flatMap((n) => [n.code, n.id])));
	const communes = $derived(valeursDistinctes(donnees.nids, 'commune'));
	const boisements = $derived(valeursDistinctes(donnees.nids, 'boisement'));
	const personnes = $derived([...new Set([...donnees.config.personnes, ...valeursDistinctes(donnees.nids, 'decouvreurs')])].sort());

	$effect(() => {
		if (creation && !codeManuel) f.code = f.commune.trim() ? proposerCode(f.commune, f.boisement, codes) : '';
	});

	// À la création, la commune se déduit de la position (tant qu'elle n'a pas été tapée à la main)
	let communeAuto = $state('');
	let sourceCommune = $state('');
	async function definirPosition(p) {
		position = p;
		latSaisie = p?.lat ?? null;
		lonSaisie = p?.lon ?? null;
		if (!creation || !p || (f.commune && f.commune !== communeAuto)) return;
		const c = await communeDuPoint(p.lat, p.lon, { nids: donnees.nids, coords: donnees.coords });
		if (c && (!f.commune || f.commune === communeAuto)) {
			f.commune = communeAuto = c.nom;
			sourceCommune = c.source;
		}
	}

	function choisirSurCarte(p) {
		definirPosition({ ...p, precisionM: null, source: 'carte' });
	}

	function appliquerLatLon() {
		if (latSaisie == null || lonSaisie == null || Math.abs(latSaisie) > 90 || Math.abs(lonSaisie) > 180) position = null;
		else definirPosition({ lat: latSaisie, lon: lonSaisie, precisionM: null, source: 'saisie' });
	}

	function appliquerL93() {
		const x = Number(String(x93).replace(',', '.'));
		const y = Number(String(y93).replace(',', '.'));
		if (!x || !y) return;
		const p = depuisLambert93(x, y);
		definirPosition({ lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6), precisionM: null, source: 'saisie' });
	}

	function ajouterDecouvreur() {
		const n = nouveauDecouvreur.trim();
		if (n && !f.decouvreurs.includes(n)) f.decouvreurs.push(n);
		nouveauDecouvreur = '';
	}

	function valider(e) {
		e.preventDefault();
		erreur = '';
		f.code = f.code.trim();
		if (!/^[A-Za-z0-9_-]{3,40}$/.test(f.code)) return (erreur = 'Code invalide (lettres, chiffres, « _ » uniquement).');
		if (codes.has(f.code)) return (erreur = `Le code ${f.code} est déjà pris par un nid, ou l’a été.`);
		if (!f.commune.trim()) return (erreur = 'Indiquez la commune.');
		if ((latSaisie == null) !== (lonSaisie == null)) return (erreur = 'Indiquez la latitude et la longitude, ou aucune des deux.');
		if (latSaisie != null && !position) return (erreur = 'Position invalide.');
		const observer = creation && avecObservation;
		if (observer && !obs.date) return (erreur = 'Indiquez la date de l’observation.');
		if (observer) champs.ajouterObservateur();
		const fiche = {
			...$state.snapshot(f),
			commune: f.commune.trim().toUpperCase(),
			statutBoisement: f.statutBoisement || null,
			taille: f.taille || null,
			lierre: f.lierre || null,
			occupationDecouverte: f.occupationDecouverte || null,
			hauteurM: f.hauteurM === '' || f.hauteurM == null ? null : Number(f.hauteurM),
			anneeDecouverte: f.dateDecouverte ? Number(f.dateDecouverte.slice(0, 4)) : (f.anneeDecouverte ?? null)
		};
		for (const k of ['lieuDit', 'boisement', 'parcelle', 'arbre', 'topographie', 'orientation', 'remarque', 'dateDecouverte'])
			fiche[k] = fiche[k]?.toString().trim() || null;
		onvalider(
			fiche,
			position ? $state.snapshot(position) : null,
			observer ? observationSaisie($state.snapshot(obs), fiche.code) : null
		);
	}

	const l93 = $derived(position ? versLambert93(position.lat, position.lon) : null);
</script>

{#snippet blocPosition()}
	<div class="bloc">
		<h3>Position</h3>
		{#if creation}<p class="discret">Commencez par là : la commune et le code du nid se remplissent ensuite tout seuls.</p>{/if}
		<PositionGPS onposition={definirPosition} />
		<p class="discret">Ou touchez la carte à l’emplacement du nid (vue photos aériennes conseillée).</p>
		<Carte
			points={[]}
			choix
			onchoix={choisirSurCarte}
			marqueur={position}
			centre={position ? [position.lat, position.lon] : null}
			zoom={16}
			hauteur="280px"
		/>
		{#if position}
			<p class="discret">
				{position.lat}, {position.lon} · L93 {Math.round(l93.x)} / {Math.round(l93.y)}
				{#if position.precisionM}· ± {position.precisionM} m{/if}
				<button type="button" class="secondaire petit" onclick={() => definirPosition(null)}>Effacer</button>
			</p>
		{/if}
		<label class="case"><input type="checkbox" bind:checked={saisieL93} /> Saisir des coordonnées</label>
		{#if saisieL93}
			<div class="ligne">
				<div>
					<label for="lat">Latitude (décimal)</label>
					<input id="lat" type="number" step="any" bind:value={latSaisie} onchange={appliquerLatLon} />
				</div>
				<div>
					<label for="lon">Longitude (décimal)</label>
					<input id="lon" type="number" step="any" bind:value={lonSaisie} onchange={appliquerLatLon} />
				</div>
			</div>
			<div class="ligne">
				<div><label for="x93">X Lambert 93</label><input id="x93" type="number" bind:value={x93} /></div>
				<div><label for="y93">Y Lambert 93</label><input id="y93" type="number" bind:value={y93} /></div>
				<button type="button" class="secondaire" style="flex:0 0 auto" onclick={appliquerL93}>Convertir</button>
			</div>
		{/if}
	</div>

{/snippet}

<form onsubmit={valider}>
	{#if creation}{@render blocPosition()}{/if}
	<div class="bloc">
		<h3>Localisation</h3>
		<label for="commune">Commune *</label>
		<input id="commune" type="text" list="liste-communes" bind:value={f.commune} required autocomplete="off" />
		{#if creation && f.commune && f.commune === communeAuto}
			<p class="discret">{sourceCommune === 'api' ? 'Déduite de la position.' : 'Déduite des nids voisins (hors ligne) : à vérifier.'}</p>
		{/if}
		<datalist id="liste-communes">{#each communes as c (c)}<option value={c}></option>{/each}</datalist>
		<div class="ligne">
			<div>
				<label for="lieudit">Lieu-dit</label>
				<input id="lieudit" type="text" bind:value={f.lieuDit} />
			</div>
			<div>
				<label for="parcelle">Parcelle</label>
				<input id="parcelle" type="text" bind:value={f.parcelle} />
			</div>
		</div>
		<div class="ligne">
			<div>
				<label for="bois">Nom du boisement</label>
				<input id="bois" type="text" list="liste-bois" bind:value={f.boisement} autocomplete="off" />
				<datalist id="liste-bois">{#each boisements as b (b)}<option value={b}></option>{/each}</datalist>
			</div>
			<div>
				<label for="statut">Statut du boisement</label>
				<select id="statut" bind:value={f.statutBoisement}>
					<option value="">Inconnu</option>
					{#each Object.entries(STATUTS_BOISEMENT) as [k, v] (k)}<option value={k}>{v}</option>{/each}
				</select>
			</div>
		</div>
		<label for="code">Code du nid *</label>
		<div class="ligne">
			<input id="code" type="text" bind:value={f.code} readonly={!codeManuel} required
				placeholder={creation ? 'Indiquez d’abord la commune' : ''} />
			{#if creation}
				<label class="case" style="flex:0 0 auto;margin:0">
					<input type="checkbox" bind:checked={codeManuel} /> Modifier
				</label>
			{/if}
		</div>
		<p class="discret">
			{creation
				? 'Proposé automatiquement : COMMUNE_boisement_numéro.'
				: 'Modifiable : les observations, la position et l’historique restent rattachés au nid.'}
		</p>
	</div>

	{#if !creation}{@render blocPosition()}{/if}

	<div class="bloc">
		<h3>Description</h3>
		<p class="discret">
			L’espèce ne se note pas ici : un nid peut changer d’occupant. Indiquez-la dans {creation ? 'l’observation, plus bas' : 'une observation'}.
		</p>
		<div class="ligne">
			<div>
				<label for="arbre">Arbre porteur</label>
				<select id="arbre" bind:value={f.arbre}>
					<option value="">—</option>
					{#each donnees.config.essences as e (e.code)}<option value={e.code}>{e.nom}</option>{/each}
				</select>
			</div>
			<div>
				<label for="hauteur">Hauteur (m)</label>
				<input id="hauteur" type="number" min="0" max="60" step="0.5" bind:value={f.hauteurM} />
			</div>
		</div>
		<div class="ligne">
			<div>
				<label for="taille">Taille du nid</label>
				<select id="taille" bind:value={f.taille}>
					<option value="">—</option>
					{#each Object.entries(TAILLES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
				</select>
			</div>
			<div>
				<label for="lierre">Lierre</label>
				<select id="lierre" bind:value={f.lierre}>
					<option value="">—</option>
					{#each Object.entries(OUI_NON) as [k, v] (k)}<option value={k}>{v}</option>{/each}
				</select>
			</div>
		</div>
		<div class="ligne">
			<div>
				<label for="topo">Topographie</label>
				<select id="topo" bind:value={f.topographie}>
					<option value="">—</option>
					{#each TOPOGRAPHIES as t (t)}<option>{t}</option>{/each}
				</select>
			</div>
			<div>
				<label for="orient">Orientation</label>
				<select id="orient" bind:value={f.orientation}>
					<option value="">—</option>
					{#each ORIENTATIONS as o (o)}<option>{o}</option>{/each}
				</select>
			</div>
		</div>
		<label for="occ">Indices d’occupation à la découverte du nid</label>
		<select id="occ" bind:value={f.occupationDecouverte}>
			<option value="">—</option>
			{#each Object.entries(OUI_NON) as [k, v] (k)}<option value={k}>{v}</option>{/each}
		</select>
	</div>

	<div class="bloc">
		<h3>Découverte</h3>
		<label for="dec">Découvert par</label>
		<div class="puces">
			{#each f.decouvreurs as d, i (d)}
				<button type="button" class="petit secondaire" onclick={() => f.decouvreurs.splice(i, 1)}>{d} ✕</button>
			{/each}
		</div>
		<div class="ligne">
			<input id="dec" type="text" list="liste-personnes" bind:value={nouveauDecouvreur} placeholder="Ajouter un nom" autocomplete="off"
				onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), ajouterDecouvreur())} />
			<button type="button" class="secondaire" style="flex:0 0 auto" onclick={ajouterDecouvreur}>Ajouter</button>
		</div>
		<datalist id="liste-personnes">{#each personnes as p (p)}<option value={p}></option>{/each}</datalist>
		<label for="date-dec">Découvert le</label>
		<input id="date-dec" type="date" bind:value={f.dateDecouverte} max={aujourdhui()} />
	</div>

	<div class="bloc">
		{#if creation}
			<label for="etat">État</label>
			<select id="etat" bind:value={f.etat}>
				<option value="present">{ETATS.present.libelle}</option>
				<option value="a_rechercher">{ETATS.a_rechercher.libelle} (oiseaux repérés, nid pas encore trouvé)</option>
			</select>
		{/if}
		<label class="case"><input type="checkbox" bind:checked={f.aControler} /> À contrôler en priorité</label>
		<label for="remarque">Remarque</label>
		<textarea id="remarque" bind:value={f.remarque}></textarea>
	</div>

	{#if creation}
		<div class="bloc">
			<h3>Observation</h3>
			<label class="case"><input type="checkbox" bind:checked={avecObservation} /> Ajouter une observation</label>
			<p class="discret">
				{avecObservation
					? 'Enregistrée avec le nid. Décochez pour créer le nid seul.'
					: 'Le nid sera créé sans observation : il n’apparaîtra pas dans la liste des observations.'}
			</p>
			{#if avecObservation}
				<label for="date-obs">Date de l’observation *</label>
				<input id="date-obs" type="date" bind:value={obs.date} max={aujourdhui()} required />
			{/if}
		</div>
		{#if avecObservation}<ChampsObservation bind:this={champs} bind:f={obs} />{/if}
	{/if}

	{#if erreur}<div class="alerte erreur">{erreur}</div>{/if}
	<div class="actions">
		<button type="submit">{!creation ? 'Enregistrer' : avecObservation ? 'Créer le nid et l’observation' : 'Créer le nid'}</button>
		<button type="button" class="secondaire" onclick={onannuler}>Annuler</button>
	</div>
</form>

<style>
	h3 {
		margin-top: 0;
	}
	.puces {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-bottom: 0.4rem;
	}
</style>
