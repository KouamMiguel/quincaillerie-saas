// Parcours de bout en bout (phase 1) : commerçant + Super Admin, sur mobile et ordinateur.
// Prérequis : app servie (npm run build && npx serve out), deux comptes de test confirmés
// (E2E_MERCHANT_EMAIL sans boutique ou avec la boutique créée par ce test, E2E_ADMIN_EMAIL dans platform_admins),
// E2E_PASSWORD commun. Lancer : node tests/e2e/parcours-phase1.cjs
// À utiliser sur un projet de test : le script enregistre un paiement et une suspension.
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://localhost:4173';
const REF = 'E2E-TEST-' + Date.now();
const SHOTS = process.env.E2E_SHOTS || 'test-results';
require('fs').mkdirSync(SHOTS, { recursive: true });
const log = (...a) => console.log('•', ...a);
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // 1. Accueil + tarifs depuis la base
  await page.goto(BASE + '/');
  await page.getByText('7 500 FCFA').first().waitFor({ timeout: 15000 });
  log('Accueil : tarifs chargés depuis Supabase');
  await page.screenshot({ path: SHOTS + '/01-accueil.png', fullPage: false });

  // 2. Connexion commerçant -> onboarding
  await page.goto(BASE + '/connexion/');
  await page.getByLabel('Adresse email').fill(process.env.E2E_MERCHANT_EMAIL);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL(/\/(demarrage|app)\/$/, { timeout: 15000 });
  if (page.url().includes('demarrage')) {
  log('Connexion OK -> /demarrage');
  await page.getByLabel('Nom de la quincaillerie').fill('Quincaillerie Test E2E');
  await page.getByLabel('Ville').fill('Douala');
  await page.getByLabel('Quartier / adresse').fill('Akwa');
  await page.screenshot({ path: SHOTS + '/02-demarrage.png' });
  await page.getByRole('button', { name: 'Créer ma quincaillerie' }).click();
  await page.waitForURL('**/app/**', { timeout: 15000 });
  await page.getByText('Votre quincaillerie est créée').waitFor({ timeout: 15000 });
  log('Boutique créée, tableau de bord affiché');
  } else { log('Connexion OK -> /app (boutique déjà créée au passage précédent)'); await page.getByText('Votre parcours de démarrage').waitFor({ timeout: 15000 }); }
  await page.screenshot({ path: SHOTS + '/03-tableau-de-bord.png', fullPage: true });

  // 3. Paramètres : modifier le téléphone + logo
  await page.goto(BASE + '/app/parametres/');
  await page.getByLabel('Téléphone', { exact: true }).fill('690 11 22 33');
  await page.getByRole('button', { name: 'Enregistrer' }).first().click();
  await page.getByText('Informations enregistrées.').waitFor({ timeout: 10000 });
  log('Paramètres enregistrés');
  await page.locator('input[type=file]').setInputFiles('public/icons/icon-512.png');
  await page.getByText('Logo mis à jour.').waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Changer' }).waitFor({ timeout: 10000 });
  log('Logo affiché après envoi');
  log('Logo envoyé dans Supabase Storage');
  // Limite de points de vente (offre Découverte : 1)
  const addBtn = page.getByRole('button', { name: 'Ajouter', exact: true });
  log('Bouton Ajouter magasin désactivé (limite atteinte) :', await addBtn.isDisabled());
  await page.screenshot({ path: SHOTS + '/04-parametres.png', fullPage: true });

  // 4. Module à venir : message honnête
  await page.goto(BASE + '/app/produits/');
  await page.getByText('Module en cours de développement').waitFor();
  log('Module Produits : état « en cours de développement » affiché');

  // 5. Abonnement
  await page.goto(BASE + '/app/abonnement/');
  await page.getByRole('heading', { name: 'Offre actuelle' }).waitFor();
  await page.getByText('Essai gratuit démarré').waitFor({ timeout: 10000 });
  await page.screenshot({ path: SHOTS + '/05-abonnement.png', fullPage: true });
  log('Page abonnement OK');

  // 6. Commerçant ne peut pas ouvrir /admin
  await page.goto(BASE + '/admin/');
  await page.waitForURL('**/app/', { timeout: 15000 });
  log('Accès /admin refusé au commerçant -> renvoyé vers /app');

  // 7. Super Admin
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  const adm = await ctx2.newPage();
  adm.on('pageerror', e => errors.push('admin pageerror: ' + e.message));
  await adm.goto(BASE + '/connexion/');
  await adm.getByLabel('Adresse email').fill(process.env.E2E_ADMIN_EMAIL);
  await adm.getByLabel('Mot de passe').fill(process.env.E2E_PASSWORD);
  await adm.getByRole('button', { name: 'Se connecter' }).click();
  await adm.waitForURL('**/admin/', { timeout: 15000 });
  await adm.getByText('Encaissé ce mois').waitFor({ timeout: 15000 });
  log('Super Admin : vue d\'ensemble');
  await adm.goto(BASE + '/admin/boutiques/');
  await adm.getByText('Quincaillerie Test E2E').first().waitFor({ timeout: 15000 });
  await adm.screenshot({ path: SHOTS + '/06-admin-boutiques.png' });
  await adm.getByRole('link', { name: /Gérer/ }).first().click();
  await adm.waitForURL('**/admin/boutique/**');
  await adm.getByRole('button', { name: 'Enregistrer un paiement' }).click();
  await adm.getByLabel('Référence de la transaction').fill(REF);
  await adm.getByRole('button', { name: 'Confirmer' }).click();
  await adm.getByText('Enregistrer un paiement : effectué').waitFor({ timeout: 15000 });
  await adm.getByText(REF, { exact: false }).first().waitFor({ timeout: 10000 });
  log('Paiement 7 500 FCFA enregistré -> abonnement prolongé');
  await adm.getByRole('button', { name: 'Suspendre 30 jours' }).click();
  await adm.getByLabel('Motif (obligatoire)').fill('Test de suspension');
  await adm.getByRole('button', { name: 'Confirmer' }).click();
  await adm.getByText('Suspendue jusqu').waitFor({ timeout: 15000 });
  log('Suspension 30 jours OK');
  await adm.screenshot({ path: SHOTS + '/07-admin-boutique.png', fullPage: true });

  // 8. Commerçant voit la suspension (lecture seule)
  await page.goto(BASE + '/app/');
  await page.getByText(/Boutique suspendue/).first().waitFor({ timeout: 15000 });
  log('Commerçant : bandeau « Boutique suspendue » affiché');
  await page.screenshot({ path: SHOTS + '/08-commercant-suspendu.png' });

  await adm.getByRole('button', { name: 'Réactiver' }).click();
  await adm.getByRole('button', { name: 'Confirmer' }).click();
  await adm.getByText('Réactiver : effectué').waitFor({ timeout: 15000 });
  log('Réactivation OK');
  await adm.goto(BASE + '/admin/');
  await adm.getByText('Encaissé ce mois').waitFor();
  await adm.waitForTimeout(800);
  await adm.screenshot({ path: SHOTS + '/09-admin-vue.png', fullPage: true });

  // Nettoyage : le commerçant retire son logo (supprime le fichier du stockage)
  await page.goto(BASE + '/app/parametres/');
  await page.getByRole('button', { name: 'Retirer' }).click();
  await page.getByText('Logo retiré.').waitFor({ timeout: 15000 });
  log('Logo retiré (fichier supprimé du stockage)');
  console.log('\nErreurs navigateur :', errors.length ? errors : 'aucune');
  await browser.close();
})().catch(e => { console.error('ÉCHEC :', e.message); process.exit(1); });
