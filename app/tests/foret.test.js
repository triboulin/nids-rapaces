import { describe, expect, it } from 'vitest';
import { TYPES_FORET, typesPresents } from '../src/lib/foret.js';

const pixels = (...liste) => Uint8ClampedArray.from(liste.flat());
const douglas = [0x33, 0x99, 0xff, 255];
const chenes = [0x00, 0x4d, 0x2e, 255];

describe('légende BD Forêt', () => {
	it('a une couleur différente pour chaque type', () => {
		expect(new Set(TYPES_FORET.map((t) => t.couleur)).size).toBe(TYPES_FORET.length);
	});

	it('ne garde que les types présents, dans l’ordre de la légende', () => {
		expect(typesPresents(pixels(douglas, chenes, douglas, chenes)).map((t) => t.nom)).toEqual(['Chênes caducs', 'Douglas']);
	});

	it('ignore le vide, les bords adoucis et les couleurs inconnues', () => {
		const vide = [255, 255, 255, 0];
		const bord = [0x33, 0x99, 0xff, 120];
		const inconnue = [1, 2, 3, 255];
		expect(typesPresents(pixels(vide, vide, bord, bord, inconnue, inconnue, douglas))).toEqual([]);
	});
});
