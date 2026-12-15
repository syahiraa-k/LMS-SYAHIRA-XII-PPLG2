"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Check, CircleHelp, Clock3, X,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
const OPTION_LETTERS = ["A", "B", "C", "D", "E"] as const;

type StudentQuestion = { number: number; text: string; question_type?: string; options: Partial<Record<"A" | "B" | "C" | "D" | "E", string>> };
type QuizAttempt = { id: number; assignment_id: number; status: string; answers: Record<number, string>; started_at: string; expires_at: string; server_now: string; questions: StudentQuestion[]; score: number; max_score: number; graded: boolean };
type StudentActivity = { id: number; subject_id: number; title: string; description: string; kind: string; subject: string; questions: StudentQuestion[]; submission: { status: string } | null };

async function req<T>(path: string, token: string, init?: RequestInit): Promise<{ data: T; message?: string; error?: string }> {
  const res = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  const text = await res.text();
  const result = text ? JSON.parse(text) : { data: undefined };
  if (!res.ok) throw new Error(result.error || "Gagal");
  return result;
}

export default function ExamAttemptPage() {
  const router = useRouter();
  const params = useParams();
  const id = String(params?.id || "");
  const tokenRef = useRef("");
  const [activity, setActivity] = useState<StudentActivity | null>(null);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [current, setCurrent] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [saveStatus, setSaveStatus] = useState("");
  const [timerNow, setTimerNow] = useState(0);
  const [timerRemaining, setTimerRemaining] = useState(0);
  const [timerSync, setTimerSync] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const finalizingRef = useRef(false);
  const dirtyRef = useRef(false);
  const autosaveBusyRef = useRef(false);
  const skipAutosaveRef = useRef(false);

  useEffect(() => {
    const token = localStorage.getItem("cittclass_session_v1");
    if (!token) { router.replace("/login"); return; }
    tokenRef.current = token;
  }, [router]);

  const load = useCallback(async () => {
    if (!tokenRef.current || !id) return;
    try {
      const ctx = await req<{ assignments: StudentActivity[]; quizzes: StudentActivity[] }>("/student/context", tokenRef.current);
      const all = [...(ctx.data.assignments || []), ...(ctx.data.quizzes || [])];
      const found = all.find(a => String(a.id) === id) || null;
      setActivity(found);
    } catch {}
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const startOrResume = useCallback(async () => {
    if (!tokenRef.current || !id) return;
    setSaving(true);
    try {
      let res;
      const ctx = await req<{ assignments: StudentActivity[]; quizzes: StudentActivity[] }>("/student/context", tokenRef.current);
      const all = [...(ctx.data.assignments || []), ...(ctx.data.quizzes || [])];
      const found = all.find(a => String(a.id) === id);
      if (found?.submission?.status === "in_progress") {
        res = await req<QuizAttempt>(`/student/quizzes/${id}/attempts/current`, tokenRef.current);
      } else {
        res = await req<QuizAttempt>(`/student/quizzes/${id}/attempts`, tokenRef.current, { method: "POST" });
      }
      const att = res.data;
      if (att.status !== "in_progress") { setNotice("Attempt sudah selesai."); return; }
      skipAutosaveRef.current = true;
      dirtyRef.current = false;
      setAnswers(att.answers || {});
      setAttempt(att);
      const now = performance.now();
      setTimerRemaining(Math.max(0, new Date(att.expires_at).getTime() - new Date(att.server_now).getTime()));
      setTimerSync(now);
      setTimerNow(now);
      setSaveStatus("Jawaban tersimpan");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Gagal membuka attempt."); }
    finally { setSaving(false); }
  }, [id]);

  useEffect(() => { if (id) void startOrResume(); }, [id, startOrResume]);

  useEffect(() => {
    if (!attempt) return;
    const t = window.setInterval(() => setTimerNow(performance.now()), 500);
    return () => window.clearInterval(t);
  }, [attempt]);

  const secondsRemaining = attempt ? Math.max(0, Math.ceil((timerRemaining - (timerNow - timerSync)) / 1000)) : 0;

  const flush = useCallback(async () => {
    if (!attempt || attempt.status !== "in_progress" || !dirtyRef.current || autosaveBusyRef.current || finalizingRef.current) return;
    autosaveBusyRef.current = true;
    dirtyRef.current = false;
    const snapshot = { ...answers };
    setSaveStatus("Menyimpan jawaban…");
    try {
      await req(`/student/quiz-attempts/${attempt.id}/answers`, tokenRef.current, { method: "PUT", body: JSON.stringify({ answers: snapshot }) });
      setSaveStatus("Jawaban tersimpan");
    } catch (e) { setSaveStatus(e instanceof Error ? e.message : "Autosave gagal"); dirtyRef.current = true; }
    finally { autosaveBusyRef.current = false; }
  }, [attempt, answers]);

  useEffect(() => {
    if (!attempt) return;
    if (skipAutosaveRef.current) { skipAutosaveRef.current = false; return; }
    dirtyRef.current = true;
    setSaveStatus("Ada jawaban belum tersimpan");
    const t = window.setTimeout(() => { void flush(); }, 900);
    return () => window.clearTimeout(t);
  }, [answers, attempt, flush]);

  const finalize = useCallback(async (automatic: boolean) => {
    if (!attempt || finalizingRef.current) return;
    finalizingRef.current = true;
    setSaving(true);
    setSaveStatus(automatic ? "Waktu habis, memproses…" : "Mengirim jawaban…");
    try {
      const res = await req<QuizAttempt>(`/student/quiz-attempts/${attempt.id}/submit`, tokenRef.current, {
        method: "POST",
        body: JSON.stringify(automatic ? {} : { answers: { ...answers } }),
      });
      setNotice(res.message || "Quiz berhasil dikumpulkan.");
      router.replace("/siswa?section=quizzes");
    } catch (e) {
      if (e instanceof Error && e.message.includes("409")) {}
      setNotice(e instanceof Error ? e.message : "Gagal mengirim.");
    } finally {
      finalizingRef.current = false;
      setSaving(false);
      setConfirmOpen(false);
    }
  }, [attempt, answers, router]);

  useEffect(() => {
    if (!attempt || attempt.status !== "in_progress" || secondsRemaining > 0) return;
    void finalize(true);
  }, [attempt, secondsRemaining, finalize]);

  const questions = attempt?.questions || [];
  const q = questions[current];
  const answeredCount = Object.values(answers).filter(a => a?.trim()).length;

  if (!attempt) {
    return <div className="exam-shell"><div className="exam-loading">Memuat pengerjaan…{notice && <p>{notice}</p>}</div></div>;
  }

  return (
    <div className="exam-shell">
      <header className="exam-topbar">
        <div className="exam-topbar-left">
          <button className="exam-exit" onClick={() => { if (window.confirm("Keluar dari pengerjaan? Jawaban tersimpan otomatis.")) router.replace("/siswa?section=quizzes"); }}><ArrowLeft size={16} /> Keluar</button>
          <div className="exam-title-block">
            <b>{activity?.title || "Quiz"}</b>
            <small>{activity?.subject || ""} · {questions.length} soal</small>
          </div>
        </div>
        <div className="exam-topbar-right">
          <span className={`exam-timer${secondsRemaining <= 60 ? " urgent" : ""}`}><Clock3 size={16} />{Math.floor(secondsRemaining/60).toString().padStart(2,"0")}:{(secondsRemaining%60).toString().padStart(2,"0")}</span>
          <span className="exam-save-status">{saveStatus}</span>
        </div>
      </header>

      <nav className="exam-qnav" aria-label="Navigasi soal">
        {questions.map((qq, i) => (
          <button key={qq.number} className={`${i === current ? "current" : ""}${answers[qq.number]?.trim() ? " answered" : ""}`} onClick={() => setCurrent(i)}>{i + 1}</button>
        ))}
        <div className="exam-legend">
          <span><i className="l-answered" />Sudah dijawab</span>
          <span><i className="l-current" />Sedang dibuka</span>
          <span><i className="l-unanswered" />Belum dijawab</span>
        </div>
      </nav>

      <main className="exam-content">
        {q && (
          <div className="exam-question-card">
            <div className="exam-qnum">Soal {current + 1} dari {questions.length}</div>
            <div className="exam-qtext">{q.text}</div>
            {q.question_type === "essay" ? (
              <label className="exam-essay">
                <span>Jawaban essay</span>
                <textarea rows={8} maxLength={20000} value={answers[q.number] || ""} onChange={e => setAnswers(c => ({ ...c, [q.number]: e.target.value }))} placeholder="Tulis jawabanmu di sini…" />
              </label>
            ) : (
              <div className="exam-options">
                {OPTION_LETTERS.filter(o => q.options[o]).map(o => (
                  <button key={o} type="button" className={answers[q.number] === o ? "chosen" : ""} onClick={() => setAnswers(c => ({ ...c, [q.number]: o }))}>
                    <i>{o}</i><span>{q.options[o]}</span>{answers[q.number] === o && <Check size={16} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="exam-footer">
        <div className="exam-progress">{answeredCount}/{questions.length} soal dijawab</div>
        <div className="exam-navbtns">
          <button className="exam-btn secondary" disabled={current === 0} onClick={() => setCurrent(c => Math.max(0, c - 1))}>Sebelumnya</button>
          <button className="exam-btn secondary" disabled={current === questions.length - 1} onClick={() => setCurrent(c => Math.min(questions.length - 1, c + 1))}>Selanjutnya</button>
          <button className="exam-btn primary" disabled={saving} onClick={() => setConfirmOpen(true)}>Kirim Jawaban</button>
        </div>
      </footer>

      {confirmOpen && (
        <div className="exam-modal-layer" onMouseDown={e => { if (e.target === e.currentTarget && !saving) setConfirmOpen(false); }}>
          <div className="exam-modal">
            <h2>Konfirmasi Pengiriman</h2>
            <p>Sudah dijawab: <b>{answeredCount}</b> dari {questions.length} soal.</p>
            <p>Belum dijawab: <b>{questions.length - answeredCount}</b> soal.</p>
            <p>Setelah dikirim, jawaban tidak dapat diubah.</p>
            <div className="exam-modal-actions">
              <button className="exam-btn secondary" disabled={saving} onClick={() => setConfirmOpen(false)}>Batal</button>
              <button className="exam-btn primary" disabled={saving} onClick={() => void finalize(false)}>{saving ? "Mengirim…" : "Kirim"}</button>
            </div>
          </div>
        </div>
      )}
      {notice && <div className="exam-notice">{notice}</div>}
    </div>
  );
}
