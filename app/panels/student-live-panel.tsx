"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, BookOpen, CalendarDays, Check, CircleHelp,
  ClipboardCheck, ClipboardList, Clock3, FileText, Search, UploadCloud, X,
} from "lucide-react";

type StudentPanelSection = "dashboard" | "materials" | "quizzes" | "assignments" | "projects" | "exams" | "grades" | "profile";
type StudentQuestion = { number: number; text: string; question_type?: string; options: Partial<Record<"A" | "B" | "C" | "D" | "E", string>> };
type StudentSubmission = {
  id: number; file_url: string; response_text: string; score: number; max_score: number;
  feedback: string; graded: boolean; status: string; submitted_at: string; started_at?: string; expires_at?: string;
};
type StudentMaterial = {
  id: number; subject_id: number; title: string; content_url: string; status: string;
  subject: string; teacher: string; created_at: string;
};
type StudentActivity = {
  id: number; subject_id: number; class_id: number | null; title: string; description: string;
  content_url: string; kind: "Tugas" | "Project" | "Quiz" | "Ujian"; status: string;
  deadline: string; max_score: number; duration_minutes: number; scoring_mode: "legacy" | "points_v1"; subject: string; teacher: string;
  questions: StudentQuestion[]; submission: StudentSubmission | null;
};
type StudentGrade = {
  id: number; assignment_id: number; assignment: string; subject: string; kind: string;
  score: number; max_score: number; feedback: string; file_url: string; response_text: string;
  graded: boolean; status: string; submitted_at: string;
};
type StudentContext = {
  student: { id: string; name: string; email: string; nis: string; class_id: number | null; class_name: string };
  materials: StudentMaterial[]; assignments: StudentActivity[]; quizzes: StudentActivity[]; grades: StudentGrade[];
};
type APIEnvelope<T> = { data: T; message?: string; error?: string };
type SubmissionResult = { submission_id: number; score: number; max_score: number; graded: boolean };
type QuizAttempt = { id: number; assignment_id: number; status: string; answers: Record<number, string>; started_at: string; expires_at: string; server_now: string; questions: StudentQuestion[]; score: number; max_score: number; graded: boolean };
type UploadedSubmission = { url: string; name: string; size: number };

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
const OPTION_LETTERS = ["A", "B", "C", "D", "E"] as const;
const EMPTY_MATERIALS: StudentMaterial[] = [];
const EMPTY_ACTIVITIES: StudentActivity[] = [];
const EMPTY_QUESTIONS: StudentQuestion[] = [];
const EMPTY_GRADES: StudentGrade[] = [];

class StudentAPIError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function studentRequest<T>(path: string, token: string, init?: RequestInit): Promise<APIEnvelope<T>> {
  const response = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const text = await response.text();
  let result: APIEnvelope<T>;
  try {
    result = text ? JSON.parse(text) as APIEnvelope<T> : { data: undefined as T };
  } catch {
    throw new StudentAPIError(`Backend mengirim respons bukan JSON (HTTP ${response.status}).`, response.status);
  }
  if (!response.ok) throw new StudentAPIError(result.error || "Permintaan siswa gagal.", response.status);
  return result;
}

function resourceURL(value: string) {
  if (value.startsWith("/")) return `${API_URL}${value}`;
  return value;
}

function displayDate(value: string, includeTime = false) {
  if (!value || value.startsWith("0001-01-01")) return "Tidak ada tenggat";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tidak ada tenggat";
  return date.toLocaleString("id-ID", includeTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" });
}

function hasDeadlinePassed(activity: StudentActivity) {
  if (!activity.deadline || activity.deadline.startsWith("0001-01-01")) return false;
  const deadline = new Date(activity.deadline).getTime();
  return !Number.isNaN(deadline) && deadline < Date.now();
}

function activityStatus(activity: StudentActivity) {
  if (activity.submission?.status === "in_progress") return "Sedang dikerjakan";
  if (activity.submission?.graded) return "Dinilai";
  if (activity.submission) return "Sudah dikumpulkan";
  if (hasDeadlinePassed(activity)) return "Tenggat lewat";
  return "Belum dikerjakan";
}

function StatusBadge({ value }: { value: string }) {
  const tone = value === "Dinilai" ? "green" : value === "Sudah dikumpulkan" ? "blue" : "amber";
  return <span className={`role-status ${tone}`}><i />{value}</span>;
}

export default function StudentLivePanel({ section }: { section: StudentPanelSection }) {
  const router = useRouter();
  const tokenRef = useRef("");
  const [context, setContext] = useState<StudentContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [taskToSubmit, setTaskToSubmit] = useState<StudentActivity | null>(null);
  const [taskResponse, setTaskResponse] = useState("");
  const [taskFile, setTaskFile] = useState<File | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<StudentActivity | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<QuizAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const attemptFinalizingRef = useRef(false);
  const autosaveBusyRef = useRef(false);
  const answersDirtyRef = useRef(false);
  const autosaveFlushRef = useRef<() => void>(() => undefined);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [timerNow, setTimerNow] = useState(0);
  const [timerRemainingAtSync, setTimerRemainingAtSync] = useState(0);
  const [timerSyncAt, setTimerSyncAt] = useState(0);
  const [answerSaveStatus, setAnswerSaveStatus] = useState("");
  const skipNextAutosaveRef = useRef(false);
  const autoSubmitRef = useRef<() => void>(() => undefined);
  const [saving, setSaving] = useState(false);

  const signOut = useCallback(() => {
    localStorage.removeItem("cittclass_demo_role");
    localStorage.removeItem("cittclass_demo_name");
    localStorage.removeItem("cittclass_session_v1");
    router.replace("/login");
  }, [router]);

  const refresh = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return;
    setLoadError("");
    try {
      const response = await studentRequest<StudentContext>("/student/context", token);
      setContext(response.data);
    } catch (error) {
      if (error instanceof StudentAPIError && error.status === 401) {
        signOut();
        return;
      }
      setLoadError(error instanceof Error ? error.message : "Gagal memuat data siswa.");
    } finally {
      setLoading(false);
    }
  }, [signOut]);

  useEffect(() => {
    const token = localStorage.getItem("cittclass_session_v1");
    if (localStorage.getItem("cittclass_demo_role") !== "siswa" || !token) {
      router.replace("/login");
      return;
    }
    tokenRef.current = token;
    void refresh();
  }, [refresh, router]);

  const materials = context?.materials || EMPTY_MATERIALS;
  const assignments = context?.assignments || EMPTY_ACTIVITIES;
  const quizzes = context?.quizzes || EMPTY_ACTIVITIES;
  const grades = context?.grades || EMPTY_GRADES;
  const filteredMaterials = useMemo(() => materials.filter(item =>
    `${item.title} ${item.subject} ${item.teacher}`.toLowerCase().includes(query.toLowerCase())), [materials, query]);
  const selectedActivities = useMemo(() => {
    if (section === "assignments") return assignments.filter(item => item.kind === "Tugas");
    if (section === "projects") return assignments.filter(item => item.kind === "Project");
    if (section === "quizzes") return quizzes.filter(item => item.kind === "Quiz");
    if (section === "exams") return quizzes.filter(item => item.kind === "Ujian");
    return [];
  }, [assignments, quizzes, section]);
  const filteredActivities = selectedActivities.filter(item =>
    `${item.title} ${item.subject} ${item.teacher}`.toLowerCase().includes(query.toLowerCase()));
  const dueActivities = [...assignments, ...quizzes].filter(item => (!item.submission || item.submission.status === "in_progress") && !hasDeadlinePassed(item));
  const graded = grades.filter(item => item.graded && item.status !== "in_progress" && item.status !== "awaiting_grading");
  const awaitingGrade = grades.filter(item => item.status === "awaiting_grading");
  const average = graded.length ? graded.reduce((sum, item) => sum + item.score / Math.max(item.max_score, 1) * 100, 0) / graded.length : 0;
  const attemptQuestions = activeAttempt?.questions || activeQuiz?.questions || EMPTY_QUESTIONS;
  const secondsRemaining = activeAttempt ? Math.max(0, Math.ceil((timerRemainingAtSync - (timerNow - timerSyncAt)) / 1000)) : 0;
  const flushAutosave = useCallback(async () => {
    if (!activeAttempt || activeAttempt.status !== "in_progress" || !answersDirtyRef.current || autosaveBusyRef.current || attemptFinalizingRef.current || !tokenRef.current) return;
    autosaveBusyRef.current = true;
    answersDirtyRef.current = false;
    const snapshot = { ...answers };
    setAnswerSaveStatus("Menyimpan jawaban…");
    try {
      await studentRequest(`/student/quiz-attempts/${activeAttempt.id}/answers`, tokenRef.current, { method: "PUT", body: JSON.stringify({ answers: snapshot }) });
      setAnswerSaveStatus("Jawaban tersimpan");
    } catch (error) {
      if (error instanceof StudentAPIError && error.status === 401) signOut();
      else setAnswerSaveStatus(error instanceof Error ? error.message : "Autosave gagal");
    } finally {
      autosaveBusyRef.current = false;
      if (answersDirtyRef.current && !attemptFinalizingRef.current) window.setTimeout(() => autosaveFlushRef.current(), 250);
    }
  }, [activeAttempt, answers, signOut]);
  useEffect(() => { autosaveFlushRef.current = () => { void flushAutosave(); }; }, [flushAutosave]);

  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== "in_progress") return;
    const timer = window.setInterval(() => setTimerNow(performance.now()), 500);
    return () => window.clearInterval(timer);
  }, [activeAttempt]);

  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== "in_progress") return;
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }
    answersDirtyRef.current = true;
    setAnswerSaveStatus("Ada jawaban belum tersimpan");
    const timeout = window.setTimeout(() => autosaveFlushRef.current(), 900);
    return () => window.clearTimeout(timeout);
  }, [answers, activeAttempt]);

  const submitTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!taskToSubmit || !tokenRef.current) return;
    if (!taskResponse.trim() && !taskFile) {
      setNotice("Tulis jawaban atau pilih file sebelum mengumpulkan.");
      return;
    }
    setSaving(true);
    try {
      let fileURL = "";
      if (taskFile) {
        const uploadForm = new FormData();
        uploadForm.set("assignment_id", String(taskToSubmit.id));
        uploadForm.set("file", taskFile);
        const upload = await studentRequest<UploadedSubmission>("/student/assignments/upload", tokenRef.current, {
          method: "POST", body: uploadForm,
        });
        fileURL = upload.data.url;
      }
      const result = await studentRequest<SubmissionResult>("/student/assignments/submit", tokenRef.current, {
        method: "POST",
        body: JSON.stringify({
          assignment_id: taskToSubmit.id,
          file_url: fileURL,
          response_text: taskResponse.trim(),
        }),
      });
      setNotice(result.message || "Tugas berhasil dikumpulkan.");
      setTaskToSubmit(null);
      setTaskResponse("");
      setTaskFile(null);
      await refresh();
    } catch (error) {
      if (error instanceof StudentAPIError && error.status === 401) {
        signOut();
        return;
      }
      setNotice(error instanceof Error ? error.message : "Gagal mengumpulkan tugas.");
    } finally {
      setSaving(false);
    }
  };

  const openQuizAttempt = async (item: StudentActivity, monotonicRequestStart: number) => {
    if (!tokenRef.current) return;
    setSaving(true);
    setNotice("");
    try {
      const response = item.submission?.status === "in_progress"
        ? await studentRequest<QuizAttempt>(`/student/quizzes/${item.id}/attempts/current`, tokenRef.current)
        : await studentRequest<QuizAttempt>(`/student/quizzes/${item.id}/attempts`, tokenRef.current, { method: "POST" });
      const attempt = response.data;
      if (attempt.status !== "in_progress") {
        setNotice("Attempt quiz sudah selesai atau waktunya habis.");
        await refresh();
        return;
      }
      const safeAnswers = attempt.answers || {};
      skipNextAutosaveRef.current = true;
      answersDirtyRef.current = false;
      attemptFinalizingRef.current = false;
      setAnswers(safeAnswers);
      setActiveAttempt(attempt);
      setActiveQuiz({ ...item, questions: attempt.questions || [] });
      setCurrentQuestionIndex(0);
      setAnswerSaveStatus("Jawaban tersimpan");
      setTimerRemainingAtSync(Math.max(0, new Date(attempt.expires_at).getTime() - new Date(attempt.server_now).getTime()));
      setTimerSyncAt(monotonicRequestStart);
      setTimerNow(monotonicRequestStart);
      await refresh();
    } catch (error) {
      if (error instanceof StudentAPIError && error.status === 401) signOut();
      else setNotice(error instanceof Error ? error.message : "Gagal membuka attempt quiz.");
    } finally {
      setSaving(false);
    }
  };

  const finalizeActiveQuiz = useCallback(async (automatic: boolean) => {
    if (!activeAttempt || !tokenRef.current || attemptFinalizingRef.current) return;
    if (!automatic && !window.confirm("Kumpulkan jawaban sekarang? Setelah dikumpulkan, jawaban tidak dapat diubah.")) return;
    attemptFinalizingRef.current = true;
    setSaving(true);
    setAnswerSaveStatus(automatic ? "Waktu habis, memproses jawaban tersimpan…" : "Mengirim jawaban…");
    try {
      const result = await studentRequest<QuizAttempt>(`/student/quiz-attempts/${activeAttempt.id}/submit`, tokenRef.current, {
        method: "POST",
        body: JSON.stringify(automatic ? {} : { answers: { ...answers } }),
      });
      const data = result.data;
      setNotice(`${result.message || "Quiz berhasil dikumpulkan."}${data.graded ? ` Nilai: ${data.score}/${data.max_score}.` : " Jawaban essay menunggu penilaian guru."}`);
      setActiveQuiz(null);
      setActiveAttempt(null);
      setAnswers({});
      answersDirtyRef.current = false;
      await refresh();
    } catch (error) {
      if (error instanceof StudentAPIError && error.status === 401) {
        signOut();
        return;
      }
      setNotice(error instanceof Error ? error.message : "Gagal mengirim jawaban.");
      if (error instanceof StudentAPIError && error.status === 409) {
        setActiveQuiz(null);
        setActiveAttempt(null);
        await refresh();
      }
    } finally {
      attemptFinalizingRef.current = false;
      setSaving(false);
    }
  }, [activeAttempt, answers, refresh, signOut]);
  useEffect(() => { autoSubmitRef.current = () => { void finalizeActiveQuiz(true); }; }, [finalizeActiveQuiz]);
  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== "in_progress" || secondsRemaining > 0) return;
    autoSubmitRef.current();
  }, [activeAttempt, secondsRemaining]);

  const submitQuiz = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void finalizeActiveQuiz(false);
  };

  if (loading) return <section className="role-panel-card"><p className="teacher-empty-note">Memuat materi, tugas, dan nilai dari backend…</p></section>;
  if (!context) return <section className="role-panel-card">
    <div className="role-panel-heading"><div><h2>Data siswa belum dapat dimuat</h2><p>{loadError || "Coba muat ulang data dari backend."}</p></div></div>
    <button className="role-primary-button small" onClick={() => { setLoading(true); void refresh(); }}>Coba lagi <ArrowRight size={14} /></button>
  </section>;

  return <>
    {notice && <div className="role-notice" role="status"><Check size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Tutup"><X size={14} /></button></div>}
    {loadError && <div className="role-notice" role="alert">{loadError}<button onClick={() => { setLoading(true); void refresh(); }}>Coba lagi</button></div>}

    {section === "dashboard" && <div className="student-live-dashboard">
      <div className="student-stats">
        {[
          { label: "Materi tersedia", value: materials.length, icon: BookOpen },
          { label: "Tugas perlu dikerjakan", value: dueActivities.filter(item => item.kind === "Tugas" || item.kind === "Project").length, icon: ClipboardList },
          { label: "Quiz & ujian", value: dueActivities.filter(item => item.kind === "Quiz" || item.kind === "Ujian").length, icon: CircleHelp },
          { label: "Rata-rata nilai", value: graded.length ? `${average.toFixed(1)}%` : "—", icon: ClipboardCheck },
        ].map(({ label, value, icon: Icon }) => <article className="student-stat" key={label}>
          <span className="student-stat-icon"><Icon size={18} /></span><div><small>{label}</small><b>{value}</b></div><ArrowRight size={14} />
        </article>)}
      </div>
      <section className="role-panel-card">
        <div className="role-panel-heading"><div><span className="role-overline">AKTIVITAS GURU</span><h2>Perlu dikerjakan</h2></div><span className="role-count">{dueActivities.length} aktivitas</span></div>
        <div className="student-list">{dueActivities.slice(0, 5).map(item => <div className="student-list-row" key={item.id}>
          <span className="task-dot"><ClipboardList size={16} /></span><span><b>{item.title}</b><small>{item.subject} · Tenggat {displayDate(item.deadline)}</small></span><StatusBadge value={activityStatus(item)} />
        </div>)}{!dueActivities.length && <p className="teacher-empty-note">Belum ada aktivitas yang perlu dikerjakan.</p>}</div>
      </section>
      <section className="role-panel-card">
        <div className="role-panel-heading"><div><span className="role-overline">MATERI TERBARU</span><h2>Materi untuk kelasmu</h2></div></div>
        <div className="student-live-materials">{materials.slice(0, 3).map(item => <a key={item.id} className="student-live-material" href={resourceURL(item.content_url)} target="_blank" rel="noreferrer">
          <span className="task-dot"><BookOpen size={16} /></span><span><b>{item.title}</b><small>{item.subject} · {item.teacher}</small></span><ArrowRight size={15} />
        </a>)}{!materials.length && <p className="teacher-empty-note">Belum ada materi aktif untuk kelasmu.</p>}</div>
      </section>
    </div>}

    {section === "materials" && <section className="role-panel-card">
      <div className="role-panel-heading"><div><span className="role-overline">DARI GURU</span><h2>Materi belajar</h2><p>Materi aktif dari guru untuk kelas {context.student.class_name || "yang kamu ikuti"}.</p></div><span className="role-count">{filteredMaterials.length} materi</span></div>
      <div className="student-toolbar"><label><Search size={16} /><input placeholder="Cari materi…" value={query} onChange={event => setQuery(event.target.value)} /></label></div>
      <div className="material-grid">{filteredMaterials.map(item => <article className="material-card" key={item.id}>
        <div className="material-type"><FileText size={18} /><span>Materi</span></div><span className="role-overline">{item.subject}</span><h3>{item.title}</h3>
        <p>Oleh {item.teacher} · {displayDate(item.created_at)}</p>
        {item.content_url
          ? <a className="role-primary-button small" href={resourceURL(item.content_url)} target="_blank" rel="noreferrer">Buka materi <ArrowRight size={14} /></a>
          : <p className="grade-note">Guru belum menambahkan tautan materi.</p>}
      </article>)}{!filteredMaterials.length && <p className="teacher-empty-note">Materi yang cocok belum tersedia.</p>}</div>
    </section>}

    {(section === "assignments" || section === "projects") && <section className="role-panel-card">
      <div className="role-panel-heading"><div><span className="role-overline">DARI GURU</span><h2>{section === "projects" ? "Project pembelajaran" : "Tugas"}</h2><p>Jawab tugas atau unggah hasil sebelum tenggat.</p></div><span className="role-count">{filteredActivities.length} aktivitas</span></div>
      <div className="student-toolbar"><label><Search size={16} /><input placeholder="Cari tugas…" value={query} onChange={event => setQuery(event.target.value)} /></label></div>
      <div className="student-task-list">{filteredActivities.map(item => <article className="student-task-row student-live-task" key={item.id}>
        <span className="task-file"><FileText size={18} /></span><span className="task-info"><b>{item.title}</b><small>{item.subject} · Guru {item.teacher}</small>
          <small><CalendarDays size={12} /> Tenggat {displayDate(item.deadline, true)}</small>
          {item.description && <small className="student-task-description">{item.description}</small>}
          {item.content_url && <a className="activity-resource" href={resourceURL(item.content_url)} target="_blank" rel="noreferrer">Buka petunjuk atau lampiran</a>}
          {item.submission?.graded && <small className="student-submission-score">Nilai {item.submission.score}/{item.submission.max_score}{item.submission.feedback ? ` · ${item.submission.feedback}` : ""}</small>}
        </span>
        <StatusBadge value={activityStatus(item)} />
        {!item.submission && !hasDeadlinePassed(item) && <button className="role-primary-button small" onClick={() => { setTaskToSubmit(item); setTaskResponse(""); setTaskFile(null); }}>Kumpulkan <ArrowRight size={13} /></button>}
      </article>)}{!filteredActivities.length && <p className="teacher-empty-note">Belum ada tugas aktif untuk kelasmu.</p>}</div>
    </section>}

    {(section === "quizzes" || section === "exams") && <section className="role-panel-card">
      <div className="role-panel-heading"><div><span className="role-overline">DARI GURU</span><h2>{section === "exams" ? "Ujian" : "Quiz"}</h2><p>Kerjakan soal pilihan ganda dan essay yang dibuat guru untuk kelasmu.</p></div><span className="role-count">{filteredActivities.length} aktivitas</span></div>
      <div className="student-toolbar"><label><Search size={16} /><input placeholder="Cari Quiz atau Ujian…" value={query} onChange={event => setQuery(event.target.value)} /></label></div>
      <div className="quiz-list">{filteredActivities.map(item => <article className="quiz-card" key={item.id}>
        <span className="quiz-icon"><CircleHelp size={19} /></span><div className="quiz-info">
          <span className="role-overline">{item.subject}</span><h3>{item.title}</h3>
          <p><span><FileText size={13} />{item.questions?.length || 0} soal</span><span><CalendarDays size={13} />{displayDate(item.deadline, true)}</span></p>
          <small>Guru: {item.teacher}</small>
          {item.submission?.graded && <small className="student-submission-score">Nilai otomatis {item.submission.score}/{item.submission.max_score}</small>}
        </div><div className="quiz-action"><StatusBadge value={activityStatus(item)} />
          {(item.submission?.status === "in_progress" || (!item.submission && !hasDeadlinePassed(item))) && <button className="role-primary-button small" disabled={!item.questions?.length || saving} onClick={() => { const startedAt = performance.now(); void openQuizAttempt(item, startedAt); }}>
            {!item.questions?.length ? "Soal belum tersedia" : item.submission?.status === "in_progress" ? "Lanjutkan" : "Mulai kerjakan"} <ArrowRight size={14} />
          </button>}
        </div>
      </article>)}{!filteredActivities.length && <p className="teacher-empty-note">Belum ada Quiz atau Ujian aktif untuk kelasmu.</p>}</div>
    </section>}

    {section === "grades" && <section className="role-panel-card">
      <div className="role-panel-heading"><div><span className="role-overline">HASIL PEMBELAJARAN</span><h2>Nilai saya</h2><p>Nilai hanya dapat dilihat oleh akunmu.</p></div><span className="role-count">{graded.length} nilai</span></div>
      {awaitingGrade.length > 0 && <div className="student-awaiting-grade"><b>{awaitingGrade.length} pengumpulan menunggu penilaian guru</b></div>}
      <div className="student-grade-rows">{graded.map(grade => <article key={grade.id}>
        <span className="subject-mark">{grade.kind === "Quiz" || grade.kind === "Ujian" ? <CircleHelp size={15} /> : <ClipboardList size={15} />}</span>
        <div><b>{grade.assignment}</b><small>{grade.subject} · {grade.kind} · {displayDate(grade.submitted_at)}</small>
          {grade.feedback && <small className="student-grade-feedback">{grade.feedback}</small>}
          {grade.response_text && <small className="student-grade-feedback">{grade.response_text}</small>}
          {grade.file_url && <a className="activity-resource" href={resourceURL(grade.file_url)} target="_blank" rel="noreferrer">Lihat file yang dikumpulkan</a>}
        </div><strong>{grade.score}/{grade.max_score}</strong>
      </article>)}{!graded.length && !awaitingGrade.length && <p className="teacher-empty-note">Belum ada nilai atau pengumpulan.</p>}</div>
    </section>}

    {section === "profile" && <section className="role-panel-card profile-card">
      <span className="student-avatar-large">{context.student.name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}</span>
      <span className="role-overline">PROFIL SISWA</span><h2>{context.student.name}</h2><p>Siswa · {context.student.class_name || "Belum masuk kelas"}{context.student.nis ? ` · NIS ${context.student.nis}` : ""}</p>
      <div className="profile-details">{[["Email sekolah", context.student.email], ["Kelas", context.student.class_name || "Belum ditentukan"], ["NIS", context.student.nis || "—"]].map(([key, value]) =>
        <div key={key}><small>{key}</small><b>{value}</b></div>)}</div>
      <p className="grade-note">Profil dikelola oleh administrator. Siswa tidak dapat mengubah data akun.</p>
    </section>}

    {taskToSubmit && <div className="role-modal-layer" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setTaskToSubmit(null); }}>
      <form className="role-modal student-submit-modal" onSubmit={submitTask}>
        <button type="button" className="role-modal-close" onClick={() => setTaskToSubmit(null)} disabled={saving} aria-label="Tutup"><X size={18} /></button>
        <span className="role-modal-icon"><ClipboardList size={21} /></span><span className="role-overline">PENGUMPULAN TUGAS</span>
        <h2>{taskToSubmit.title}</h2><p>{taskToSubmit.subject} · Guru {taskToSubmit.teacher}</p>
        {taskToSubmit.description && <div className="student-task-instructions">{taskToSubmit.description}</div>}
        <label className="student-response-label">Jawaban atau catatan<textarea value={taskResponse} onChange={event => setTaskResponse(event.target.value)} maxLength={20000} rows={4} placeholder="Tulis jawaban atau ringkasan hasil tugas…" /></label>
        <label className="student-file-label"><UploadCloud size={16} />{taskFile?.name || "Pilih file tugas (maks. 20 MB)"}
          <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.png,.jpg,.jpeg" onChange={event => setTaskFile(event.currentTarget.files?.[0] || null)} disabled={saving} />
        </label>
        <div className="role-modal-actions"><button type="button" className="role-secondary-button" onClick={() => setTaskToSubmit(null)} disabled={saving}>Batal</button>
          <button type="submit" className="role-primary-button" disabled={saving}>{saving ? "Mengirim…" : "Kirim tugas"} <ArrowRight size={15} /></button></div>
      </form>
    </div>}

    {activeQuiz && activeAttempt && <div className="role-modal-layer">
      <form className="role-modal quiz-attempt student-quiz-modal" onSubmit={submitQuiz}>
        <div className="attempt-header"><button type="button" className="role-secondary-button" onClick={() => { setActiveQuiz(null); setActiveAttempt(null); void refresh(); }} disabled={saving}><X size={15} />Keluar</button>
          <span><b>{activeQuiz.title}</b><small>{activeQuiz.subject} · {activeQuiz.questions.length} soal</small></span>
          <span className={`attempt-timer${secondsRemaining <= 60 ? " is-urgent" : ""}`}><Clock3 size={15} />{Math.floor(secondsRemaining / 60).toString().padStart(2, "0")}:{(secondsRemaining % 60).toString().padStart(2, "0")}</span>
        </div>
        <div className="student-quiz-rules">Waktu dihitung oleh server. Jawaban tersimpan otomatis; setelah dikirim tidak dapat diubah.{activeQuiz.questions.some(question => question.question_type === "essay") ? " Essay akan dinilai manual oleh guru." : ""}</div>
        <nav className="quiz-question-navigation" aria-label="Navigasi soal">{attemptQuestions.map((question, index) => <button type="button" key={question.number} className={`${index === currentQuestionIndex ? "current" : ""}${answers[question.number]?.trim() ? " answered" : ""}`} onClick={() => setCurrentQuestionIndex(index)}>{index + 1}</button>)}</nav>
        <div className="student-quiz-questions">{attemptQuestions[currentQuestionIndex] && (() => {
          const question = attemptQuestions[currentQuestionIndex];
          const isEssay = question.question_type === "essay";
          return <fieldset key={question.number}>
            <legend>{currentQuestionIndex + 1}. {question.text}</legend>
            {isEssay ? <label className="student-response-label">Jawaban essay<textarea rows={7} maxLength={20000} value={answers[question.number] || ""} onChange={event => setAnswers(current => ({ ...current, [question.number]: event.target.value }))} placeholder="Tulis jawabanmu di sini…" /></label>
              : <div className="answer-options">{OPTION_LETTERS.filter(option => question.options[option]).map(option => <button key={option} type="button" className={answers[question.number] === option ? "chosen" : ""} onClick={() => setAnswers(current => ({ ...current, [question.number]: option }))}><i>{option}</i><span>{question.options[option]}</span>{answers[question.number] === option && <Check size={16} />}</button>)}</div>}
          </fieldset>;
        })()}</div>
        <div className="quiz-attempt-save-state" role="status">{answerSaveStatus}</div>
        <div className="attempt-footer"><span>{Object.values(answers).filter(answer => answer.trim()).length}/{attemptQuestions.length} soal dijawab · {answerSaveStatus}</span>
          <button type="submit" className="role-primary-button" disabled={saving || (activeQuiz.scoring_mode === "legacy" && Object.values(answers).filter(answer => answer.trim()).length !== attemptQuestions.length)}>
            {saving ? "Mengirim…" : "Kirim jawaban"} <ArrowRight size={15} />
          </button>
        </div>
      </form>
    </div>}
  </>;
}
