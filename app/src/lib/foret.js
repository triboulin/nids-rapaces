// Légende de la couche BD Forêt® V2 de l'IGN.
// Couleurs relevées sur les tuiles et recoupées avec les données (décembre 2026) : l'image de légende
// publiée par l'IGN n'a pas les mêmes teintes pour plusieurs types (hêtre, douglas, mélanges…).
export const TYPES_FORET = [
	{ couleur: '#004d2e', nom: 'Chênes caducs', groupe: 'Feuillus' },
	{ couleur: '#668040', nom: 'Chênes verts', groupe: 'Feuillus' },
	{ couleur: '#00b9a8', nom: 'Hêtre', groupe: 'Feuillus' },
	{ couleur: '#40ff26', nom: 'Châtaignier', groupe: 'Feuillus' },
	{ couleur: '#915633', nom: 'Robinier', groupe: 'Feuillus' },
	{ couleur: '#ffff32', nom: 'Peupleraie', groupe: 'Feuillus' },
	{ couleur: '#afca59', nom: 'Autre feuillu', groupe: 'Feuillus' },
	{ couleur: '#00931b', nom: 'Feuillus mélangés', groupe: 'Feuillus' },
	{ couleur: '#3399ff', nom: 'Douglas', groupe: 'Conifères' },
	{ couleur: '#1ae6e6', nom: 'Sapin ou épicéa', groupe: 'Conifères' },
	{ couleur: '#6180ff', nom: 'Mélèze', groupe: 'Conifères' },
	{ couleur: '#9926ff', nom: 'Pin sylvestre', groupe: 'Conifères' },
	{ couleur: '#390bd7', nom: 'Pin laricio ou noir', groupe: 'Conifères' },
	{ couleur: '#bf26ff', nom: 'Pin maritime', groupe: 'Conifères' },
	{ couleur: '#ff1acd', nom: 'Pin d’Alep', groupe: 'Conifères' },
	{ couleur: '#8761fa', nom: 'Pin à crochets ou cembro', groupe: 'Conifères' },
	{ couleur: '#d898ff', nom: 'Autre pin', groupe: 'Conifères' },
	{ couleur: '#ff99ff', nom: 'Pins mélangés', groupe: 'Conifères' },
	// l'IGN range sous ces deux codes à la fois « un autre conifère pur » et « mélange d'autres conifères »
	{ couleur: '#01929f', nom: 'Autres conifères', groupe: 'Conifères' },
	{ couleur: '#a9ffff', nom: 'Autres conifères', groupe: 'Conifères' },
	{ couleur: '#0000ff', nom: 'Conifères mélangés', groupe: 'Conifères' },
	{ couleur: '#ff9833', nom: 'Surtout feuillus', groupe: 'Feuillus et conifères' },
	{ couleur: '#ff4033', nom: 'Surtout conifères', groupe: 'Feuillus et conifères' },
	{ couleur: '#ccffbf', nom: 'Feuillus', groupe: 'Forêt claire' },
	{ couleur: '#99b3cc', nom: 'Conifères', groupe: 'Forêt claire' },
	{ couleur: '#ffd138', nom: 'Feuillus et conifères', groupe: 'Forêt claire' },
	{ couleur: '#e5c45d', nom: 'Forêt sans arbres (coupe…)', groupe: 'Sans arbres' },
	{ couleur: '#b29e93', nom: 'Forêt claire sans arbres', groupe: 'Sans arbres' },
	{ couleur: '#ffe6bf', nom: 'Lande', groupe: 'Sans arbres' },
	{ couleur: '#ffffb9', nom: 'Herbe', groupe: 'Sans arbres' }
];

const PAR_RVB = new Map(TYPES_FORET.map((t) => [parseInt(t.couleur.slice(1), 16), t]));

/** Types présents dans des pixels RVBA, dans l'ordre de la légende. Les bords adoucis ne comptent pas. */
export function typesPresents(pixels, minimum = 2) {
	const compte = new Map();
	for (let i = 0; i < pixels.length; i += 4) {
		if (pixels[i + 3] !== 255) continue;
		const t = PAR_RVB.get((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
		if (t) compte.set(t, (compte.get(t) ?? 0) + 1);
	}
	return TYPES_FORET.filter((t) => compte.get(t) >= minimum);
}

/** Types visibles dans le cadre de la carte, lus sur les tuiles déjà affichées */
export function typesVisibles(conteneurTuiles, cadre) {
	const PAS = 3; // un pixel lu sur trois suffit
	const toile = document.createElement('canvas');
	toile.width = Math.ceil(cadre.width / PAS);
	toile.height = Math.ceil(cadre.height / PAS);
	if (!toile.width || !toile.height) return [];
	const ctx = toile.getContext('2d', { willReadFrequently: true });
	ctx.imageSmoothingEnabled = false; // garder les couleurs exactes
	for (const img of conteneurTuiles.querySelectorAll('img.leaflet-tile-loaded')) {
		if (!img.naturalWidth) continue;
		const r = img.getBoundingClientRect();
		ctx.drawImage(img, (r.left - cadre.left) / PAS, (r.top - cadre.top) / PAS, r.width / PAS, r.height / PAS);
	}
	return typesPresents(ctx.getImageData(0, 0, toile.width, toile.height).data);
}
