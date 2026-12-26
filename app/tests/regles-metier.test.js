import { describe, expect, it } from 'vitest';
import { versLambert93, depuisLambert93, distanceM, capDeg, tuilesEmprise, EMPRISE_DEPT } from '../src/lib/geo.js';
import {
	alerteDerangement,
	bilanSaison,
	categorieControle,
	cleSaisie,
	derniereEspece,
	derniereOccupation,
	especesObservees,
	nidsNonRevus,
	parNid,
	proposerCode,
	suiviSaisons
} from '../src/lib/regles.js';
import { pointsAnnee } from '../src/lib/affichage.js';
import { decrireFiltres, filtrerNids, FILTRES_VIDES } from '../src/lib/filtres.js';
import { CONFIG_DEFAUT } from '../src/lib/constantes.js';

const config = {
	...CONFIG_DEFAUT,
	periodesSensibles: { 'Autour des palombes': { debut: '03-15', fin: '05-31', delaiJours: 14 } }
};

describe('Lambert 93', () => {
	// valeurs de référence calculées avec pyproj (EPSG:4326 → EPSG:2154)
	const refs = [
		[46.94434, 4.34917, 802619.335, 6650225.51],
		[46.5, 3.0, 700000.0, 6600000.0],
		[47.102744, 4.064414, 780724.813, 6667486.848],
		[46.380248, 4.756837, 835016.144, 6588203.045]
	];
	it.each(refs)('%f, %f → L93 au centimètre près', (lat, lon, x, y) => {
		const r = versLambert93(lat, lon);
		expect(r.x).toBeCloseTo(x, 1);
		expect(r.y).toBeCloseTo(y, 1);
	});
	it.each(refs)('aller-retour %f, %f', (lat, lon, x, y) => {
		const r = depuisLambert93(x, y);
		expect(r.lat).toBeCloseTo(lat, 7);
		expect(r.lon).toBeCloseTo(lon, 7);
	});
});

describe('distances et caps', () => {
	it('1 minute de latitude ≈ 1853 m', () => {
		expect(distanceM(46.5, 4.5, 46.5 + 1 / 60, 4.5)).toBeCloseTo(1853, -1);
	});
	it('cap plein est', () => {
		expect(capDeg(46.5, 4.5, 46.5, 4.6)).toBeCloseTo(90, 0);
	});
	it('tuiles du département au zoom 12 : quelques centaines', () => {
		const n = tuilesEmprise(EMPRISE_DEPT, 12, 12).length;
		expect(n).toBeGreaterThan(300);
		expect(n).toBeLessThan(600);
	});
});

const nid = { id: 'AUXY_mar_01', code: 'AUXY_mar_01', espece: 'Autour des palombes', etat: 'present' };
const obs = (o) => ({ nidId: 'AUXY_mar_01', annee: 2025, date: '2025-04-01', ...o });

describe('catégories et bilans', () => {
	it('indice 16 → jeunes ; indice 15 → couple ; indice 1 → autre', () => {
		expect(categorieControle(obs({ indiceRepro: 16 }), config)).toBe('jeunes');
		expect(categorieControle(obs({ indiceRepro: 15 }), config)).toBe('couple');
		expect(categorieControle(obs({ indiceRepro: 1 }), config)).toBe('autre');
	});
	it('des poussins comptés → jeunes, même sans indice', () => {
		expect(categorieControle(obs({ nbPoussins: 2 }), config)).toBe('jeunes');
	});
	it('non occupé → autre', () => {
		expect(categorieControle(obs({ indiceRepro: 15, nonOccupe: true }), config)).toBe('autre');
	});
	it('le bilan de saison retient la catégorie la plus haute et les maxima', () => {
		const ctrl = [
			obs({ date: '2025-03-01', indiceRepro: 9, espece: 'Autour des palombes' }),
			obs({ date: '2025-05-20', indiceRepro: 16, nbPoussins: 2, nbPoussinsPrecision: 'exact' }),
			obs({ date: '2025-06-20', nbJeunesEnvol: 1, nbJeunesEnvolPrecision: 'au_moins' }),
			obs({ annee: 2024, date: '2024-04-01', indiceRepro: 1 })
		];
		const b = bilanSaison(nid, ctrl, 2025, config);
		expect(b.categorie).toBe('jeunes');
		expect(b.indiceMax).toBe(16);
		expect(b.poussins).toEqual({ n: 2, precision: 'exact' });
		expect(b.jeunes).toEqual({ n: 1, precision: 'au_moins' });
		expect(b.nbControles).toBe(3);
		expect(b.dernierControle.date).toBe('2025-06-20');
		expect(bilanSaison(nid, ctrl, 2023, config)).toBeNull();
	});
	it('dernière occupation : max entre les contrôles et la valeur importée', () => {
		expect(derniereOccupation({ derniereOccupationImport: 2021 }, [obs({ indiceRepro: 15 })], config)).toBe(2025);
		expect(derniereOccupation({ derniereOccupationImport: 2021 }, [obs({ indiceRepro: 1 })], config)).toBe(2021);
	});
});

describe('espèce : portée par les observations, pas par le nid', () => {
	const ctrl = [
		obs({ annee: 2023, date: '2023-04-01', indiceRepro: 15, espece: 'Autour des palombes' }),
		obs({ annee: 2024, date: '2024-04-01', indiceRepro: 16, espece: 'Buse variable' }),
		obs({ annee: 2025, date: '2025-04-01', nonOccupe: true, espece: 'Autour des palombes' })
	];
	it('la dernière espèce vue suit les observations, sans compter un nid vide', () => {
		expect(derniereEspece(nid, ctrl)).toMatchObject({ espece: 'Buse variable', annee: 2024, origine: false });
	});
	it('sans observation : valeur du fichier d’origine, signalée ; sinon rien', () => {
		expect(derniereEspece(nid, [])).toMatchObject({ espece: 'Autour des palombes', origine: true });
		expect(derniereEspece({ id: 'X', code: 'X' }, [])).toBeNull();
	});
	it('liste les espèces successives', () => {
		expect(especesObservees(ctrl)).toEqual([
			{ espece: 'Autour des palombes', annees: [2023] },
			{ espece: 'Buse variable', annees: [2024] }
		]);
	});
	it('le bilan d’une saison ne reprend jamais l’espèce d’une autre source', () => {
		expect(bilanSaison(nid, [obs({ indiceRepro: 15 })], 2025, config).espece).toBeNull();
		expect(bilanSaison(nid, ctrl, 2025, config).espece).toBeNull();
		expect(bilanSaison(nid, ctrl, 2024, config).espece).toBe('Buse variable');
	});
});

describe('points de la carte', () => {
	it('distingue occupé, contrôlé non occupé et non contrôlé', () => {
		const nids = ['A', 'B', 'C', 'D'].map((code) => ({ id: code, code, etat: 'present' }));
		const points = pointsAnnee({
			nids,
			coords: new Map(nids.map((n) => [n.id, { lat: 46, lon: 4 }])),
			controlesParNid: new Map([
				['A', [obs({ nidId: 'A', indiceRepro: 15 })]],
				['B', [obs({ nidId: 'B', nonOccupe: true })]],
				['C', [obs({ nidId: 'C', indiceRepro: 1 })]]
			]),
			config,
			annee: 2025
		});
		const p = Object.fromEntries(points.map((x) => [x.id, x]));
		expect([p.A.categorie, p.B.categorie, p.C.categorie, p.D.categorie]).toEqual(['couple', 'autre', 'autre', 'non_controle']);
		expect(p.B.sousTitre).toContain('non occupé');
		expect(p.C.sousTitre).toContain('sans indice');
		expect(p.D.couleur).not.toBe(p.B.couleur);
	});
});

describe('dernières observations saisies', () => {
	it('importées : date de terrain ou milieu d’année ; saisies dans l’appli : date de saisie', () => {
		const imp = '2026-12-20T10:00';
		const o = [
			{ id: 'vieille', annee: 2021, createdAt: imp },
			{ id: 'sansDate', annee: 2026, createdAt: imp },
			{ id: 'juillet', annee: 2026, date: '2026-07-10', createdAt: imp },
			{ id: 'mars', annee: 2026, date: '2026-03-10', createdAt: imp },
			{ id: 'appli', annee: 2025, date: '2025-05-01', createdAt: '2026-12-26T09:00', saisiPar: 'X' }
		];
		expect(o.sort((a, b) => cleSaisie(b).localeCompare(cleSaisie(a))).map((x) => x.id)).toEqual(['appli', 'juillet', 'sansDate', 'mars', 'vieille']);
	});
});

describe('suivi par saison', () => {
	const nids = [
		{ id: 'A', code: 'A', etat: 'present', anneeDecouverte: 2024 },
		{ id: 'B', code: 'B', etat: 'present', espece: 'Autour des palombes' },
		{ id: 'C', code: 'C', etat: 'present' },
		{ id: 'D', code: 'D', etat: 'present', anneeDecouverte: 2025 },
		{ id: 'E', code: 'E', etat: 'disparu', saisiPar: 'X', etatDate: '2024-06-01', createdAt: '2023-01-01T10:00' },
		{ id: 'F', code: 'F', etat: 'archive', etatDate: '2026-12-20', createdAt: '2026-12-20T10:00' }
	];
	const o = [
		{ nidId: 'A', annee: 2025, date: '2025-04-01', indiceRepro: 15, espece: 'Autour des palombes' },
		{ nidId: 'A', annee: 2024, date: '2024-04-01', indiceRepro: 16, espece: 'Buse variable' },
		{ nidId: 'B', annee: 2025, date: '2025-04-01', nonOccupe: true },
		{ nidId: 'C', annee: 2025, date: '2025-04-01', indiceRepro: 16 }
	];
	const s = suiviSaisons(nids, o, config, [2025, 2024]);
	it('compte les nids connus, contrôlés, occupés et avec jeunes', () => {
		expect(s.parAnnee[2025]).toEqual({ connus: 4, controles: 3, occupes: 2, jeunes: 1 });
		expect(s.parAnnee[2024]).toEqual({ connus: 4, controles: 1, occupes: 1, jeunes: 1 });
	});
	it('compte les nids occupés par espèce, sans rattacher un nid vide à une espèce', () => {
		expect(s.especes).toEqual([
			{ espece: 'Autour des palombes', parAnnee: { 2025: 1, 2024: 0 } },
			{ espece: 'Buse variable', parAnnee: { 2025: 0, 2024: 1 } },
			{ espece: null, parAnnee: { 2025: 1, 2024: 0 } }
		]);
	});
});

describe('nids non revus', () => {
	it('liste les nids actifs sans contrôle depuis n saisons, pas les disparus', () => {
		const nids = [
			{ id: 'A', code: 'A', etat: 'present' },
			{ id: 'B', code: 'B', etat: 'present' },
			{ id: 'C', code: 'C', etat: 'disparu' },
			{ id: 'D', code: 'D', etat: 'present' }
		];
		const o = [
			{ nidId: 'A', annee: 2026 },
			{ nidId: 'B', annee: 2023 }
		];
		const r = nidsNonRevus(nids, o, 2026, 2).map((x) => x.nid.code);
		expect(r).toEqual(['D', 'B']);
	});
});

describe('alerte de dérangement', () => {
	const base = { nid, config, especeSaisie: '' };
	it('hors période sensible : rien', () => {
		expect(alerteDerangement({ ...base, controles: [], dateIso: '2025-07-10' })).toBeNull();
	});
	it('en période, sans contrôle récent : information', () => {
		expect(alerteDerangement({ ...base, controles: [], dateIso: '2025-04-10' }).niveau).toBe('info');
	});
	it('en période, contrôle il y a 5 jours : alerte', () => {
		const a = alerteDerangement({ ...base, controles: [obs({ date: '2025-04-05' })], dateIso: '2025-04-10' });
		expect(a.niveau).toBe('alerte');
		expect(a.message).toContain('5 jours');
	});
	it('espèce sans période configurée : rien', () => {
		expect(alerteDerangement({ ...base, especeSaisie: 'Grand corbeau', controles: [], dateIso: '2025-04-10' })).toBeNull();
	});
	it('ne se compare pas à l’observation en cours de modification', () => {
		const a = alerteDerangement({
			...base,
			controles: [{ ...obs({ date: '2025-04-08' }), id: 'x' }],
			dateIso: '2025-04-10',
			idEnCours: 'x'
		});
		expect(a.niveau).toBe('info');
	});
});

describe('code de nid modifié', () => {
	const renomme = { id: 'AUXY_mar_01', code: 'SULLY_mar_04', etat: 'present', commune: 'SULLY' };
	const controlesParNid = parNid([obs({ indiceRepro: 16 })]);
	it('garde ses contrôles et sa position, et se retrouve par ses deux codes', () => {
		const [p] = pointsAnnee({ nids: [renomme], coords: new Map([['AUXY_mar_01', { lat: 46, lon: 4 }]]), controlesParNid, config, annee: 2025 });
		expect(p).toMatchObject({ id: 'AUXY_mar_01', titre: 'SULLY_mar_04', categorie: 'jeunes' });
		for (const q of ['sully_mar', 'auxy_mar_01']) expect(filtrerNids([renomme], { etat: 'actifs', q }, { controlesParNid, config, annee: 2025 })).toHaveLength(1);
	});
});

describe('code de nid proposé', () => {
	it('COMMUNE_boisement_numéro, premier numéro libre', () => {
		expect(proposerCode('AUXY', 'Bois de Marboux', new Set(['AUXY_mar_01']))).toBe('AUXY_mar_02');
		expect(proposerCode('SAINT-SERNIN-DU-BOIS', 'Forêt de Saint-Sernin', new Set())).toBe('STSER_sts_01');
		expect(proposerCode('Épinac', '', new Set())).toBe('EPINA_xxx_01');
	});
});

describe('filtres des nids', () => {
	const nids = [
		{ id: 'A_x_01', code: 'A_x_01', commune: 'AUXY', espece: 'Autour des palombes', etat: 'present', remarque: 'près de la sommière' },
		{ id: 'B_x_01', code: 'B_x_01', commune: 'SULLY', espece: null, etat: 'disparu' },
		{ id: 'C_x_01', code: 'C_x_01', commune: 'AUXY', espece: 'Buse variable', etat: 'present', aControler: true }
	];
	const ctx = { controlesParNid: new Map([['A_x_01', [obs({ nidId: 'A_x_01', annee: 2026, indiceRepro: 16 })]]]), config };
	const f = (x) => filtrerNids(nids, { etat: 'actifs', ...x }, { ...ctx, annee: 2026 }).map((r) => r.nid.code);
	it('masque les nids disparus par défaut', () => expect(f({})).toEqual(['A_x_01', 'C_x_01']));
	it('montre les disparus et archivés à la demande', () => expect(f({ etat: 'inactifs' })).toEqual(['B_x_01']));
	it('recherche plein texte sans accents', () => expect(f({ q: 'sommiere' })).toEqual(['A_x_01']));
	it('espèce inconnue', () => expect(f({ etat: 'tous', espece: '__inconnue' })).toEqual(['B_x_01']));
	it('une espèce déjà vue suffit, même si une autre a suivi', () => {
		const c = new Map([['A_x_01', [obs({ nidId: 'A_x_01', annee: 2026, indiceRepro: 16, espece: 'Buse variable' })]]]);
		const g = (espece) => filtrerNids(nids, { etat: 'actifs', espece }, { config, controlesParNid: c, annee: 2026 }).map((r) => r.nid.code);
		expect(g('Buse variable')).toEqual(['A_x_01', 'C_x_01']);
		expect(g('Autour des palombes')).toEqual(['A_x_01']);
	});
	it('bilan de saison', () => {
		expect(f({ bilan: 'jeunes' })).toEqual(['A_x_01']);
		expect(f({ bilan: 'non_controle' })).toEqual(['C_x_01']);
	});
	it('à contrôler', () => expect(f({ aControler: '1' })).toEqual(['C_x_01']));
});

describe('critères de sélection en clair (export)', () => {
	it('seulement les filtres actifs, avec leurs libellés', () => {
		expect(decrireFiltres(FILTRES_VIDES, 2026)).toEqual([['État du nid', 'En place ou à rechercher']]);
		expect(decrireFiltres({ ...FILTRES_VIDES, etat: 'tous', commune: 'AUXY', bilan: 'jeunes', espece: '__inconnue' }, 2025)).toEqual([
			['Espèce déjà vue sur le nid', 'Aucune espèce notée'],
			['État du nid', 'Tous les nids'],
			['Commune', 'AUXY'],
			['Bilan de la saison 2025', 'Jeunes au nid']
		]);
	});
});
