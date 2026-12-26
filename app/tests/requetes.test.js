import { describe, expect, it } from 'vitest';
import { CONFIG_DEFAUT } from '../src/lib/constantes.js';
import { croiser, filtrer, lignesDeBase, valeursTriees } from '../src/lib/requetes.js';

const A = 'Autour des palombes';
const B = 'Buse variable';
const nids = [
	{ id: 'N1', code: 'N1', etat: 'present', arbre: 'CHEN', hauteurM: 12, decouvreurs: ['X', 'Y'] },
	{ id: 'N2', code: 'N2', etat: 'present', arbre: 'HETR', hauteurM: 8 },
	{ id: 'N3', code: 'N3', etat: 'archive', arbre: null, espece: B }
];
const o = (nidId, annee, x) => ({ nidId, annee, date: `${annee}-04-01`, ...x });
const obs = [
	o('N1', 2024, { indiceRepro: 15, espece: A }),
	o('N1', 2025, { indiceRepro: 16, espece: B, nbJeunesEnvol: 2 }),
	o('N2', 2025, { nonOccupe: true })
];
const ctx = { essences: new Map([['CHEN', 'Chêne'], ['HETR', 'Hêtre']]) };
const saisons = lignesDeBase('saisons', nids, obs, CONFIG_DEFAUT);
const tous = lignesDeBase('nids', nids, obs, CONFIG_DEFAUT);
const tableau = (r) => Object.fromEntries(r.rangees.map((l) => [l.valeur, l.cellules.map((c) => c.valeur)]));

describe('requêtes croisées', () => {
	it('par saison : une ligne par nid et par année contrôlée ; par nid : une ligne chacun', () => {
		expect(saisons.length).toBe(3);
		expect(tous.length).toBe(3);
	});
	it('espèce × arbre : l’espèce est celle de la saison', () => {
		const r = croiser(saisons, { ligne: 'espece', colonne: 'arbre' }, ctx);
		expect(r.colonnes).toEqual(['Chêne', 'Hêtre']);
		expect(tableau(r)).toEqual({ [A]: [1, 0], [B]: [1, 0], null: [0, 1] });
		expect(r.general.valeur).toBe(3);
	});
	it('un nid à deux espèces compte dans chacune, une seule fois au total', () => {
		const r = croiser(tous, { ligne: 'espece', sansVides: true }, ctx);
		expect(r.rangees.map((l) => [l.valeur, l.total.valeur])).toEqual([[A, 1], [B, 2]]);
		expect(r.general.valeur).toBe(2);
	});
	it('taux d’occupation, part avec jeunes et moyennes', () => {
		const m = (mesure) => croiser(saisons, { ligne: 'annee', mesure }, ctx).rangees.map((l) => l.total);
		expect(m('occupation')[1]).toMatchObject({ valeur: 0.5, detail: '1/2' });
		expect(m('jeunes').map((c) => c.valeur)).toEqual([0, 1]);
		expect(m('envol').map((c) => c.valeur)).toEqual([null, 2]);
		expect(croiser(tous, { ligne: 'etat', mesure: 'hauteur' }, ctx).general.valeur).toBe(10);
	});
	it('les tranches de hauteur se suivent dans l’ordre', () => {
		expect(valeursTriees('hauteur', tous, ctx)).toEqual(['5 à 9 m', '10 à 14 m', null]);
	});
	it('filtres : OU dans une même caractéristique, ET entre deux', () => {
		const f = (...x) => filtrer(saisons, x.map(([dim, valeur]) => ({ dim, valeur })), ctx).length;
		expect(f(['espece', A])).toBe(1);
		expect(f(['espece', A], ['espece', B])).toBe(2);
		expect(f(['espece', A], ['annee', '2025'])).toBe(0);
		expect(f(['espece', null])).toBe(1);
	});
});
