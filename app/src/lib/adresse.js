// Déménagement de rapaces71.web.app vers nids-rapaces.web.app (décembre 2026)
export const NOUVELLE_ADRESSE = 'nids-rapaces.web.app';

export function ancienneAdresse(hote) {
	return ['rapaces71.web.app', 'rapaces71.firebaseapp.com'].includes(hote);
}
