# -*- coding: utf-8 -*-
"""LearnXP — document Word compagnon : une section par slide, avec ses fonctions."""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from pptx import Presentation

INK = RGBColor(0x1B, 0x24, 0x30)
ACCENT = RGBColor(0x0F, 0x76, 0x6E)
MUTED = RGBColor(0x5B, 0x68, 0x78)
HEADER_FILL = "12203A"
ZEBRA = "F5F7FA"
NOTE_FILL = "EEF4F3"

DECK = "LearnXP-Presentation-notes.pptx"
if not os.path.exists(DECK):
    DECK = "LearnXP-Presentation.pptx"

prs = Presentation(DECK)
NOTES = [s.notes_slide.notes_text_frame.text.strip() for s in prs.slides]
assert len(NOTES) == 17, len(NOTES)

# ----------------------------------------------------------------- données
SLIDES = [
    dict(n=1, chapter="Ouverture", title="LearnXP — deux rôles, un catalogue", shows=[
        "Titre « LearnXP » et sous-titre en deux lignes : « Deux rôles, un catalogue, des préférences qui tiennent ».",
        "Bandeau d'identité : quatre sujets (comptes, cours, profil, réglages), date et source du contenu.",
        "Carte de cours en aperçu à droite : catégorie, niveau, titre, volume, XP, note, progression, bouton.",
        "Trois pastilles : 2 rôles · 4 étapes de publication · 5 réglages locaux.",
        "Mention explicite : « Aperçu d'interface — chiffres illustratifs ».",
    ], fns=[]),
    dict(n=2, chapter="Ouverture", title="Quatre sujets, rien de plus", shows=[
        "Quatre blocs numérotés 01 à 04 : comptes et rôles, cours, profil, réglages.",
        "Chaque bloc porte une phrase de contenu et sa plage de slides.",
        "Bandeau « Hors périmètre » : communauté, chat, cohortes, facturation, administration.",
    ], fns=[]),
    dict(n=3, chapter="01 · Comptes", title="Deux rôles, une seule base d'utilisateurs", shows=[
        "Deux colonnes LEARNER / INSTRUCTOR : condition de création et quatre capacités chacune.",
        "Bloc « NE PEUT PAS » dans chaque colonne (créer sans code ; modifier le cours d'un autre).",
        "Bandeau : un formateur est aussi un apprenant, le type de compte est figé à sa création.",
    ], fns=[
        ("registerSchema", "server/src/lib/schemas.js", "Valide le rôle choisi (learner ou instructor) et le code formateur à l'inscription."),
        ("requireAuth", "server/src/middleware/auth.js", "Relit l'utilisateur et son rôle en base à chaque requête."),
        ("requireInstructor", "server/src/middleware/auth.js", "Ouvre les routes de création aux formateurs (et aux admins)."),
        ("requireAdmin", "server/src/middleware/auth.js", "Réserve les routes d'administration aux admins."),
        ("toPublic", "server/src/models/User.js", "Expose le rôle au client sans les champs sensibles (hash, verrouillage…)."),
    ]),
    dict(n=4, chapter="01 · Comptes", title="De l'inscription à la session", shows=[
        "Quatre étapes numérotées : créer le compte, choisir Learn ou Teach, ouvrir une session, récupérer son compte.",
        "Carte « Garde-fous » : verrouillage, limites par IP, temps de réponse constant, cookie et originGuard, déconnexion globale.",
        "Rappel : l'email n'est jamais modifiable, il identifie le compte.",
    ], fns=[
        ("registerAccount", "src/services/auth.js", "Envoie le formulaire d'inscription à l'API."),
        ("registerSchema", "server/src/lib/schemas.js", "Impose un nom, un email valide, huit caractères minimum et un rôle autorisé."),
        ("signSession", "server/src/lib/tokens.js", "Signe le JWT de session déposé dans un cookie httpOnly."),
        ("readSession", "server/src/lib/tokens.js", "Vérifie le JWT et reconstruit la session à la requête suivante."),
        ("hashPassword", "server/src/lib/password.js", "Hache le mot de passe en scrypt avec un sel aléatoire."),
        ("createActionToken", "server/src/lib/actionTokens.js", "Émet le jeton à usage unique de réinitialisation ou de vérification."),
    ]),
    dict(n=5, chapter="01 · Comptes", title="Ce que le rôle change vraiment : l'autorisation", shows=[
        "Quatre contrôles successifs : requireAuth, rôle, requireInstructor, ownCourse.",
        "Tableau de six routes : qui peut, et quelle réponse sinon (401, 403, 404).",
        "Bandeau : un cours d'un autre formateur répond 404 et non 403, pour ne pas révéler son existence.",
    ], fns=[
        ("requireAuth", "server/src/middleware/auth.js", "Transforme le cookie de session en utilisateur relu en base."),
        ("requireInstructor", "server/src/middleware/auth.js", "Contrôle le rôle avant les routes de création."),
        ("requireAdmin", "server/src/middleware/auth.js", "Contrôle le rôle avant les routes d'administration."),
        ("ownCourse", "server/src/routes/courses.js", "Vérifie que le cours visé appartient bien au formateur connecté."),
        ("originGuard", "server/src/middleware/auth.js", "Refuse les écritures dont l'en-tête Origin ne correspond pas."),
        ("toPublic", "server/src/models/User.js", "Fixe la forme de l'utilisateur renvoyé au client."),
    ]),
    dict(n=6, chapter="02 · Cours", title="Le catalogue de l'apprenant", shows=[
        "Carte « Chaque carte affiche » : six éléments, du niveau au bouton contextuel.",
        "Carte « Trouver un cours » : recherche, catégories, six filtres de progression, pagination.",
        "Bandeau : seuls les cours publiés sortent du serveur, la progression vient du cache local puis de l'API.",
    ], fns=[
        ("listPublishedCoursePage", "src/services/coursesApi.js", "Récupère une page de cours publiés (recherche, catégorie, niveau)."),
        ("getCourse", "src/services/coursesApi.js", "Charge le détail d'un cours par identifiant ou slug."),
        ("serializeCourse", "server/src/lib/serialize.js", "Met en forme le cours pour l'API, sans la clé de correction."),
        ("useCourses", "src/hooks/useCourses.js", "Charge, pagine et fusionne cours intégrés et cours de la base."),
        ("getCourseProgress", "src/utils/progress.js", "Calcule le pourcentage de progression affiché sur la carte."),
        ("visibleCustomCourses", "src/utils/customCourses.js", "Garde les cours publiés et les brouillons de leur auteur."),
    ]),
    dict(n=7, chapter="02 · Cours", title="La page d'un cours : décider, puis commencer", shows=[
        "Trois actions : Enroll, Start / Continue learning, Save for later.",
        "Repères : leçons, durée, XP, note, seuil de réussite annoncé, date « Finish by ».",
        "Aperçu du programme : quatre lignes, progression à 62 %, note de fin de cours.",
        "Bandeau : l'aperçu d'un brouillon inclut les réponses et ne rapporte rien.",
    ], fns=[
        ("enrollCourse", "src/services/coursesApi.js", "Inscrit l'apprenant au cours."),
        ("fetchReviews", "src/services/reviews.js", "Charge la note moyenne, les avis et celui de l'apprenant."),
        ("saveReview", "src/services/reviews.js", "Crée ou met à jour l'avis, réservé aux apprenants inscrits."),
        ("planPace", "src/utils/progress.js", "Convertit la date de fin visée en rythme hebdomadaire."),
        ("getPassScore", "src/utils/progress.js", "Calcule le nombre de bonnes réponses exigé pour réussir."),
        ("isEnrolled", "src/utils/progress.js", "Détermine si l'apprenant peut laisser un avis."),
    ]),
    dict(n=8, chapter="02 · Cours", title="Suivre un cours : leçon, quiz, certificat", shows=[
        "Cinq étapes numérotées, de la lecture à la certification.",
        "Carte « Ce qui protège l'apprenant » : temps supplémentaire, clé masquée, réponse vide, expiration.",
        "Bandeau : le navigateur n'envoie que des identifiants et des choix.",
    ], fns=[
        ("completeLessonRequest", "src/services/coursesApi.js", "Signale une leçon terminée à l'API."),
        ("startQuizAttempt", "src/services/coursesApi.js", "Ouvre une tentative et récupère l'échéance fixée par le serveur."),
        ("gradeQuizAttempt", "src/services/coursesApi.js", "Envoie les réponses et récupère le résultat corrigé."),
        ("applyLesson", "server/src/lib/progressRules.js", "Ajoute 50 XP une seule fois, puis met à jour semaine, streak et complétion."),
        ("applyQuiz", "server/src/lib/progressRules.js", "Attribue score × 100 XP à la première réussite seulement."),
        ("gradeAttempt", "server/src/lib/quiz.js", "Corrige l'ensemble, calcule le score, le seuil et la répartition par thème."),
    ]),
    dict(n=9, chapter="02 · Cours", title="La page Teach du formateur", shows=[
        "Quatre indicateurs : publiés, brouillons, apprenants, score moyen (valeurs de maquette).",
        "Tableau des six actions possibles sur un cours.",
        "Carte « Learner insights » : activité, progression, réussite, inactifs, export CSV.",
    ], fns=[
        ("listMyCourses", "src/services/coursesApi.js", "Charge les cours du formateur avec leurs statistiques."),
        ("publishCourse", "src/services/coursesApi.js", "Publie le cours après validation serveur."),
        ("unpublishCourse", "src/services/coursesApi.js", "Repasse le cours en brouillon sans effacer la progression."),
        ("duplicateCourse", "src/services/coursesApi.js", "Crée une copie en brouillon et ouvre le studio."),
        ("deleteCourse", "src/services/coursesApi.js", "Supprime le cours et déclenche la purge des données liées."),
        ("analyticsForCourses", "server/src/lib/stats.js", "Calcule inscrits, complétions, taux de réussite, tendance et inactifs."),
        ("insightsCsv", "src/utils/analyticsCsv.js", "Produit l'export CSV du roster et des questions."),
    ]),
    dict(n=10, chapter="02 · Cours", title="Le studio, en quatre étapes", shows=[
        "Quatre étapes numérotées, chacune avec sa finalité et la liste des champs concernés.",
        "Course details, Curriculum, Assessment, Review & publish.",
    ], fns=[
        ("emptyDraft", "src/utils/customCourses.js", "Crée le brouillon vide (une leçon, trois questions, réglages par défaut)."),
        ("draftFromCourse", "src/utils/customCourses.js", "Recharge un cours existant dans le modèle éditable du studio."),
        ("payloadFromDraft", "src/utils/customCourses.js", "Prépare le corps envoyé à l'API, identifiants de leçons et de questions compris."),
        ("validateCourse", "src/utils/customCourses.js", "Donne le retour immédiat du studio, avant l'appel réseau."),
        ("readiness", "src/utils/customCourses.js", "Construit la checklist de publication, bloquants et recommandations."),
        ("saveCourse", "src/services/coursesApi.js", "Sauvegarde le brouillon avec le numéro de version courant."),
    ]),
    dict(n=11, chapter="02 · Cours", title="Publier : une checklist, deux validateurs", shows=[
        "Six points de contrôle : quatre bloquants, deux recommandés.",
        "Carte « Côté serveur » : liste d'erreurs, code 400, schéma Zod, bouton Fix.",
        "Bandeau : une leçon publiée ne peut plus être renommée ni supprimée.",
        "Conclusion : la validation client n'est qu'un confort d'édition.",
    ], fns=[
        ("readiness", "src/utils/customCourses.js", "Affiche la checklist et son état dans le studio."),
        ("validateCourse", "src/utils/customCourses.js", "Applique les mêmes règles côté navigateur pour l'édition."),
        ("publishProblems", "server/src/lib/schemas.js", "Rejoue les règles côté serveur et renvoie { path, message }."),
        ("courseInputSchema", "server/src/lib/schemas.js", "Revalide chaque champ du cours à la sauvegarde."),
        ("publishCourse", "src/services/coursesApi.js", "Déclenche la publication et remonte les erreurs à l'interface."),
    ]),
    dict(n=12, chapter="02 · Cours", title="Le cycle de vie d'un cours", shows=[
        "Deux états : brouillon et publié, avec les flèches Publish et Unpublish.",
        "Note : la suppression est possible depuis les deux états, via une purge.",
        "Tableau de six situations et de leur comportement (409, titre unique, leçons verrouillées, duplication, purge).",
    ], fns=[
        ("ownCourse", "server/src/routes/courses.js", "Protège chaque écriture en vérifiant le propriétaire."),
        ("purgeCourse", "server/src/lib/purge.js", "Supprime progression, tentatives, avis et signalements liés au cours."),
        ("uniqueSlug", "server/src/lib/slug.js", "Génère une URL unique quand le titre change."),
        ("assertCourseRoom", "server/src/routes/courses.js", "Applique la limite de 50 cours par formateur, duplication comprise."),
        ("unpublishCourse", "src/services/coursesApi.js", "Renvoie le cours en brouillon sans toucher aux données des apprenants."),
    ]),
    dict(n=13, chapter="02 · Cours", title="Ce qu'un cours contient réellement", shows=[
        "Tableau de sept champs : titre et slug, catégorie et niveau, description, réglages, leçons, quiz, statut et version.",
        "Deux cartes : les collections liées et la raison du document unique.",
    ], fns=[
        ("serializeLesson", "server/src/lib/serialize.js", "Met en forme une leçon pour l'API."),
        ("serializeQuestion", "server/src/lib/serialize.js", "Met en forme une question, avec ou sans la clé de correction."),
        ("serializeCourse", "server/src/lib/serialize.js", "Assemble le cours complet et décide ce qui est exposé."),
        ("toCourse", "src/utils/customCourses.js", "Convertit un cours de l'API au format attendu par l'interface."),
        ("purgeCourse", "server/src/lib/purge.js", "Nettoie les données satellites à la suppression."),
    ]),
    dict(n=14, chapter="03 · Profil", title="Le profil raconte l'apprenant", shows=[
        "Six éléments de la page : en-tête, édition du nom, niveau, quatre statistiques, historique, succès.",
        "Aperçu du profil : avatar à initiales, niveau 7, barre d'XP, trois compteurs, deux tentatives.",
        "Mention : aperçu d'interface, chiffres illustratifs.",
    ], fns=[
        ("updateProfile", "src/services/auth.js", "Modifie le seul nom affiché, entre 2 et 60 caractères."),
        ("listQuizAttempts", "src/services/coursesApi.js", "Charge les 30 dernières tentatives avec leur revue."),
        ("getLevelInfo", "src/utils/progress.js", "Calcule le niveau, son nom et la progression vers le suivant."),
        ("getStreak", "src/utils/progress.js", "Compte les jours consécutifs d'activité, gel compris."),
        ("computeEarned", "src/data/achievements.js", "Détermine les succès débloqués à partir des compteurs."),
    ]),
    dict(n=15, chapter="04 · Réglages", title="Deux sources de vérité, à ne pas confondre", shows=[
        "Tableau de sept réglages : nom, lieu de stockage, effet.",
        "Quatre réglages locaux, trois réglages de compte.",
        "Bandeau : les trois derniers passent par une route dédiée et s'appliquent vraiment.",
    ], fns=[
        ("useSettings", "src/hooks/useSettings.jsx", "Expose les préférences locales et leur mise à jour."),
        ("normalizeSettings", "src/state/settings.js", "Valide et complète les préférences avant stockage."),
        ("updatePreferences", "src/services/auth.js", "Enregistre temps supplémentaire et objectifs sur le compte."),
        ("loadSettings", "src/services/storage.js", "Relit les préférences de l'appareil pour l'utilisateur."),
        ("saveSettings", "src/services/storage.js", "Écrit les préférences locales, appareil par appareil."),
    ]),
    dict(n=16, chapter="04 · Réglages", title="Accessibilité, données, sécurité", shows=[
        "Trois cartes : lecture et accessibilité, vos données, compte et sécurité.",
        "Chaque carte porte quatre à cinq engagements concrets et sa portée (appareil, sauvegarde, serveur).",
    ], fns=[
        ("buildExport", "src/utils/progress.js", "Fabrique le fichier JSON de sauvegarde (notes, favoris, préférences)."),
        ("parseImport", "src/utils/progress.js", "Valide un fichier importé et refuse les champs de récompense."),
        ("clearProgress", "src/services/coursesApi.js", "Réinitialise la progression du compte."),
        ("changePassword", "src/services/auth.js", "Change le mot de passe et invalide toutes les sessions."),
        ("deleteAccount", "src/services/auth.js", "Supprime le compte après confirmation du mot de passe."),
        ("purgeUser", "server/src/lib/purge.js", "Efface les données liées au compte, y compris les cours créés."),
    ]),
    dict(n=17, chapter="Synthèse", title="Trois idées à retenir", shows=[
        "Trois idées numérotées : le rôle vit en base, le cours est un document versionné, le profil relit et les réglages agissent.",
        "Bandeau final : le parcours tient en quatre écrans (Courses, Teach, Profile, Settings).",
    ], fns=[]),
]

assert [s["n"] for s in SLIDES] == list(range(1, 18))

# ----------------------------------------------------------------- styles
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2)
sec.top_margin = Cm(1.9)
sec.bottom_margin = Cm(1.9)

normal = doc.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(10.5)
normal.font.color.rgb = INK
normal.paragraph_format.space_after = Pt(4)
normal.paragraph_format.line_spacing = 1.12
normal.element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "Calibri")

for name, size, before, after in (("Heading 1", 17, 20, 6), ("Heading 2", 12.5, 12, 3)):
    st = doc.styles[name]
    st.font.name = "Calibri"
    st.font.size = Pt(size)
    st.font.bold = True
    st.font.color.rgb = RGBColor(0x12, 0x20, 0x3A)
    st.paragraph_format.space_before = Pt(before)
    st.paragraph_format.space_after = Pt(after)
    st.paragraph_format.keep_with_next = True
    rpr = st.element.get_or_add_rPr()
    rpr.rFonts.set(qn("w:eastAsia"), "Calibri")


def shade(cell, hex_fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    tcPr.append(shd)


def cell_text(cell, text, bold=False, color=INK, size=9.5, mono=False, italic=False,
              align=WD_ALIGN_PARAGRAPH.LEFT):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = align
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(1)
    p.paragraph_format.line_spacing = 1.05
    run = p.add_run(text)
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = color
    run.font.name = "Consolas" if mono else "Calibri"
    if mono:
        run.font.size = Pt(size - 0.5)


def table_borders(table, color="DCE2EA", size=4):
    tblPr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement("w:%s" % edge)
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(size))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)
        borders.append(el)
    tblPr.append(borders)


def repeat_header(row):
    trPr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:tblHeader")
    el.set(qn("w:val"), "true")
    trPr.append(el)


def make_table(headers, rows, widths, mono_first=True):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.LEFT
    t.autofit = False
    table_borders(t)
    head = t.rows[0]
    repeat_header(head)
    for i, h in enumerate(headers):
        c = head.cells[i]
        c.width = Cm(widths[i])
        shade(c, HEADER_FILL)
        cell_text(c, h.upper(), bold=True, color=RGBColor(0xFF, 0xFF, 0xFF), size=8.5)
    for j, row in enumerate(rows):
        cells = t.add_row().cells
        for i, val in enumerate(row):
            cells[i].width = Cm(widths[i])
            if j % 2 == 1:
                shade(cells[i], ZEBRA)
            cell_text(cells[i], str(val), mono=(mono_first and i == 0),
                      color=ACCENT if (mono_first and i == 0) else INK, size=9.2)
    return t


def note_block(text):
    t = doc.add_table(rows=1, cols=1)
    t.autofit = False
    table_borders(t, color="D7E6E3", size=4)
    c = t.rows[0].cells[0]
    c.width = Cm(17)
    shade(c, NOTE_FILL)
    c.text = ""
    p = c.paragraphs[0]
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.12
    r = p.add_run("À l'oral  ·  ")
    r.font.bold = True
    r.font.size = Pt(9)
    r.font.color.rgb = ACCENT
    r2 = p.add_run(text)
    r2.font.italic = True
    r2.font.size = Pt(9.5)
    r2.font.color.rgb = RGBColor(0x33, 0x3D, 0x4A)


def add_footer():
    footer = doc.sections[0].footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("LearnXP  ·  Les 17 slides et leurs fonctions  ·  ")
    run.font.size = Pt(8)
    run.font.color.rgb = MUTED
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    r = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), "16")
    rpr.append(sz)
    r.append(rpr)
    t = OxmlElement("w:t")
    t.text = "1"
    r.append(t)
    fld.append(r)
    p._p.append(fld)


add_footer()

# ----------------------------------------------------------------- page de garde
p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(60)
r = p.add_run("LEARNXP")
r.font.size = Pt(11)
r.font.bold = True
r.font.color.rgb = ACCENT
p.paragraph_format.space_after = Pt(6)

p = doc.add_paragraph()
r = p.add_run("Les 17 slides,\ndécrites avec leurs fonctions")
r.font.size = Pt(30)
r.font.bold = True
r.font.color.rgb = RGBColor(0x12, 0x20, 0x3A)
p.paragraph_format.line_spacing = 1.05
p.paragraph_format.space_after = Pt(14)

p = doc.add_paragraph()
r = p.add_run("Document compagnon de la présentation LearnXP-Presentation.pptx. Pour chaque slide : ce qu'elle "
              "montre, les fonctions qu'elle mobilise (fichier et rôle) et la note de présentateur.")
r.font.size = Pt(11)
r.font.color.rgb = MUTED
p.paragraph_format.space_after = Pt(10)

make_table(["Repère", "Valeur"], [
    ["Présentation", "LearnXP-Presentation.pptx — 17 slides, 16:9"],
    ["Périmètre", "Comptes teacher / learner, cours, profil, réglages"],
    ["Source", "Code du dépôt, branche docs/guide-fonctions-fr"],
    ["Date", "Décembre 2026"],
    ["Fonctions décrites", str(sum(len(s["fns"]) for s in SLIDES))],
], [4.2, 12.8])

doc.add_page_break()

# ----------------------------------------------------------------- mode d'emploi
doc.add_heading("Comment lire ce document", level=1)
for text in [
    "Chaque section décrit une slide dans l'ordre de la présentation. Le titre de section reprend le titre affiché.",
    "« Ce que la slide montre » résume uniquement le contenu visible : aucun élément n'est ajouté ici.",
    "Le tableau des fonctions donne le nom exact tel qu'il existe dans le code, son fichier et son rôle. "
    "Les chemins sont relatifs à la racine du dépôt : src/ pour le navigateur, server/src/ pour l'API.",
    "La colonne « Fonction » correspond à la ligne FONCTIONS imprimée en bas de la slide ; certaines slides "
    "citent en plus des fonctions utilisées en coulisse, signalées ici.",
    "Le bloc « À l'oral » reprend la note de présentateur enregistrée dans le fichier PowerPoint.",
    "Aucun nom n'est inventé : chaque fonction listée a été retrouvée dans le dépôt lors de la rédaction.",
]:
    doc.add_paragraph(text, style="List Bullet")

doc.add_heading("Vue d'ensemble", level=1)
rows = []
for s in SLIDES:
    names = ", ".join(f[0] for f in s["fns"][:3])
    if len(s["fns"]) > 3:
        names += ", …"
    rows.append([str(s["n"]), s["title"], s["chapter"].replace("0", "").replace(" · ", " · "),
                 str(len(s["fns"])), names or "—"])
make_table(["N°", "Titre de la slide", "Partie", "Fonctions", "Principales"], rows,
           [1.0, 7.0, 3.0, 1.8, 4.2])
doc.add_paragraph("Les slides 1, 2 et 17 sont des slides de cadrage : elles ne mobilisent aucune fonction.",
                  style="List Bullet")

# ----------------------------------------------------------------- sections
current_chapter = None
for s in SLIDES:
    if s["chapter"] != current_chapter:
        current_chapter = s["chapter"]
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(16)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(current_chapter.upper())
        r.font.size = Pt(8.5)
        r.font.bold = True
        r.font.color.rgb = ACCENT
        r.font.name = "Calibri"
    doc.add_heading("%d · %s" % (s["n"], s["title"]), level=1)

    doc.add_heading("Ce que la slide montre", level=2)
    for line in s["shows"]:
        doc.add_paragraph(line, style="List Bullet")

    doc.add_heading("Fonctions", level=2)
    if s["fns"]:
        make_table(["Fonction", "Fichier", "Rôle"],
                   [[f[0], f[1], f[2]] for f in s["fns"]], [4.9, 6.2, 5.9])
    else:
        doc.add_paragraph("Aucune fonction : slide de cadrage ou de synthèse, sans appel au code.")

    doc.add_paragraph()
    note_block(NOTES[s["n"] - 1])

# ----------------------------------------------------------------- index
doc.add_page_break()
doc.add_heading("Index des fonctions par fichier", level=1)
by_file = {}
for s in SLIDES:
    for name, path, role in s["fns"]:
        by_file.setdefault(path, []).append((name, s["n"]))
rows = []
for path in sorted(by_file):
    entries = by_file[path]
    names = ", ".join(n for n, _ in entries)
    slides = ", ".join(str(n) for n in sorted(set(n for _, n in entries)))
    rows.append([path, names, slides])
make_table(["Fichier", "Fonctions", "Slides"], rows, [5.6, 8.6, 2.8], mono_first=False)

doc.add_heading("Trois rappels pour la soutenance", level=1)
for text in [
    "Le rôle est une donnée : il vit dans la collection User et se relit à chaque requête, jamais dans le cookie seul.",
    "Un cours est un document versionné : brouillon, publié, dépublié, avec des transitions contrôlées côté serveur.",
    "Le navigateur affiche et propose ; le serveur vérifie, calcule et enregistre. Toute la démonstration tient dans cette phrase.",
]:
    doc.add_paragraph(text, style="List Bullet")

out = "LearnXP-Slides-et-Fonctions.docx"
doc.save(out)
print("ok:", out, "| sections:", len(SLIDES), "| fonctions:", sum(len(s["fns"]) for s in SLIDES),
      "| fichiers:", len(by_file))
