// Calculs géographiques : Lambert 93, distances, caps, tuiles de carte.

const RAD = Math.PI / 180;

// ---------------------------------------------------------------- Lambert 93 (RGF93, ellipsoïde GRS80)
const A = 6378137;
const E = 0.0818191910428158;
const LON0 = 3 * RAD;
const LAT0 = 46.5 * RAD;
const LAT1 = 44 * RAD;
const LAT2 = 49 * RAD;
const X0 = 700000;
const Y0 = 6600000;

const m = (phi) => Math.cos(phi) / Math.sqrt(1 - E * E * Math.sin(phi) ** 2);
const t = (phi) =>
	Math.tan(Math.PI / 4 - phi / 2) / ((1 - E * Math.sin(phi)) / (1 + E * Math.sin(phi))) ** (E / 2);

const N = (Math.log(m(LAT1)) - Math.log(m(LAT2))) / (Math.log(t(LAT1)) - Math.log(t(LAT2)));
const F = m(LAT1) / (N * t(LAT1) ** N);
const RHO0 = A * F * t(LAT0) ** N;

/** WGS84 (degrés) → Lambert 93 (mètres). L'écart WGS84/RGF93 est négligeable ici. */
export function versLambert93(lat, lon) {
	const rho = A * F * t(lat * RAD) ** N;
	const theta = N * (lon * RAD - LON0);
	return { x: X0 + rho * Math.sin(theta), y: Y0 + RHO0 - rho * Math.cos(theta) };
}

/** Lambert 93 (mètres) → WGS84 (degrés) */
export function depuisLambert93(x, y) {
	const dx = x - X0;
	const dy = RHO0 - (y - Y0);
	const rho = Math.sign(N) * Math.hypot(dx, dy);
	const tt = (rho / (A * F)) ** (1 / N);
	const theta = Math.atan2(dx, dy);
	let phi = Math.PI / 2 - 2 * Math.atan(tt);
	for (let i = 0; i < 10; i++) {
		const s = E * Math.sin(phi);
		phi = Math.PI / 2 - 2 * Math.atan(tt * ((1 - s) / (1 + s)) ** (E / 2));
	}
	return { lat: phi / RAD, lon: theta / N / RAD + LON0 / RAD };
}

// ---------------------------------------------------------------- distances et caps
export function distanceM(lat1, lon1, lat2, lon2) {
	const dLat = (lat2 - lat1) * RAD;
	const dLon = (lon2 - lon1) * RAD;
	const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
	return 2 * 6371008.8 * Math.asin(Math.sqrt(a));
}

/** Cap en degrés (0 = nord, sens horaire) pour aller du point 1 au point 2 */
export function capDeg(lat1, lon1, lat2, lon2) {
	const p1 = lat1 * RAD;
	const p2 = lat2 * RAD;
	const dl = (lon2 - lon1) * RAD;
	const y = Math.sin(dl) * Math.cos(p2);
	const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
	return ((Math.atan2(y, x) / RAD) + 360) % 360;
}

const POINTS_CARDINAUX = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
export function pointCardinal(cap) {
	return POINTS_CARDINAUX[Math.round(cap / 45) % 8];
}

export function formatDistance(m) {
	if (m == null || Number.isNaN(m)) return '—';
	if (m < 1000) return `${Math.round(m)} m`;
	return `${(m / 1000).toFixed(m < 10000 ? 2 : 1).replace('.', ',')} km`;
}

// ---------------------------------------------------------------- tuiles (projection Web Mercator)
export function colonneTuile(lon, z) {
	return Math.floor(((lon + 180) / 360) * 2 ** z);
}
export function ligneTuile(lat, z) {
	const r = lat * RAD;
	return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}

/** Liste des tuiles {z,x,y} couvrant une emprise, pour une plage de zooms */
export function tuilesEmprise({ sud, ouest, nord, est }, zMin, zMax) {
	const res = [];
	for (let z = zMin; z <= zMax; z++) {
		const x1 = colonneTuile(ouest, z);
		const x2 = colonneTuile(est, z);
		const y1 = ligneTuile(nord, z);
		const y2 = ligneTuile(sud, z);
		for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) res.push({ z, x, y });
	}
	return res;
}

/** Emprise d'un cercle de rayon donné (mètres) autour d'un point */
export function empriseAutour(lat, lon, rayonM) {
	const dLat = rayonM / 111320;
	const dLon = rayonM / (111320 * Math.cos(lat * RAD));
	return { sud: lat - dLat, nord: lat + dLat, ouest: lon - dLon, est: lon + dLon };
}

// Emprise de la Saône-et-Loire (avec une petite marge)
export const EMPRISE_DEPT = { sud: 46.15, nord: 47.16, ouest: 3.62, est: 5.47 };
export const CENTRE_DEPT = [46.65, 4.5];
