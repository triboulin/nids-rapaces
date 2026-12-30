// Valeurs d'un formulaire d'observation, partagées par « Nouvelle observation » et « Nouveau nid ».
import { aujourdhui } from './regles.js';

/** Formulaire vide, ou rempli avec une observation existante */
export function champsObservation(observateurs, initial = {}) {
	const f = {
		date: aujourdhui(),
		observateurs,
		espece: '',
		indiceRepro: '',
		nonOccupe: false,
		nbPoussins: '',
		nbPoussinsPrecision: 'exact',
		nbJeunesEnvol: '',
		nbJeunesEnvolPrecision: 'exact',
		remarque: '',
		...initial
	};
	f.indiceRepro ??= '';
	f.nbPoussins ??= '';
	f.nbJeunesEnvol ??= '';
	f.nbPoussinsPrecision ||= 'exact';
	f.nbJeunesEnvolPrecision ||= 'exact';
	return f;
}

const nombre = (v) => (v === '' || v == null ? null : Math.max(0, Math.round(Number(v))));

/** Observation à enregistrer, à partir des champs du formulaire */
export function observationSaisie(f, nidId) {
	const nbP = nombre(f.nbPoussins);
	const nbJ = nombre(f.nbJeunesEnvol);
	return {
		nidId,
		date: f.date,
		annee: Number(f.date.slice(0, 4)),
		observateurs: [...f.observateurs],
		espece: f.espece || null,
		indiceRepro: f.indiceRepro === '' ? null : Number(f.indiceRepro),
		nonOccupe: Boolean(f.nonOccupe),
		nbPoussins: nbP,
		nbPoussinsPrecision: nbP == null && f.nbPoussinsPrecision !== 'incertain' ? null : f.nbPoussinsPrecision,
		nbJeunesEnvol: nbJ,
		nbJeunesEnvolPrecision: nbJ == null && f.nbJeunesEnvolPrecision !== 'incertain' ? null : f.nbJeunesEnvolPrecision,
		remarque: f.remarque?.trim() || null
	};
}
