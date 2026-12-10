"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, CircleHelp } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
type Question = {
  number: number; text: string; options?: Record<string, string>; answer?: string;
  question_type?: string; correct_answer?: string; points?: number;
};
type DetailResponse = {
  student: { student_id: string; name: string; nis?: string; nisn?: string; class_id: number | null };
  submission: {
    id: number; status: string; graded: boolean; score: number | null; answers: Record<string, string> | null;
    question_scores: Record<string, number> | null; feedback?: string; submitted_at?: string;
  };
  questions: Question[];
};
type AssignmentRecord = { id: number; title: string; kind: "Quiz" | "Ujian"; class_id: number | null; max_score: number };
type TeacherContext = { classes: { id: number; name: string }[] };

async function fetchDirect<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const text = await response.text();
  let result: unknown;
  try { result = text ? JSON.parse(text) : {}; } catch { throw new Error(`Backend mengirim respons bukan JSON (HTTP ${response.status}).`); }
  if (!response.ok) {
    const message = result && typeof result === "object" && "error" in result ? String(result.error) : "Permintaan ke backend gagal.";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return result as T;
}

function formatDateTime(value?: string) {
  if (!value || value.startsWith("0001-01-01")) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

function statusLabel(status: string, graded: boolean) {
  if (status === "in_progress") return "Sedang mengerjakan";
  if (status === "awaiting_grading" || !graded) return "Menunggu penilaian";
  return "Sudah dinilai";
}

function answerLabel(question: Question, answer?: string) {
  if (!answer?.trim()) return "Tidak dijawab";
  if (question.question_type === "essay" || question.question_type === "short_answer") return answer;
  const choice = question.options?.[answer];
  return choice ? `${answer}. ${choice}` : answer;
}

export default function StudentQuizResultPage() {
  const { id, studentID } = useParams<{ id: string; studentID: string }>();
  const router = useRouter();
  const [loaded, setLoaded] = useState<{ routeKey: string; detail: DetailResponse; assessment: AssignmentRecord | null; classes: TeacherContext["classes"] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [requestedRoute, setRequestedRoute] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const routeKey = `${id}/${studentID}`;
    let active = true;
    setLoading(true);
    setRequestedRoute(routeKey);
    setError("");
    setLoaded(null);
    const token = localStorage.getItem("cittclass_session_v1");
    if (localStorage.getItem("cittclass_demo_role") !== "guru" || !token) { router.replace("/login"); return; }
    Promise.all([
      fetchDirect<DetailResponse>(`/teacher/quizzes/${encodeURIComponent(id)}/results/${encodeURIComponent(studentID)}`, token),
      fetchDirect<{ data: AssignmentRecord[] }>("/teacher/quizzes", token),
      fetchDirect<{ data: TeacherContext }>("/teacher/context", token),
    ]).then(([result, assessments, context]) => {
      if (!active) return;
      setLoaded({ routeKey, detail: result, assessment: assessments.data?.find(item => item.id === Number(id)) || null, classes: context.data?.classes || [] });
    }).catch((reason: unknown) => {
      if (!active) return;
      const status = reason && typeof reason === "object" && "status" in reason ? Number(reason.status) : 0;
      if (status === 401) {
        localStorage.removeItem("cittclass_session_v1");
        localStorage.removeItem("cittclass_demo_role");
        router.replace("/login");
      } else if (status === 403) setError("Anda tidak memiliki akses untuk melihat hasil ini.");
      else if (status === 404) setError("Submission tidak ditemukan atau siswa bukan peserta penilaian ini.");
      else setError(reason instanceof Error ? reason.message : "Gagal memuat detail hasil siswa.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, studentID, router]);

  const routeKey = `${id}/${studentID}`;
  const current = loaded?.routeKey === routeKey ? loaded : null;
  const detail = current?.detail || null;
  const assessment = current?.assessment || null;
  const classes = current?.classes || [];
  const routeLoading = loading || requestedRoute !== routeKey;
  const className = detail?.student.class_id == null ? "—" : classes.find(item => item.id === detail.student.class_id)?.name || `Kelas ${detail.student.class_id}`;
  const backHref = `/guru/quiz/hasil/${encodeURIComponent(id)}`;

  return <div className="teacher-app">
    <aside className="teacher-sidebar">
      <Link href="/guru" className="teacher-brand"><span className="teacher-brand-mark">C</span><span>Citt<span>Class</span><small>RUANG GURU</small></span></Link>
      <span className="teacher-nav-label">MENU UTAMA</span><nav className="teacher-nav"><Link href="/guru" className="active"><CircleHelp size={18} /><span>Quiz &amp; Ujian</span></Link></nav>
      <div className="teacher-side-bottom"><Link className="teacher-logout" href={backHref}>Kembali ke hasil</Link></div>
    </aside>
    <main className="teacher-main">
      <header className="teacher-topbar"><div className="teacher-top-left"><Link href={backHref} className="more-button" aria-label="Kembali ke ringkasan"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Quiz &amp; Ujian <span>/</span> Hasil siswa</div></div></header>
      <div className="teacher-content">
        <div className="teacher-page-heading"><div><span className="teacher-date"><CalendarDays size={14} />Detail pengerjaan siswa</span><h1>{detail?.student.name || "Hasil siswa"}</h1><p>Jawaban dan penilaian setiap soal.</p></div></div>
        {routeLoading ? <section className="teacher-panel"><p>Memuat detail pengerjaan…</p></section> : error ? <section className="teacher-panel"><b>Detail tidak dapat dimuat</b><p>{error}</p><Link className="t-button t-outline" href={backHref}>Kembali ke ringkasan hasil</Link></section> : detail && <>
          <section className="teacher-panel work-panel" style={{ marginBottom: 14 }}>
            <div className="panel-heading"><div><h2>Informasi siswa</h2><p>{assessment?.title || "Penilaian"} · {assessment?.kind || "Quiz/Ujian"}</p></div><span className={`status-chip ${detail.submission.graded ? "status-green" : "status-gray"}`}><i />{statusLabel(detail.submission.status, detail.submission.graded)}</span></div>
            <div className="stats-grid">
              <div><small>Nama siswa</small><b>{detail.student.name}</b></div><div><small>NIS</small><b>{detail.student.nis || "—"}</b></div>
              <div><small>NISN</small><b>{detail.student.nisn || "—"}</b></div><div><small>Kelas</small><b>{className}</b></div>
              <div><small>Nilai final</small><b>{detail.submission.score == null ? "Belum dinilai" : detail.submission.score}</b></div>
              <div><small>Waktu pengumpulan</small><b>{formatDateTime(detail.submission.submitted_at)}</b></div>
            </div>
            {detail.submission.feedback?.trim() && <div style={{ marginTop: 16, padding: 14, borderRadius: 9, background: "#0F0920", color: "#FFFFFF" }}><b>Feedback guru</b><p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{detail.submission.feedback}</p></div>}
          </section>
          <section className="teacher-panel work-panel"><div className="panel-heading"><div><h2>Jawaban siswa</h2><p>{detail.questions.length} soal pada penilaian ini.</p></div></div>
            <div style={{ display: "grid", gap: 12 }}>{detail.questions.map(question => {
              const answer = detail.submission.answers?.[String(question.number)];
              const score = detail.submission.question_scores?.[String(question.number)];
              return <article key={question.number} style={{ padding: 16, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}><b style={{ color: "#FFFFFF" }}>Soal {question.number} · {question.question_type || "Pilihan ganda"}</b><span className="status-chip status-gray"><i />{score == null ? "Belum dinilai" : `${score} / ${question.points ?? "—"}`}</span></div>
                <p style={{ color: "#FFFFFF", lineHeight: 1.65, whiteSpace: "pre-wrap" }}>{question.text}</p>
                {question.options && Object.keys(question.options).length > 0 && <div style={{ display: "grid", gap: 6, margin: "12px 0" }}>{Object.entries(question.options).map(([key, value]) => <div key={key} style={{ padding: "8px 10px", borderRadius: 7, background: key === question.answer ? "#25234A" : "#0F0920", color: "#9FADEB" }}><b>{key}.</b> {value}{key === question.answer ? " · Kunci jawaban" : ""}</div>)}</div>}
                {question.answer && !question.options && <p><b>Kunci jawaban:</b> {question.answer}</p>}
                <div style={{ marginTop: 12, padding: 11, borderRadius: 8, background: "#0F0920" }}><small style={{ color: "#9FADEB" }}>Jawaban siswa</small><p style={{ margin: "5px 0 0", color: "#FFFFFF", whiteSpace: "pre-wrap" }}>{answerLabel(question, answer)}</p></div>
              </article>;
            })}{detail.questions.length === 0 && <p className="table-empty">Belum ada soal pada penilaian ini.</p>}</div>
            <div className="modal-actions" style={{ marginTop: 16 }}><Link className="t-button t-outline" href={backHref}>Kembali ke ringkasan hasil</Link></div>
          </section>
        </>}
      </div>
    </main>
  </div>;
}
