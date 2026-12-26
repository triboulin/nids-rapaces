import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/lib/firebase.js', () => ({ auth: {}, db: {} }));
import { evenementOuverture, nomAppareil } from '../src/lib/journal.js';
import { ancienneAdresse } from '../src/lib/adresse.js';

describe('journal', () => {
	const t = Date.parse('2026-12-26T12:00:00Z');
	const base = { session: 'a:1', connecteLe: t - 5000, jour: '2026-12-26', maintenant: t };
	it('nouvelle identification → connexion', () => {
		expect(evenementOuverture(null, base)).toBe('connexion');
		expect(evenementOuverture({ session: 'a:0', jour: '2026-12-26' }, base)).toBe('connexion');
	});
	it('déjà connecté avant l’arrivée du journal → ouverture', () => {
		expect(evenementOuverture(null, { ...base, connecteLe: t - 86400000 })).toBe('ouverture');
	});
	it('une seule ouverture par jour', () => {
		expect(evenementOuverture({ session: 'a:1', jour: '2026-12-26' }, base)).toBe(null);
		expect(evenementOuverture({ session: 'a:1', jour: '2026-12-25' }, base)).toBe('ouverture');
	});
	it('type d’appareil', () => {
		expect(nomAppareil('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone');
		expect(nomAppareil('Mozilla/5.0 (Linux; Android 15; Pixel 8)')).toBe('Android');
		expect(nomAppareil('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Linux');
	});
	it('bandeau seulement à l’ancienne adresse', () => {
		expect(ancienneAdresse('rapaces71.web.app')).toBe(true);
		expect(ancienneAdresse('nids-rapaces.web.app')).toBe(false);
	});
});
