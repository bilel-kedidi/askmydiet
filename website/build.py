#!/usr/bin/env python3
"""Generates the static site (index.html, privacy/, terms/, support/, delete-account/, 404.html) from the text below.
Run `python3 build.py` after editing; the generated HTML is committed so the site can be deployed without a build step.
Placeholders to fill in are written as todo("...") and shown highlighted; `python3 build.py --check` fails while any remain."""
import sys, pathlib, html

ROOT = pathlib.Path(__file__).parent
SITE = "https://askmydiet.com"
UPDATED = {"en": "Last updated: 5 November 2026", "fr": "Dernière mise à jour : 5 novembre 2026"}
TERMS_UPDATED = {"en": "Last updated: 28 November 2026", "fr": "Dernière mise à jour : 28 novembre 2026"}
TODOS = []
PLAY_URL = "https://play.google.com/store/apps/details?id=com.askmydiet.app"


def todo(text):
    TODOS.append(text)
    return f'<mark class="todo">[{html.escape(text)}]</mark>'


def bi(en, fr):
    return f'<div class="lang" lang="en">{en}</div>\n<div class="lang" lang="fr" hidden>{fr}</div>'


NAV = bi(
    '<a href="/#features">Features</a><a class="hide-sm" href="/#nutritionists">Nutritionists</a><a href="/support/">Support</a>',
    '<a href="/#features">Fonctions</a><a class="hide-sm" href="/#nutritionists">Nutritionnistes</a><a href="/support/">Aide</a>',
).replace('<div class="lang"', '<span class="lang"').replace("</div>", "</span>")

FOOTER = bi(
    '<div>© 2026 Ask My Diet. <a href="/privacy/">Privacy Policy</a><a href="/terms/">Terms of Use</a><a href="/support/">Support</a><a href="/delete-account/">Delete your account</a></div>',
    '<div>© 2026 Ask My Diet. <a href="/privacy/">Confidentialité</a><a href="/terms/">Conditions d\'utilisation</a><a href="/support/">Aide</a><a href="/delete-account/">Supprimer mon compte</a></div>',
)


def page(path, title_en, title_fr, desc_en, desc_fr, body, canonical, robots="index,follow"):
    out = f'''<!doctype html>
<html lang="en" data-title-en="{html.escape(title_en)}" data-title-fr="{html.escape(title_fr)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title_en)}</title>
<meta name="description" content="{html.escape(desc_en)}">
<meta name="robots" content="{robots}">
<meta name="theme-color" content="#047857">
<link rel="canonical" href="{SITE}{canonical}">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32.png">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Ask My Diet">
<meta property="og:title" content="{html.escape(title_en)}">
<meta property="og:description" content="{html.escape(desc_en)}">
<meta property="og:url" content="{SITE}{canonical}">
<meta property="og:image" content="{SITE}/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/assets/style.css?v=2">
</head>
<body>
<header class="site"><div class="wrap">
  <a class="brand" href="/"><img src="/assets/icon-512.png" width="34" height="34" alt="">Ask My Diet</a>
  <nav class="main">{NAV}<span class="langs" role="group" aria-label="Language"><button data-lang="en" aria-pressed="true">EN</button><button data-lang="fr" aria-pressed="false">FR</button></span></nav>
</div></header>
{body}
<footer class="site"><div class="wrap">{FOOTER}</div></footer>
<script src="/assets/site.js" defer></script>
</body>
</html>
'''
    target = ROOT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(out)


def doc(title_en, title_fr, en, fr, updated=None):
    updated = updated or UPDATED
    return f'<main class="doc"><div class="wrap narrow">\n{bi(f"<h1>{title_en}</h1><p class=updated>{updated['en']}</p>{en}", f"<h1>{title_fr}</h1><p class=updated>{updated['fr']}</p>{fr}")}\n</div></main>'


# ---------------------------------------------------------------- landing
HERO_EN = f'''<h1>Your AI diet and fitness coach</h1>
<p class="lead">Tell it what you ate, snap a photo of your plate, and get a plan that fits your goal. Calories, protein, carbs and fat, in your own language.</p>
<div class="badges"><span class="badge"><small>Download on the</small><strong>App Store</strong><small>Coming soon</small></span><a class="badge" href="{PLAY_URL}"><small>Get it on</small><strong>Google Play</strong></a></div>'''
HERO_FR = f'''<h1>Ton coach IA nutrition et sport</h1>
<p class="lead">Dis-lui ce que tu as mangé, prends ton assiette en photo, et reçois un plan adapté à ton objectif. Calories, protéines, glucides et lipides, dans ta langue.</p>
<div class="badges"><span class="badge"><small>Télécharger sur l'</small><strong>App Store</strong><small>Bientôt disponible</small></span><a class="badge" href="{PLAY_URL}"><small>Disponible sur</small><strong>Google Play</strong></a></div>'''

PHONE_EN = '<div class="bubble me">I had 250 g of tagine for lunch</div><div class="bubble coach">Logged: about 520 kcal, 32 g protein. Nice! Want a lighter dinner idea?</div><div class="meter"><b>Calories</b><div class="bar"><i style="width:65%"></i></div>1,250 / 1,911 kcal</div>'
PHONE_FR = '<div class="bubble me">J\'ai mangé 250 g de tajine ce midi</div><div class="bubble coach">C\'est noté : environ 520 kcal, 32 g de protéines. Super ! Une idée de dîner léger ?</div><div class="meter"><b>Calories</b><div class="bar"><i style="width:65%"></i></div>1 250 / 1 911 kcal</div>'


def card(ico, h, p):
    return f'<div class="card"><div class="ico" aria-hidden="true">{ico}</div><h3>{h}</h3><p>{p}</p></div>'


FEATURES_EN = "".join([
    card("💬", "A coach that talks like a person", "Chat in plain words. Say what you ate or did and it is logged for you, and you get a concrete next step, not a lecture."),
    card("📸", "Photo, text and barcode", "Snap a meal, describe it, or scan a packaged food. Get calories and protein, carbs and fat, and adjust before saving."),
    card("🎯", "A safe plan for your goal", "Lose, maintain or gain weight with a pace you choose and a target that never goes below a safe minimum."),
    card("📊", "Macros and daily details", "Tap your calories to see every meal and how protein, carbs and fat add up against your targets."),
    card("⏰", "Reminders and water", "Meal, workout, weigh-in and water reminders at the times that suit you."),
    card("⌚", "Apple Health and Health Connect", "Optionally bring in steps, workouts and weight so you do not log them twice. Never used for ads."),
])
FEATURES_FR = "".join([
    card("💬", "Un coach qui parle comme une vraie personne", "Écris simplement. Dis ce que tu as mangé ou fait, c'est noté pour toi, et tu reçois une prochaine étape concrète, pas un sermon."),
    card("📸", "Photo, texte et code-barres", "Photographie un repas, décris-le ou scanne un produit. Obtiens les calories, protéines, glucides et lipides, et ajuste avant d'enregistrer."),
    card("🎯", "Un plan sûr pour ton objectif", "Perdre, maintenir ou prendre du poids, à un rythme que tu choisis, avec une cible qui ne descend jamais sous un minimum sûr."),
    card("📊", "Macros et détail du jour", "Touche tes calories pour voir chaque repas et le total protéines, glucides et lipides par rapport à tes cibles."),
    card("⏰", "Rappels et eau", "Rappels de repas, de séance, de pesée et d'eau aux heures qui te conviennent."),
    card("⌚", "Apple Santé et Health Connect", "En option, importe tes pas, séances et ton poids pour ne pas tout saisir deux fois. Jamais utilisé pour la publicité."),
])

LANDING = f'''<main>
<section class="hero"><div class="wrap">
  <div>{bi(HERO_EN, HERO_FR)}</div>
  <div class="phone" aria-hidden="true">{bi(PHONE_EN, PHONE_FR)}</div>
</div></section>
<section id="features"><div class="wrap">
{bi('<h2>Everything you need, nothing you do not</h2><p class="sub">A calm, simple app that does the logging for you.</p><div class="grid">' + FEATURES_EN + '</div>',
    '<h2>Tout ce qu\'il faut, rien de superflu</h2><p class="sub">Une app simple et sereine qui fait la saisie à ta place.</p><div class="grid">' + FEATURES_FR + '</div>')}
</div></section>
<section class="alt"><div class="wrap">
{bi('<h2>Built to be safe</h2><p class="sub">Weight is personal. The coach is designed with that in mind.</p><div class="grid">'
    + card("🛡️", "Safe limits", "Calorie targets never go below a safe minimum, and fast weight loss is discouraged.")
    + card("🤝", "No shaming", "No guilt, no lectures. One off day does not define your week.")
    + card("💚", "Wellbeing mode", "If you share signs of distress or disordered eating, the app stops talking numbers and points you to real help.")
    + '</div><p class="sub" style="margin-top:20px">Ask My Diet is not a medical service and does not replace a doctor or dietitian.</p>',
    '<h2>Conçu pour être sûr</h2><p class="sub">Le poids est un sujet personnel. Le coach est pensé en conséquence.</p><div class="grid">'
    + card("🛡️", "Limites sûres", "Les cibles de calories ne descendent jamais sous un minimum sûr, et une perte de poids rapide est déconseillée.")
    + card("🤝", "Sans culpabilisation", "Pas de reproches, pas de sermons. Un écart ne définit pas ta semaine.")
    + card("💚", "Mode bien-être", "Si tu évoques une détresse ou des troubles alimentaires, l'app arrête de parler chiffres et t'oriente vers une vraie aide.")
    + '</div><p class="sub" style="margin-top:20px">Ask My Diet n\'est pas un service médical et ne remplace pas un médecin ou un diététicien.</p>')}
</div></section>
<section><div class="wrap">
{bi('<h2>In your language</h2><p class="sub">The app and the coach follow your phone.</p><p><span class="pill">English</span><span class="pill">Français</span><span class="pill">Українська</span><span class="pill">Deutsch</span><span class="pill">Español</span><span class="pill">Italiano</span><span class="pill">Türkçe</span></p>',
    '<h2>Dans ta langue</h2><p class="sub">L\'app et le coach suivent la langue de ton téléphone.</p><p><span class="pill">English</span><span class="pill">Français</span><span class="pill">Українська</span><span class="pill">Deutsch</span><span class="pill">Español</span><span class="pill">Italiano</span><span class="pill">Türkçe</span></p>')}
</div></section>
<section class="alt"><div class="wrap">
{bi('<h2>Your data stays yours</h2><p class="sub">Meal photos are private. You can delete your chat, or your whole account, at any time from the app. We do not sell your data, and health data is never used for advertising. Read the <a href="/privacy/">Privacy Policy</a>.</p>',
    '<h2>Tes données t\'appartiennent</h2><p class="sub">Les photos de repas sont privées. Tu peux supprimer ta discussion, ou tout ton compte, à tout moment depuis l\'app. Nous ne vendons pas tes données, et les données de santé ne servent jamais à la publicité. Lis la <a href="/privacy/">politique de confidentialité</a>.</p>')}
</div></section>
<section id="nutritionists"><div class="wrap">
{bi('<h2>For nutritionists</h2><p class="sub">Invite clients with a QR code and follow their meals, weight, waist, workouts and activity in one place. Your client\'s chat with the coach stays private, and they can unlink at any time.</p><p><a class="btn" href="https://app.askmydiet.com/pro">Open the nutritionist area</a></p>',
    '<h2>Pour les nutritionnistes</h2><p class="sub">Invitez vos clients avec un QR code et suivez leurs repas, poids, tour de taille, séances et activité au même endroit. La discussion du client avec le coach reste privée, et il peut se délier à tout moment.</p><p><a class="btn" href="https://app.askmydiet.com/pro">Ouvrir l\'espace nutritionniste</a></p>')}
</div></section>
<section class="alt"><div class="wrap">
{bi('<h2>Start free</h2><p class="sub">The free plan covers logging, your plan, water, weight and reminders, plus a few coach messages and calorie estimates a day. Premium adds many more messages and estimates, personalised check-ins and no ads.</p>',
    '<h2>Commence gratuitement</h2><p class="sub">L\'offre gratuite couvre le suivi, ton plan, l\'eau, le poids et les rappels, plus quelques messages au coach et estimations de calories par jour. Premium ajoute beaucoup plus de messages et d\'estimations, des messages de suivi personnalisés et supprime les pubs.</p>')}
</div></section>
</main>'''

page("index.html", "Ask My Diet: your AI diet and fitness coach", "Ask My Diet : ton coach IA nutrition et sport",
     "An AI diet and fitness coach. Log meals by text, photo or barcode, track calories, protein, carbs and fat, and follow a safe plan for your goal.",
     "Un coach IA nutrition et sport.", LANDING, "/")

# ---------------------------------------------------------------- privacy
CONTACT = '<a href="mailto:privacy@askmydiet.com">privacy@askmydiet.com</a>'
CONTROLLER_FR = "Kaizen Talent Labs Ltd, société privée à responsabilité limitée par actions immatriculée en Angleterre et au Pays de Galles, siège social : 65 London Wall, Londres EC2M 5TU, Royaume-Uni"
CONTROLLER = "Kaizen Talent Labs Ltd, a private company limited by shares registered in England and Wales, registered office: 65 London Wall, London EC2M 5TU, United Kingdom"

PRIVACY_EN = f'''
<div class="notice"><b>Short version.</b> We collect what you enter (meals, weight, goals) to run your plan and coach. We send your messages and photos to an AI provider to write replies and estimates. We do not sell your data, and your health data is never used for advertising. You can delete your chat or your whole account in the app.</div>

<h2>1. Who we are</h2>
<p>Ask My Diet (the "app") is run by {CONTROLLER} ("we"). We are the controller of your personal data. Contact: {CONTACT}.</p>

<h2>2. What we collect</h2>
<table>
<tr><th>Data</th><th>Why</th></tr>
<tr><td>Account: email, password (stored hashed), name, language, time zone, units</td><td>Create and secure your account, send password and confirmation emails, show the app in your language</td></tr>
<tr><td>Profile: sex, birth date, height, weight, goal, activity level, calorie target</td><td>Compute a safe calorie target and plan</td></tr>
<tr><td>Logs: meals (with calories and macros), meal photos, foods you save, progress photos, weigh-ins, waist, workouts, water, reminders</td><td>Show your progress and run the coach</td></tr>
<tr><td>Coach chat messages and the actions the coach takes</td><td>Answer you and log what you tell it</td></tr>
<tr><td>Health data from Apple Health or Health Connect (steps, workouts, weight) if you connect it</td><td>Show your activity and save weigh-ins; shared with the coach only if you switch that on</td></tr>
<tr><td>Subscription status (from the App Store or Google Play via RevenueCat)</td><td>Give you the Premium plan</td></tr>
<tr><td>Device push token, app version, platform</td><td>Send reminders and a notice before your free trial ends, check the app is supported</td></tr>
<tr><td>Crash and error reports (no personal content)</td><td>Fix bugs</td></tr>
<tr><td>If you link a nutritionist: that link and the data below</td><td>Let them follow you</td></tr>
</table>
<p>Health and weight data are "special category" data. We process them only to provide the features you use, on the basis of your explicit consent, which you give when you enter or connect them and can withdraw at any time by deleting the data or your account.</p>

<h2>3. Who receives it</h2>
<ul>
<li><b>AI provider (Anthropic).</b> Your coach messages, the context needed to answer (goal, recent meals, plan) and meal photos or descriptions are sent to Anthropic to write replies and calorie estimates. Your steps and workouts are included only if you turn on "Share activity with the coach". Under the provider's commercial terms this content is not used to train its models.</li>
<li><b>Hosting and database</b> provider: OVHcloud, France.</li>
<li><b>Expo</b> (push notifications), <b>RevenueCat</b> (subscriptions), <b>Sentry</b> (crash reports, no personal content), the App Store and Google Play (payments).</li>
<li><b>Open Food Facts.</b> If you scan a barcode, the phone sends only the barcode number to openfoodfacts.org.</li>
<li><b>Your nutritionist,</b> only if you link one with their invite: they can see your meals, weight, waist, workouts and activity. Your chat with the coach stays private. You can unlink at any time.</li>
<li><b>Authorities</b> when the law requires it.</li>
</ul>
<p>We do not sell your data. Free-plan users may see ads. Ads are not personalised with your health, weight, goals, meals or coach messages, and no ads are shown while Apple Health or Health Connect is connected or while the app is in wellbeing mode.</p>

<h2>4. International transfers</h2>
<p>Some providers (for example the AI provider) are in the United States. Where required, transfers rely on the European Commission's standard contractual clauses or an adequacy decision.</p>

<h2>5. How long we keep it</h2>
<p>Until you delete it. Deleting your account permanently removes your profile, logs, photos, chat and links. You can also delete only your coach chat, any meal, or disconnect Health to delete what was imported from it. Backups are overwritten within 30 days. We may keep minimal records the law requires, such as billing data held by the stores.</p>

<h2>6. Your rights</h2>
<p>You can access, correct, delete, restrict or export your data, object to processing, and withdraw consent. Most of this is possible in the app (edit profile, delete meals, delete chat, export your data as a file, delete account). For anything else, email {CONTACT}; we answer within one month. You can complain to your data protection authority (the Information Commissioner's Office (ICO) in the UK, or your local authority).</p>

<h2>7. Security</h2>
<p>Data is sent over HTTPS, passwords are hashed, meal and progress photos are private to your account and access is limited. No system is perfectly secure; tell us at {CONTACT} if you find a problem.</p>

<h2>8. Age</h2>
<p>The app is for people aged 18 or over. We do not knowingly collect data from children.</p>

<h2>9. Not medical advice</h2>
<p>The coach gives general information, not medical advice, diagnosis or treatment. If you are struggling with food, mood or your body, please talk to a doctor or a support service.</p>

<h2>10. Changes</h2>
<p>If we change this policy in a way that matters, we will tell you in the app before it applies. The date above shows the latest version.</p>
'''

PRIVACY_FR = f'''
<div class="notice"><b>En bref.</b> Nous collectons ce que tu saisis (repas, poids, objectifs) pour faire fonctionner ton plan et le coach. Nous envoyons tes messages et photos à un fournisseur d'IA pour rédiger les réponses et les estimations. Nous ne vendons pas tes données, et tes données de santé ne servent jamais à la publicité. Tu peux supprimer ta discussion ou tout ton compte dans l'app.</div>

<h2>1. Qui sommes-nous</h2>
<p>Ask My Diet (l'« app ») est exploitée par {CONTROLLER_FR} (« nous »). Nous sommes responsable du traitement de tes données personnelles. Contact : {CONTACT}.</p>

<h2>2. Ce que nous collectons</h2>
<table>
<tr><th>Données</th><th>Pourquoi</th></tr>
<tr><td>Compte : e-mail, mot de passe (stocké haché), nom, langue, fuseau horaire, unités</td><td>Créer et sécuriser ton compte, envoyer les e-mails de mot de passe et de confirmation, afficher l'app dans ta langue</td></tr>
<tr><td>Profil : sexe, date de naissance, taille, poids, objectif, niveau d'activité, cible calorique</td><td>Calculer une cible calorique et un plan sûrs</td></tr>
<tr><td>Suivi : repas (avec calories et macros), photos de repas, aliments enregistrés, photos de progression, pesées, tour de taille, séances, eau, rappels</td><td>Afficher ta progression et faire fonctionner le coach</td></tr>
<tr><td>Messages de la discussion avec le coach et actions qu'il effectue</td><td>Te répondre et noter ce que tu lui dis</td></tr>
<tr><td>Données de santé d'Apple Santé ou Health Connect (pas, séances, poids) si tu les connectes</td><td>Afficher ton activité et enregistrer tes pesées ; partagées avec le coach seulement si tu l'actives</td></tr>
<tr><td>Statut d'abonnement (de l'App Store ou Google Play via RevenueCat)</td><td>T'accorder l'offre Premium</td></tr>
<tr><td>Jeton de notification, version de l'app, plateforme</td><td>Envoyer les rappels et un message avant la fin de l'essai gratuit, vérifier que l'app est prise en charge</td></tr>
<tr><td>Rapports de plantage et d'erreur (sans contenu personnel)</td><td>Corriger les bugs</td></tr>
<tr><td>Si tu te lies à un nutritionniste : ce lien et les données ci-dessous</td><td>Lui permettre de te suivre</td></tr>
</table>
<p>Les données de santé et de poids sont des données « sensibles ». Nous ne les traitons que pour fournir les fonctions que tu utilises, sur la base de ton consentement explicite, que tu donnes en les saisissant ou en les connectant et que tu peux retirer à tout moment en supprimant les données ou ton compte.</p>

<h2>3. Qui les reçoit</h2>
<ul>
<li><b>Fournisseur d'IA (Anthropic).</b> Tes messages au coach, le contexte nécessaire pour répondre (objectif, repas récents, plan) et les photos ou descriptions de repas lui sont envoyés pour rédiger les réponses et les estimations de calories. Tes pas et séances ne sont inclus que si tu actives « Partager l'activité avec le coach ». Selon les conditions commerciales du fournisseur, ce contenu n'est pas utilisé pour entraîner ses modèles.</li>
<li><b>Hébergeur et base de données</b> : OVHcloud, France.</li>
<li><b>Expo</b> (notifications), <b>RevenueCat</b> (abonnements), <b>Sentry</b> (rapports de plantage, sans contenu personnel), l'App Store et Google Play (paiements).</li>
<li><b>Open Food Facts.</b> Si tu scannes un code-barres, le téléphone envoie uniquement le numéro du code-barres à openfoodfacts.org.</li>
<li><b>Ton nutritionniste,</b> seulement si tu te lies à lui avec son invitation : il voit tes repas, ton poids, ton tour de taille, tes séances et ton activité. Ta discussion avec le coach reste privée. Tu peux te délier à tout moment.</li>
<li><b>Les autorités</b> lorsque la loi l'exige.</li>
</ul>
<p>Nous ne vendons pas tes données. Les utilisateurs de l'offre gratuite peuvent voir des publicités. Elles ne sont pas personnalisées avec ta santé, ton poids, tes objectifs, tes repas ou tes messages au coach, et aucune publicité n'est affichée tant qu'Apple Santé ou Health Connect est connecté ou que l'app est en mode bien-être.</p>

<h2>4. Transferts hors de l'UE</h2>
<p>Certains prestataires (par exemple le fournisseur d'IA) sont aux États-Unis. Lorsque c'est requis, les transferts reposent sur les clauses contractuelles types de la Commission européenne ou une décision d'adéquation.</p>

<h2>5. Durée de conservation</h2>
<p>Jusqu'à ce que tu les supprimes. Supprimer ton compte efface définitivement ton profil, ton suivi, tes photos, ta discussion et tes liens. Tu peux aussi supprimer seulement ta discussion avec le coach, un repas, ou déconnecter la santé pour supprimer ce qui en a été importé. Les sauvegardes sont écrasées sous 30 jours. Nous pouvons conserver les enregistrements minimaux exigés par la loi, comme les données de facturation détenues par les stores.</p>

<h2>6. Tes droits</h2>
<p>Tu peux accéder à tes données, les corriger, les supprimer, les limiter ou les exporter, t'opposer au traitement et retirer ton consentement. La plupart de ces actions sont possibles dans l'app (modifier le profil, supprimer des repas, supprimer la discussion, exporter tes données dans un fichier, supprimer le compte). Pour le reste, écris à {CONTACT} ; nous répondons sous un mois. Tu peux saisir ton autorité de protection des données (the Information Commissioner's Office (ICO) in the UK, or your local authority).</p>

<h2>7. Sécurité</h2>
<p>Les données transitent en HTTPS, les mots de passe sont hachés, les photos de repas et de progression sont privées et les accès sont limités. Aucun système n'est parfaitement sûr ; signale-nous tout problème à {CONTACT}.</p>

<h2>8. Âge</h2>
<p>L'app est réservée aux personnes de 18 ans ou plus. Nous ne collectons pas sciemment de données d'enfants.</p>

<h2>9. Pas un avis médical</h2>
<p>Le coach donne des informations générales, pas d'avis médical, de diagnostic ni de traitement. Si tu as du mal avec l'alimentation, le moral ou ton corps, parles-en à un médecin ou à un service d'écoute.</p>

<h2>10. Modifications</h2>
<p>Si nous modifions cette politique de façon importante, nous te le dirons dans l'app avant son application. La date ci-dessus indique la dernière version.</p>
'''

page("privacy/index.html", "Privacy Policy – Ask My Diet", "Politique de confidentialité – Ask My Diet",
     "How Ask My Diet collects, uses and protects your data.", "How Ask My Diet collects, uses and protects your data.",
     doc("Privacy Policy", "Politique de confidentialité", PRIVACY_EN, PRIVACY_FR), "/privacy/")

# ---------------------------------------------------------------- terms
SUP = '<a href="mailto:support@askmydiet.com">support@askmydiet.com</a>'
TERMS_EN = f'''
<div class="notice warn"><b>Not medical advice.</b> Ask My Diet gives general diet and fitness information. It is not a doctor or a dietitian. If you have a medical condition, are pregnant, take medication, or have or suspect an eating disorder, talk to a professional first. If you are in danger, call your local emergency number.</div>

<h2>1. Agreement</h2>
<p>These terms are between you and {CONTROLLER} ("we"). By creating an account or using the app you accept them and our <a href="/privacy/">Privacy Policy</a>.</p>

<h2>2. Who can use it</h2>
<p>You must be 18 or older. Provide accurate information, keep your password safe, and tell us if you think your account was accessed by someone else.</p>

<h2>3. What the service does</h2>
<p>The app helps you log food, activity and weight, suggests calorie targets and plans, and lets you chat with an AI coach. Calorie and macro figures for photos and descriptions are estimates and can be wrong. The coach is an AI: it can make mistakes, so check anything that matters. The app may refuse targets it considers unsafe, such as calorie targets below a safe minimum.</p>

<h2>4. Using the app responsibly</h2>
<ul><li>Do not use the app for anything unlawful, to harm others, or to try to break or overload it.</li>
<li>Do not use it to pursue extreme weight loss. We may limit or stop features if we think your wellbeing is at risk.</li>
<li>Do not share your account or resell the service.</li></ul>

<h2>5. Your health and your choices</h2>
<p>You decide what you eat, how long you fast and how much you exercise, and you are responsible for those choices. Calorie figures, targets, fasting timers, challenges and coach replies are general information and estimates, not a diagnosis or a treatment plan, and they may not suit you. Stop and get medical help if you feel unwell, dizzy or faint, or if you lose weight faster than about 1 kg a week.</p>
<p>The app includes some safety limits: it will not set a calorie target below a safe minimum, it encourages you to eat more when a day's log is very low, and when it sees signs of distress it switches to a gentler mode that limits fasting and stricter plans. These limits are not a medical service and can miss things, so do not rely on them to keep you safe. If you have or think you may have an eating disorder, please use the app only with the support of a professional.</p>

<h2>6. Plans, payments and cancelling</h2>
<p>The Free plan has daily limits. Premium is a subscription bought through the App Store or Google Play, billed by them to your store account and renewed automatically unless you cancel at least 24 hours before the period ends. Prices and any free trial are shown before you buy. Manage or cancel in your store account settings; refunds follow the store's policy. When Premium ends you keep your data and move to the Free plan.</p>

<h2>7. Your content</h2>
<p>Your meals, photos, messages and other data remain yours. You give us permission to store and process them to provide the service, including sending them to our AI provider as described in the Privacy Policy.</p>

<h2>8. Nutritionists</h2>
<p>If you link a nutritionist, they can see the data described in the Privacy Policy, and may be given Premium access while linked. You can unlink in the app at any time. Nutritionists are independent professionals, not employees or advisers of ours.</p>

<h2>9. Ending</h2>
<p>You can delete your account in the app at any time (<a href="/delete-account/">how</a>). We may suspend or close accounts that break these terms, with notice where we reasonably can.</p>

<h2>10. Our responsibility</h2>
<p>The service is provided "as is". To the extent the law allows, we are not liable for any harm, loss or damage that results from your own choices about eating, fasting, exercise or weight, from relying on estimates or coach replies, or from not seeking medical advice, nor for indirect losses. Nothing here limits liability that cannot be limited by law, including for death or personal injury caused by our negligence, or your rights as a consumer.</p>

<h2>11. Changes and law</h2>
<p>We may update these terms and will tell you in the app before important changes apply. These terms are governed by the law of England and Wales, and the courts of England and Wales have jurisdiction, without removing the protection of mandatory consumer law in your country.</p>

<h2>12. Contact</h2>
<p>{SUP}</p>
'''
TERMS_FR = f'''
<div class="notice warn"><b>Pas un avis médical.</b> Ask My Diet donne des informations générales sur la nutrition et le sport. Ce n'est ni un médecin ni un diététicien. Si tu as une maladie, es enceinte, prends un traitement, ou as ou penses avoir un trouble alimentaire, parles-en d'abord à un professionnel. Si tu es en danger, appelle le numéro d'urgence de ton pays.</div>

<h2>1. Accord</h2>
<p>Ces conditions sont conclues entre toi et {CONTROLLER_FR} (« nous »). En créant un compte ou en utilisant l'app, tu les acceptes ainsi que notre <a href="/privacy/">politique de confidentialité</a>.</p>

<h2>2. Qui peut utiliser le service</h2>
<p>Tu dois avoir 18 ans ou plus. Donne des informations exactes, garde ton mot de passe en sécurité et préviens-nous si tu penses que quelqu'un d'autre a accédé à ton compte.</p>

<h2>3. Ce que fait le service</h2>
<p>L'app t'aide à noter ton alimentation, ton activité et ton poids, propose des cibles caloriques et des plans, et te permet de discuter avec un coach IA. Les calories et macros des photos et descriptions sont des estimations qui peuvent être fausses. Le coach est une IA : il peut se tromper, vérifie donc ce qui compte. L'app peut refuser des cibles qu'elle juge dangereuses, comme des calories sous un minimum sûr.</p>

<h2>4. Usage responsable</h2>
<ul><li>N'utilise pas l'app pour un usage illégal, pour nuire à autrui, ni pour tenter de la casser ou de la surcharger.</li>
<li>Ne l'utilise pas pour viser une perte de poids extrême. Nous pouvons limiter ou arrêter des fonctions si nous pensons que ton bien-être est en danger.</li>
<li>Ne partage pas ton compte et ne revends pas le service.</li></ul>

<h2>5. Ta santé et tes choix</h2>
<p>C'est toi qui décides de ce que tu manges, de la durée de tes jeûnes et de ton activité physique, et tu es responsable de ces choix. Les calories, cibles, minuteurs de jeûne, défis et réponses du coach sont des informations générales et des estimations, pas un diagnostic ni un traitement, et ils peuvent ne pas te convenir. Arrête et consulte un médecin si tu te sens mal, as des vertiges ou des malaises, ou si tu perds plus d'environ 1 kg par semaine.</p>
<p>L'app comporte certaines limites de sécurité : elle ne fixe pas de cible calorique sous un minimum sûr, elle t'encourage à manger davantage quand le journal d'une journée est très bas, et lorsqu'elle détecte des signes de détresse elle passe dans un mode plus doux qui limite le jeûne et les plans plus stricts. Ces limites ne sont pas un service médical et peuvent passer à côté de certaines situations : ne compte pas sur elles pour assurer ta sécurité. Si tu as ou penses avoir un trouble alimentaire, utilise l'app uniquement avec l'accompagnement d'un professionnel.</p>

<h2>6. Offres, paiements et résiliation</h2>
<p>L'offre gratuite a des limites quotidiennes. Premium est un abonnement acheté via l'App Store ou Google Play, facturé par eux sur ton compte du store et renouvelé automatiquement sauf annulation au moins 24 heures avant la fin de la période. Les prix et l'éventuel essai gratuit sont affichés avant l'achat. Gère ou annule dans les réglages de ton compte du store ; les remboursements suivent la politique du store. Quand Premium se termine, tu gardes tes données et repasses à l'offre gratuite.</p>

<h2>7. Ton contenu</h2>
<p>Tes repas, photos, messages et autres données restent les tiens. Tu nous autorises à les stocker et les traiter pour fournir le service, y compris à les envoyer à notre fournisseur d'IA comme décrit dans la politique de confidentialité.</p>

<h2>8. Nutritionnistes</h2>
<p>Si tu te lies à un nutritionniste, il peut voir les données décrites dans la politique de confidentialité, et peut bénéficier d'un accès Premium pour toi tant que vous êtes liés. Tu peux te délier dans l'app à tout moment. Les nutritionnistes sont des professionnels indépendants, pas des employés ni des conseillers de notre part.</p>

<h2>9. Fin du service</h2>
<p>Tu peux supprimer ton compte dans l'app à tout moment (<a href="/delete-account/">comment</a>). Nous pouvons suspendre ou fermer les comptes qui enfreignent ces conditions, avec préavis lorsque c'est raisonnablement possible.</p>

<h2>10. Notre responsabilité</h2>
<p>Le service est fourni « tel quel ». Dans la mesure permise par la loi, nous ne sommes pas responsables des dommages, pertes ou préjudices résultant de tes propres choix en matière d'alimentation, de jeûne, d'activité physique ou de poids, du fait de te fier aux estimations ou aux réponses du coach, ou de ne pas consulter un médecin, ni des pertes indirectes. Rien ici ne limite une responsabilité qui ne peut pas l'être par la loi, notamment en cas de décès ou de dommage corporel causé par notre négligence, ni tes droits de consommateur.</p>

<h2>11. Modifications et droit applicable</h2>
<p>Nous pouvons mettre à jour ces conditions et te préviendrons dans l'app avant l'application des changements importants. Ces conditions sont régies par le droit anglais (Angleterre et Pays de Galles), et les tribunaux d'Angleterre et du Pays de Galles sont compétents, sans retirer la protection du droit impératif de la consommation de ton pays.</p>

<h2>12. Contact</h2>
<p>{SUP}</p>
'''
page("terms/index.html", "Terms of Use – Ask My Diet", "Conditions d'utilisation – Ask My Diet",
     "The terms for using Ask My Diet.", "The terms for using Ask My Diet.",
     doc("Terms of Use", "Conditions d'utilisation", TERMS_EN, TERMS_FR, TERMS_UPDATED), "/terms/")

# ---------------------------------------------------------------- delete account
DEL_EN = f'''
<p>You can delete your account and all your data yourself, in the app, in under a minute.</p>
<ol><li>Open Ask My Diet and sign in.</li><li>Go to <b>Settings</b>.</li><li>Scroll to the bottom and tap <b>Delete account</b>.</li><li>Confirm with <b>Delete everything</b>.</li></ol>
<h2>What is deleted</h2>
<p>Immediately and permanently: your profile, meals and photos, weigh-ins, workouts, water, reminders, coach chat, health data imported from Apple Health or Health Connect, and any link to a nutritionist. This cannot be undone.</p>
<h2>What is not</h2>
<p>An active subscription is not cancelled by deleting the account: cancel it in the App Store or Google Play subscription settings. The stores keep their own billing records. Backups are overwritten within 30 days.</p>
<h2>Can't open the app?</h2>
<p>Email {SUP} from the address you signed up with and ask us to delete your account. We reply within one month.</p>
<p>If you only want to delete the coach conversation, use <b>Settings → Delete coach chat history</b>.</p>
'''
DEL_FR = f'''
<p>Tu peux supprimer ton compte et toutes tes données toi-même, dans l'app, en moins d'une minute.</p>
<ol><li>Ouvre Ask My Diet et connecte-toi.</li><li>Va dans <b>Réglages</b>.</li><li>Descends tout en bas et touche <b>Supprimer le compte</b>.</li><li>Confirme avec <b>Tout supprimer</b>.</li></ol>
<h2>Ce qui est supprimé</h2>
<p>Immédiatement et définitivement : ton profil, tes repas et photos, tes pesées, séances, l'eau, les rappels, la discussion avec le coach, les données de santé importées d'Apple Santé ou Health Connect, et tout lien avec un nutritionniste. C'est irréversible.</p>
<h2>Ce qui ne l'est pas</h2>
<p>Un abonnement actif n'est pas résilié par la suppression du compte : résilie-le dans les réglages d'abonnement de l'App Store ou de Google Play. Les stores conservent leurs propres enregistrements de facturation. Les sauvegardes sont écrasées sous 30 jours.</p>
<h2>Tu ne peux pas ouvrir l'app ?</h2>
<p>Écris à {SUP} depuis l'adresse avec laquelle tu t'es inscrit et demande la suppression de ton compte. Nous répondons sous un mois.</p>
<p>Si tu veux seulement supprimer la discussion avec le coach, utilise <b>Réglages → Supprimer l'historique du coach</b>.</p>
'''
page("delete-account/index.html", "Delete your account – Ask My Diet", "Supprimer ton compte – Ask My Diet",
     "How to delete your Ask My Diet account and data.", "How to delete your Ask My Diet account and data.",
     doc("Delete your account", "Supprimer ton compte", DEL_EN, DEL_FR), "/delete-account/")

# ---------------------------------------------------------------- support
def q(en_q, en_a, fr_q, fr_a):
    return (f'<details><summary>{en_q}</summary><p>{en_a}</p></details>', f'<details><summary>{fr_q}</summary><p>{fr_a}</p></details>')

FAQS = [
    q("How do I log a meal?", "Tap <b>Log meal</b> on Today, then take a photo, describe it, scan a barcode, or type it. You can also just tell the coach.",
      "Comment noter un repas ?", "Touche <b>Ajouter un repas</b> sur Aujourd'hui, puis prends une photo, décris-le, scanne un code-barres ou saisis-le. Tu peux aussi simplement le dire au coach."),
    q("Are the calories exact?", "No. Photo and text estimates are approximate; you can always change the numbers before saving. Barcode scans use the product's label data.",
      "Les calories sont-elles exactes ?", "Non. Les estimations par photo ou texte sont approximatives ; tu peux toujours modifier les chiffres avant d'enregistrer. Les codes-barres utilisent les données de l'étiquette du produit."),
    q("Where do the macro targets come from?", "From your calorie target, your goal and your weight: protein is set per kilo of body weight (capped), fat is 27% of calories, and carbs fill the rest. They are a guide, not a prescription.",
      "D'où viennent les cibles de macros ?", "De ta cible calorique, de ton objectif et de ton poids : les protéines sont calculées par kilo de poids de corps (plafonnées), les lipides représentent 27 % des calories et les glucides complètent. C'est un repère, pas une prescription."),
    q("Why did the coach refuse a target?", "The app never sets calorie targets below a safe minimum or encourages very fast weight loss. If you want to eat less, talk to a doctor or dietitian first.",
      "Pourquoi le coach a-t-il refusé une cible ?", "L'app ne fixe jamais de cible sous un minimum sûr et n'encourage pas une perte de poids très rapide. Si tu veux manger moins, parles-en d'abord à un médecin ou à un diététicien."),
    q("I reached my daily limit", "The Free plan has a few coach messages and estimates a day; the counter resets at the time shown in the app. Premium raises the limits a lot.",
      "J'ai atteint ma limite du jour", "L'offre gratuite inclut quelques messages et estimations par jour ; le compteur se remet à zéro à l'heure indiquée dans l'app. Premium relève beaucoup les limites."),
    q("How do I cancel Premium?", "In your App Store or Google Play subscription settings. Premium stays active until the end of the paid period. Use <b>Restore purchases</b> in the app if it does not show after a purchase.",
      "Comment résilier Premium ?", "Dans les réglages d'abonnement de l'App Store ou de Google Play. Premium reste actif jusqu'à la fin de la période payée. Utilise <b>Restaurer les achats</b> dans l'app s'il n'apparaît pas après un achat."),
    q("I forgot my password", "On the sign-in screen tap <b>Forgot password?</b> and open the link we email you on your phone.",
      "J'ai oublié mon mot de passe", "Sur l'écran de connexion, touche <b>Mot de passe oublié ?</b> et ouvre sur ton téléphone le lien que nous t'envoyons par e-mail."),
    q("How do I delete my data?", "See <a href=\"/delete-account/\">Delete your account</a>.",
      "Comment supprimer mes données ?", "Voir <a href=\"/delete-account/\">Supprimer ton compte</a>."),
]
SUPPORT_EN = f'<p>We read every message. Email {SUP} and tell us your phone model, the app version (Settings) and what happened. Please never send your password.</p><div class="notice warn">If you are thinking about harming yourself, or you are in danger, contact your local emergency number now. <a href="https://findahelpline.com">findahelpline.com</a> lists free helplines by country.</div><h2>Common questions</h2><div class="faq">' + "".join(a for a, _ in FAQS) + "</div>"
SUPPORT_FR = f'<p>Nous lisons chaque message. Écris à {SUP} en indiquant ton modèle de téléphone, la version de l\'app (Réglages) et ce qui s\'est passé. N\'envoie jamais ton mot de passe.</p><div class="notice warn">Si tu penses à te faire du mal ou si tu es en danger, contacte dès maintenant le numéro d\'urgence de ton pays. <a href="https://findahelpline.com">findahelpline.com</a> recense des lignes d\'écoute gratuites par pays.</div><h2>Questions fréquentes</h2><div class="faq">' + "".join(b for _, b in FAQS) + "</div>"
page("support/index.html", "Support – Ask My Diet", "Aide – Ask My Diet", "Help and answers for Ask My Diet.", "Help and answers for Ask My Diet.",
     doc("Support", "Aide", SUPPORT_EN, SUPPORT_FR), "/support/")

# ---------------------------------------------------------------- 404
page("404.html", "Page not found – Ask My Diet", "Page introuvable – Ask My Diet", "Page not found.", "Page not found.",
     '<main class="doc"><div class="wrap narrow">' + bi('<h1>Page not found</h1><p><a class="btn" href="/">Back to the home page</a></p>', '<h1>Page introuvable</h1><p><a class="btn" href="/">Retour à l\'accueil</a></p>') + '</div></main>',
     "/404.html", robots="noindex")

(ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")
urls = ["/", "/privacy/", "/terms/", "/support/", "/delete-account/"]
(ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{SITE}{u}</loc></url>\n" for u in urls) + "</urlset>\n")

if "--check" in sys.argv:
    if TODOS:
        print("Still to fill in:"); [print(" -", t) for t in sorted(set(TODOS))]; sys.exit(1)
    print("No placeholders left.")
else:
    print(f"Built. {len(set(TODOS))} placeholder(s) to fill in:"); [print(" -", t) for t in sorted(set(TODOS))]
