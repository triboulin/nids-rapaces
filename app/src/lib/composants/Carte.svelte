<script>
	// Carte Leaflet sur fonds IGN. Les points sont des cercles colorés ; clic → onselect(id).
	import { onMount, onDestroy } from 'svelte';
	import L from 'leaflet';
	import { COUCHES, ATTRIBUTION } from '#lib/tuiles.js';
	import { CENTRE_DEPT } from '#lib/geo.js';
	import { typesVisibles } from '#lib/foret.js';
	import LegendeForet from './LegendeForet.svelte';

	let {
		points = [],
		onselect = null,
		choix = false,
		onchoix = null,
		marqueur = null,
		hauteur = '360px',
		sauverVue = false,
		centre = null,
		zoom = null,
		ajuster = true,
		cleVue = null, // quand elle change (filtres), la carte se recadre sur les points
		popups = true,
		libelleSelection = 'Ouvrir la fiche'
	} = $props();
	let derniereCle = null;

	let conteneur;
	let carte;
	let calque;
	let calqueMarqueur;
	let positionCalque;
	let dejaAjustee = false;
	// Légende de la couche BD Forêt : null tant que la couche n'est pas affichée
	let foret = $state(null);
	let fond = $state('plan');
	const pleine = $derived(hauteur === '100%');

	const CLE_VUE = 'nids.vue';
	const CLE_FOND = 'nids.fond';

	onMount(() => {
		const fonds = {};
		const superpositions = {};
		for (const [id, c] of Object.entries(COUCHES)) {
			const couche = L.tileLayer(c.url, {
				maxZoom: 19,
				maxNativeZoom: c.maxZoom,
				opacity: c.opacite ?? 1,
				attribution: ATTRIBUTION,
				crossOrigin: 'anonymous'
			});
			couche._id = id;
			if (c.fond) fonds[c.nom] = couche;
			else superpositions[c.nom] = couche;
			if (id === 'foret') suivreForet(couche);
		}
		const fondInitial = localStorage.getItem(CLE_FOND) || 'plan';
		const vue = sauverVue ? JSON.parse(localStorage.getItem(CLE_VUE) || 'null') : null;
		carte = L.map(conteneur, {
			preferCanvas: true,
			zoomControl: true,
			layers: [Object.values(fonds).find((f) => f._id === fondInitial) || Object.values(fonds)[0]]
		});
		if (centre) carte.setView(centre, zoom ?? 15);
		else if (vue) {
			carte.setView(vue.centre, vue.zoom);
			dejaAjustee = true;
		} else carte.setView(CENTRE_DEPT, 9);

		L.control.layers(fonds, superpositions, { position: 'topright' }).addTo(carte);
		L.control.scale({ imperial: false }).addTo(carte);
		fond = fondInitial;
		carte.on('baselayerchange', (e) => {
			fond = e.layer._id;
			localStorage.setItem(CLE_FOND, fond);
		});
		carte.on('moveend', () => {
			if (!sauverVue) return;
			const c = carte.getCenter();
			const b = carte.getBounds();
			localStorage.setItem(
				CLE_VUE,
				JSON.stringify({
					centre: [c.lat, c.lng],
					zoom: carte.getZoom(),
					emprise: { sud: b.getSouth(), nord: b.getNorth(), ouest: b.getWest(), est: b.getEast() }
				})
			);
		});
		carte.on('click', (e) => {
			if (choix && onchoix) onchoix({ lat: +e.latlng.lat.toFixed(6), lon: +e.latlng.lng.toFixed(6) });
		});

		// Bouton « ma position »
		const Bouton = L.Control.extend({
			onAdd() {
				const b = L.DomUtil.create('button', 'bouton-position');
				b.type = 'button';
				b.title = 'Ma position';
				b.innerHTML = '◎';
				L.DomEvent.disableClickPropagation(b);
				b.onclick = () => carte.locate({ setView: true, maxZoom: 16, enableHighAccuracy: true });
				return b;
			}
		});
		new Bouton({ position: 'topleft' }).addTo(carte);
		carte.on('locationfound', (e) => {
			positionCalque?.remove();
			positionCalque = L.layerGroup([
				L.circle(e.latlng, { radius: e.accuracy, weight: 1, color: '#1c7ed6', fillOpacity: 0.1 }),
				L.circleMarker(e.latlng, { radius: 7, color: '#fff', weight: 2, fillColor: '#1c7ed6', fillOpacity: 1 })
			]).addTo(carte);
		});

		calque = L.layerGroup().addTo(carte);
		calqueMarqueur = L.layerGroup().addTo(carte);
		dessiner(points);
		dessinerMarqueur(marqueur);
		// la carte peut être dans un conteneur qui change de taille
		setTimeout(() => carte?.invalidateSize(), 100);
	});

	onDestroy(() => carte?.remove());

	function suivreForet(couche) {
		const lire = () => {
			if (!carte?.hasLayer(couche)) return;
			foret = { types: typesVisibles(couche.getContainer(), conteneur.getBoundingClientRect()), chargement: couche.isLoading() };
		};
		couche.on('add', () => {
			foret = { types: [], chargement: true };
			carte.on('moveend resize', lire);
		});
		couche.on('load', lire);
		couche.on('remove', () => {
			foret = null;
			carte.off('moveend resize', lire);
		});
	}

	function dessiner(pts) {
		if (!calque) return;
		calque.clearLayers();
		for (const p of pts) {
			const m = L.circleMarker([p.lat, p.lon], {
				radius: p.rayon ?? 7,
				color: p.attente ? '#f59f00' : '#fff',
				weight: p.attente ? 3 : 1.5,
				fillColor: p.couleur || '#2f4f3a',
				fillOpacity: p.opacite ?? 0.9
			});
			if (popups && p.titre) {
				const contenu = document.createElement('div');
				contenu.innerHTML = `<strong>${echapper(p.titre)}</strong>${p.sousTitre ? `<br>${echapper(p.sousTitre)}` : ''}`;
				if (onselect) {
					const lien = document.createElement('button');
					lien.className = 'petit';
					lien.style.marginTop = '6px';
					lien.textContent = libelleSelection;
					lien.onclick = () => onselect(p.id);
					contenu.append(document.createElement('br'), lien);
				}
				m.bindPopup(contenu);
			} else if (onselect) {
				m.on('click', () => onselect(p.id));
			}
			calque.addLayer(m);
		}
		if (cleVue !== derniereCle) {
			derniereCle = cleVue;
			dejaAjustee = false;
		}
		if (ajuster && !dejaAjustee && pts.length && !centre) {
			carte.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lon])), { padding: [30, 30], maxZoom: 15 });
			dejaAjustee = true;
		}
	}

	function dessinerMarqueur(m) {
		if (!calqueMarqueur) return;
		calqueMarqueur.clearLayers();
		if (!m) return;
		if (m.precisionM) {
			calqueMarqueur.addLayer(L.circle([m.lat, m.lon], { radius: m.precisionM, weight: 1, color: '#c92a2a', fillOpacity: 0.08 }));
		}
		calqueMarqueur.addLayer(
			L.circleMarker([m.lat, m.lon], { radius: 9, color: '#fff', weight: 3, fillColor: '#c92a2a', fillOpacity: 1 })
		);
		if (!carte.getBounds().contains([m.lat, m.lon])) carte.setView([m.lat, m.lon], Math.max(carte.getZoom(), 15));
	}

	function echapper(s) {
		return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
	}

	$effect(() => dessiner(points));
	$effect(() => dessinerMarqueur(marqueur));

	export function recentrer(lat, lon, z = 16) {
		carte?.setView([lat, lon], z);
	}
</script>

<div class={['carte', { 'choix': choix }]} bind:this={conteneur} style:height={hauteur}>
	{#if foret && pleine}<LegendeForet {...foret} {fond} surCarte />{/if}
</div>
{#if foret && !pleine}<LegendeForet {...foret} {fond} />{/if}

<style>
	.carte {
		width: 100%;
		border-radius: var(--rayon);
		border: 1px solid var(--ligne);
		z-index: 0;
	}
	.carte.choix {
		cursor: crosshair;
	}
	:global(.bouton-position) {
		width: 34px;
		height: 34px;
		min-height: 34px;
		padding: 0;
		font-size: 20px;
		background: #fff;
		color: #333;
		border: 2px solid rgb(0 0 0 / 20%);
		border-radius: 4px;
	}
	:global(.leaflet-container) {
		font: inherit;
	}
</style>
