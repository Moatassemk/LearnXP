import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CheckCircle2, CircleAlert, CircleDashed, Copy, Eye,
  Plus, Rocket, Save, Sparkles, Target, Trash2, Clock3, Zap,
} from 'lucide-react';
import { Progress } from '../components/Common.jsx';
import {
  emptyDraft, emptyLesson, emptyMedia, emptyQuestion, emptySection, draftFromCourse, payloadFromDraft,
  validateCourse, readiness, LIMITS, CATEGORIES, LEVELS, COLORS,
} from '../utils/customCourses.js';
import { createCourse, saveCourse, publishCourse, unpublishCourse, deleteCourse, duplicateCourse } from '../services/coursesApi.js';
import { createQuestionBank, listQuestionBanks } from '../services/questionBanks.js';
import { draftQuestions } from '../services/ai.js';
import { exportCourseFile, parseCourseFile } from '../utils/courseTransfer.js';

const STEPS = [
  { id: 'details', label: 'Course details', hint: 'The promise you make to learners' },
  { id: 'lessons', label: 'Curriculum', hint: 'What they will actually do' },
  { id: 'quiz', label: 'Assessment', hint: 'How they prove it stuck' },
  { id: 'publish', label: 'Review & publish', hint: 'Check, then go live' },
];

const makeUid = () => `u${Math.random().toString(36).slice(2, 9)}`;
const withUids = (draft) => ({
  ...draft,
  lessons: draft.lessons.map(lesson => ({ ...lesson, uid: lesson.uid || lesson.id || makeUid() })),
  quiz: draft.quiz.map(question => ({ ...question, uid: question.uid || makeUid() })),
});
const move = (list, from, to) => { if (to < 0 || to >= list.length) return list; const next = [...list]; const [item] = next.splice(from, 1); next.splice(to, 0, item); return next; };
const stepForError = (message) => (/quiz|question|answer/i.test(message) ? 'quiz' : /lesson|introduction|explanation/i.test(message) ? 'lessons' : 'details');
const summarise = (draft) => ({
  lessons: draft.lessons.length,
  minutes: draft.lessons.reduce((sum, lesson) => sum + (Number(lesson.minutes) || 0), 0) + 5,
  xp: draft.lessons.length * 50 + draft.quiz.length * 100,
});

function Field({ id, label, hint, wide, children, counter }) {
  return <div className={`studio-field ${wide ? 'wide' : ''}`}>
    <div className="studio-label"><label htmlFor={id}>{label}</label>{hint && <span>{hint}</span>}{counter && <em>{counter}</em>}</div>
    {children}
  </div>;
}

const Readiness = ({ items, onFix }) => <ul className="studio-checklist">
  {items.map(item => <li key={item.key} className={item.ok ? 'check-ok' : item.recommended ? 'check-soft' : 'check-todo'}>
    {item.ok ? <CheckCircle2 size={16}/> : item.recommended ? <CircleDashed size={16}/> : <CircleAlert size={16}/>}
    <span>{item.label}{item.recommended && !item.ok ? ' — recommended' : ''}</span>
    {!item.ok && !item.recommended && <button type="button" className="text-button" onClick={() => onFix(item.key)}>Fix</button>}
  </li>)}
</ul>;

export function CourseBuilder({ user, editingId, initialCourse, allCourses = [], onSaved, go, push }) {
  const [draft, setDraft] = useState(() => withUids(initialCourse ? draftFromCourse(initialCourse) : emptyDraft(user)));
  const [step, setStep] = useState('details');
  const [dirty, setDirty] = useState(false);
  // Lesson titles a published course must keep, so learner progress keys stay valid.
  const [lockedLessonTitles, setLockedLessonTitles] = useState(() => (initialCourse?.status === 'published' ? (initialCourse.lessons || []).map(lesson => lesson.title).filter(Boolean) : []));
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [errors, setErrors] = useState([]);
  const [conflict, setConflict] = useState(null);
  const [busy, setBusy] = useState(false);
  // Which cards are expanded. Kept out of the draft so opening a card is not an unsaved change.
  const [banks, setBanks] = useState([]);
  const [bankChoice, setBankChoice] = useState('');
  const [bankTitle, setBankTitle] = useState('');
  const [bankBusy, setBankBusy] = useState(false);
  const [aiLesson, setAiLesson] = useState(() => draft.lessons[0]?.title || '');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const transferInput = useRef(null);
  const [openCards, setOpenCards] = useState(() => {
    const open = new Set();
    draft.lessons.forEach((lesson, index) => { if (index === 0 || !lesson.title.trim()) open.add(lesson.uid); });
    draft.quiz.forEach(question => { if (!question.question.trim()) open.add(question.uid); });
    return open;
  });

  useEffect(() => {
    let active = true;
    listQuestionBanks().then(items => { if (active) setBanks(items); }).catch(() => { if (active) setBanks([]); });
    return () => { active = false; };
  }, []);

  const draftRef = useRef(draft);
  // Counts edits, so a save can tell whether the user typed while it was in flight (object identity would not survive
  // the re-render a save itself causes).
  const editsRef = useRef(0);
  const savingRef = useRef(false);
  const queuedRef = useRef(false);
  const onSavedRef = useRef(onSaved);
  const allCoursesRef = useRef(allCourses);
  useEffect(() => { draftRef.current = draft; }, [draft]);
  useEffect(() => { onSavedRef.current = onSaved; allCoursesRef.current = allCourses; }, [onSaved, allCourses]);

  const update = useCallback((patch) => {
    editsRef.current += 1;
    setDraft(current => ({ ...current, ...(typeof patch === 'function' ? patch(current) : patch) }));
    setDirty(true);
    setErrors([]);
  }, []);
  const setLesson = useCallback((index, patch) => update(current => ({
    ...current,
    lessons: current.lessons.map((lesson, i) => (i === index ? { ...lesson, ...patch } : lesson)),
  })), [update]);
  const setQuestion = useCallback((index, patch) => update(current => ({
    ...current,
    quiz: current.quiz.map((question, i) => (i === index ? { ...question, ...patch } : question)),
  })), [update]);

  const live = draft.status === 'published';

  // ---- saving -------------------------------------------------------------
  const save = useCallback(async ({ silent = false } = {}) => {
    const current = draftRef.current;
    if (savingRef.current) { queuedRef.current = true; return null; }
    const problems = validateCourse(current, { publish: false, allCourses: allCoursesRef.current });
    if (problems.length) {
      if (!silent) { setErrors(problems); setStep(stepForError(problems[0])); }
      return null;
    }
    savingRef.current = true;
    const editMark = editsRef.current;
    setSaving(true);
    setSaveError(null);
    try {
      let { id, version } = current;
      if (!id) {
        const created = await createCourse();
        id = created.id; version = created.version;
        // Remember the new id straight away so a failed save can never create a second course.
        draftRef.current = { ...draftRef.current, id, version };
        setDraft(previous => ({ ...previous, id, version }));
        // The draft now has an address: put it in the address bar (without remounting the editor) so a refresh,
        // or a shared link, reopens this course instead of a blank new one.
        if (window.location.hash !== `#/teach/edit/${id}`) window.history.replaceState(null, '', `#/teach/edit/${id}`);
      }
      const result = await saveCourse(id, payloadFromDraft(current), version);
      const saved = result.course;
      setDraft(previous => ({
        ...previous,
        id: saved.id,
        slug: saved.slug,
        version: saved.version,
        status: saved.status,
        publishedAt: saved.publishedAt,
        updatedAt: saved.updatedAt,
        instructorId: saved.instructor.id,
        instructorName: saved.instructor.name,
      }));
      onSavedRef.current?.(saved);
      setSavedAt(new Date());
      setErrors([]);
      setDirty(editsRef.current !== editMark);           // edits made while saving are still unsaved
      return saved;
    } catch (error) {
      if (error?.status === 409 && error.payload?.error?.course) setConflict(draftFromCourse(error.payload.error.course));
      if (error?.fields?.length) setErrors(error.fields.map(field => field.message));
      setSaveError(error?.message || 'Could not save this course.');
      return null;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, []);

  useEffect(() => {
    if (!dirty || saving) return undefined;
    if (!draft.id && draft.title.trim().length < 3) return undefined;
    const timer = setTimeout(() => { save({ silent: true }); }, 1500);
    return () => clearTimeout(timer);
  }, [dirty, saving, draft, save]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // ---- actions ------------------------------------------------------------
  const problems = useMemo(() => validateCourse(draft, { publish: true }), [draft]);
  const checklist = useMemo(() => readiness(draft), [draft]);
  const ready = checklist.filter(item => !item.recommended).every(item => item.ok);
  const summary = summarise(draft);
  const counts = { objectives: draft.objectives.filter(Boolean).length, lessonsDone: draft.lessons.filter(lesson => lesson.title.trim() && lesson.lead.trim() && lesson.sections.some(section => section.text.trim())).length };

  const doPublish = async () => {
    setErrors([]);
    if (problems.length) { setErrors(problems); setStep(stepForError(problems[0])); return; }
    setBusy(true);
    try {
      const saved = await save({ silent: true });
      if (!saved) return;
      const course = await publishCourse(saved.id);
      setDraft(previous => ({ ...previous, status: course.status, publishedAt: course.publishedAt, version: course.version }));
      setLockedLessonTitles(draftRef.current.lessons.map(lesson => lesson.title).filter(Boolean));
      setDirty(false);
      onSavedRef.current?.(course);
      push?.({ kind: 'info', text: `“${course.title}” is live for learners.` });
    } catch (error) {
      if (error?.fields?.length) setErrors(error.fields.map(field => field.message));
      else setSaveError(error?.message || 'Could not publish this course.');
    } finally { setBusy(false); }
  };

  const doUnpublish = async () => {
    if (!draft.id) return;
    setBusy(true);
    try {
      const course = await unpublishCourse(draft.id);
      setDraft(previous => ({ ...previous, status: course.status, version: course.version }));
      onSavedRef.current?.(course);
      push?.({ kind: 'info', text: 'Course hidden from learners. Their progress is kept.' });
    } catch (error) { setSaveError(error?.message || 'Could not unpublish this course.'); } finally { setBusy(false); }
  };

  const doDuplicate = async () => {
    if (!draft.id) return;
    setBusy(true);
    try {
      const course = await duplicateCourse(draft.id);
      onSavedRef.current?.(course);
      push?.({ kind: 'info', text: `Created “${course.title}”.` });
      go('Course Builder', { editId: course.id });
    } catch (error) { setSaveError(error?.message || 'Could not duplicate this course.'); } finally { setBusy(false); }
  };

  const doDelete = async () => {
    if (!draft.id) return go('Teach');
    if (!window.confirm(`Delete “${draft.title || 'this course'}”? This cannot be undone, and learners who started it lose access.`)) return;
    setBusy(true);
    try {
      await deleteCourse(draft.id);
      push?.({ kind: 'info', text: 'Course deleted.' });
      go('Teach');
    } catch (error) { setSaveError(error?.message || 'Could not delete this course.'); setBusy(false); }
  };

  const saveAndExit = async () => {
    const saved = await save({ silent: false });
    if (saved) go('Teach');
  };

  const leave = async () => {
    if (dirty && draft.title.trim().length >= 3) {
      // Never lose work on the way out: save first, and stay if that fails.
      const saved = await save({ silent: true });
      if (!saved) { setErrors(validateCourse(draft, { allCourses })); return; }
    } else if (dirty && (draft.title.trim() || draft.description.trim())
      && !window.confirm('Leave without saving this new course?')) return;
    go('Teach');
  };
  const toggleCard = (uid, open) => setOpenCards(previous => {
    const next = new Set(previous);
    if (open) next.add(uid); else next.delete(uid);
    return next;
  });

  const fix = (key) => {
    if (key === 'quiz') setStep('quiz');
    else if (key === 'lessons') setStep('lessons');
    else setStep('details');
  };

  const addLesson = () => { const lesson = { ...emptyLesson(), uid: makeUid() }; setOpenCards(previous => new Set(previous).add(lesson.uid)); update(current => ({ ...current, lessons: [...current.lessons, lesson] })); };
  const removeLesson = (index) => update(current => ({ ...current, lessons: current.lessons.filter((_, i) => i !== index) }));
  const duplicateLesson = (index) => update(current => {
    const source = current.lessons[index];
    const copy = { ...source, uid: makeUid(), id: undefined, title: `${source.title || 'Lesson'} (copy)`.slice(0, LIMITS.title) };
    const lessons = [...current.lessons]; lessons.splice(index + 1, 0, copy);
    return { ...current, lessons };
  });
  const addQuestion = () => { const question = { ...emptyQuestion(), uid: makeUid() }; setOpenCards(previous => new Set(previous).add(question.uid)); update(current => ({ ...current, quiz: [...current.quiz, question] })); };
  const removeQuestion = (index) => update(current => ({ ...current, quiz: current.quiz.filter((_, i) => i !== index) }));
  const duplicateQuestion = (index) => update(current => {
    const source = current.quiz[index];
    const copy = { ...source, uid: makeUid(), options: [...source.options] };
    const quiz = [...current.quiz]; quiz.splice(index + 1, 0, copy);
    return { ...current, quiz };
  });

  const draftWithAi = async () => {
    const lessonTitle = aiLesson || draft.lessons.find(lesson => lesson.title.trim())?.title;
    if (!lessonTitle) { setAiError('Give a lesson a title first, so the author knows what to read.'); return; }
    setAiBusy(true); setAiError('');
    try {
      const saved = draftRef.current.id ? draftRef.current : await save({ silent: true });
      if (!saved?.id) { setAiError('Save the course before drafting questions.'); return; }
      const result = await draftQuestions(saved.id, lessonTitle, 3);
      const additions = result.questions.map(question => ({ ...question, uid: makeUid() }));
      update(current => ({ ...current, quiz: [...current.quiz, ...additions].slice(0, LIMITS.questions) }));
      setOpenCards(previous => { const next = new Set(previous); additions.forEach(question => next.add(question.uid)); return next; });
      push?.({ kind: 'info', text: `${additions.length} draft question${additions.length === 1 ? '' : 's'} added. Review them before publishing.` });
    } catch (error) {
      setAiError(error?.code === 'AI_SETUP' ? 'The AI author is not configured by the site owner yet.' : error?.message || 'The draft could not be generated right now.');
    } finally { setAiBusy(false); }
  };

  const exportFile = () => {
    const blob = new Blob([JSON.stringify(exportCourseFile(draft), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(draft.title.trim() || 'learnxp-course').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').toLowerCase()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    push?.({ kind: 'info', text: 'Course exported. Keep the file as a backup or import it into another account.' });
  };

  const importFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (live) { setSaveError('Unpublish the course before importing a new version, so learners’ progress stays valid.'); return; }
    if (file.size > 1_000_000) { setSaveError('That file is too large to be a LearnXP course.'); return; }
    const result = parseCourseFile(await file.text());
    if (result.error) { setSaveError(result.error); return; }
    if (!window.confirm('Replace this draft’s title, lessons and quiz with the file? Your course address and draft history stay the same.')) return;
    setSaveError(null);
    const imported = result.draft;
    update(current => ({
      ...current,
      title: imported.title, category: imported.category, level: imported.level, color: imported.color,
      description: imported.description, objectives: imported.objectives, tags: imported.tags, settings: imported.settings,
      lessons: imported.lessons.map(lesson => ({ ...lesson, id: undefined, uid: makeUid() })),
      quiz: imported.quiz.map(question => ({ ...question, id: undefined, uid: makeUid() })),
    }));
    setOpenCards(new Set());
    setStep('details');
    push?.({ kind: 'info', text: 'Course imported. Review the content, then save.' });
  };

  const importFromBank = () => {
    const bank = banks.find(item => item.id === bankChoice);
    if (!bank?.questions.length) return;
    const additions = bank.questions.map(question => ({ ...question, id: undefined, uid: makeUid(), options: [...question.options] }));
    update(current => ({ ...current, quiz: [...current.quiz, ...additions].slice(0, LIMITS.questions) }));
    setOpenCards(previous => new Set(previous));
    push?.({ kind: 'info', text: `${additions.length} question${additions.length === 1 ? '' : 's'} imported into this course.` });
  };

  const saveCurrentAsBank = async () => {
    const title = (bankTitle.trim() || `${draft.title || 'Course'} bank`).slice(0, 80);
    if (title.length < 3) { setSaveError('Give the question bank a title first.'); return; }
    const questions = draft.quiz.filter(question => question.question.trim()).map(({ question, options, correct, explanation, topic }) => ({ question, options, correct, explanation, topic }));
    if (!questions.length) { setSaveError('Write at least one question before saving a bank.'); return; }
    setBankBusy(true); setSaveError(null);
    try {
      const bank = await createQuestionBank({ title, description: `Questions from ${draft.title || 'this course'}`, questions });
      setBanks(previous => [bank, ...previous]);
      setBankChoice(bank.id);
      setBankTitle('');
      push?.({ kind: 'info', text: `Saved “${bank.title}” to your question banks.` });
    } catch (error) { setSaveError(error?.message || 'Could not save the question bank.'); } finally { setBankBusy(false); }
  };

  const lockedTitles = new Set(lockedLessonTitles);

  const savedLabel = saving ? 'Saving…' : saveError ? 'Save failed' : dirty ? 'Unsaved changes' : savedAt ? `Saved ${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : live || draft.id ? 'All changes saved' : 'Not saved yet';

  return <div className="studio">
    <div className="studio-top">
      <button type="button" className="back-link" onClick={leave}><ArrowLeft size={14}/> Back to Teach</button>
      <div className="studio-heading">
        <div>
          <div className="studio-eyebrow">{editingId ? 'EDIT COURSE' : 'NEW COURSE'} <span className={`status-pill ${live ? 'status-live' : ''}`}>{live ? 'Published' : 'Draft'}</span></div>
          <h1>{draft.title.trim() || 'Untitled course'}</h1>
          <p>{summary.lessons} {summary.lessons === 1 ? 'lesson' : 'lessons'} · {summary.minutes} min · {summary.xp} XP · {draft.quiz.length} quiz questions</p>
        </div>
        <div className="studio-actions">
          <span className={`studio-save-state ${saving ? 'is-saving' : saveError ? 'is-error' : dirty ? 'is-dirty' : 'is-saved'}`} aria-live="polite">{savedLabel}</span>
          {live ? <button type="button" className="button button-secondary" onClick={doUnpublish} disabled={busy}>Unpublish</button>
            : <button type="button" className="button button-secondary" onClick={() => save({})} disabled={busy || saving}><Save size={15}/> Save draft</button>}
          <button type="button" className="button button-primary" onClick={doPublish} disabled={busy || !ready} title={ready ? 'Publish this course' : 'Finish the required checklist first'}><Rocket size={15}/> {live ? 'Publish changes' : 'Publish course'}</button>
        </div>
      </div>

      <nav className="studio-steps" aria-label="Course builder steps">
        {STEPS.map((item, index) => {
          const done = item.id === 'details' ? draft.title.trim().length >= 3 && draft.description.trim().length >= 10
            : item.id === 'lessons' ? counts.lessonsDone > 0
              : item.id === 'quiz' ? draft.quiz.length >= 3 && draft.quiz.every(question => question.question.trim() && question.options.filter(option => option.trim()).length >= 2)
                : ready;
          return <button key={item.id} type="button" className={`studio-step ${step === item.id ? 'is-current' : ''} ${done ? 'is-done' : ''}`} aria-current={step === item.id ? 'step' : undefined} onClick={() => setStep(item.id)}>
            <span className="studio-step-num">{done ? <CheckCircle2 size={15}/> : index + 1}</span>
            <span><strong>{item.label}</strong><small>{item.hint}</small></span>
          </button>;
        })}
      </nav>
    </div>

    {draft.title.trim().length >= 3 && <div className="studio-momentum"><span><Sparkles size={14}/> A course with a clear title gets read; one with a sharp description gets started.</span><Progress value={Math.round(((checklist.filter(item => item.ok).length) / checklist.length) * 100)}/></div>}

    {conflict && <div className="panel studio-banner" role="alert">
      <CircleAlert size={17}/>
      <div><strong>This course changed somewhere else.</strong><p>Another tab or device saved a newer version. Load it to avoid overwriting that work.</p></div>
      <button type="button" className="button button-secondary" onClick={() => { setDraft(withUids(conflict)); setDirty(false); setConflict(null); }}>Load newest version</button>
    </div>}

    {saveError && <div className="panel studio-banner notice-error" role="alert"><CircleAlert size={17}/><div><strong>We couldn’t save your changes.</strong><p>{saveError}</p></div><button type="button" className="button button-secondary" onClick={() => save({})}>Try again</button></div>}

    {errors.length > 0 && <div className="panel studio-banner notice-error" role="alert">
      <CircleAlert size={17}/>
      <div><strong>Please fix the following:</strong><ul className="studio-error-list">{errors.map(error => <li key={error}><button type="button" className="text-button" onClick={() => setStep(stepForError(error))}>{error}</button></li>)}</ul></div>
    </div>}

    <div className="studio-body">
      {step === 'details' && <section className="panel studio-panel" aria-labelledby="s-details">
        <div className="studio-panel-head"><div><h2 id="s-details">Course details</h2><p>This is what learners see before they decide to start.</p></div><span className="studio-count">{draft.description.length}/{LIMITS.description}</span></div>
        <div className="studio-grid">
          <Field id="course-title" label="Title" hint="Be specific, not clever" wide>
            <input id="course-title" value={draft.title} maxLength={LIMITS.title} onChange={event => update({ title: event.target.value })} placeholder="e.g. MongoDB Essentials" readOnly={live} aria-describedby={live ? 'title-locked' : undefined}/>
            {live && <small id="title-locked" className="studio-help">Titles of live courses are locked so shared links keep working.</small>}
          </Field>

          <div className="studio-field">
            <div className="studio-label"><span>Category</span></div>
            <div className="studio-chip-row" role="radiogroup" aria-label="Category">
              {CATEGORIES.map(category => <button type="button" key={category} role="radio" aria-checked={draft.category === category} className={`studio-chip ${draft.category === category ? 'is-on' : ''}`} onClick={() => update({ category })}>{category}</button>)}
            </div>
          </div>

          <div className="studio-field">
            <div className="studio-label"><span>Level</span></div>
            <div className="studio-chip-row" role="radiogroup" aria-label="Level">
              {LEVELS.map(level => <button type="button" key={level} role="radio" aria-checked={draft.level === level} className={`studio-chip ${draft.level === level ? 'is-on' : ''}`} onClick={() => update({ level })}>{level}</button>)}
            </div>
          </div>

          <div className="studio-field">
            <div className="studio-label"><span>Theme colour</span></div>
            <div className="studio-swatches" role="radiogroup" aria-label="Theme colour">
              {Object.keys(COLORS).map(color => <button type="button" key={color} role="radio" aria-checked={draft.color === color} aria-label={color} title={color} className={`studio-swatch swatch-${color} ${draft.color === color ? 'is-on' : ''}`} onClick={() => update({ color })}><span/></button>)}
            </div>
          </div>

          <Field id="course-description" label="Description" hint="One or two sentences: what will they be able to do?" wide counter={`${draft.description.length}/${LIMITS.description}`}>
            <textarea id="course-description" rows={3} value={draft.description} maxLength={LIMITS.description} onChange={event => update({ description: event.target.value })} placeholder="e.g. Model, query and ship data with MongoDB — documents, indexes and the aggregation pipeline without the guesswork."/>
          </Field>
        </div>

        <div className="studio-subsection">
          <div className="studio-subhead"><div><h3><Target size={15}/> Learning objectives</h3><p>Finish this sentence: after this course, a learner can…</p></div><span className="studio-count">{counts.objectives}/{LIMITS.objectives}</span></div>
          <div className="studio-objectives">
            {draft.objectives.map((objective, index) => <div className="studio-objective" key={index}>
              <span className="studio-objective-num">{index + 1}</span>
              <input aria-label={`Objective ${index + 1}`} value={objective} maxLength={LIMITS.summary} placeholder="e.g. Design an index that makes a slow query fast" onChange={event => update({ objectives: draft.objectives.map((item, i) => (i === index ? event.target.value : item)) })}/>
              <button type="button" className="icon-button" aria-label={`Remove objective ${index + 1}`} onClick={() => update({ objectives: draft.objectives.filter((_, i) => i !== index) })}><Trash2 size={14}/></button>
            </div>)}
            {draft.objectives.length < LIMITS.objectives && <button type="button" className="button button-secondary" onClick={() => update({ objectives: [...draft.objectives, ''] })}><Plus size={14}/> Add objective</button>}
          </div>
        </div>

        <Field id="course-tags" label="Tags" hint="Comma separated, up to 8" wide>
          <input id="course-tags" value={draft.tags.join(', ')} placeholder="mongodb, database, nosql" onChange={event => update({ tags: event.target.value.split(',').map(tag => tag.trim().slice(0, 24)).filter(Boolean).slice(0, LIMITS.tags) })}/>
        </Field>
      </section>}

      {step === 'lessons' && <section className="panel studio-panel" aria-labelledby="s-lessons">
        <div className="studio-panel-head"><div><h2 id="s-lessons">Curriculum</h2><p>Small lessons, in the order a learner should meet them. Each completed lesson gives 50 XP.</p></div><span className="studio-count">{draft.lessons.length}/{LIMITS.lessons}</span></div>
        <div className="studio-inline-stats"><span><Clock3 size={14}/> {summary.minutes} minutes</span><span><Zap size={14}/> {draft.lessons.length * 50} XP from lessons</span><span><CheckCircle2 size={14}/> {counts.lessonsDone} ready</span></div>

        <div className="studio-lesson-list">
          {draft.lessons.map((lesson, index) => {
            const titleLocked = lockedTitles.has(lesson.title);
            return <details className="studio-card" key={lesson.uid} open={openCards.has(lesson.uid)} onToggle={event => toggleCard(lesson.uid, event.currentTarget.open)}>
              <summary>
                <span className="studio-card-num">{index + 1}</span>
                <span className="studio-card-title"><strong>{lesson.title || 'Untitled lesson'}</strong><small>{lesson.minutes} min · {lesson.sections.filter(section => section.text.trim()).length} section{lesson.sections.filter(section => section.text.trim()).length === 1 ? '' : 's'}{lesson.title && !lesson.lead.trim() ? ' · needs an introduction' : ''}</small></span>
                <span className="studio-card-actions" onClick={event => { event.preventDefault(); event.stopPropagation(); }}>
                  <button type="button" className="icon-button" aria-label={`Move lesson ${index + 1} up`} disabled={index === 0} onClick={() => update(current => ({ ...current, lessons: move(current.lessons, index, index - 1) }))}><ArrowUp size={14}/></button>
                  <button type="button" className="icon-button" aria-label={`Move lesson ${index + 1} down`} disabled={index === draft.lessons.length - 1} onClick={() => update(current => ({ ...current, lessons: move(current.lessons, index, index + 1) }))}><ArrowDown size={14}/></button>
                  <button type="button" className="icon-button" aria-label={`Duplicate lesson ${index + 1}`} onClick={() => duplicateLesson(index)}><Copy size={14}/></button>
                  <button type="button" className="icon-button" aria-label={`Remove lesson ${index + 1}`} disabled={titleLocked || draft.lessons.length === 1} title={titleLocked ? 'Lessons of a live course keep their titles' : 'Remove lesson'} onClick={() => removeLesson(index)}><Trash2 size={14}/></button>
                </span>
              </summary>
              <div className="studio-grid">
                <Field id={`lesson-${index}-title`} label="Lesson title" hint={titleLocked ? 'Locked while live' : 'Verb first: “Model one-to-many data”'} wide>
                  <input id={`lesson-${index}-title`} value={lesson.title} maxLength={LIMITS.title} readOnly={titleLocked} onChange={event => setLesson(index, { title: event.target.value })} placeholder="e.g. Variables and types"/>
                </Field>
                <Field id={`lesson-${index}-minutes`} label="Duration (minutes)">
                  <input id={`lesson-${index}-minutes`} type="number" min={1} max={120} value={lesson.minutes} onChange={event => setLesson(index, { minutes: Number(event.target.value) })}/>
                </Field>
                <Field id={`lesson-${index}-lang`} label="Code language label">
                  <input id={`lesson-${index}-lang`} value={lesson.lang} maxLength={12} onChange={event => setLesson(index, { lang: event.target.value })} placeholder="JS"/>
                </Field>
                <Field id={`lesson-${index}-lead`} label="Introduction" hint="Set the scene in one or two sentences" wide>
                  <textarea id={`lesson-${index}-lead`} rows={2} value={lesson.lead} maxLength={LIMITS.text} onChange={event => setLesson(index, { lead: event.target.value })} placeholder="Why does this lesson exist, and what will they be able to do afterwards?"/>
                </Field>
              </div>

              <div className="studio-sections">
                <div className="studio-subhead"><h4>Sections</h4><span className="studio-hint">Break the idea into 1–3 short blocks.</span></div>
                {lesson.sections.map((section, sectionIndex) => <div className="studio-section" key={sectionIndex}>
                  <input aria-label={`Lesson ${index + 1} section ${sectionIndex + 1} heading`} value={section.heading} maxLength={80} placeholder="Section heading" onChange={event => setLesson(index, { sections: lesson.sections.map((item, i) => (i === sectionIndex ? { ...item, heading: event.target.value } : item)) })}/>
                  <textarea aria-label={`Lesson ${index + 1} section ${sectionIndex + 1} text`} rows={3} value={section.text} maxLength={LIMITS.text} placeholder="Explain it the way you would to one person." onChange={event => setLesson(index, { sections: lesson.sections.map((item, i) => (i === sectionIndex ? { ...item, text: event.target.value } : item)) })}/>
                  {lesson.sections.length > 1 && <button type="button" className="icon-button" aria-label={`Remove lesson ${index + 1} section ${sectionIndex + 1}`} onClick={() => setLesson(index, { sections: lesson.sections.filter((_, i) => i !== sectionIndex) })}><Trash2 size={13}/></button>}
                </div>)}
                {lesson.sections.length < 5 && <button type="button" className="text-button" onClick={() => setLesson(index, { sections: [...lesson.sections, emptySection()] })}><Plus size={13}/> Add section</button>}
              </div>

              <div className="studio-grid">
                <Field id={`lesson-${index}-code`} label="Code example" hint="Optional" wide>
                  <textarea id={`lesson-${index}-code`} className="studio-code" rows={5} spellCheck={false} value={lesson.code} maxLength={LIMITS.code} onChange={event => setLesson(index, { code: event.target.value })} placeholder={'// Show the idea in five lines or fewer'}/>
                </Field>
                <Field id={`lesson-${index}-key`} label="Key takeaway" hint="The one sentence they should remember" wide>
                  <input id={`lesson-${index}-key`} value={lesson.key} maxLength={300} onChange={event => setLesson(index, { key: event.target.value })} placeholder="e.g. Embed bounded, co-read data; reference data that grows."/>
                </Field>
              </div>

              <div className="studio-media">
                <div className="studio-subhead"><h4>Media &amp; resources</h4><span className="studio-hint">Images and video URLs, or links to extra reading.</span></div>
                {(lesson.media || []).map((item, mediaIndex) => <div className="studio-media-row" key={mediaIndex}>
                  <select aria-label={`Lesson ${index + 1} media ${mediaIndex + 1} type`} value={item.type} onChange={event => setLesson(index, { media: lesson.media.map((entry, i) => i === mediaIndex ? { ...entry, type: event.target.value } : entry) })}>
                    <option value="link">Link</option><option value="image">Image</option><option value="video">Video</option>
                  </select>
                  <input aria-label={`Lesson ${index + 1} media ${mediaIndex + 1} URL`} value={item.url} maxLength={500} onChange={event => setLesson(index, { media: lesson.media.map((entry, i) => i === mediaIndex ? { ...entry, url: event.target.value } : entry) })} placeholder="https://…"/>
                  <input aria-label={`Lesson ${index + 1} media ${mediaIndex + 1} title`} value={item.title} maxLength={120} onChange={event => setLesson(index, { media: lesson.media.map((entry, i) => i === mediaIndex ? { ...entry, title: event.target.value } : entry) })} placeholder="Title (optional)"/>
                  <button type="button" className="icon-button" aria-label={`Remove lesson ${index + 1} media ${mediaIndex + 1}`} onClick={() => setLesson(index, { media: lesson.media.filter((_, i) => i !== mediaIndex) })}><Trash2 size={13}/></button>
                </div>)}
                {(lesson.media || []).length < 5 && <button type="button" className="text-button" onClick={() => setLesson(index, { media: [...(lesson.media || []), emptyMedia()] })}><Plus size={13}/> Add media</button>}
              </div>
            </details>;
          })}
        </div>
        <div className="studio-panel-foot"><button type="button" className="button button-secondary" disabled={draft.lessons.length >= LIMITS.lessons} onClick={addLesson}><Plus size={15}/> Add lesson</button><span className="studio-hint">Use the arrows to reorder — learners see this exact order.</span></div>
      </section>}

      {step === 'quiz' && <section className="panel studio-panel" aria-labelledby="s-quiz">
        <div className="studio-panel-head"><div><h2 id="s-quiz">Assessment</h2><p>Each correct answer gives 100 XP. A course needs at least three questions to go live.</p></div><span className="studio-count">{draft.quiz.length}/{LIMITS.questions}</span></div>
        <div className="studio-ai-bar">
          <Sparkles size={15}/>
          <label>Draft questions from
            <select aria-label="Lesson to draft questions from" value={aiLesson} onChange={event => setAiLesson(event.target.value)}>
              <option value="">Choose a lesson…</option>
              {draft.lessons.filter(lesson => lesson.title.trim()).map(lesson => <option key={lesson.uid} value={lesson.title}>{lesson.title}</option>)}
            </select>
          </label>
          <button type="button" className="button button-secondary" onClick={draftWithAi} disabled={aiBusy || !draft.lessons.some(lesson => lesson.title.trim())}>{aiBusy ? 'Drafting…' : 'Draft with AI'}</button>
          <small>Suggestions only — check every question before publishing.</small>
        </div>
        {aiError && <div className="studio-banner notice-error" role="alert">{aiError}</div>}
        <div className="studio-quiz-settings">
          <div className="studio-field"><div className="studio-label"><label htmlFor="pass-percent">Pass mark</label><span>{Math.max(1, Math.ceil((draft.quiz.length * draft.settings.passPercent) / 100))} of {draft.quiz.length} correct</span></div><input id="pass-percent" type="range" min={50} max={100} step={5} value={draft.settings.passPercent} onChange={event => update({ settings: { ...draft.settings, passPercent: Number(event.target.value) } })}/></div>
          <label className="studio-check"><input type="checkbox" checked={draft.settings.shuffleQuiz} onChange={event => update({ settings: { ...draft.settings, shuffleQuiz: event.target.checked } })}/> Shuffle question order for each attempt</label>
          <label className="studio-check"><input type="checkbox" checked={draft.settings.quizTimer} onChange={event => update({ settings: { ...draft.settings, quizTimer: event.target.checked } })}/> Require timed attempts (30 seconds per question)</label>
        </div>

        <div className="studio-bank">
          <div><h3>Question bank</h3><p>Reuse questions between courses without retyping them.</p></div>
          <div className="studio-bank-row">
            <select aria-label="Question bank" value={bankChoice} onChange={event => setBankChoice(event.target.value)}>
              <option value="">Choose a saved bank…</option>
              {banks.map(bank => <option key={bank.id} value={bank.id}>{bank.title} ({bank.questions.length})</option>)}
            </select>
            <button type="button" className="button button-secondary" onClick={importFromBank} disabled={!bankChoice || bankBusy}>Import questions</button>
          </div>
          <div className="studio-bank-row">
            <input aria-label="Question bank title" value={bankTitle} maxLength={80} onChange={event => setBankTitle(event.target.value)} placeholder="New bank title…"/>
            <button type="button" className="button button-secondary" onClick={saveCurrentAsBank} disabled={bankBusy}>{bankBusy ? 'Saving…' : 'Save current questions to a bank'}</button>
          </div>
        </div>

        <div className="studio-lesson-list">
          {draft.quiz.map((question, index) => <details className="studio-card" key={question.uid} open={openCards.has(question.uid)} onToggle={event => toggleCard(question.uid, event.currentTarget.open)}>
            <summary>
              <span className="studio-card-num">{index + 1}</span>
              <span className="studio-card-title"><strong>{question.question || 'New question'}</strong><small>{question.options.filter(option => option.trim()).length} options · {question.topic || 'General'}</small></span>
              <span className="studio-card-actions" onClick={event => { event.preventDefault(); event.stopPropagation(); }}>
                <button type="button" className="icon-button" aria-label={`Duplicate question ${index + 1}`} onClick={() => duplicateQuestion(index)}><Copy size={14}/></button>
                <button type="button" className="icon-button" aria-label={`Remove question ${index + 1}`} disabled={draft.quiz.length <= 1} onClick={() => removeQuestion(index)}><Trash2 size={14}/></button>
              </span>
            </summary>
            <div className="studio-grid">
              <Field id={`question-${index}`} label="Question" wide>
                <input id={`question-${index}`} value={question.question} maxLength={400} onChange={event => setQuestion(index, { question: event.target.value })} placeholder="Ask one thing, clearly"/>
              </Field>
            </div>
            <fieldset className="studio-options">
              <legend>Answer options — pick the correct one</legend>
              {question.options.map((option, optionIndex) => <div className={`studio-option ${question.correct === optionIndex ? 'is-correct' : ''}`} key={optionIndex}>
                <input type="radio" name={`correct-${question.uid}`} aria-label={`Option ${optionIndex + 1} is correct`} checked={question.correct === optionIndex} onChange={() => setQuestion(index, { correct: optionIndex })}/>
                <input aria-label={`Question ${index + 1} option ${optionIndex + 1}`} value={option} maxLength={200} placeholder={`Option ${optionIndex + 1}${optionIndex > 1 ? ' (optional)' : ''}`} onChange={event => setQuestion(index, { options: question.options.map((item, i) => (i === optionIndex ? event.target.value : item)) })}/>
                {question.options.length > 2 && <button type="button" className="icon-button" aria-label={`Remove question ${index + 1} option ${optionIndex + 1}`} onClick={() => setQuestion(index, { options: question.options.filter((_, i) => i !== optionIndex), correct: question.correct >= optionIndex ? Math.max(0, question.correct - 1) : question.correct })}><Trash2 size={13}/></button>}
              </div>)}
              {question.options.length < 6 && <button type="button" className="text-button" onClick={() => setQuestion(index, { options: [...question.options, ''] })}><Plus size={13}/> Add option</button>}
            </fieldset>
            <div className="studio-grid">
              <Field id={`question-${index}-explanation`} label="Explanation" hint="Shown after answering — this is where learning happens" wide>
                <input id={`question-${index}-explanation`} value={question.explanation} maxLength={600} onChange={event => setQuestion(index, { explanation: event.target.value })} placeholder="Why is that the right answer?"/>
              </Field>
              <Field id={`question-${index}-topic`} label="Topic" hint="Optional, used in the results breakdown">
                <input id={`question-${index}-topic`} value={question.topic} maxLength={40} onChange={event => setQuestion(index, { topic: event.target.value })} placeholder="General"/>
              </Field>
            </div>
          </details>)}
        </div>
        <div className="studio-panel-foot"><button type="button" className="button button-secondary" disabled={draft.quiz.length >= LIMITS.questions} onClick={addQuestion}><Plus size={15}/> Add question</button><span className="studio-hint">{draft.quiz.length < 3 ? `${3 - draft.quiz.length} more question${3 - draft.quiz.length === 1 ? '' : 's'} needed to publish.` : 'Enough questions to publish.'}</span></div>
      </section>}

      {step === 'publish' && <section className="studio-publish" aria-labelledby="s-publish">
        <div className="panel studio-panel">
          <div className="studio-panel-head"><div><h2 id="s-publish">Ready to publish?</h2><p>Required items must be green. Recommended items make the course better, not valid.</p></div><span className={`status-pill ${live ? 'status-live' : ''}`}>{live ? 'Published' : 'Draft'}</span></div>
          <Readiness items={checklist} onFix={fix}/>
          <div className="studio-publish-actions">
            {live ? <>
              <button type="button" className="button button-primary" onClick={() => go('Course Details', { courseId: draft.id })}><Eye size={15}/> View as a learner</button>
              <button type="button" className="button button-secondary" onClick={() => save({})} disabled={busy || saving}><Save size={15}/> Save changes</button>
              <button type="button" className="button button-secondary" onClick={doUnpublish} disabled={busy}>Unpublish</button>
            </> : <button type="button" className="button button-primary" onClick={doPublish} disabled={busy || !ready}><Rocket size={15}/> Publish course</button>}
            <span className="studio-hint">{problems.length ? `${problems.length} required problem${problems.length === 1 ? '' : 's'} left.` : 'Everything required is in place.'}</span>
          </div>
          {live && draft.publishedAt && <p className="studio-published-note"><CheckCircle2 size={15}/> Live since {new Date(draft.publishedAt).toLocaleDateString()} · learners can find it in Courses.</p>}
        </div>

        <div className="panel studio-preview">
          <div className="studio-preview-label"><Eye size={14}/> Learner preview</div>
          <div className={`studio-preview-art ${draft.color}`}><Sparkles size={26}/><span className="level-tag">{draft.level}</span></div>
          <div className="studio-preview-body">
            <span className="category-tag">{draft.category.toUpperCase()}</span>
            <h3>{draft.title.trim() || 'Untitled course'}</h3>
            <p>{draft.description.trim() || 'Your description appears here, right under the title.'}</p>
            <div className="studio-preview-meta"><span>{summary.lessons} lessons</span><span>{summary.minutes} min</span><span>{summary.xp} XP</span><span>{draft.quiz.length} questions</span></div>
            {draft.objectives.filter(Boolean).length > 0 && <ul className="studio-preview-objectives">{draft.objectives.filter(Boolean).map((objective, index) => <li key={index}><CheckCircle2 size={13}/> {objective}</li>)}</ul>}
          </div>
          <div className="studio-preview-outline">
            <h4>What they’ll learn</h4>
            <ol>{draft.lessons.map(lesson => <li key={lesson.uid}>{lesson.title || 'Untitled lesson'}<small>{lesson.minutes} min</small></li>)}</ol>
          </div>
        </div>

        <div className="panel studio-danger">
          <div><h3>Course tools</h3><p>Duplicate this course to reuse the structure, or delete it for good.</p></div>
          <div className="studio-danger-actions">
            <button type="button" className="button button-secondary" onClick={doDuplicate} disabled={busy || !draft.id}><Copy size={14}/> Duplicate</button>
            <button type="button" className="button button-secondary" onClick={exportFile}><ArrowDown size={14}/> Export course file</button>
            <button type="button" className="button button-secondary" onClick={() => transferInput.current?.click()} disabled={busy || live} title={live ? 'Unpublish before importing a new version' : 'Import a course JSON file'}><ArrowUp size={14}/> Import course file</button>
            <input ref={transferInput} type="file" accept="application/json,.json" hidden onChange={importFile}/>
            <button type="button" className="button button-danger" onClick={doDelete} disabled={busy}><Trash2 size={14}/> Delete course</button>
          </div>
        </div>
      </section>}
    </div>

    <div className="studio-footer">
      <button type="button" className="button button-secondary" disabled={step === STEPS[0].id} onClick={() => setStep(STEPS[Math.max(0, STEPS.findIndex(item => item.id === step) - 1)].id)}><ArrowLeft size={15}/> Previous step</button>
      <div className="studio-footer-mid"><span>{savedLabel}</span><span>·</span><span>{checklist.filter(item => item.ok).length}/{checklist.length} checks passed</span></div>
      {step === STEPS[STEPS.length - 1].id
        ? <button type="button" className="button button-primary" onClick={saveAndExit} disabled={busy || saving}>Finish and close <ArrowRight size={15}/></button>
        : <button type="button" className="button button-primary" onClick={() => setStep(STEPS[STEPS.findIndex(item => item.id === step) + 1].id)}>Next: {STEPS[STEPS.findIndex(item => item.id === step) + 1].label} <ArrowRight size={15}/></button>}
    </div>
  </div>;
}
