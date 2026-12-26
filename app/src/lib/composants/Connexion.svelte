<script>
	import { connexion, connexionGoogle, ABANDON, creerCompte, motDePasseOublie, renvoyerVerification, messageErreur, deconnexion } from '#lib/auth.js';
	import { donnees } from '#lib/donnees.svelte.js';
	import { etatConnexion } from '#lib/session.svelte.js';

	let mode = $state('connexion'); // connexion | creation | oubli
	let email = $state('');
	let motDePasse = $state('');
	let erreur = $state('');
	let info = $state('');
	let enCours = $state(false);

	const aVerifier = $derived(donnees.utilisateur && !donnees.utilisateur.emailVerified);

	async function valider(e) {
		e.preventDefault();
		erreur = '';
		info = '';
		enCours = etatConnexion.enCours = true;
		try {
			if (mode === 'connexion') await connexion(email, motDePasse);
			else if (mode === 'creation') await creerCompte(email, motDePasse);
			else {
				await motDePasseOublie(email);
				info = 'Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d’être envoyé.';
			}
		} catch (err) {
			erreur = messageErreur(err);
		} finally {
			enCours = etatConnexion.enCours = false;
		}
	}

	async function google() {
		erreur = '';
		info = '';
		enCours = etatConnexion.enCours = true;
		try {
			await connexionGoogle();
		} catch (err) {
			if (!ABANDON.includes(err?.code)) erreur = messageErreur(err);
		} finally {
			enCours = etatConnexion.enCours = false;
		}
	}

	async function verifier() {
		erreur = '';
		enCours = true;
		await donnees.rafraichirUtilisateur();
		enCours = false;
		if (!donnees.utilisateur?.emailVerified) erreur = 'Adresse pas encore confirmée. Ouvrez le lien reçu par e-mail.';
	}

	async function renvoyer() {
		try {
			await renvoyerVerification();
			info = 'E-mail renvoyé.';
		} catch (err) {
			erreur = messageErreur(err);
		}
	}
</script>

<div class="ecran">
	<div class="boite">
		<img src="/icone.svg" alt="" width="64" height="64" />
		<h1>Suivi des nids</h1>
		<p class="discret">Groupe rapaces de Saône-et-Loire</p>

		{#if aVerifier}
			<div class="alerte info">
				Un e-mail de confirmation a été envoyé à <strong>{donnees.utilisateur.email}</strong>.
				Ouvrez le lien qu’il contient (il peut s’ouvrir dans le navigateur, c’est normal), puis revenez ici.
			</div>
			<button class="large" onclick={verifier} disabled={enCours}>J’ai confirmé mon adresse</button>
			<div class="actions">
				<button class="secondaire petit" onclick={renvoyer}>Renvoyer l’e-mail</button>
				<button class="secondaire petit" onclick={deconnexion}>Changer d’adresse</button>
			</div>
		{:else}
			<button class="large google" onclick={google} disabled={enCours}>
				<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
					<path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
					<path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
					<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
					<path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
				</svg>
				Continuer avec Google
			</button>
			<p class="ou discret">ou avec une adresse e-mail</p>

			<div class="onglets">
				<button class={{ 'actif': mode === 'connexion' }} onclick={() => (mode = 'connexion')}>Se connecter</button>
				<button class={{ 'actif': mode === 'creation' }} onclick={() => (mode = 'creation')}>Créer mon compte</button>
			</div>

			<form onsubmit={valider}>
				{#if mode === 'creation'}
					<p class="discret">
						Réservé aux personnes invitées : utilisez l’adresse e-mail donnée à l’administrateur. Avec une adresse Gmail, le plus simple est « Continuer avec Google ».
					</p>
				{/if}
				<label for="email">Adresse e-mail</label>
				<input id="email" type="email" autocomplete="email" required bind:value={email} />
				{#if mode !== 'oubli'}
					<label for="mdp">Mot de passe{mode === 'creation' ? ' (8 caractères minimum)' : ''}</label>
					<input
						id="mdp"
						type="password"
						autocomplete={mode === 'creation' ? 'new-password' : 'current-password'}
						required
						minlength={mode === 'creation' ? 8 : undefined}
						bind:value={motDePasse}
					/>
				{/if}
				<button class="large envoyer" type="submit" disabled={enCours}>
					{mode === 'connexion' ? 'Se connecter' : mode === 'creation' ? 'Créer mon compte' : 'Recevoir un lien'}
				</button>
			</form>
			{#if mode === 'connexion'}
				<button class="lien" onclick={() => (mode = 'oubli')}>Mot de passe oublié ?</button>
			{:else if mode === 'oubli'}
				<button class="lien" onclick={() => (mode = 'connexion')}>Retour</button>
			{/if}
		{/if}

		{#if erreur}<div class="alerte erreur">{erreur}</div>{/if}
		{#if info}<div class="alerte info">{info}</div>{/if}

		<p class="discret rappel">
			Les données de cette application sont réservées aux membres du groupe et ne doivent pas être transmises à
			l’extérieur sans l’accord de la personne qui les a découverts.
		</p>
	</div>
</div>

<style>
	.ecran {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: 1rem;
	}
	.boite {
		width: 100%;
		max-width: 380px;
		text-align: center;
	}
	form {
		text-align: left;
	}
	.onglets {
		display: flex;
		gap: 0.3rem;
		margin: 1rem 0 0.5rem;
	}
	.onglets button {
		flex: 1;
		background: var(--blanc);
		color: var(--vert);
	}
	.onglets button.actif {
		background: var(--vert);
		color: var(--blanc);
	}
	.google {
		margin-top: 1.2rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.6rem;
		background: var(--blanc);
		color: #1f1f1f;
		border: 1px solid #c4c7c5;
	}
	.ou {
		margin: 0.8rem 0 0;
	}
	.envoyer {
		margin-top: 1.2rem;
	}
	.lien {
		background: none;
		border: none;
		color: var(--vert);
		text-decoration: underline;
		font-weight: 500;
	}
	.rappel {
		margin-top: 2rem;
		font-size: 0.8rem;
	}
</style>
