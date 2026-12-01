# Guide des fonctions importantes — LearnXP

> **But de ce document :** comprendre les fonctions structurantes du projet, savoir où les modifier sans casser
> l'application, et préparer un oral technique.
>
> **Public :** étudiant, enseignant, correcteur ou nouveau développeur qui reprend LearnXP.
>
> **Périmètre :** les fonctions réellement importantes pour la logique métier, la sécurité, la progression, les API,
> les hooks et les utilitaires. Les petits composants purement visuels sont regroupés dans la section « Pages et
> composants ». Les fonctions de test ne sont pas détaillées une par une.

---

## Sommaire

0. Comment lire ce document
1. Vue d'ensemble
2. Invariants à ne pas casser
3. Noyau du serveur
4. Progression, récompenses, quiz et certificats
5. Routes API importantes
6. Noyau React
7. Services et utilitaires
8. Recettes de modification
9. Tests et CI proposée
10. Limites connues et réponses honnêtes
11. Questions probables du professeur
12. Glossaire
13. Résumé pour l'oral

Pour retrouver rapidement une fonction dans le code :

```bash
rg "nomDeLaFonction" src server/src
```

---

## 0. Comment lire ce document

Pour chaque fonction importante, on donne :

| Rubrique | Signification |
| --- | --- |
| **Fichier** | Le fichier à ouvrir |
| **Rôle** | Ce que fait la fonction |
| **Entrées / sortie** | Les paramètres et le résultat attendu |
| **Modifier** | Le ou les endroits à changer, et les tests à mettre à jour |

Deux dossiers principaux :

- `src/` : application React (navigateur).
- `server/src/` : API Express + MongoDB.

**Règle d'or du projet :** le navigateur ne décide jamais de l'XP, d'une réussite de quiz ou de la fin d'un cours.
C'est toujours le serveur qui calcule et enregistre ces valeurs. Le navigateur garde seulement un cache local pour
l'affichage rapide.

---

## 1. Vue d'ensemble

### 1.1 Technologies

| Couche | Technologie |
| --- | --- |
| Interface | React 19, Vite 8, routeur par hash |
| API | Express 5, Mongoose, MongoDB |
| Authentification | Cookie `httpOnly` contenant un JWT signé |
| Mots de passe | `scrypt` côté serveur |
| Validation | Zod côté serveur, validation miroir côté client |
| Tests | Vitest, Testing Library, Supertest |
| CI (proposée) | GitHub Actions, MongoDB 7 jetable — workflow dans `ci/github-actions`, absent de cette branche |

### 1.2 Parcours d'une requête

```text
Composant React
  → service dans src/services/
  → api() dans src/services/api.js
  → route Express dans server/src/routes/
  → middleware requireAuth / requireInstructor / requireAdmin
  → validation Zod
  → fonction métier dans server/src/lib/
  → modèle Mongoose
  → réponse JSON
  → hook React (useProgress, useCourses…)
  → mise à jour de l'écran
```

### 1.3 Les fichiers à connaître en priorité

| Fichier | Pourquoi il est central |
| --- | --- |
| `server/src/index.js` | Démarre l'API, connecte MongoDB et gère l'arrêt propre |
| `server/src/app.js` | Assemble Express, la sécurité, les routes et les fichiers statiques |
| `server/src/middleware/auth.js` | Vérifie la session, le rôle et l'origine des requêtes |
| `server/src/lib/progressRules.js` | Calcule l'XP, les semaines, les streaks et les complétions |
| `server/src/lib/progressStore.js` | Lit et écrit la progression avec contrôle de version |
| `server/src/routes/me.js` | Reçoit les actions de l'apprenant (leçon, progression) |
| `server/src/routes/courses.js` | Cours, quiz, studio formateur, publication |
| `src/services/api.js` | Porte principale vers l'API JSON |
| `src/hooks/useProgress.js` | Cache local + synchronisation de la progression |
| `src/utils/progress.js` | Affichage : niveaux, streaks, rythme, export |
| `src/router.js` | Conversion entre noms de pages et URLs |

---

## 2. Invariants à ne pas casser

| Invariant | Conséquence si on le casse |
| --- | --- |
| L'XP et les réussites viennent du serveur | Un apprenant pourrait tricher et fausser le classement |
| Le rôle vient de la base, pas du JWT seul | Un utilisateur pourrait se promouvoir administrateur |
| Les champs modifiables sont limités par `LEARNER_FIELDS` | Le client pourrait envoyer un faux total d'XP |
| Toute mutation passe par `originGuard` | Risque de requête cross-site |
| Les dates d'activité utilisent le fuseau de l'apprenant | Le streak et les objectifs seraient décalés |
| La clé de correction n'est pas envoyée avec le cours à un apprenant | Un apprenant pourrait lire les réponses avant de répondre |
| Un certificat est revérifié en base | Un faux certificat pourrait être accepté |
| Les services optionnels échouent proprement | L'application plante sans clé Resend, OpenAI ou Stripe |

---

## 3. Noyau du serveur

### 3.1 `createApp()`

- **Fichier :** `server/src/app.js`
- **Rôle :** construit l'application Express complète : sécurité, parsing JSON, routes, santé, frontend compilé,
  gestion des erreurs.
- **Entrées / sortie :** aucune entrée ; retourne une application Express.
- **Modifier :**
  - pour ajouter un middleware global : dans `createApp`, avant les routes ;
  - pour ajouter un groupe de routes : importer le routeur puis `app.use('/api', ...)` ;
  - pour changer la politique CORS ou Helmet : dans les appels `cors(...)` et `helmet(...)`.
- **Attention :** la route Stripe `POST /api/billing/webhook` est montée **avant** `express.json()`, car Stripe signe
  le corps brut. Ne la déplacez pas après le parseur JSON.

### 3.2 `connectDatabase(uri)` et `disconnectDatabase()`

- **Fichier :** `server/src/db.js`
- **Rôle :** ouvre et ferme la connexion Mongoose.
- **Entrées / sortie :** `uri` (chaîne MongoDB) ; promesse résolue quand la connexion est prête.
- **Modifier :** pour ajouter des options Mongoose (pool, timeout) dans `mongoose.connect(...)`.
- **Attention :** les tests utilisent une base jetable `learnxp_test_*` ; ne jamais les faire pointer vers la base de
  développement.

### 3.3 `assertConfig()`

- **Fichier :** `server/src/config.js`
- **Rôle :** vérifie la configuration au démarrage. En production, refuse l'absence de `JWT_SECRET` et avertit si le
  code formateur par défaut est encore utilisé.
- **Entrées / sortie :** aucune ; lève une erreur ou affiche un avertissement.
- **Modifier :** ajouter ici toute variable obligatoire en production (Stripe, Resend, etc.).
- **Attention :** ne pas rendre une intégration optionnelle obligatoire sans mettre à jour le README et les tests.

### 3.4 `requireAuth(req, res, next)`

- **Fichier :** `server/src/middleware/auth.js`
- **Rôle :** lit le cookie de session, vérifie le JWT, recharge l'utilisateur en base, refuse un compte suspendu et
  vérifie `sessionVersion`. Place l'utilisateur dans `req.user`.
- **Entrées / sortie :** requête Express ; continue avec `next()` ou transmet une erreur 401/403.
- **Modifier :** pour ajouter une vérification globale (compte vérifié, CGU acceptées, etc.).
- **Attention :** le rôle est relu en base. Ne jamais faire confiance au rôle présent dans le cookie.

### 3.5 `requireInstructor(req, res, next)` et `requireAdmin(req, res, next)`

- **Fichier :** `server/src/middleware/auth.js`
- **Rôle :** contrôles d'autorisation. `requireInstructor` accepte `instructor` et `admin` ; `requireAdmin` accepte
  seulement `admin`.
- **Entrées / sortie :** requête déjà passée par `requireAuth` ; `next()` ou erreur 403.
- **Modifier :** pour ajouter un nouveau rôle, mettre à jour le modèle `User`, ces middlewares et les tests.
- **Attention :** `requireInstructor` ne vérifie pas que le formateur possède le cours. Cette vérification est faite
  dans les routes avec `ownCourse`.

### 3.6 `originGuard(req, res, next)`

- **Fichier :** `server/src/middleware/auth.js`
- **Rôle :** protection CSRF complémentaire. Sur `POST`, `PUT`, `PATCH`, `DELETE`, si un en-tête `Origin` est présent,
  il doit correspondre à l'hôte ou à `CLIENT_ORIGIN`.
- **Entrées / sortie :** requête Express ; `next()` ou erreur 403.
- **Modifier :** ajouter les origines de déploiement dans `CLIENT_ORIGIN`, pas dans le code.
- **Attention :** SameSite=Lax protège déjà le cookie, mais `originGuard` ajoute une barrière utile.

### 3.7 `signSession(user)` et `readSession(token)`

- **Fichier :** `server/src/lib/tokens.js`
- **Rôle :** crée et vérifie le JWT de session. Le token contient `sub`, `role`, `ver`, un émetteur et une audience.
- **Entrées / sortie :** utilisateur Mongoose → JWT ; token → objet de session ou `null`.
- **Modifier :** pour changer la durée de session (`SESSION_DAYS`) ou les claims.
- **Attention :** un changement de mot de passe incrémente `sessionVersion`, ce qui invalide les anciens cookies.

### 3.8 `hashPassword(password)` et `verifyPassword(password, stored)`

- **Fichier :** `server/src/lib/password.js`
- **Rôle :** hache les mots de passe avec `scrypt` et un sel aléatoire ; compare en temps constant.
- **Entrées / sortie :** mot de passe en clair → chaîne `scrypt$sel$hash` ; vérification → booléen.
- **Modifier :** pour changer d'algorithme, prévoir une migration des hashs existants.
- **Attention :** ne jamais journaliser le mot de passe ni le hash. Le hash côté client dans `src/utils/progress.js`
  est un autre mécanisme (PBKDF2 local) et ne remplace pas le `scrypt` serveur.

### 3.9 `burnPasswordCheck(password)`

- **Fichier :** `server/src/lib/password.js`
- **Rôle :** effectue un calcul de mot de passe même quand l'email est inconnu, pour éviter de révéler l'existence
  d'un compte par le temps de réponse.
- **Entrées / sortie :** mot de passe ; promesse de vérification factice.
- **Modifier :** rarement ; uniquement si l'algorithme de hash change.

### 3.10 `createActionToken(userId, purpose, minutes = 30)` et `consumeActionToken(raw, purpose)`

- **Fichier :** `server/src/lib/actionTokens.js`
- **Rôle :** crée et consomme les jetons à usage unique pour la réinitialisation de mot de passe et la vérification
  d'email. Le jeton brut n'est pas stocké : seule son empreinte l'est.
- **Entrées / sortie :** utilisateur + finalité + durée → jeton ; jeton + finalité → document consommé ou `null`.
- **Modifier :** pour changer la durée de validité ou ajouter une finalité (`email-change`, par exemple).
- **Attention :** un jeton doit être à usage unique et expirer. Ne pas réutiliser un jeton de reset pour vérifier un
  email.

### 3.11 `notify(user, { type, title, body, link, email })`

- **Fichier :** `server/src/lib/notifications.js`
- **Rôle :** crée une notification persistante dans MongoDB et, si `RESEND_API_KEY` existe, envoie aussi un email.
- **Entrées / sortie :** utilisateur et contenu ; document `Notification`.
- **Modifier :** pour ajouter un template HTML, un lien de désinscription ou un nouveau type de notification.
- **Attention :** l'échec d'email ne doit jamais annuler la notification en base. C'est déjà le cas.

### 3.12 `publicNotification(doc)`

- **Fichier :** `server/src/lib/notifications.js`
- **Rôle :** transforme un document interne en objet public (id, type, titre, corps, lien, lu, date).
- **Modifier :** si un champ interne doit être exposé ou masqué.

### 3.13 Gestion des erreurs : `HttpError`, `badRequest`, `forbidden`, `notFound`, `errorHandler`

- **Fichier :** `server/src/lib/errors.js`
- **Rôle :** centralise les réponses d'erreur JSON avec un code stable (`BAD_REQUEST`, `FORBIDDEN`, etc.).
- **Entrées / sortie :** message + champs optionnels → erreur HTTP ; middleware → réponse JSON.
- **Modifier :** pour ajouter un code métier ou changer le format global.
- **Attention :** les messages destinés à l'utilisateur ne doivent pas contenir de détail interne (stack, requête
  Mongo, secret).

### 3.14 `requestLog(req, res, next)`

- **Fichier :** `server/src/lib/requestLog.js`
- **Rôle :** journalise les requêtes utiles au diagnostic, sans exposer les données sensibles.
- **Modifier :** pour ajouter un identifiant de requête ou retirer un champ trop verbeux.

### 3.15 `purgeCourse(courseId)` et `purgeUser(user)`

- **Fichier :** `server/src/lib/purge.js`
- **Rôle :** supprime en cascade les données liées à un cours ou à un compte (progression, quiz, réponses,
  notifications, etc.).
- **Entrées / sortie :** identifiant ou document utilisateur ; promesse.
- **Modifier :** à chaque nouveau modèle contenant `user` ou `courseId`, ajouter sa suppression ici.
- **Attention :** une suppression incomplète laisse des données orphelines. Les tests `cascade.test.js` couvrent ce
  point.

### 3.16 `slugify(title)` et `uniqueSlug(instructorId, title, ignoreId)`

- **Fichier :** `server/src/lib/slug.js`
- **Rôle :** produit une URL lisible et unique pour un cours.
- **Modifier :** pour changer le format des slugs ; penser aux anciens liens.
- **Attention :** un slug publié peut être utilisé dans une URL ; le changer casse les liens existants.

### 3.17 `serializeLesson`, `serializeQuestion`, `serializeCourse`

- **Fichier :** `server/src/lib/serialize.js`
- **Rôle :** transforment les documents Mongoose en objets JSON destinés au client. `serializeCourse` masque les
  réponses du quiz sauf pour le propriétaire du cours.
- **Modifier :** pour ajouter un champ à l'API ou masquer une donnée.
- **Attention :** ne jamais renvoyer `correct` ou `explanation` à un apprenant avant la correction.

### 3.18 `ensureEnrollment`, `hasStartedCourse`, `enrollmentFor`

- **Fichier :** `server/src/lib/enrollment.js`
- **Rôle :** garantissent qu'un apprenant qui commence un cours publié possède une inscription, et fournissent le
  test « a déjà commencé » utilisé par les avis et les questions.
- **Modifier :** pour changer la règle « inscrit automatiquement au premier progrès ».
- **Attention :** les analytics considèrent une inscription ou un progrès comme preuve de participation.

---

## 4. Progression, récompenses, quiz et certificats

### 4.1 `normalizeProgress(data)` — version serveur

- **Fichier :** `server/src/lib/progressRules.js`
- **Rôle :** lit défensivement une progression stockée, remplit les champs manquants, supprime les valeurs invalides
  et borne les nombres.
- **Entrées / sortie :** objet quelconque → progression normalisée.
- **Modifier :** à chaque nouveau champ de progression. Ajouter aussi le champ dans `emptyProgress`, dans le
  normalizer client (`src/state/progressShape.js`) et dans les tests.
- **Attention :** c'est la dernière barrière avant l'écriture en base. Elle doit rester stricte.

### 4.2 `normalizeProgress(data)` — version client

- **Fichier :** `src/state/progressShape.js`
- **Rôle :** même principe côté navigateur, pour le cache local et les imports.
- **Modifier :** en parallèle de la version serveur.
- **Attention :** les deux versions peuvent diverger si on n'ajoute pas de test de contrat. C'est une dette connue.

### 4.3 `emptyProgress()`

- **Fichier :** `server/src/lib/progressRules.js`
- **Rôle :** retourne la structure vide de référence.
- **Modifier :** ajouter tout nouveau champ ici en premier.

### 4.4 `applyLesson(progress, course, lessonTitle, dateKey = today())`

- **Fichier :** `server/src/lib/progressRules.js`
- **Rôle :** traite la fin d'une leçon : vérifie que la leçon existe, qu'elle n'est pas déjà faite, ajoute 50 XP,
  met à jour la semaine, l'activité, le streak et éventuellement la complétion du cours.
- **Entrées / sortie :** progression + cours + titre + date → `{ progress, xpEarned, firstTime }`.
- **Modifier :** pour changer la valeur d'une leçon, modifier `XP_PER_LESSON` dans `points.js`, puis les tests.
- **Attention :** ne jamais accepter un montant d'XP envoyé par le client. Seul `applyLesson` décide.

### 4.5 `applyQuiz(progress, course, graded, dateKey = today())`

- **Fichier :** `server/src/lib/progressRules.js`
- **Rôle :** enregistre le résultat d'un quiz. Une première réussite vaut `score × 100` XP ; une reprise met à jour
  le meilleur score sans redonner l'XP de passage.
- **Entrées / sortie :** progression + cours + résultat corrigé → progression mise à jour.
- **Modifier :** pour changer la récompense d'un quiz, modifier `XP_PER_QUIZ_ANSWER` et les tests.
- **Attention :** la réussite est calculée par `gradeAttempt`, pas par le navigateur.

### 4.6 `updateProgress(userId, mutate)`

- **Fichier :** `server/src/lib/progressStore.js`
- **Rôle :** lit la progression, applique une mutation, puis écrit avec un contrôle de version optimiste. En cas de
  conflit, relit et réessaie jusqu'à trois fois.
- **Entrées / sortie :** identifiant utilisateur + fonction de mutation → progression sauvegardée.
- **Modifier :** pour changer la stratégie de concurrence (par exemple un merge par champ).
- **Attention :** ce n'est pas un verrou distribué. Deux écritures très rapprochées restent sensibles au dernier
  écrivain.

### 4.7 `mergeLearnerFields(userId, incoming)`

- **Fichier :** `server/src/lib/progressStore.js`
- **Rôle :** accepte uniquement les champs que l'apprenant peut modifier : notes, bookmarks, achievements vus,
  inscriptions, cours sauvegardés, objectifs de fin. Le reste (XP, quiz, complétions) est ignoré.
- **Modifier :** pour rendre un nouveau champ éditable, l'ajouter à `LEARNER_FIELDS`, au normalizer et aux tests.
- **Attention :** ne jamais ajouter `xp`, `completedLessons`, `completedQuizzes` ou `completedCourses` à cette liste.

### 4.8 `withActivity`, `recordWeek`, `weekStart`, `today`, `activityDate`

- **Fichier :** `server/src/lib/progressRules.js`
- **Rôle :** gèrent les dates locales, les compteurs hebdomadaires et le gel de streak.
- **Entrées / sortie :** dates et progression ; dates ISO `YYYY-MM-DD`.
- **Modifier :** pour changer le début de semaine (actuellement lundi) ou la fenêtre du gel.
- **Attention :** le client envoie `X-Timezone-Offset`. Sans cet en-tête, le serveur utilise UTC.

### 4.9 `courseTarget(courseId, user)`

- **Fichier :** `server/src/lib/targets.js`
- **Rôle :** retrouve un cours intégré ou personnalisé, vérifie qu'il est publié ou appartient au formateur, et
  expose les questions avec leurs réponses pour la correction serveur. `awards` vaut `false` pour un brouillon
  prévisualisé par son auteur.
- **Modifier :** pour ajouter une règle d'accès (cours privé, cohorte obligatoire, etc.).
- **Attention :** les questions avec réponses ne doivent jamais être sérialisées vers un apprenant.

### 4.10 `passPercentOf(settings)`

- **Fichier :** `server/src/lib/quiz.js`
- **Rôle :** lit le pourcentage de réussite d'un cours, entre 50 et 100, avec 60 par défaut.
- **Modifier :** pour changer les bornes ou le défaut.

### 4.11 `gradeQuestion(questions, questionId, selected)`

- **Fichier :** `server/src/lib/quiz.js`
- **Rôle :** corrige une seule question pour le retour immédiat.
- **Entrées / sortie :** questions + identifiant + choix → `{ correct, correctIndex, explanation }` ou `null`.
- **Modifier :** pour ajouter un type de question (réponse multiple, texte, etc.).
- **Attention :** l'index choisi doit être valide ; sinon la réponse est considérée fausse.

### 4.12 `gradeAttempt(questions, answers, passPercent)`

- **Fichier :** `server/src/lib/quiz.js`
- **Rôle :** corrige l'ensemble d'une tentative dans l'ordre du cours, calcule le score, la réussite, la répartition
  par thème et la revue détaillée.
- **Entrées / sortie :** questions + réponses + seuil → résultat complet.
- **Modifier :** pour changer le calcul du score ou ajouter une pondération.
- **Attention :** une question non répondue compte comme fausse. Une tentative sans question ne peut pas réussir.

### 4.13 `nextSchedule(previous, correct, now = Date.now())` et `scheduleAttempt(userId, course, graded, now = Date.now())`

- **Fichier :** `server/src/lib/reviewSchedule.js`
- **Rôle :** planifient la répétition espacée. Une erreur revient vite ; une bonne réponse éloigne la prochaine
  révision.
- **Entrées / sortie :** `nextSchedule` → `{ streak, interval, dueAt }` ; `scheduleAttempt` met à jour les
  `ReviewItem` et ne retourne rien.
- **Modifier :** pour changer les intervalles dans `src/utils/reviewIntervals.js`.
- **Attention :** la file de révision ne donne pas d'XP ; elle sert à mémoriser, pas à farmer.

### 4.14 `dueReviewItems(userId, limit = 12)`

- **Fichier :** `server/src/lib/reviewSchedule.js`
- **Rôle :** retourne les questions à réviser maintenant, triées par échéance.
- **Modifier :** pour changer la limite ou le tri.

### 4.15 `analyticsForCourses(courses)`

- **Fichier :** `server/src/lib/stats.js`
- **Rôle :** calcule les statistiques formateur : inscrits, complétions, taux de réussite, apprenants actifs,
  tendance sur 14 jours, précision par thème, discrimination des questions, apprenants inactifs.
- **Entrées / sortie :** liste de cours Mongoose → `Map` de statistiques par cours.
- **Modifier :** pour ajouter un indicateur. Les calculs sont dans cette fonction, pas dans la page React.
- **Attention :** la fonction charge toutes les progressions en mémoire. C'est acceptable à petite échelle, mais il
  faudra une agrégation MongoDB pour de gros volumes.

### 4.16 `discrimination(vectors, index)`

- **Fichier :** `server/src/lib/stats.js`
- **Rôle :** corrélation point-bisériale entre réussite à une question et score global. Une valeur très basse peut
  signaler une question ambiguë ou une mauvaise clé de correction.
- **Modifier :** pour changer le seuil d'alerte (`0.1` actuellement).
- **Attention :** il faut au moins 5 réponses pour obtenir une valeur.

### 4.17 `reviewSummary(courseId)` et `publicReview(doc)`

- **Fichier :** `server/src/lib/reviews.js`
- **Rôle :** calcule la note moyenne et le nombre d'avis d'un cours, puis formate un avis public.
- **Modifier :** pour changer les arrondis ou les champs visibles.

### 4.18 `issueCertificateToken(userId, courseKey)` et `readCertificateToken(token)`

- **Fichier :** `server/src/lib/certificates.js`
- **Rôle :** crée un certificat vérifiable sous forme de jeton signé HMAC, sans stockage supplémentaire. La lecture
  vérifie la signature en temps constant.
- **Entrées / sortie :** utilisateur + cours → jeton ; jeton → `{ userId, courseKey }` ou `null`.
- **Modifier :** pour changer le format ou la signature ; conserver la vérification de complétion en base. Le jeton
  n'expire pas de lui-même.
- **Attention :** le token prouve l'émission, pas la complétion à lui seul. La route de vérification relit la
  progression.

### 4.19 `reserveAiQuota(userId, day, limit)` et `releaseAiQuota(usage)`

- **Fichier :** `server/src/lib/aiQuota.js`
- **Rôle :** réserve atomiquement une utilisation d'IA avant l'appel fournisseur, puis libère la réservation en cas
  d'échec.
- **Modifier :** pour changer les limites quotidiennes (`AI_FREE_DAILY_LIMIT`, `AI_PREMIUM_DAILY_LIMIT`).
- **Attention :** sans réservation, deux requêtes simultanées peuvent dépasser le quota.

### 4.20 `billingWebhook(req, res)`

- **Fichier :** `server/src/routes/billing.js`
- **Rôle :** vérifie la signature Stripe sur le corps brut, puis traite `checkout.session.completed` de manière
  idempotente via `BillingEvent`.
- **Modifier :** pour ajouter un événement Stripe ; toujours vérifier la signature avant de lire les données.
- **Attention :** ne jamais monter cette route après `express.json()`.

### 4.21 `purgeUser(user)` et `purgeCourse(courseId)`

- **Fichier :** `server/src/lib/purge.js`
- **Rôle :** suppriment les données liées lors d'une suppression de compte ou de cours.
- **Modifier :** ajouter chaque nouveau modèle contenant `user` ou `courseId`.
- **Attention :** la suppression doit être testée par `cascade.test.js`.

### 4.22 Autres fonctions serveur utiles

| Fichier | Fonctions | Rôle | Modifier |
| --- | --- | --- | --- |
| `server/src/lib/catalog.js` | `bundledCourse`, `bundledCourseByKey` | Retrouve les cours fournis avec l'application | Ajouter un cours intégré dans `src/data/` |
| `server/src/lib/qa.js` | `publicQuestion`, `publicAnswer`, `canAcceptAnswer`, `canParticipate` | Masque les données privées et vérifie qui peut répondre/accepter | `routes/qa.js` et les tests |
| `server/src/lib/chat.js` | `subscribe`, `broadcast`, `presenceCount` | Hub SSE en mémoire pour le chat | Remplacer par Redis pour plusieurs instances |
| `server/src/seed.js` | `upsertUser`, `ensureAdmin` | Crée les comptes de démonstration et le modérateur | Variables `ADMIN_*`, données de démo |

---

## 5. Routes API importantes

Les handlers Express sont généralement anonymes dans les fichiers de routes. Le tableau donne la route, le rôle
attendu, le comportement et le point de modification.

### 5.1 Authentification et compte

| Méthode et route | Qui | Rôle | Modifier |
| --- | --- | --- | --- |
| `POST /api/auth/register` | public | Crée un compte, un cookie et une notification de vérification (email si Resend est configuré) | `routes/auth.js`, `schemas.js`, `User.js` |
| `POST /api/auth/login` | public | Vérifie l'email et le mot de passe, gère le verrouillage | `routes/auth.js`, `password.js` |
| `POST /api/auth/logout` | public | Efface le cookie | `routes/auth.js`, `tokens.js` |
| `GET /api/auth/me` | session | Retourne l'utilisateur courant | `routes/auth.js`, `User.toPublic()` |
| `PATCH /api/auth/me` | session | Modifie le nom | `routes/auth.js` |
| `PATCH /api/auth/me/preferences` | session | Modifie temps supplémentaire et objectifs hebdomadaires | `schemas.js`, `routes/auth.js` |
| `PATCH /api/auth/me/password` | session | Change le mot de passe et invalide les sessions | `routes/auth.js`, `tokens.js` |
| `DELETE /api/auth/me` | session | Supprime le compte après confirmation du mot de passe | `routes/auth.js`, `purge.js` |
| `POST /api/auth/forgot-password` | public | Crée un lien de réinitialisation sans révéler si l'email existe | `routes/auth.js`, `actionTokens.js` |
| `POST /api/auth/reset-password` | public | Consomme le jeton et change le mot de passe | `routes/auth.js` |
| `POST /api/auth/request-verification` | session | Renvoie un lien de vérification | `routes/auth.js`, `notify.js` |
| `POST /api/auth/verify-email` | public | Consomme le jeton et marque l'email vérifié | `routes/auth.js` |

### 5.2 Cours et quiz

| Méthode et route | Qui | Rôle | Modifier |
| --- | --- | --- | --- |
| `GET /api/courses` | session | Liste paginée des cours publiés, recherche, catégorie, niveau | `routes/courses.js`, `serialize.js` |
| `GET /api/courses/:idOrSlug` | session | Détail d'un cours publié ou de son propre brouillon | `routes/courses.js`, `serialize.js` |
| `POST /api/courses/:id/quiz/check` | session | Corrige une question dans une tentative ouverte | `routes/courses.js`, `quiz.js` |
| `POST /api/courses/:id/quiz/review` | session | Corrige une question déjà passée, pour la pratique | `routes/courses.js`, `quiz.js` |
| `POST /api/courses/:id/quiz/start` | session | Ouvre une tentative et fixe l'échéance côté serveur | `routes/courses.js`, `quizTiming.js` |
| `POST /api/courses/:id/quiz/attempt` | session | Corrige et enregistre une tentative complète | `routes/courses.js`, `applyQuiz`, `scheduleAttempt` |
| `PUT /api/courses/:id/quiz/attempt` | session | Sauvegarde les réponses d'une tentative en cours | `routes/courses.js` |
| `POST /api/courses/:id/quiz/expire` | session | Fait corriger une tentative à l'échéance | `routes/courses.js` |
| `GET /api/instructor/courses` | formateur | Liste les cours du formateur | `routes/courses.js` |
| `POST /api/instructor/courses` | formateur | Crée un brouillon | `routes/courses.js`, `schemas.js` |
| `GET /api/instructor/courses/:id` | formateur | Détail d'un cours possédé | `routes/courses.js`, `ownCourse` |
| `PUT /api/instructor/courses/:id` | formateur | Sauvegarde le cours avec contrôle de version | `routes/courses.js`, `schemas.js` |
| `POST /api/instructor/courses/:id/publish` | formateur | Valide et publie | `routes/courses.js`, `publishProblems` |
| `POST /api/instructor/courses/:id/unpublish` | formateur | Retire le cours de la liste publique | `routes/courses.js` |
| `POST /api/instructor/courses/:id/duplicate` | formateur | Duplique le cours | `routes/courses.js` |
| `DELETE /api/instructor/courses/:id` | formateur | Supprime le cours et ses données | `routes/courses.js`, `purgeCourse` |
| `GET /api/instructor/courses/:id/stats` | formateur | Retourne les analytics du cours | `routes/courses.js`, `stats.js` |

### 5.3 Progression, inscriptions et révisions

| Méthode et route | Qui | Rôle | Modifier |
| --- | --- | --- | --- |
| `GET /api/me/progress` | session | Retourne la progression normalisée | `routes/me.js`, `progressStore.js` |
| `PUT /api/me/progress` | session | Sauvegarde uniquement les champs de l'apprenant | `routes/me.js`, `mergeLearnerFields` |
| `DELETE /api/me/progress` | session | Réinitialise la progression et la file de révision | `routes/me.js` |
| `POST /api/me/lessons` | session | Termine une leçon et attribue l'XP | `routes/me.js`, `applyLesson` |
| `GET /api/me/quiz-attempts` | session | Historique des 30 dernières tentatives | `routes/me.js` |
| `POST /api/courses/:id/enroll` | session | Inscrit l'apprenant | `routes/enrollments.js`, `enrollment.js` |
| `GET /api/me/enrollments` | session | Liste les inscriptions | `routes/enrollments.js` |
| `GET /api/me/review-queue` | session | Liste les révisions dues | `routes/insights.js`, `reviewSchedule.js` |
| `POST /api/me/review-queue/:id` | session | Répond à une révision | `routes/insights.js` |
| `GET /api/me/certificates/:courseId` | session | Génère le certificat d'un cours terminé | `routes/insights.js`, `certificates.js` |

### 5.4 Cohorts

| Méthode et route | Qui | Rôle | Modifier |
| --- | --- | --- | --- |
| `POST /api/cohorts` | formateur | Crée une cohorte avec code et échéance | `routes/cohorts.js` |
| `GET /api/cohorts` | formateur | Liste ses cohortes | `routes/cohorts.js` |
| `GET /api/cohorts/:id` | formateur | Détail et membres | `routes/cohorts.js` |
| `PATCH /api/cohorts/:id` | formateur | Modifie nom, cours, échéance | `routes/cohorts.js` |
| `DELETE /api/cohorts/:id` | formateur | Supprime la cohorte | `routes/cohorts.js` |
| `DELETE /api/cohorts/:id/members/:userId` | formateur | Retire un membre | `routes/cohorts.js` |
| `POST /api/cohorts/:id/remind` | formateur | Notifie les membres | `routes/cohorts.js`, `notify` |
| `GET /api/me/cohorts` | session | Liste les cohortes de l'apprenant | `routes/cohorts.js` |
| `POST /api/cohorts/join` | session | Rejoint une cohorte avec un code | `routes/cohorts.js` |
| `DELETE /api/cohorts/:id/me` | session | Quitte une cohorte | `routes/cohorts.js` |

### 5.5 Communauté, questions et avis

| Méthode et route | Qui | Rôle | Modifier |
| --- | --- | --- | --- |
| `GET /api/community` | session | Liste les publications | `routes/community.js` |
| `POST /api/community` | session | Crée une publication | `routes/community.js` |
| `DELETE /api/community/:id` | auteur/modérateur | Supprime une publication | `routes/community.js` |
| `PUT /api/community/:id/like` | session | Aime ou retire un like | `routes/community.js` |
| `GET /api/community/:id/comments` | session | Liste les commentaires | `routes/community.js` |
| `POST /api/community/:id/comments` | session | Ajoute un commentaire | `routes/community.js` |
| `DELETE /api/community/:id/comments/:commentId` | auteur/modérateur | Supprime un commentaire | `routes/community.js` |
| `GET /api/courses/:id/questions` | participant ou formateur | Liste les questions d'une leçon | `routes/qa.js`, `qa.js` |
| `POST /api/courses/:id/questions` | participant ou formateur | Pose une question | `routes/qa.js` |
| `POST /api/questions/:id/answers` | participant ou formateur | Répond à une question | `routes/qa.js` |
| `PUT /api/answers/:id/vote` | participant ou formateur | Vote pour une réponse | `routes/qa.js` |
| `PUT /api/answers/:id/accept` | auteur de la question ou formateur du cours | Accepte une réponse | `routes/qa.js`, `canAcceptAnswer` |
| `GET /api/courses/:id/reviews` | session | Liste les avis | `routes/reviews.js` |
| `PUT /api/courses/:id/review` | apprenant ayant commencé | Crée ou modifie son avis | `routes/reviews.js` |
| `DELETE /api/courses/:id/review` | session | Supprime son avis | `routes/reviews.js` |
| `GET /api/reviews` | session | Résumés de notes pour plusieurs cours (`?ids=...`) | `routes/reviews.js` |

### 5.6 Formateur, modération et administration

| Méthode et route | Qui | Rôle | Modifier |
| --- | --- | --- | --- |
| `GET /api/instructor/question-banks` | formateur | Liste les banques de questions | `routes/questionBanks.js` |
| `POST /api/instructor/question-banks` | formateur | Crée une banque | `routes/questionBanks.js` |
| `GET /api/instructor/question-banks/:id` | formateur | Détail d'une banque | `routes/questionBanks.js` |
| `PUT /api/instructor/question-banks/:id` | formateur | Modifie une banque | `routes/questionBanks.js` |
| `DELETE /api/instructor/question-banks/:id` | formateur | Supprime une banque | `routes/questionBanks.js` |
| `POST /api/reports` | session | Signale un contenu | `routes/reports.js` |
| `GET /api/instructor/reports` | formateur | Liste les signalements | `routes/reports.js` |
| `PATCH /api/instructor/reports/:id` | formateur | Résout ou ignore un signalement | `routes/reports.js` |
| `DELETE /api/instructor/reports/:id/content` | formateur | Supprime le contenu signalé | `routes/reports.js` |
| `GET /api/admin/users` | admin | Recherche des comptes | `routes/admin.js` |
| `PATCH /api/admin/users/:id` | admin | Suspend ou réactive un compte | `routes/admin.js` |

### 5.7 Notifications, chat, IA, facturation et santé

| Méthode et route | Qui | Rôle | Modifier |
| --- | --- | --- | --- |
| `GET /api/me/notifications` | session | Liste les 50 dernières notifications | `routes/notifications.js` |
| `PATCH /api/me/notifications/:id/read` | session | Marque une notification comme lue | `routes/notifications.js` |
| `POST /api/me/notifications/read-all` | session | Marque tout comme lu | `routes/notifications.js` |
| `GET /api/chat/:room/messages` | session | Historique paginé d'un salon | `routes/chat.js` |
| `POST /api/chat/:room/messages` | session | Envoie un message | `routes/chat.js`, `chat.js` |
| `GET /api/chat/:room/stream` | session | Flux SSE temps réel | `routes/chat.js`, `chat.js` |
| `GET /api/chat/:room/presence` | session | Nombre de personnes connectées | `routes/chat.js` |
| `POST /api/ai/tutor` | session | Réponse du tuteur IA, quota et cours | `routes/ai.js`, `aiQuota.js` |
| `POST /api/ai/draft-questions` | propriétaire du cours | Brouillons de questions à partir d'une leçon | `routes/ai.js`, `aiQuota.js` |
| `GET /api/billing/status` | session | État de l'abonnement supporter | `routes/billing.js` |
| `POST /api/billing/checkout` | session | Crée une session Stripe Checkout | `routes/billing.js` |
| `POST /api/billing/portal` | session avec `stripeCustomerId` | Ouvre le portail client Stripe | `routes/billing.js` |
| `POST /api/billing/webhook` | Stripe | Vérifie et applique un paiement | `routes/billing.js`, `billingWebhook` |
| `GET /api/certificates/:token` | public | Vérifie un certificat | `routes/certificates.js`, `readCertificateToken` |
| `GET /api/leaderboard` | session | Classement XP | `routes/leaderboard.js` |
| `GET /api/health` | public | Liveness et état des intégrations | `app.js` |
| `GET /api/health/ready` | public | Readiness, 503 si MongoDB est déconnecté | `app.js` |

---

## 6. Noyau React

### 6.1 `api(path, { method = 'GET', body, signal } = {})`

- **Fichier :** `src/services/api.js`
- **Rôle :** porte principale vers l'API JSON. Ajoute le cookie, le fuseau horaire, le JSON, gère les erreurs et prévient
  l'application quand la session a expiré.
- **Entrées / sortie :** chemin + méthode + corps → données JSON, `null` (204) ou `ApiError`.
- **Modifier :** pour ajouter un en-tête global, un retry ou un mode hors ligne.
- **Attention :** ne pas appeler `fetch` directement dans les composants, sinon on perd la gestion de session et des
  erreurs.

### 6.2 `onSessionExpired(handler)`

- **Fichier :** `src/services/api.js`
- **Rôle :** permet à l'application de réagir à un 401 (retour à l'écran de connexion).
- **Modifier :** pour ajouter un nettoyage de cache ou un message global.

### 6.3 `useProgress(userId, { courses, onEvents, onSaveError })`

- **Fichier :** `src/hooks/useProgress.js`
- **Rôle :** cœur de la synchronisation :
  1. charge le cache local ;
  2. récupère la progression serveur ;
  3. adopte la copie serveur ;
  4. pousse les champs de l'apprenant après un délai ;
  5. expose les actions (`setNote`, `toggleBookmark`, `completeLesson`, etc.).
- **Entrées / sortie :** identifiant utilisateur + cours + callbacks → `{ progress, lastQuiz, actions }`.
- **Modifier :** pour changer le délai de sauvegarde, le merge ou la gestion hors ligne.
- **Attention :** le délai actuel de 1 200 ms peut perdre une sauvegarde si l'utilisateur quitte immédiatement.
  C'est une amélioration prévue.

### 6.4 `progressReducer(state, action)`

- **Fichier :** `src/state/progressReducer.js`
- **Rôle :** met à jour la progression locale sans effet de bord : notes, bookmarks, objectifs, import, reset.
- **Actions :** `enroll`, `adopt`, `setNote`, `toggleSave`, `toggleBookmark`, `setTarget`, `markAchievementsSeen`,
  `replace`, `import`, `reset`.
- **Modifier :** pour ajouter une action locale. Mettre à jour `progressShape.js` et les tests du reducer.
- **Attention :** ne pas y calculer l'XP ; les récompenses arrivent par `adopt`.

### 6.5 `useCourses(user)`

- **Fichier :** `src/hooks/useCourses.js`
- **Rôle :** charge les cours publiés par page, ajoute les brouillons du formateur, fusionne les cours intégrés,
  charge les notes moyennes et expose `loadMore`, `refresh`, `upsert`, `removeLocal`.
- **Modifier :** pour changer la pagination, les filtres ou l'ordre des cours.
- **Attention :** `loadCourses` fusionne les cours intégrés et personnalisés ; un doublon d'identifiant est ignoré.

### 6.6 `SettingsProvider` et `useSettings()`

- **Fichier :** `src/hooks/useSettings.jsx`
- **Rôle :** stocke les préférences locales (thème, taille de texte, contraste, mouvement, police dyslexie) et applique
  les attributs `data-*` sur `<html>`.
- **Modifier :** pour ajouter une préférence. Ajouter la valeur par défaut dans `state/settings.js`, l'attribut dans
  le provider et les styles CSS.
- **Attention :** les objectifs et le temps supplémentaire sont stockés côté compte, pas dans ce provider. Ne pas
  mélanger les deux sources.

### 6.7 `useRoute()`, `navigateTo(route, { replace = false })`, `clearRoute()` et `router.js`

- **Fichiers :** `src/hooks/useRoute.js`, `src/router.js`
- **Rôle :** routeur par hash. `routeToPath` transforme `{ page, courseId, lesson }` en URL ; `pathToRoute` fait
  l'inverse.
- **Modifier :** pour ajouter une page :
  1. ajouter la page dans `SIMPLE` ou dans le `switch` ;
  2. ajouter le rendu dans `App.jsx` ;
  3. ajouter le lien dans la navigation ;
  4. tester `router.test.js`.
- **Attention :** une URL inconnue doit retourner `null`, pas une page vide.

### 6.8 `searchAll(query, courses, options)`

- **Fichier :** `src/components/CommandPalette.jsx`
- **Rôle :** recherche locale dans les pages, cours et leçons pour la palette de commandes.
- **Modifier :** pour ajouter les notes, les questions ou un index serveur.
- **Attention :** la recherche porte sur les données déjà chargées ; elle n'interroge pas MongoDB.

### 6.9 `CourseBuilder`

- **Fichier :** `src/pages/CourseBuilder.jsx`
- **Rôle :** studio de création en quatre étapes : informations, contenu, évaluation, révision/publication.
- **Fonctions internes importantes :** `Field` (champ accessible), `setLesson`, `setQuestion`, `validateCourse`,
  `payloadFromDraft`, `readiness`.
- **Modifier :** pour ajouter un champ de cours, suivre la chaîne :
  `customCourses.js` → `schemas.js` → modèle `Course` → `serializeCourse` → tests.
- **Attention :** le client valide pour l'UX, mais le serveur revalide avec Zod. Les deux doivent rester alignés.

---

## 7. Services et utilitaires

### 7.1 Services API

| Fichier | Fonctions | Rôle | Modifier |
| --- | --- | --- | --- |
| `src/services/api.js` | `api`, `onSessionExpired`, `ApiError`, `apiConfigured` | Client HTTP, gestion de session expirée et erreurs | Ajouter un en-tête ou un cas d'erreur ici |
| `src/services/auth.js` | `LIMITS`, `normalizeEmail`, `toSessionUser`, `validateRegistration`, `registerAccount`, `signIn`, `fetchSession`, `signOutRequest`, `updatePreferences`, `requestPasswordReset`, `resetPassword`, `requestEmailVerification`, `verifyEmail`, `changePassword`, `deleteAccount`, `updateProfile` | Enveloppes des routes d'authentification | Ajouter une fonction ici plutôt qu'un `fetch` dans une page |
| `src/services/coursesApi.js` | `listPublishedCourses`, `listPublishedCoursePage`, `getCourse`, `enrollCourse`, `listEnrollments`, `listMyCourses`, `createCourse`, `saveCourse`, `publishCourse`, `unpublishCourse`, `duplicateCourse`, `deleteCourse`, `courseStats`, `startQuizAttempt`, `checkQuizAnswer`, `reviewQuizAnswer`, `gradeQuizAttempt`, `saveQuizAnswers`, `expireQuizAttempt`, `listQuizAttempts`, `fetchProgress`, `pushProgress`, `completeLessonRequest`, `clearProgress` | Toutes les opérations cours, quiz et progression | Suivre le contrat de `routes/courses.js` et `routes/me.js` |
| `src/services/cohorts.js` | `listCohorts`, `getCohort`, `createCohort`, `updateCohort`, `deleteCohort`, `removeCohortMember`, `remindCohort`, `listMyCohorts`, `joinCohort`, `leaveCohort` | Cohortes | Mettre à jour avec `routes/cohorts.js` |
| `src/services/community.js` | `listPosts`, `createPost`, `deletePost`, `likePost`, `listComments`, `createComment`, `deleteComment` | Fil communautaire | `routes/community.js` |
| `src/services/qa.js` | `fetchQuestions`, `askQuestion`, `postAnswer`, `toggleAnswerVote`, `acceptAnswer` | Questions de leçon | `routes/qa.js` |
| `src/services/reviews.js` | `fetchReviews`, `saveReview`, `deleteReview`, `fetchReviewSummaries` | Avis et notes | `routes/reviews.js` |
| `src/services/notifications.js` | `listNotifications`, `markNotificationRead`, `markAllNotificationsRead` | Boîte de notifications | `routes/notifications.js` |
| `src/services/reports.js` | `createReport`, `listReports`, `resolveReport`, `removeReportedContent` | Signalements | `routes/reports.js` |
| `src/services/questionBanks.js` | `listQuestionBanks`, `createQuestionBank`, `updateQuestionBank`, `deleteQuestionBank` | Banques de questions | `routes/questionBanks.js` |
| `src/services/ai.js` | `askTutor`, `draftQuestions` | Appels IA | `routes/ai.js`, vérifier le quota |
| `src/services/billing.js` | `getBillingStatus`, `startCheckout`, `openBillingPortal` | Stripe | `routes/billing.js` |
| `src/services/certificates.js` | `fetchMyCertificate`, `verifyCertificate` | Certificats | `routes/certificates.js`, `insights.js` |
| `src/services/insights.js` | `fetchReviewQueue`, `answerReview` | Révisions | `routes/insights.js` |
| `src/services/leaderboard.js` | `fetchLeaderboard` | Classement | `routes/leaderboard.js` |
| `src/services/chat.js` | `listMessages`, `sendMessage`, `chatStreamUrl` | Chat et SSE | `routes/chat.js` |
| `src/services/admin.js` | `listAdminUsers`, `setUserSuspended` | Administration | `routes/admin.js` |

### 7.2 Utilitaires métier

| Fichier et fonction | Rôle | Modifier |
| --- | --- | --- |
| `src/utils/progress.js` — `hashPassword`, `hashPasswordFallback`, `createSalt`, `safeEqual` | Hachage local PBKDF2, distinct du `scrypt` d'authentification serveur | Ne pas confondre avec les mots de passe de session |
| `src/utils/progress.js` — `passPercentFor`, `getPassScore`, `isEnrolled`, `quizPassed`, `localDateKey`, `lessonKey`, `applyTheme`, `canHashPasswords` | Helpers de progression, de dates et de thème | Garder les mêmes règles que le serveur |
| `src/utils/progress.js` — `getLevelInfo(xp)` | Calcule niveau, nom, progression vers le niveau suivant | Changer `XP_PER_LEVEL` ou les noms |
| `getStreak(activityDates)` | Compte les jours consécutifs, en tolérant aujourd'hui vide | Changer la règle de streak |
| `planPace(course, progress, targetDate)` | Calcule le rythme hebdomadaire pour finir un cours | Changer le calcul des jours |
| `getCourseProgress` / `countCourseLessons` | Pourcentage de leçons + quiz | Aligner avec le serveur |
| `buildExport` / `parseImport` | Export/import de la progression | Ajouter un champ et valider le format |
| `src/utils/customCourses.js` — `emptyDraft`, `draftFromCourse`, `payloadFromDraft` | Modèle de brouillon formateur | Ajouter un champ dans les trois fonctions |
| `validateCourse` | Validation UX avant publication | Doit refléter `courseInputSchema` |
| `readiness` | Checklist de publication | Ajouter une recommandation |
| `toCourse` | Convertit un cours API en cours affichable | Attention aux `optionIndexes` du quiz |
| `visibleCustomCourses` | Filtre publiés + brouillons du propriétaire | Changer la visibilité |
| `src/utils/courseTransfer.js` — `COURSE_FILE_FORMAT`, `exportCourseFile`, `parseCourseFile` | Sauvegarde/import JSON d'un cours | Ne pas transporter IDs, version ni statut |
| `src/utils/analyticsCsv.js` — `insightsCsv` | Génère le CSV formateur | Ajouter une colonne |
| `src/utils/cohortTopics.js` — `cohortWeakTopics` | Agrège les thèmes faibles d'une cohorte | Changer le seuil ou le tri |
| `src/utils/insights.js` — `confidenceRows`, `calibrationSummary`, `masteryTopics` | Prépare les données de calibration et de maîtrise | Ajouter un indicateur |
| `src/utils/insightsRules.js` — `observeAnswers` | Met à jour confiance et maîtrise par thème | Changer la pondération (0,65 / 0,35) |
| `src/utils/reviewIntervals.js` — `reviewStep` | Intervalles de répétition espacée | Changer les paliers |
| `src/utils/quizTiming.js` — `quizWindowMs` | Durée d'un quiz selon le nombre de questions | Changer `QUIZ_SECONDS` ou la grâce |
| `src/data/achievements.js` — `computeEarned`, `earnedKeys`, `getStats` | Succès débloqués | Ajouter un succès et son test |
| `src/data/courseContent.js` — `getContent`, `getLessonContent`, `getSyllabus`, `getCourseMinutes` | Contenu des cours intégrés | Ajouter une leçon ou un cours |
| `src/state/progressEvents.js` — `diffProgress` | Détecte XP, niveau, succès et cours terminé | Ajouter un type d'événement |
| `src/state/toastMessages.js` — `eventsToToasts` | Transforme les événements en toasts | Ajouter un message |
| `src/state/settings.js` — `normalizeSettings` | Valide les préférences | Ajouter une préférence |
| `src/services/storage.js` — `KEYS`, `readJSON`, `writeJSON`, `removeKey`, `loadProgress`, `saveProgress`, `loadSettings`, `saveSettings`, `getSession`, `readSession`, `writeSession`, `saveSession`, `removeSession`, `clearSession`, `subscribeToStorage` | Cache local et session locale | Changer la clé ou la stratégie de stockage |
| `src/state/progressShape.js` — `createEmptyProgress`, `normalizeProgress` | Forme de progression côté client | Aligner avec le serveur |
| `src/hooks/useToasts.js` — `useToasts` | File de notifications éphémères et fermeture | Changer la durée ou le nombre maximal |

### 7.3 Pages et composants

| Élément | Fichier | Rôle | Modifier |
| --- | --- | --- | --- |
| `Shell` | `src/App.jsx` | Assemble l'application, la navigation, la session et les providers | Ajouter une page ou un provider ici |
| `Dashboard` | `src/pages/Dashboard.jsx` | XP, niveau, streak, objectifs, planner, activité | Changer l'affichage des objectifs |
| `Courses` | `src/pages/Courses.jsx` | Catalogue, filtres, pagination | Brancher les filtres sur l'API |
| `CourseDetails` | `src/pages/CourseDetails.jsx` | Détail, inscription, objectif de fin | Changer le CTA ou le planner |
| `Lesson` | `src/pages/Lesson.jsx` | Contenu, notes, bookmark, QA, tuteur | Ajouter un bloc de contenu |
| `Quiz` | `src/pages/Quiz.jsx` | Tentative, timer, correction immédiate | Changer l'UX du quiz |
| `QuizResult` | `src/pages/QuizResult.jsx` | Résultat, revue, pratique | Changer l'affichage du score |
| `Practice` | `src/pages/Practice.jsx` | Révision des questions ratées | Changer la sélection |
| `Notes` | `src/pages/Notes.jsx` | Notes et bookmarks, recherche, export | Ajouter l'édition en place |
| `SettingsPage` | `src/pages/Settings.jsx` | Préférences, sécurité, export, suppression | Ajouter un réglage |
| `CourseBuilder` | `src/pages/CourseBuilder.jsx` | Studio formateur | Ajouter une étape ou un champ |
| `Teach` | `src/pages/Teach.jsx` | Liste des cours formateur | Changer les stats affichées |
| `Cohorts` | `src/pages/Cohorts.jsx` | Groupes, codes, échéances | Changer le suivi |
| `Community` | `src/pages/Community.jsx` | Fil social | Ajouter un filtre |
| `Chat` | `src/pages/Chat.jsx` | Salons SSE | Changer la connexion temps réel |
| `Reports` | `src/pages/Reports.jsx` | Modération | Ajouter un statut |
| `Certificate` | `src/pages/Certificate.jsx` | Certificat et partage | Changer le rendu imprimable |
| `Verify` | `src/pages/Verify.jsx` | Vérification publique | Changer le message |
| `Pricing` | `src/pages/Pricing.jsx` | Soutien Stripe | Changer l'offre |
| `Achievements` | `src/pages/Achievements.jsx` | Succès et progression | Ajouter un succès |
| `Leaderboard` | `src/pages/Leaderboard.jsx` | Classement XP | Changer le tri |
| `LearningPath` | `src/pages/LearningPath.jsx` | Parcours conseillé | Changer la sélection des cours |
| `Notifications` | `src/pages/Notifications.jsx` | Boîte de notifications | Ajouter un type |
| `Profile` | `src/pages/Profile.jsx` | Profil, niveau, activité | Changer les statistiques |
| `AuthPage` | `src/pages/Auth.jsx` | Connexion et inscription | Changer la validation UX |
| `ResetPassword`, `VerifyEmail` | `src/pages/AccountAction.jsx` | Actions par jeton (reset, vérification) | Changer les messages ou le flux |
| `AdminUsers` | `src/components/AdminUsers.jsx` | Recherche et suspension de comptes | Ajouter une action admin |
| `Toasts` | `src/components/Toasts.jsx` | Affichage des notifications éphémères | Changer le rendu |
| `NotFound`, `Redirect` | `src/components/Routing.jsx` | Pages 404 et redirections | Changer le message 404 |
| `PageHeading`, `Progress`, `SimpleStat` | `src/components/Common.jsx` | Petits composants d'interface partagés | Changer le style global |
| `CommandPalette` | `src/components/CommandPalette.jsx` | Recherche globale locale | Ajouter des résultats |
| `ReviewQueue` | `src/components/ReviewQueue.jsx` | Révisions dues | Changer la limite |
| `AiTutor` | `src/components/AiTutor.jsx` | Tuteur de leçon | Changer le prompt |
| `LessonQA` | `src/components/LessonQA.jsx` | Questions/réponses | Changer le tri |
| `CalibrationPanel`, `MasteryMap` | `src/components/Insights.jsx` | Maîtrise et calibration | Changer les graphiques |
| `ErrorBoundary` | `src/components/ErrorBoundary.jsx` | Filet de sécurité React | Changer l'écran d'erreur |

---

## 8. Recettes de modification

### 8.1 Changer la valeur d'une leçon ou d'un quiz

1. Modifier `XP_PER_LESSON` ou `XP_PER_QUIZ_ANSWER` dans `server/src/lib/points.js`.
2. Vérifier `src/utils/progress.js` : les constantes d'affichage doivent rester cohérentes.
3. Mettre à jour les tests de `progressRules`, `progress.test.js` et les tests d'API.
4. Ne jamais modifier l'XP dans le navigateur.

### 8.2 Ajouter un champ modifiable par l'apprenant

1. Ajouter le champ dans `emptyProgress` et `normalizeProgress` côté serveur.
2. Ajouter le champ dans `progressShape.js` côté client.
3. Si l'apprenant peut l'éditer, l'ajouter à `LEARNER_FIELDS`.
4. Mettre à jour `progressReducer`, `useProgress` et les tests.
5. Prévoir une valeur par défaut pour les anciens documents.

### 8.3 Ajouter une route API

1. Ajouter le schéma Zod dans `server/src/lib/schemas.js`.
2. Créer la route dans le routeur concerné, avec `requireAuth` et le rôle nécessaire.
3. Écrire la logique métier dans `server/src/lib/`, pas dans la route.
4. Ajouter la fonction dans le service client correspondant.
5. Ajouter un test API avec une base jetable.
6. Documenter la route dans le README.

### 8.4 Ajouter une page

1. Créer `src/pages/MaPage.jsx`.
2. Déclarer la page dans `src/router.js` (`SIMPLE` ou `switch`).
3. Ajouter le rendu dans `App.jsx`.
4. Ajouter le lien dans la navigation.
5. Ajouter un test de route et un test de rendu.
6. Vérifier le titre de l'onglet via `pageTitle`.

### 8.5 Changer les règles d'un quiz

1. `quizTiming.js` pour la durée.
2. `passPercentOf` et `gradeAttempt` pour le seuil et le score.
3. `applyQuiz` pour l'XP.
4. `QuizAttempt` pour l'état de la tentative.
5. Mettre à jour les tests de quiz et la page `Quiz`.

### 8.6 Ajouter une action administrateur

1. Ajouter la route dans `routes/admin.js`.
2. Vérifier `requireAdmin`.
3. Ajouter la fonction dans `src/services/admin.js`.
4. Ajouter le contrôle dans `AdminUsers.jsx`.
5. Tester qu'un formateur reçoit bien 403.

### 8.7 Brancher une nouvelle intégration

1. Lire la configuration dans `config.js`.
2. Ajouter la variable dans `server/.env.example` et le README.
3. Créer un module dans `server/src/lib/`.
4. Prévoir un état « non configuré » explicite (503), pas un crash.
5. Écrire les tests avec un faux fournisseur ; ne jamais appeler le vrai service dans les tests ni dans le workflow CI proposé.

### 8.8 Modifier le streak ou le gel

1. Lire `withActivity` et `getStreak`.
2. Modifier la fenêtre de gel (30 jours) ou la règle de jour manquant.
3. Mettre à jour les tests de progression et l'affichage du Dashboard.
4. Vérifier que le gel ne donne jamais d'XP.

### 8.9 Modifier le certificat

1. `issueCertificateToken` et `readCertificateToken`.
2. `routes/insights.js` pour la génération.
3. `routes/certificates.js` pour la vérification.
4. La page `Certificate` et `Verify`.
5. Tester un jeton falsifié et un cours non terminé.

### 8.10 Mettre à jour les tests

- Client : `npx vitest run src` (265 tests, 39 fichiers, jsdom). La commande `npm test` n'est pas filtrée sur `src` dans cette branche.
- API : `npm run test:api` (138 tests, 26 fichiers, MongoDB).
- Lint : `npm run lint` ; pour l'API, `cd server && npx eslint src test` (le script `lint:api` est ajouté par la branche CI).
- Build : `npm run build`.
- CI : `.github/workflows/ci.yml` n'existe pas dans cette branche ; le workflow est proposé dans `ci/github-actions` (PR #1).

---

## 9. Tests et CI proposée

### 9.1 Commandes

```bash
npx vitest run src          # 265 tests client, 39 fichiers
npm run test:api            # 138 tests API, 26 fichiers
npm run lint                # ESLint du client
cd server && npx eslint src test  # ESLint de l'API
npm run build               # build Vite de production
```

### 9.2 Fonctionnement

- Les tests client utilisent `jsdom` et un faux API (`src/test/fakeApi.js`).
- Les tests API utilisent Supertest et une base MongoDB jetable par fichier.
- `server/test/helpers.js` crée un nom de base unique à partir du PID et d'un suffixe aléatoire.
- Cette branche ne contient pas `.github/workflows/ci.yml`.
- Le workflow proposé dans `ci/github-actions` démarre un service MongoDB 7, lance les deux jobs et ne nécessite
  aucune clé Resend, OpenAI ou Stripe.

### 9.3 Ce qu'il faut tester quand on modifie…

| Modification | Tests à ajouter ou relancer |
| --- | --- |
| Règle d'XP | `server/test/progress.test.js`, tests de `progressRules` |
| Quiz | `quizAttempts.test.js`, `quizFinalization.test.js`, `Quiz.test.jsx` |
| Auth | `auth.test.js`, `recovery.test.js` |
| Progression locale | `hooks.test.jsx`, `progressReducer.test.js` |
| Cours formateur | `courses.test.js`, `CourseBuilder.test.jsx` |
| Analytics | `analytics.test.js`, `Insights.test.jsx` |
| Certificat | `insights.test.js`, `Certificate.test.jsx`, `Verify.test.jsx` |
| Routeur | `router.test.js` |
| CI (proposée) | vérifier les deux jobs du workflow de `ci/github-actions` |

---

## 10. Limites connues et réponses honnêtes

- La synchronisation de progression est en **dernier écrivain gagnant**. Deux appareils qui écrivent au même moment
  ne sont pas fusionnés.
- Les notes utilisent un **délai de 1 200 ms** avant l'envoi serveur. Une navigation immédiate peut perdre la
  dernière sauvegarde ; c'est une amélioration prévue.
- Les analytics formateur chargent les progressions en mémoire. Cela reste simple mais ne passe pas à l'échelle.
- Le chat temps réel utilise un hub SSE **en mémoire**. Plusieurs instances API nécessiteraient Redis ou un bus
  partagé.
- Les intégrations email, IA et Stripe sont **optionnelles** et affichent un état explicite si la clé manque.
- Il n'y a pas encore de notifications email planifiées : les préférences `dailyReminder` et `weeklySummary` sont
  locales et n'envoient rien.
- Les tests de bout en bout Playwright ne sont pas dans le workflow CI proposé ; les scripts `e2e/` sont anciens.
- L'interface est en anglais ; il n'y a pas d'i18n.
- Le routeur par hash est simple, mais moins propre pour le SEO qu'un routeur serveur.
- MongoDB est pratique pour les documents imbriqués (cours, progression), mais les agrégations analytiques massives
  demandent une pipeline dédiée.

---

## 11. Questions probables du professeur

### Architecture et sécurité

**1. Pourquoi le serveur est-il le seul à attribuer l'XP ?**
Parce que le navigateur est modifiable. Si le client envoyait son XP, n'importe qui pourrait falsifier le classement.
Le serveur vérifie l'action (leçon terminée, quiz corrigé) et applique `applyLesson` ou `applyQuiz`.

**2. Comment empêchez-vous un apprenant d'envoyer un faux total dans `PUT /me/progress` ?**
`mergeLearnerFields` n'accepte que `notes`, `bookmarks`, `seenAchievements`, `enrolledCourses`, `savedCourses` et
`targets`. `xp`, `completedLessons`, `completedQuizzes` et `completedCourses` sont ignorés.

**3. Différence entre authentification et autorisation ?**
L'authentification vérifie l'identité (cookie JWT). L'autorisation vérifie les droits (`requireInstructor`,
`requireAdmin`, propriété du cours avec `ownCourse`).

**4. Pourquoi recharger l'utilisateur en base à chaque requête ?**
Pour que le rôle, la suspension et `sessionVersion` soient toujours à jour. Un JWT volé ne suffit pas si le compte
est suspendu ou si le mot de passe a changé.

**5. À quoi sert `sessionVersion` ?**
Il est incrémenté lors d'un changement de mot de passe. Les anciens JWT contiennent l'ancienne version et sont
refusés, ce qui déconnecte tous les appareils.

**6. Comment les mots de passe sont-ils stockés ?**
Avec `scrypt` et un sel aléatoire, au format `scrypt$sel$hash`. La comparaison utilise `timingSafeEqual`.

**7. Pourquoi `burnPasswordCheck` ?**
Pour qu'une tentative sur un email inconnu coûte le même temps qu'une tentative sur un email connu. Cela évite de
révéler l'existence d'un compte.

**8. Comment protégez-vous les mutations contre le CSRF ?**
Le cookie est `SameSite=Lax`, et `originGuard` vérifie l'en-tête `Origin` sur les méthodes d'écriture.

**9. Pourquoi ne pas mettre le JWT dans `localStorage` ?**
Parce qu'un script injecté pourrait le lire. Le cookie `httpOnly` n'est pas accessible au JavaScript de la page.

**10. Pourquoi `Cache-Control: no-store` sur les routes personnelles ?**
Pour éviter qu'un proxy ou un navigateur partagé conserve une progression, un certificat ou une réponse privée.

### Progression, quiz et certificats

**11. Où est calculé le streak ?**
Dans `withActivity` côté serveur : une activité est ajoutée à `activityDates`, et un jour manquant peut être couvert
par un gel au maximum une fois tous les 30 jours. L'affichage utilise `getStreak`.

**12. Le gel de streak donne-t-il de l'XP ?**
Non. Il protège la continuité, mais n'invente ni activité ni récompense.

**13. Comment le serveur connaît-il le jour local de l'apprenant ?**
Chaque requête client envoie `X-Timezone-Offset`. `activityDate(req)` convertit cet offset en date `YYYY-MM-DD`.

**14. Comment est calculé le seuil de réussite ?**
`passPercentOf` lit `settings.passPercent` (50 à 100, défaut 60). `gradeAttempt` calcule
`Math.ceil(total × passPercent / 100)`.

**15. Comment empêchez-vous la lecture des réponses ?**
`serializeCourse` ne met `correct` et `explanation` que pour le propriétaire du cours. Le client reçoit les options
sans la clé de correction. `quiz/check` exige une tentative ouverte.

**16. Comment fonctionne le timer d'un quiz ?**
`quiz/start` calcule une `deadline` côté serveur avec `quizWindowMs` et le temps supplémentaire de l'utilisateur.
Le navigateur ne peut ni prolonger ni falsifier cette échéance.

**17. Pourquoi une tentative doit-elle être créée avant de répondre ?**
Pour que la correction soit liée à une tentative identifiée, avec une échéance et un propriétaire. Cela empêche de
collecter les réponses avec des requêtes isolées.

**18. Comment un certificat est-il vérifié ?**
Le jeton contient l'utilisateur et le cours, signés en HMAC. La route publique revérifie la signature puis relit la
progression pour confirmer que le cours est réellement terminé.

**19. Pourquoi un certificat n'est-il pas un simple PDF ?**
Un PDF se falsifie facilement. Le jeton signé + la revérification serveur permettent à un employeur de vérifier le
certificat en ligne.

**20. Comment fonctionne la répétition espacée ?**
`scheduleAttempt` enregistre chaque question avec un intervalle. Une erreur rapproche la révision ; une bonne
réponse l'éloigne. `dueReviewItems` retourne les questions arrivées à échéance.

**21. Pourquoi la file de révision ne donne-t-elle pas d'XP ?**
Pour éviter qu'un apprenant farme des révisions faciles. Elle sert à la mémorisation, pas à la récompense.

### Front-end

**22. Pourquoi centraliser les appels réseau dans `api.js` ?**
Pour centraliser le cookie, le fuseau horaire, le JSON, les erreurs et l'expiration de session. Un `fetch` direct
contournerait ces règles. Seul le flux SSE du chat utilise `EventSource` directement, car il ne passe pas par une
réponse JSON.

**23. Comment `useProgress` évite-t-il d'afficher un écran vide ?**
Il charge d'abord le cache local, puis récupère la version serveur et l'adopte. Le cache local sert aussi de secours
hors ligne.

**24. Pourquoi un reducer pour la progression ?**
Parce que les mises à jour sont nombreuses et doivent rester prévisibles : notes, bookmarks, objectifs, import,
reset. Un reducer centralise les transitions et facilite les tests.

**25. Pourquoi les cours intégrés et les cours MongoDB sont-ils fusionnés ?**
Pour que la démo fonctionne sans base de données et que les cours créés par les formateurs apparaissent dans le même
catalogue. `mergeCourses` évite les doublons d'identifiant.

**26. Comment fonctionne le routeur ?**
Il est basé sur le hash (`#/courses/...`). `routeToPath` et `pathToRoute` font la conversion. Cela permet le
rafraîchissement, les liens profonds et les boutons précédent/suivant sans serveur de routage.

**27. Pourquoi un routeur par hash plutôt que BrowserRouter ?**
Parce que l'application peut être servie comme fichier statique sans règle de rewrite serveur. Le compromis est un
SEO plus faible et des URLs avec `#`.

**28. Où sont stockées les préférences d'accessibilité ?**
Dans `localStorage`, via `SettingsProvider`. Elles sont appliquées par des attributs `data-*` sur `<html>`.
Les objectifs et le temps supplémentaire, eux, sont sur le compte.

**29. Comment ajouter une page ?**
Créer le composant, l'ajouter dans `router.js`, dans le `switch` de `App.jsx`, dans la navigation, puis ajouter un
test de route et un test de rendu.

**30. Pourquoi le formulaire de cours est-il validé deux fois ?**
Le client valide pour donner un retour immédiat ; le serveur revalide avec Zod car on ne peut pas faire confiance au
navigateur. Les deux règles doivent rester alignées.

### Données, tests et limites

**31. Pourquoi MongoDB ?**
Les cours et les progressions sont des documents imbriqués (leçons, sections, quiz, notes). MongoDB évite beaucoup de
jointures. En contrepartie, les analytics massives demandent des agrégations ou un entrepôt.

**32. Comment gérez-vous deux écritures simultanées sur la progression ?**
`updateProgress` utilise un numéro de version et une mise à jour conditionnelle. En cas de conflit, il relit et
réessaie. Cela protège les récompenses, mais ne fusionne pas les notes de deux appareils.

**33. Comment les tests API évitent-ils de toucher la base de développement ?**
Chaque fichier de test crée une base `learnxp_test_<pid>_<random>` et la supprime après. Le workflow CI proposé
utilise un service MongoDB jetable.

**34. Pourquoi le workflow CI proposé a-t-il deux jobs ?**
Il n'est pas dans cette branche : il est proposé dans `ci/github-actions`. Les deux jobs séparent les tests navigateur
(jsdom) des tests API (MongoDB). Le job client n'a pas besoin de MongoDB ; le job API démarre un service Mongo 7 et
installe les dépendances serveur.

**35. Que se passe-t-il si `RESEND_API_KEY` est absent ?**
Les notifications restent dans la boîte in-app et aucun email n'est envoyé. L'application ne plante pas.

**36. Que se passe-t-il si la clé OpenAI est absente ?**
Les routes IA renvoient un état `AI_SETUP` explicite au lieu d'inventer une réponse.

**37. Que se passe-t-il si Stripe n'est pas configuré ?**
La page Premium explique que le paiement n'est pas configuré. Aucun faux paiement n'est créé.

**38. Comment supprimez-vous un compte ?**
La route `DELETE /api/auth/me` vérifie le mot de passe, puis `purgeUser` supprime les données liées. Les tests de
cascade vérifient qu'il ne reste pas d'orphelins.

**39. Quelles sont les principales limites du projet ?**
Dernier écrivain gagnant sur la progression, notes avec debounce, analytics en mémoire, chat SSE mono-instance,
intégrations optionnelles, absence de notifications planifiées et de tests E2E dans le workflow CI proposé.

**40. Quelle serait la prochaine priorité ?**
Rendre les notifications réellement planifiées, fiabiliser la sauvegarde des notes, puis ajouter une fusion de
progression multi-appareil. Ensuite : types de questions, hors-ligne et analytique agrégée.

---

## 12. Glossaire

| Terme | Définition |
| --- | --- |
| **Apprenant** | Utilisateur qui suit des cours |
| **Formateur** | Utilisateur qui crée et publie des cours |
| **Admin** | Modérateur de la plateforme |
| **Cohorte** | Groupe d'apprenants avec un cours et une échéance |
| **XP** | Points d'expérience attribués par le serveur |
| **Streak** | Jours consécutifs d'activité |
| **Gel de streak** | Protection d'un jour manquant, sans XP |
| **Tentative** | Objet `QuizAttempt` créé au démarrage d'un quiz |
| **Normalisation** | Nettoyage et validation d'une structure de données |
| **Idempotence** | Capacité à répéter une opération sans produire un doublon |
| **HMAC** | Signature cryptographique utilisée pour les certificats |
| **JWT** | Jeton signé utilisé pour la session |
| **SSE** | Server-Sent Events, flux temps réel du chat |
| **Zod** | Bibliothèque de validation des schémas |
| **Vitest** | Framework de tests |
| **Supertest** | Bibliothèque de tests HTTP pour l'API |

---

## 13. Résumé pour l'oral

Si vous devez retenir un seul fil conducteur :

> Le navigateur affiche et propose des actions ; le serveur vérifie, calcule et enregistre les récompenses.
> `progressRules` décide de l'XP, `progressStore` protège l'écriture, `useProgress` synchronise l'affichage, et les
> tests vérifient que ces règles ne divergent pas ; le workflow CI proposé rejoue ces vérifications.

Les trois phrases à savoir dire :

1. **« L'XP n'est jamais envoyé par le client : il est calculé par le serveur à partir d'actions vérifiées. »**
2. **« La progression locale est un cache d'affichage, pas une source de vérité. »**
3. **« Les intégrations optionnelles échouent proprement et le workflow CI proposé n'utilise aucun secret réel. »**
