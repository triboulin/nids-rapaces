import { CATEGORIES, CERTITUDES } from './constantes.js';
import { bilanSaison, estActif, formatEffectif } from './regles.js';

export function libelleEspece(nid) {
	if (!nid?.espece) return 'Espèce inconnue';
	return nid.certitudeEspece === 'supposee' ? `${nid.espece} (supposée)` : nid.espece;
}

export function libelleLieu(nid) {
	return [nid.commune, nid.lieuDit, nid.boisement].filter(Boolean).join(' · ');
}

/**
 * Points de carte colorés selon le bilan de l'année :
 * jeunes repérés, couple repéré, ou nid sans indice (plus discret).
 */
export function pointsAnnee({ nids, coords, controlesParNid, config, annee, inactifs = false }) {
	const res = [];
	for (const n of nids) {
		if (!inactifs && !estActif(n)) continue;
		const c = coords.get(n.code);
		if (!c) continue;
		const b = bilanSaison(n, controlesParNid.get(n.code) || [], annee, config);
		const cat = b?.categorie ?? 'autre';
		const discret = cat === 'autre';
		res.push({
			code: n.code,
			lat: c.lat,
			lon: c.lon,
			categorie: cat,
			couleur: CATEGORIES[cat].couleur,
			rayon: discret ? 5 : 8,
			opacite: discret ? 0.55 : 0.95,
			attente: n._attente || c._attente,
			titre: n.code,
			sousTitre: `${b?.espece || libelleEspece(n)} — ${b ? CATEGORIES[cat].bilan : `pas de contrôle en ${annee}`}`
		});
	}
	// les nids importants sont dessinés au-dessus
	const ordre = { autre: 0, couple: 1, jeunes: 2 };
	return res.sort((a, b) => ordre[a.categorie] - ordre[b.categorie]);
}

export { CATEGORIES, CERTITUDES };

const pluriel = (n, precision) => (n > 1 || precision === 'au_moins' ? 's' : '');

/** « 2 jeunes à l’envol », « ≥ 1 poussin » ; null si l'effectif n'est pas connu */
export function texteJeunes(n, precision) {
	if (n == null) return null;
	return `${formatEffectif(n, precision)} jeune${pluriel(n, precision)} à l’envol`;
}
export function textePoussins(n, precision) {
	if (n == null) return null;
	return `${formatEffectif(n, precision)} poussin${pluriel(n, precision)}`;
}

/** Résumé d'une observation en une ligne, sans les valeurs inconnues */
export function resumeObservation(o, { observateurs = true } = {}) {
	return [
		o.espece,
		o.indiceRepro ? `indice ${o.indiceRepro}` : null,
		o.nonOccupe ? 'nid non occupé' : null,
		textePoussins(o.nbPoussins, o.nbPoussinsPrecision),
		texteJeunes(o.nbJeunesEnvol, o.nbJeunesEnvolPrecision),
		observateurs ? (o.observateurs || []).join(', ') : null
	]
		.filter(Boolean)
		.join(' · ');
}
