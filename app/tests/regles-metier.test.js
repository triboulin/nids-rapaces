import { describe, expect, it } from 'vitest';
import { versLambert93, depuisLambert93, distanceM, capDeg, tuilesEmprise, EMPRISE_71 } from '../src/lib/geo.js';
import {
	alerteDerangement,
	bilanSaison,
	categorieControle,
	derniereOccupation,
	nidsNonRevus,
	proposerCode,
	tauxOccupation
} from '../src/lib/regles.js';
import { filtrerNids } from '../src/lib/filtres.js';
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
		const n = tuilesEmprise(EMPRISE_71, 12, 12).length;
		expect(n).toBeGreaterThan(300);
		expect(n).toBeLessThan(600);
	});
});

const nid = { code: 'AUXY_mar_01', espece: 'Autour des palombes', etat: 'present' };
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

describe('taux d’occupation', () => {
	it('compte par espèce les nids occupés parmi les nids contrôlés', () => {
		const nids = [
			{ code: 'A', espece: 'Autour des palombes', etat: 'present' },
			{ code: 'B', espece: 'Autour des palombes', etat: 'present' },
			{ code: 'C', espece: null, etat: 'present' }
		];
		const o = [
			{ nidId: 'A', annee: 2025, date: '2025-04-01', indiceRepro: 15 },
			{ nidId: 'B', annee: 2025, date: '2025-04-01', nonOccupe: true },
			{ nidId: 'C', annee: 2025, date: '2025-04-01', indiceRepro: 16, espece: 'Buse variable' }
		];
		const t = tauxOccupation(nids, o, config, [2025]);
		const autour = t.lignes.find((l) => l.espece === 'Autour des palombes');
		expect(autour.parAnnee[2025]).toEqual({ controles: 2, occupes: 1 });
		expect(t.lignes.find((l) => l.espece === 'Buse variable').parAnnee[2025]).toEqual({ controles: 1, occupes: 1 });
		expect(t.total[2025]).toEqual({ controles: 3, occupes: 2 });
	});
});

describe('nids non revus', () => {
	it('liste les nids actifs sans contrôle depuis n saisons, pas les disparus', () => {
		const nids = [
			{ code: 'A', etat: 'present' },
			{ code: 'B', etat: 'present' },
			{ code: 'C', etat: 'disparu' },
			{ code: 'D', etat: 'present' }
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

describe('code de nid proposé', () => {
	it('COMMUNE_boisement_numéro, premier numéro libre', () => {
		expect(proposerCode('AUXY', 'Bois de Marboux', new Set(['AUXY_mar_01']))).toBe('AUXY_mar_02');
		expect(proposerCode('SAINT-SERNIN-DU-BOIS', 'Forêt de Saint-Sernin', new Set())).toBe('STSER_sts_01');
		expect(proposerCode('Épinac', '', new Set())).toBe('EPINA_xxx_01');
	});
});

describe('filtres des nids', () => {
	const nids = [
		{ code: 'A_x_01', commune: 'AUXY', espece: 'Autour des palombes', etat: 'present', remarque: 'près de la sommière' },
		{ code: 'B_x_01', commune: 'SULLY', espece: null, etat: 'disparu' },
		{ code: 'C_x_01', commune: 'AUXY', espece: 'Buse variable', etat: 'present', aControler: true }
	];
	const ctx = { controlesParNid: new Map([['A_x_01', [obs({ nidId: 'A_x_01', annee: 2026, indiceRepro: 16 })]]]), config };
	const f = (x) => filtrerNids(nids, { etat: 'actifs', ...x }, { ...ctx, annee: 2026 }).map((r) => r.nid.code);
	it('masque les nids disparus par défaut', () => expect(f({})).toEqual(['A_x_01', 'C_x_01']));
	it('recherche plein texte sans accents', () => expect(f({ q: 'sommiere' })).toEqual(['A_x_01']));
	it('espèce inconnue', () => expect(f({ etat: 'tous', espece: '__inconnue' })).toEqual(['B_x_01']));
	it('bilan de saison', () => {
		expect(f({ bilan: 'jeunes' })).toEqual(['A_x_01']);
		expect(f({ bilan: 'non_controle' })).toEqual(['C_x_01']);
	});
	it('à contrôler', () => expect(f({ aControler: '1' })).toEqual(['C_x_01']));
});
