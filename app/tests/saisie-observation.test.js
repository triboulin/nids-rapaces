import { describe, expect, it } from 'vitest';
import { champsObservation, observationSaisie } from '../src/lib/saisie-observation.js';

describe('saisie d’une observation', () => {
	it('un formulaire laissé tel quel donne une observation datée, sans effectif ni indice', () => {
		const o = observationSaisie({ ...champsObservation(['A']), date: '2026-05-02' }, 'X_abc_01');
		expect(o).toEqual({
			nidId: 'X_abc_01', date: '2026-05-02', annee: 2026, observateurs: ['A'], espece: null, indiceRepro: null,
			nonOccupe: false, nbPoussins: null, nbPoussinsPrecision: null, nbJeunesEnvol: null, nbJeunesEnvolPrecision: null,
			remarque: null
		});
	});
	it('une observation existante est relue puis réécrite à l’identique', () => {
		const o = {
			nidId: 'N', date: '2025-06-01', annee: 2025, observateurs: ['A', 'B'], espece: 'Milan royal', indiceRepro: 13,
			nonOccupe: false, nbPoussins: 2, nbPoussinsPrecision: 'au_moins', nbJeunesEnvol: null,
			nbJeunesEnvolPrecision: 'incertain', remarque: 'x'
		};
		expect(observationSaisie(champsObservation([], o), 'N')).toEqual(o);
	});
});
