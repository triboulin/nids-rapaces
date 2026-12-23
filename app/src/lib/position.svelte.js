// Position approximative de l'utilisateur, partagée entre les pages (tri « les plus proches »,
// nids proches dans le formulaire d'observation). Une seule demande au GPS, gardée 2 minutes.
import { distanceM } from './geo.js';

const DUREE_MS = 2 * 60 * 1000;

class MaPosition {
	lat = $state(null);
	lon = $state(null);
	precisionM = $state(null);
	recherche = $state(false);
	erreur = $state('');
	#le = 0;

	get connue() {
		return this.lat != null;
	}

	/** Demande la position si elle est absente ou trop ancienne. Renvoie une promesse résolue dans tous les cas. */
	demander() {
		if (this.connue && Date.now() - this.#le < DUREE_MS) return Promise.resolve(true);
		if (!navigator.geolocation) {
			this.erreur = 'Pas de GPS disponible sur cet appareil.';
			return Promise.resolve(false);
		}
		this.recherche = true;
		this.erreur = '';
		return new Promise((ok) => {
			navigator.geolocation.getCurrentPosition(
				(p) => {
					this.lat = p.coords.latitude;
					this.lon = p.coords.longitude;
					this.precisionM = Math.round(p.coords.accuracy);
					this.#le = Date.now();
					this.recherche = false;
					ok(true);
				},
				(e) => {
					this.erreur = e.code === 1 ? 'Autorisez l’accès à la position dans les réglages du navigateur.' : 'Position indisponible.';
					this.recherche = false;
					ok(false);
				},
				{ enableHighAccuracy: true, maximumAge: 60000, timeout: 20000 }
			);
		});
	}

	distance(c) {
		return this.connue && c ? distanceM(this.lat, this.lon, c.lat, c.lon) : Infinity;
	}
}

export const maPosition = new MaPosition();

/** Commune d'un point : base des communes de l'État, ou à défaut (hors ligne) celle du nid connu le plus proche. */
export async function communeDuPoint(lat, lon, { nids, coords }) {
	const normaliser = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
	try {
		const ctrl = new AbortController();
		const minuteur = setTimeout(() => ctrl.abort(), 5000);
		const r = await fetch(`https://geo.api.gouv.fr/communes?lat=${lat}&lon=${lon}&fields=nom&format=json`, { signal: ctrl.signal });
		clearTimeout(minuteur);
		const [c] = r.ok ? await r.json() : [];
		if (c?.nom) return { nom: normaliser(c.nom), source: 'api' };
	} catch {
		// hors ligne : on se rabat sur les nids connus
	}
	let meilleur = null;
	for (const n of nids) {
		const c = coords.get(n.code);
		if (!c || !n.commune) continue;
		const d = distanceM(lat, lon, c.lat, c.lon);
		if (d < 1500 && (!meilleur || d < meilleur.d)) meilleur = { d, nom: n.commune };
	}
	return meilleur ? { nom: meilleur.nom, source: 'voisin' } : null;
}
