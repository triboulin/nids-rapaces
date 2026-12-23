<script>
	import { donnees } from '#lib/donnees.svelte.js';
	import { CERTITUDES, ETATS, OUI_NON, ORIENTATIONS, STATUTS_BOISEMENT, TAILLES, TOPOGRAPHIES } from '#lib/constantes.js';
	import { aujourdhui, proposerCode } from '#lib/regles.js';
	import { depuisLambert93, versLambert93 } from '#lib/geo.js';
	import { valeursDistinctes } from '#lib/filtres.js';
	import Carte from './Carte.svelte';
	import PositionGPS from './PositionGPS.svelte';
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
		espece: '',
		certitudeEspece: 'inconnue',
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
	let x93 = $state('');
	let y93 = $state('');
	let nouveauDecouvreur = $state('');
	let erreur = $state('');

	const codes = $derived(new Set(donnees.nids.map((n) => n.code)));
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
		if (creation && codes.has(f.code)) return (erreur = `Le code ${f.code} existe déjà.`);
		if (!f.commune.trim()) return (erreur = 'Indiquez la commune.');
		if (position && (Math.abs(position.lat) > 90 || Math.abs(position.lon) > 180)) return (erreur = 'Position invalide.');
		const fiche = {
			...$state.snapshot(f),
			commune: f.commune.trim().toUpperCase(),
			statutBoisement: f.statutBoisement || null,
			taille: f.taille || null,
			lierre: f.lierre || null,
			occupationDecouverte: f.occupationDecouverte || null,
			espece: f.espece || null,
			certitudeEspece: f.espece ? (f.certitudeEspece === 'inconnue' ? 'certaine' : f.certitudeEspece) : 'inconnue',
			hauteurM: f.hauteurM === '' || f.hauteurM == null ? null : Number(f.hauteurM),
			anneeDecouverte: f.dateDecouverte ? Number(f.dateDecouverte.slice(0, 4)) : (f.anneeDecouverte ?? null)
		};
		for (const k of ['lieuDit', 'boisement', 'parcelle', 'arbre', 'topographie', 'orientation', 'remarque', 'dateDecouverte'])
			fiche[k] = fiche[k]?.toString().trim() || null;
		onvalider(fiche, position ? $state.snapshot(position) : null);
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
				<button type="button" class="secondaire petit" onclick={() => (position = null)}>Effacer</button>
			</p>
		{/if}
		<label class="case"><input type="checkbox" bind:checked={saisieL93} /> Saisir des coordonnées</label>
		{#if saisieL93}
			<div class="ligne">
				<div>
					<label for="lat">Latitude (décimal)</label>
					<input id="lat" type="number" step="any" value={position?.lat ?? ''}
						onchange={(e) => (position = { ...(position || {}), lat: Number(e.currentTarget.value), source: 'saisie', precisionM: null })} />
				</div>
				<div>
					<label for="lon">Longitude (décimal)</label>
					<input id="lon" type="number" step="any" value={position?.lon ?? ''}
						onchange={(e) => (position = { ...(position || {}), lon: Number(e.currentTarget.value), source: 'saisie', precisionM: null })} />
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
				<label for="bois">Boisement</label>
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
			<input id="code" type="text" bind:value={f.code} readonly={!creation || !codeManuel} required
				placeholder={creation ? 'Indiquez d’abord la commune' : ''} />
			{#if creation}
				<label class="case" style="flex:0 0 auto;margin:0">
					<input type="checkbox" bind:checked={codeManuel} /> Modifier
				</label>
			{/if}
		</div>
		{#if creation}<p class="discret">Proposé automatiquement : COMMUNE_boisement_numéro.</p>{/if}
	</div>

	{#if !creation}{@render blocPosition()}{/if}

	<div class="bloc">
		<h3>Espèce</h3>
		<div class="ligne">
			<div>
				<label for="espece">Espèce</label>
				<select id="espece" bind:value={f.espece}>
					<option value="">Inconnue</option>
					{#each donnees.config.especes as e (e)}<option>{e}</option>{/each}
				</select>
			</div>
			<div>
				<label for="certitude">Certitude</label>
				<select id="certitude" bind:value={f.certitudeEspece} disabled={!f.espece}>
					{#each Object.entries(CERTITUDES) as [k, v] (k)}{#if k !== 'inconnue' || !f.espece}<option value={k}>{v}</option>{/if}{/each}
				</select>
			</div>
		</div>
	</div>

	<div class="bloc">
		<h3>Description</h3>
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
		<label for="occ">Occupé à la découverte</label>
		<select id="occ" bind:value={f.occupationDecouverte}>
			<option value="">—</option>
			{#each Object.entries(OUI_NON) as [k, v] (k)}<option value={k}>{v}</option>{/each}
		</select>
	</div>

	<div class="bloc">
		<h3>Découverte</h3>
		<label for="date-dec">Date de découverte</label>
		<input id="date-dec" type="date" bind:value={f.dateDecouverte} max={aujourdhui()} />
		<label for="dec">Découvreurs</label>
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

	{#if erreur}<div class="alerte erreur">{erreur}</div>{/if}
	<div class="actions">
		<button type="submit">{creation ? 'Créer le nid' : 'Enregistrer'}</button>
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
