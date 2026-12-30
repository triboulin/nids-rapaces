import { describe, expect, it } from 'vitest';
import {
	detailEtat,
	detailModificationNid,
	detailModificationObservation,
	detailNouveauNid,
	detailObservation
} from '../src/lib/saisies.js';

describe('journal des saisies', () => {
	const nid = { code: 'AUXY_bo_01', commune: 'AUXY', boisement: 'Bois', taille: 'petit', aControler: false, remarque: null, etat: 'present' };
	const obs = { nidId: 'n', date: '2026-05-04', annee: 2026, espece: 'Buse variable', observateurs: ['Alice'], nonOccupe: false, nbPoussins: null };

	it('création d’un nid', () => {
		expect(detailNouveauNid(nid, null)).toBe('AUXY · Bois · état : En place · sans position');
	});
	it('modification d’un nid : seulement ce qui change, sans coordonnées', () => {
		const t = detailModificationNid(nid, { ...nid, taille: 'gros', aControler: true, remarque: '' }, { lat: 46.9, lon: 4.4 }, true);
		expect(t).toBe('taille : Petit → Gros · à contrôler en priorité : non → oui · position déplacée');
		expect(detailModificationNid(nid, { ...nid }, false, true)).toBe('enregistré sans changement');
	});
	it('case décochée, champ vidé', () => {
		expect(detailModificationNid({ ...nid, aControler: true }, { aControler: false, taille: null })).toBe(
			'taille : Petit → vide · à contrôler en priorité : oui → non'
		);
	});
	it('changement d’état', () => {
		expect(detailEtat(nid, 'disparu', 'tombé')).toBe('En place → Disparu (tombé)');
	});
	it('observation ajoutée, puis modifiée', () => {
		expect(detailObservation(obs, { etat: 'degrade' })).toMatch(/^observation du .*Buse variable · Alice · état : Dégradé$/);
		expect(detailModificationObservation(obs, { ...obs, espece: 'Milan royal', nbPoussins: 2, nbPoussinsPrecision: 'exact' })).toMatch(
			/espèce : Buse variable → Milan royal · poussins : vide → 2 poussins$/
		);
	});
});
