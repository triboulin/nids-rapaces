// Règles métier, sans dépendance à Firebase ni à l'interface (testées dans tests/regles-metier.test.js).

import { ETATS_INACTIFS } from './constantes.js';

/** Clé de tri chronologique d'un contrôle (les contrôles sans date passent en début d'année) */
export function cleDate(o) {
	return o.date || `${o.annee}-00-00`;
}

/**
 * Moment de saisie d'une observation, pour lister les plus récentes. Les observations importées ont toutes
 * la même date de saisie (celle de l'import) : on prend leur date de terrain, ou le milieu de l'année si inconnue.
 */
export function cleSaisie(o) {
	const importee = !o.saisiPar;
	return (!importee && o.createdAt) || o.date || `${o.annee}-06-30`;
}

export function trierParDate(observations, decroissant = true) {
	return [...observations].sort((a, b) =>
		decroissant ? cleDate(b).localeCompare(cleDate(a)) : cleDate(a).localeCompare(cleDate(b))
	);
}

/** Catégorie d'un contrôle : 'jeunes', 'couple' ou 'autre' */
export function categorieControle(o, config) {
	if (o.nonOccupe) return 'autre';
	if (config.codesJeunes.includes(o.indiceRepro) || o.nbPoussins > 0 || o.nbJeunesEnvol > 0) return 'jeunes';
	if (config.codesCouple.includes(o.indiceRepro)) return 'couple';
	return 'autre';
}

const RANG = { autre: 0, couple: 1, jeunes: 2 };

/** Regroupe les contrôles par nid */
export function parNid(observations) {
	const m = new Map();
	for (const o of observations) {
		if (!m.has(o.nidId)) m.set(o.nidId, []);
		m.get(o.nidId).push(o);
	}
	return m;
}

/**
 * Bilan d'un nid pour une saison : la catégorie retenue est la plus haute atteinte dans l'année.
 * Retourne null si le nid n'a pas été contrôlé cette année-là.
 */
export function bilanSaison(nid, controles, annee, config) {
	const annuels = controles.filter((o) => o.annee === annee);
	if (!annuels.length) return null;
	let categorie = 'autre';
	let indiceMax = null;
	let poussins = null;
	let jeunes = null;
	for (const o of annuels) {
		const c = categorieControle(o, config);
		if (RANG[c] > RANG[categorie]) categorie = c;
		if (o.indiceRepro != null && (indiceMax == null || o.indiceRepro > indiceMax)) indiceMax = o.indiceRepro;
		if (o.nbPoussins != null && (poussins == null || o.nbPoussins > poussins.n))
			poussins = { n: o.nbPoussins, precision: o.nbPoussinsPrecision };
		if (o.nbJeunesEnvol != null && (jeunes == null || o.nbJeunesEnvol > jeunes.n))
			jeunes = { n: o.nbJeunesEnvol, precision: o.nbJeunesEnvolPrecision };
	}
	// Espèces vues cette saison-là, et seulement elles ; si le nid est occupé, d'abord celles qui l'occupent
	const occupants = especesObservees(annuels.filter((o) => categorieControle(o, config) !== 'autre'));
	const especes = (occupants.length ? occupants : especesObservees(annuels)).map((e) => e.espece);
	return {
		annee,
		categorie,
		occupe: categorie !== 'autre',
		// nid explicitement noté vide (sinon, contrôlé mais sans indice d'occupation)
		vide: categorie === 'autre' && annuels.some((o) => o.nonOccupe),
		indiceMax,
		poussins,
		jeunes,
		nbControles: annuels.length,
		especes,
		espece: especes.join(', ') || null,
		dernierControle: trierParDate(annuels)[0]
	};
}

/** Dernier contrôle d'un nid (ou null) */
export function dernierControle(controles) {
	return controles.length ? trierParDate(controles)[0] : null;
}

/** Dernière année où le nid a été occupé : d'après les contrôles, sinon la valeur importée */
export function derniereOccupation(nid, controles, config) {
	let max = nid.derniereOccupationImport ?? null;
	for (const o of controles) {
		if (categorieControle(o, config) !== 'autre' && (max == null || o.annee > max)) max = o.annee;
	}
	return max;
}

/** Années pour lesquelles il existe au moins un contrôle, de la plus récente à la plus ancienne */
export function anneesSuivies(observations) {
	return [...new Set(observations.map((o) => o.annee))].sort((a, b) => b - a);
}

export function estActif(nid) {
	return !ETATS_INACTIFS.includes(nid.etat);
}

/**
 * L'espèce n'est pas une propriété du nid : un même nid peut servir à plusieurs espèces au fil du temps.
 * Elle vient des observations datées. Un nid constaté vide ne dit rien de l'espèce.
 * `nid.espece` n'est que la valeur du fichier d'origine : utilisée en dernier recours et signalée comme telle.
 */
const espVue = (o) => (o.nonOccupe ? null : o.espece || null);

/** Dernière espèce vue : { espece, annee, origine, supposee }, ou null */
export function derniereEspece(nid, controles) {
	const o = trierParDate(controles).find(espVue);
	if (o) return { espece: o.espece, annee: o.annee, origine: false, supposee: false };
	if (nid?.espece) return { espece: nid.espece, annee: null, origine: true, supposee: nid.certitudeEspece === 'supposee' };
	return null;
}

/** Espèces observées sur le nid, avec leurs années : [{ espece, annees }], de la plus ancienne à la plus récente */
export function especesObservees(controles) {
	const m = new Map();
	for (const o of trierParDate(controles, false)) {
		const e = espVue(o);
		if (!e) continue;
		if (!m.has(e)) m.set(e, []);
		if (!m.get(e).includes(o.annee)) m.get(e).push(o.annee);
	}
	return [...m].map(([espece, annees]) => ({ espece, annees }));
}

/** Toutes les espèces connues sur le nid, fichier d'origine compris (pour la recherche et les filtres) */
export function especesConnues(nid, controles) {
	return [...new Set([...especesObservees(controles).map((e) => e.espece), nid?.espece].filter(Boolean))];
}

/**
 * Le nid faisait-il partie des nids à suivre cette année-là ?
 * Découvert au plus tard cette année (ou date inconnue), et pas disparu ou archivé avant.
 * Les nids importés déjà disparus n'ont pas de date de disparition : ils ne comptent que s'ils ont été contrôlés.
 */
export function connuEn(nid, annee) {
	if (nid.anneeDecouverte && nid.anneeDecouverte > annee) return false;
	if (estActif(nid)) return true;
	const dateInconnue = !nid.saisiPar && nid.etatDate?.slice(0, 10) === nid.createdAt?.slice(0, 10);
	return !dateInconnue && Number(nid.etatDate?.slice(0, 4)) >= annee;
}

/**
 * Suivi par saison, tous nids confondus.
 * parAnnee[a] = { connus, controles, occupes, jeunes }, en nombre de nids.
 * especes = [{ espece, parAnnee: { [a]: nombre de nids occupés } }] : un effectif, pas un taux, puisqu'un nid
 * vide n'appartient à aucune espèce. Un nid occupé par deux espèces la même année compte pour chacune.
 */
export function suiviSaisons(nids, observations, config, annees) {
	const groupes = parNid(observations);
	const zero = () => Object.fromEntries(annees.map((a) => [a, 0]));
	const parAnnee = Object.fromEntries(annees.map((a) => [a, { connus: 0, controles: 0, occupes: 0, jeunes: 0 }]));
	const especes = new Map();
	for (const nid of nids) {
		const ctrl = groupes.get(nid.code) || [];
		for (const a of annees) {
			const b = bilanSaison(nid, ctrl, a, config);
			const t = parAnnee[a];
			if (b || connuEn(nid, a)) t.connus++;
			if (!b) continue;
			t.controles++;
			if (b.categorie === 'jeunes') t.jeunes++;
			if (!b.occupe) continue;
			t.occupes++;
			for (const e of b.especes.length ? b.especes : [null]) {
				if (!especes.has(e)) especes.set(e, zero());
				especes.get(e)[a]++;
			}
		}
	}
	return {
		annees,
		parAnnee,
		especes: [...especes]
			.map(([espece, n]) => ({ espece, parAnnee: n }))
			// « espèce non notée » en dernier
			.sort((x, y) => (x.espece === null) - (y.espece === null) || (x.espece || '').localeCompare(y.espece || '', 'fr'))
	};
}

/**
 * Nids actifs sans contrôle depuis au moins `n` saisons (ou jamais contrôlés).
 * Triés du plus ancien au plus récent.
 */
export function nidsNonRevus(nids, observations, anneeCourante, n) {
	const groupes = parNid(observations);
	const res = [];
	for (const nid of nids) {
		if (!estActif(nid)) continue;
		const dernier = dernierControle(groupes.get(nid.code) || []);
		const derniereAnnee = dernier?.annee ?? null;
		if (derniereAnnee == null || anneeCourante - derniereAnnee >= n) {
			res.push({ nid, dernier, derniereAnnee });
		}
	}
	return res.sort((a, b) => (a.derniereAnnee ?? 0) - (b.derniereAnnee ?? 0));
}

/** "MM-JJ" compris dans [debut, fin] (gère une période à cheval sur deux années) */
function dansPeriode(mmjj, debut, fin) {
	return debut <= fin ? mmjj >= debut && mmjj <= fin : mmjj >= debut || mmjj <= fin;
}

function joursEntre(isoA, isoB) {
	return Math.round((new Date(isoB) - new Date(isoA)) / 86400000);
}

/**
 * Alerte de dérangement pour un contrôle prévu le `dateIso` sur ce nid.
 * Retourne null, ou { niveau: 'info' | 'alerte', message }.
 */
export function alerteDerangement({ nid, controles, especeSaisie, dateIso, config, idEnCours = null }) {
	// Sans espèce saisie, on se fie par prudence à la dernière connue sur ce nid
	const espece = especeSaisie || derniereEspece(nid, controles.filter((o) => !idEnCours || o.id !== idEnCours))?.espece;
	if (!espece) return null;
	const p = config.periodesSensibles?.[espece];
	if (!p) return null;
	if (!dansPeriode(dateIso.slice(5, 10), p.debut, p.fin)) return null;
	const nom = especeSaisie ? espece : `${espece} (dernière espèce connue sur ce nid)`;
	const fmt = (mmjj) => `${mmjj.slice(3, 5)}/${mmjj.slice(0, 2)}`;
	const precedents = controles
		.filter((o) => o.date && o.date <= dateIso && o.id !== idEnCours)
		.sort((a, b) => b.date.localeCompare(a.date));
	const dernier = precedents[0];
	if (dernier) {
		const j = joursEntre(dernier.date, dateIso);
		if (j < p.delaiJours) {
			return {
				niveau: 'alerte',
				message: `Dernier contrôle il y a ${j} jour${j > 1 ? 's' : ''} (${dernier.date.split('-').reverse().join('/')}). ` +
					`Pour ${nom}, la période du ${fmt(p.debut)} au ${fmt(p.fin)} est sensible : ` +
					`on recommande au moins ${p.delaiJours} jours entre deux contrôles.`
			};
		}
	}
	return {
		niveau: 'info',
		message: `Période sensible pour ${nom} (du ${fmt(p.debut)} au ${fmt(p.fin)}) : ` +
			`contrôle bref et à distance du nid.`
	};
}

/** Propose un code de nid COMMU_boi_NN à partir de la commune et du boisement */
export function proposerCode(commune, boisement, codesExistants) {
	const norm = (s) =>
		(s || '')
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.replace(/\b(saint|sainte)\b/gi, (m) => (m.toLowerCase() === 'saint' ? 'ST' : 'STE'))
			.replace(/[^A-Za-z]/g, '');
	const c = norm(commune).toUpperCase().slice(0, 5);
	const motsBois = (boisement || '')
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.split(/[\s'’-]+/)
		.filter((w) => w.length > 3 && !/^(bois|foret|forets|grand|petit|grande|petite|sapiniere|les|des|del?a)$/i.test(w));
	const b = norm(motsBois.join(' ')).toLowerCase().slice(0, 3) || 'xxx';
	const prefixe = `${c || 'XXXXX'}_${b}_`;
	let n = 1;
	while (codesExistants.has(prefixe + String(n).padStart(2, '0'))) n++;
	return prefixe + String(n).padStart(2, '0');
}

export function formatDate(iso, annee) {
	if (!iso) return annee ? `${annee} (date inconnue)` : '—';
	return iso.slice(0, 10).split('-').reverse().join('/');
}

export function formatEffectif(n, precision) {
	if (n == null) return precision === 'incertain' ? '?' : '—';
	return precision === 'au_moins' ? `≥ ${n}` : precision === 'incertain' ? `${n} ?` : String(n);
}

export function aujourdhui() {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
