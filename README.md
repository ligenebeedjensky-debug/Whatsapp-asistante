# Leonidas WhatsApp Assistant (MVP)

Dashboard privé pour lier un WhatsApp Web, conserver les contacts qui t'écrivent, importer les contacts de chats existants, rechercher dans les conversations chargées, envoyer un message à une sélection et demander l'ajout de participants à un groupe.

## Important — lis avant de connecter ton numéro
- Cette version utilise `whatsapp-web.js`, une intégration **non officielle** basée sur WhatsApp Web. WhatsApp peut déconnecter ou restreindre un compte; utilise d'abord un numéro secondaire.
- Les envois massifs non sollicités sont interdits et peuvent déclencher des signalements. Contacte uniquement les personnes qui ont accepté tes messages, et respecte les demandes de ne plus être contactées.
- Le QR code et le dossier de session donnent accès à ton compte. Ne les partage jamais.
- Le dashboard est protégé par HTTP Basic Auth. Configure un mot de passe fort.
- L'IA en langage naturel n'est pas encore incluse dans cette première version. C'est le socle fonctionnel; une couche IA/API pourra être ajoutée ensuite.

## Test local
1. Installe Node.js 20 ou plus récent.
2. Dézippe le projet et ouvre un terminal dans ce dossier.
3. Copie `.env.example` vers `.env` et remplace `DASHBOARD_PASSWORD` par un mot de passe long.
4. Exécute:
   ```bash
   npm install
   npm start
   ```
5. Ouvre `http://localhost:3000` et connecte-toi avec utilisateur `admin` et le mot de passe de `.env`.
6. Scanne le QR dans WhatsApp > Appareils connectés.

## Déploiement Railway
1. Crée un dépôt GitHub privé et téléverse le contenu de ce ZIP (pas le ZIP lui-même).
2. Dans Railway, crée un projet depuis ce dépôt.
3. Dans **Variables**, ajoute `DASHBOARD_PASSWORD` avec un mot de passe fort.
4. Ajoute un **Volume** et monte-le sur `/data`.
5. Ajoute la variable `WHATSAPP_AUTH_PATH=/data/whatsapp-session`.
6. Railway détectera `railway.json` et lancera `npm start`.
7. Ouvre le domaine Railway généré et connecte-toi. Scanne le QR.

Si Chromium/Puppeteer échoue dans le runtime Nixpacks, utilise le Dockerfile fourni en choisissant le build Dockerfile dans les paramètres Railway. Le conteneur inclut Chromium.

## Données
- Les contacts sauvegardés sont dans `data/contacts.json`.
- La session WhatsApp doit rester sur le volume persistant `/data`.
- Ne publie jamais `.env`, les fichiers de session ou les données de contacts dans un dépôt public.

## Fonctions et limites
- Les nouveaux contacts sont enregistrés quand ils t'envoient un message direct.
- Import des contacts associés aux conversations disponibles.
- Recherche simple dans les derniers messages chargés de chats.
- Envoi individuel à une sélection, avec délai et confirmation.
- Demande d'ajout au groupe; les restrictions WhatsApp et paramètres de confidentialité peuvent empêcher certaines invitations.
- Ce MVP n'envoie pas automatiquement d'annonce à tous les contacts et ne contourne pas les protections WhatsApp.
