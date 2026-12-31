// Fonds de carte IGN (Géoplateforme, libres et sans clé) et téléchargement pour le hors ligne.
// Les tuiles sont gardées dans le cache « tuiles-ign », lu en priorité par le service worker.
import { tuilesEmprise } from './geo.js';

const WMTS = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&TILEMATRIXSET=PM';

export const COUCHES = {
	plan: {
		nom: 'Plan IGN',
		url: `${WMTS}&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`,
		maxZoom: 19,
		ko: 45,
		fond: true,
		teinteForet: '#dde6d3' // teinte médiane du fond sous les forêts, pour les couleurs de la légende
	},
	photo: {
		nom: 'Photos aériennes',
		url: `${WMTS}&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`,
		maxZoom: 19,
		ko: 35,
		fond: true,
		teinteForet: '#394745'
	},
	foret: {
		nom: 'Forêts (BD Forêt)',
		url: `${WMTS}&LAYER=LANDCOVER.FORESTINVENTORY.V2&STYLE=normal&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`,
		maxZoom: 16,
		ko: 15,
		opacite: 0.5
	},
	cadastre: {
		nom: 'Cadastre',
		url: `${WMTS}&LAYER=CADASTRALPARCELS.PARCELLAIRE_EXPRESS&STYLE=PCI%20vecteur&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`,
		maxZoom: 19,
		minZoom: 13, // pour le téléchargement hors ligne seulement : pas de parcelles en dessous
		ko: 10
	}
};

export const ATTRIBUTION = '© <a href="https://www.ign.fr/">IGN</a> – Géoplateforme';
export const CACHE_TUILES = 'tuiles-ign';

export function urlTuile(couche, { z, x, y }) {
	return COUCHES[couche].url.replace('{z}', z).replace('{x}', x).replace('{y}', y);
}

/** Déduplique une liste de tuiles */
export function uniques(tuiles) {
	const vu = new Set();
	return tuiles.filter((t) => {
		const k = `${t.z}/${t.x}/${t.y}`;
		if (vu.has(k)) return false;
		vu.add(k);
		return true;
	});
}

/** Tuiles couvrant plusieurs emprises (ex. un carré autour de chaque nid) */
export function tuilesEmprises(emprises, zMin, zMax) {
	return uniques(emprises.flatMap((e) => tuilesEmprise(e, zMin, zMax)));
}

export function estimationMo(nbTuiles, couches) {
	const ko = couches.reduce((s, c) => s + COUCHES[c].ko, 0);
	return Math.round((nbTuiles * ko) / 1024);
}

/**
 * Télécharge les tuiles dans le cache. `progres(fait, total, erreurs)` est appelé régulièrement.
 * Retourne { faites, erreurs }. Arrêt possible via `signal` (AbortController).
 */
export async function telecharger(tuiles, couches, { progres, signal, parallele = 6 } = {}) {
	const cache = await caches.open(CACHE_TUILES);
	const urls = couches.flatMap((c) =>
		tuiles.filter((t) => t.z >= (COUCHES[c].minZoom ?? 0) && t.z <= COUCHES[c].maxZoom).map((t) => urlTuile(c, t))
	);
	let i = 0;
	let faites = 0;
	let erreurs = 0;
	async function ouvrier() {
		while (i < urls.length && !signal?.aborted) {
			const url = urls[i++];
			try {
				if (!(await cache.match(url))) {
					const r = await fetch(url, { mode: 'cors', signal });
					if (r.ok) await cache.put(url, r);
					else erreurs++;
				}
			} catch (e) {
				if (signal?.aborted) break;
				erreurs++;
			}
			faites++;
			if (faites % 10 === 0 || faites === urls.length) progres?.(faites, urls.length, erreurs);
		}
	}
	await Promise.all(Array.from({ length: parallele }, ouvrier));
	progres?.(faites, urls.length, erreurs);
	return { faites, erreurs, total: urls.length };
}

export async function nombreTuilesEnCache() {
	if (!('caches' in globalThis)) return 0;
	const cache = await caches.open(CACHE_TUILES);
	return (await cache.keys()).length;
}

export async function viderTuiles() {
	await caches.delete(CACHE_TUILES);
}
