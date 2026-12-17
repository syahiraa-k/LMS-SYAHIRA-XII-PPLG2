"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, BookOpen, CalendarDays, Check, CircleHelp, ClipboardList, GraduationCap, LayoutDashboard, Search, Users, X } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

type StudentGradeRow = {
  student_id: string;
  name: string;
  nis?: string;
  nisn?: string;
  class_id: number | null;
  class_name: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED_PENDING_GRADING" | "GRADED" | "SEDANG_DINILAI";
  submission_id?: number;
  final_score?: number | null;
  submitted_at?: string | null;
  grading_status: string;
  answers?: any;
  question_scores?: Record<string, number> | null;
  feedback?: string;
  mc_status?: "completed" | "pending" | "not_started";
  essay_status?: "completed" | "in_progress" | "not_started";
};

type AssessmentInfo = {
  id: number;
  title: string;
  kind: "Quiz" | "Ujian" | "Tugas" | "Project";
  class_id: number | null;
  max_score: number;
  scoring_mode: "legacy" | "points_v1";
  questions?: any[];
};

type TeacherContext = {
  classes: { id: number; name: string }[];
  students: { id: string; name: string; nis: string; nisn?: string; class_id: number | null; class: string }[];
};

type Question = {
  number: number; text: string; question_type?: string; options?: Record<string, string>;
  answer?: string; points?: number;
};

const STATUS_LABEL: Record<StudentGradeRow["status"], string> = {
  NOT_STARTED: "Belum mengumpulkan",
  IN_PROGRESS: "Sedang mengerjakan",
  SUBMITTED_PENDING_GRADING: "Belum dinilai",
  SEDANG_DINILAI: "Sedang dinilai",
  GRADED: "Sudah dinilai",
};

const STATUS_CHIP_CLASS: Record<StudentGradeRow["status"], string> = {
  NOT_STARTED: "status-gray",
  IN_PROGRESS: "status-gray",
  SUBMITTED_PENDING_GRADING: "status-yellow",
  SEDANG_DINILAI: "status-blue",
  GRADED: "status-green",
};

async function fetchDirect<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const text = await response.text();
  let result: unknown;
  try { result = text ? JSON.parse(text) : {}; } catch { throw new Error(`Backend mengirim respons bukan JSON (HTTP ${response.status}).`); }
  if (!response.ok) {
    const error = result && typeof result === "object" && "error" in result ? String((result as { error?: string }).error) : "Permintaan ke backend gagal.";
    throw Object.assign(new Error(error), { status: response.status });
  }
  return result as T;
}

function formatDate(value?: string | null) {
  if (!value || value.startsWith("0001-01-01")) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function formatDateTime(value?: string | null) {
  if (!value || value.startsWith("0001-01-01")) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

function formatScore(value: number | null | undefined) {
  return value == null ? "Belum tersedia" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value);
}

async function downloadExcel(path: string, token: string, filename: string) {
  const response = await fetch(`${API_URL}/api${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal mengunduh Excel (HTTP ${response.status}): ${text}`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function PenilaianDetailPage() {
  const { kind, id } = useParams<{ kind: string; id: string }>();
  const router = useRouter();
  const assessmentId = Number(id);

  const [assessment, setAssessment] = useState<AssessmentInfo | null>(null);
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([]);
  const [students, setStudents] = useState<StudentGradeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportLoading, setExportLoading] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);

  // Draft state for manual grading per student
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, { score: string; feedback: string; questionScores: Record<number, string> }>>({});

  // Search & filters
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [gradeStatusFilter, setGradeStatusFilter] = useState("all"); // all | graded | ungraded
  const [sortField, setSortField] = useState<"name" | "class" | "score" | "submitted">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const loadData = useCallback(async () => {
    let active = true;
    const token = localStorage.getItem("cittclass_session_v1");
    if (localStorage.getItem("cittclass_demo_role") !== "guru" || !token) { router.replace("/login"); return; }

    setLoading(true);
    setError("");

    try {
      const ctxRes = await fetchDirect<{ data: TeacherContext }>("/teacher/context", token);
      if (!active) return;
      setClasses(ctxRes.data?.classes || []);

      let rows: StudentGradeRow[];
      let assessmentInfo: AssessmentInfo;
      let essayQuestionNumbers: number[] = [];

      // For Quiz/Ujian, use dedicated results endpoint
      if (kind === "quiz" || kind === "ujian") {
        const results = await fetchDirect<{
          assessment: any;
          summary: any;
          students: StudentGradeRow[];
        }>(`/teacher/quizzes/${encodeURIComponent(id)}/results`, token);
        if (!active) return;

        const questions = (results.assessment.questions || []) as Question[];
        essayQuestionNumbers = questions.filter((q: any) => q.question_type === "essay").map((q: any) => Number(q.number));

        assessmentInfo = {
          id: results.assessment.id,
          title: results.assessment.title,
          kind: results.assessment.kind,
          class_id: results.assessment.class_id,
          max_score: results.assessment.max_score || 100,
          scoring_mode: results.assessment.scoring_mode || "points_v1",
          questions,
        };

        rows = (results.students || []).map(s => {
          // Determine if partially graded (essay): some essay questions have scores but not all
          const qs = s.question_scores || {};
          const totalEssays = (questions || []).filter((q: any) => q.question_type === "essay").length;
          const gradedEssays = totalEssays > 0 ? Object.keys(qs).filter(k => qs[Number(k)] != null).length : 0;
          let status = s.status;
          if (s.status === "SUBMITTED_PENDING_GRADING" && gradedEssays > 0 && gradedEssays < totalEssays) {
            status = "SEDANG_DINILAI";
          }
          return {
            ...s,
            status,
            class_name: s.class_id != null ? (ctxRes.data?.classes?.find((c: any) => c.id === s.class_id)?.name || `Kelas ${s.class_id}`) : "—",
            mc_status: s.status === "GRADED" ? "completed" : s.status === "IN_PROGRESS" ? "pending" : "not_started",
            essay_status: gradedEssays === 0 ? "not_started" : gradedEssays < totalEssays ? "in_progress" : "completed",
          };
        });
      } else {
        // For Tugas/Project, use grades endpoint filtered by assignment
        const assignRes = await fetchDirect<{ data: any[] }>("/teacher/assignments", token);
        if (!active) return;
        const assignment = (assignRes.data || []).find((a: any) => a.id === assessmentId);
        if (!assignment) {
          setError("Aktivitas tidak ditemukan.");
          setLoading(false);
          return;
        }

        const questions = (assignment.questions || []) as Question[];

        assessmentInfo = {
          id: assignment.id,
          title: assignment.title,
          kind: assignment.kind,
          class_id: assignment.class_id,
          max_score: assignment.max_score || 100,
          scoring_mode: assignment.scoring_mode || "legacy",
          questions,
        };

        const gradesRes = await fetchDirect<{ data: any[] }>("/teacher/grades", token);
        if (!active) return;
        const allGrades = gradesRes.data || [];
        const filteredGrades = allGrades.filter((g: any) => g.assignment_id === assessmentId);

        const classStudents = ctxRes.data?.students?.filter((s: any) => s.class_id == null || s.class_id === assignment.class_id) || [];

        const byStudent = new Map<string, any>();
        filteredGrades.forEach((g: any) => byStudent.set(g.student_id, g));

        rows = classStudents.map((s: any) => {
          const sub = byStudent.get(s.id);
          if (!sub) {
            return {
              student_id: s.id,
              name: s.name,
              nis: s.nis,
              nisn: s.nisn,
              class_id: s.class_id,
              class_name: s.class || "—",
              status: "NOT_STARTED",
              grading_status: "not_graded",
              final_score: null,
              submitted_at: null,
            };
          }
          return {
            student_id: sub.student_id,
            name: sub.student,
            nis: undefined,
            nisn: undefined,
            class_id: s.class_id,
            class_name: s.class || "—",
            status: sub.status === "submitted" ? (sub.graded ? "GRADED" : "SUBMITTED_PENDING_GRADING") : sub.status,
            submission_id: sub.id,
            final_score: sub.graded ? sub.score : null,
            submitted_at: sub.submitted_at,
            grading_status: sub.graded ? "graded" : "pending",
            answers: sub.answers,
            question_scores: sub.question_scores,
            feedback: sub.feedback,
          };
        });
      }

      if (!active) return;
      setAssessment(assessmentInfo);
      setStudents(rows);

      // Initialize drafts from fetched data (not from state, which lags one render)
      const drafts: Record<string, { score: string; feedback: string; questionScores: Record<number, string> }> = {};
      rows.forEach(s => {
        const existingScores: Record<number, string> = {};
        if (s.question_scores) {
          Object.entries(s.question_scores).forEach(([k, v]) => {
            existingScores[Number(k)] = String(v);
          });
        }
        drafts[s.student_id] = {
          score: String(s.final_score ?? ""),
          feedback: s.feedback || "",
          questionScores: existingScores,
        };
      });
      setGradeDrafts(drafts);
    } catch (reason: unknown) {
      if (!active) return;
      const status = reason && typeof reason === "object" && "status" in reason ? Number(reason.status) : 0;
      if (status === 401) {
        localStorage.removeItem("cittclass_session_v1");
        localStorage.removeItem("cittclass_demo_role");
        router.replace("/login");
      } else setError(reason instanceof Error ? reason.message : "Gagal memuat detail penilaian.");
    } finally {
      if (active) setLoading(false);
    }
  }, [kind, id, router]);

  useEffect(() => { void loadData(); }, [loadData]);

  const visibleStudents = useMemo(() => {
    let list = students.filter(s => {
      const matchesQuery = s.name.toLowerCase().includes(query.toLowerCase());
      const matchesClass = classFilter === "all" || (s.class_id != null && String(s.class_id) === classFilter);
      const matchesStatus = statusFilter === "all" || s.status === statusFilter;
      const matchesGrade = gradeStatusFilter === "all"
        || (gradeStatusFilter === "graded" && s.status === "GRADED")
        || (gradeStatusFilter === "ungraded" && s.status !== "GRADED");
      return matchesQuery && matchesClass && matchesStatus && matchesGrade;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === "name") cmp = a.name.localeCompare(b.name, "id-ID");
      else if (sortField === "class") cmp = (a.class_name || "").localeCompare(b.class_name || "", "id-ID");
      else if (sortField === "score") cmp = (a.final_score ?? -1) - (b.final_score ?? -1);
      else if (sortField === "submitted") {
        const da = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
        const db = b.submitted_at ? new Date(b.submitted_at).getTime() : 0;
        cmp = da - db;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [students, query, classFilter, statusFilter, gradeStatusFilter, sortField, sortDir]);

  const summary = useMemo(() => {
    const total = students.length;
    const notStarted = students.filter(s => s.status === "NOT_STARTED").length;
    const inProgress = students.filter(s => s.status === "IN_PROGRESS").length;
    const pending = students.filter(s => s.status === "SUBMITTED_PENDING_GRADING").length;
    const graded = students.filter(s => s.status === "GRADED").length;
    const scores = students.filter(s => s.final_score != null).map(s => s.final_score!);
    const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    const high = scores.length > 0 ? Math.max(...scores) : null;
    const low = scores.length > 0 ? Math.min(...scores) : null;
    return { total, notStarted, inProgress, pending, graded, avg, high, low };
  }, [students]);

  const hasEssayQuestions = assessment?.scoring_mode === "points_v1" && assessment?.questions?.some((q: any) => q.question_type === "essay");
  const essayQuestions = hasEssayQuestions ? (assessment.questions || []).filter((q: any) => q.question_type === "essay") : [];

  const setDraftScore = (studentId: string, value: string) => {
    setGradeDrafts(cur => ({ ...cur, [studentId]: { ...cur[studentId], score: value } }));
  };

  const setDraftFeedback = (studentId: string, value: string) => {
    setGradeDrafts(cur => ({ ...cur, [studentId]: { ...cur[studentId], feedback: value } }));
  };

  const setDraftQuestionScore = (studentId: string, questionNumber: number, value: string) => {
    setGradeDrafts(cur => {
      const d = cur[studentId];
      return {
        ...cur,
        [studentId]: { ...d, questionScores: { ...d.questionScores, [questionNumber]: value } },
      };
    });
  };

  const saveGrade = async (studentId: string) => {
    if (!assessment) return;
    const draft = gradeDrafts[studentId];
    if (!draft) return;

    const token = localStorage.getItem("cittclass_session_v1");
    if (!token) return;

    const student = students.find(s => s.student_id === studentId);
    if (!student || !student.submission_id) return;

    setSaving(true);
    try {
      // For Quiz/Ujian with essay, send question_scores per essay question
      if ((kind === "quiz" || kind === "ujian") && hasEssayQuestions) {
        const essayScores: Record<number, number> = {};
        essayQuestions.forEach(q => {
          const val = draft.questionScores[q.number];
          if (val != null && val.trim() !== "") essayScores[q.number] = Number(val);
        });

        if (Object.keys(essayScores).length === 0) {
          setNotice("Masukkan nilai untuk setidaknya satu jawaban essay.");
          setNoticeError(true);
          setSaving(false);
          return;
        }

        await fetchDirect<null>(`/teacher/grades/${student.submission_id}`, token, {
          method: "PUT",
          body: JSON.stringify({ question_scores: essayScores, feedback: draft.feedback }),
        });
      } else {
        // Manual grading for Tugas/Project or non-essay Quiz/Ujian
        const score = Number(draft.score);
        if (score < 0 || score > assessment.max_score) {
          setNotice(`Nilai harus antara 0 dan ${assessment.max_score}.`);
          setNoticeError(true);
          setSaving(false);
          return;
        }

        await fetchDirect<null>(`/teacher/grades/${student.submission_id}`, token, {
          method: "PUT",
          body: JSON.stringify({ score, feedback: draft.feedback }),
        });
      }

      setNotice("Penilaian berhasil disimpan.");
      setNoticeError(false);
      await loadData();
    } catch (reason: unknown) {
      const status = reason && typeof reason === "object" && "status" in reason ? Number(reason.status) : 0;
      if (status === 401) {
        localStorage.removeItem("cittclass_session_v1");
        localStorage.removeItem("cittclass_demo_role");
        router.replace("/login");
      } else {
        setNotice(reason instanceof Error ? reason.message : "Gagal menyimpan nilai.");
        setNoticeError(true);
      }
    } finally {
      setSaving(false);
    }
  };

  const clearNotice = () => { setNotice(""); setNoticeError(false); };

  const backHref = `/guru/penilaian/${kind}`;
  const detailHref = (studentId: string) => kind === "quiz" || kind === "ujian"
    ? `/guru/quiz/hasil/${encodeURIComponent(id)}/siswa/${encodeURIComponent(studentId)}`
    : backHref;

  const IconMap: Record<string, React.ElementType> = { quiz: CircleHelp, ujian: CalendarDays, tugas: ClipboardList, project: GraduationCap };
  const Icon = IconMap[kind] || CircleHelp;

  const handleExportExcel = async () => {
    const token = localStorage.getItem("cittclass_session_v1");
    if (!token) return;
    try {
      setExportLoading(true);
      const title = assessment?.title || "Penilaian";
      const safeTitle = String(title).replace(/[^A-Za-z0-9]/g, "_");
      const kindExport = kind === "quiz" || kind === "ujian"
        ? `/teacher/quizzes/${encodeURIComponent(id)}/results/export`
        : `/teacher/assignments/${encodeURIComponent(id)}/results/export`;
      await downloadExcel(kindExport, token, `Hasil_${assessment?.kind || kind}_${safeTitle}.xlsx`);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Gagal mengunduh Excel.");
    } finally {
      setExportLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="teacher-app">
        <aside className="teacher-sidebar">
          <Link href="/guru" className="teacher-brand"><span className="teacher-brand-mark">C</span><span>Citt<span>Class</span><small>RUANG GURU</small></span></Link>
          <span className="teacher-nav-label">MENU UTAMA</span>
          <nav className="teacher-nav">
              <button onClick={() => router.push("/guru")}><LayoutDashboard size={18} /><span>Dashboard</span></button>
              <button onClick={() => router.push("/guru?section=materials")}><BookOpen size={18} /><span>Materi</span></button>
              <button onClick={() => router.push("/guru?section=assignments")}><ClipboardList size={18} /><span>Tugas &amp; Project</span></button>
              <button onClick={() => router.push("/guru?section=quizzes")}><CircleHelp size={18} /><span>Quiz &amp; Ujian</span></button>
              <button className="active" onClick={() => router.push("/guru/penilaian")}><Activity size={18} /><span>Penilaian</span></button>
              <button onClick={() => router.push("/guru?section=students")}><Users size={18} /><span>Data Siswa</span></button>
            </nav>
          <div className="teacher-side-bottom"><Link className="teacher-logout" href={backHref}>Kembali ke aktivitas</Link></div>
        </aside>
        <main className="teacher-main">
          <header className="teacher-topbar"><div className="teacher-top-left"><Link href={backHref} className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian <span>/</span> {kind} <span>/</span> Nilai Siswa</div></div></header>
          <div className="teacher-content"><section className="teacher-panel"><p>Memuat detail penilaian…</p></section></div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="teacher-app">
        <aside className="teacher-sidebar">
          <Link href="/guru" className="teacher-brand"><span className="teacher-brand-mark">C</span><span>Citt<span>Class</span><small>RUANG GURU</small></span></Link>
          <span className="teacher-nav-label">MENU UTAMA</span>
          <nav className="teacher-nav">
              <button onClick={() => router.push("/guru")}><LayoutDashboard size={18} /><span>Dashboard</span></button>
              <button onClick={() => router.push("/guru?section=materials")}><BookOpen size={18} /><span>Materi</span></button>
              <button onClick={() => router.push("/guru?section=assignments")}><ClipboardList size={18} /><span>Tugas &amp; Project</span></button>
              <button onClick={() => router.push("/guru?section=quizzes")}><CircleHelp size={18} /><span>Quiz &amp; Ujian</span></button>
              <button className="active" onClick={() => router.push("/guru/penilaian")}><Activity size={18} /><span>Penilaian</span></button>
              <button onClick={() => router.push("/guru?section=students")}><Users size={18} /><span>Data Siswa</span></button>
            </nav>
          <div className="teacher-side-bottom"><Link className="teacher-logout" href={backHref}>Kembali ke aktivitas</Link></div>
        </aside>
        <main className="teacher-main">
          <header className="teacher-topbar"><div className="teacher-top-left"><Link href={backHref} className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian <span>/</span> {kind} <span>/</span> Nilai Siswa</div></div></header>
          <div className="teacher-content">
            <section className="teacher-panel">
              <b>Data tidak dapat dimuat</b><p>{error}</p>
              <Link href={backHref} className="t-button t-outline">Kembali ke daftar aktivitas</Link>
            </section>
          </div>
        </main>
      </div>
    );
  }

  if (!assessment) {
    return (
      <div className="teacher-app">
        <aside className="teacher-sidebar">
          <Link href="/guru" className="teacher-brand"><span className="teacher-brand-mark">C</span><span>Citt<span>Class</span><small>RUANG GURU</small></span></Link>
          <span className="teacher-nav-label">MENU UTAMA</span>
          <nav className="teacher-nav">
              <button onClick={() => router.push("/guru")}><LayoutDashboard size={18} /><span>Dashboard</span></button>
              <button onClick={() => router.push("/guru?section=materials")}><BookOpen size={18} /><span>Materi</span></button>
              <button onClick={() => router.push("/guru?section=assignments")}><ClipboardList size={18} /><span>Tugas &amp; Project</span></button>
              <button onClick={() => router.push("/guru?section=quizzes")}><CircleHelp size={18} /><span>Quiz &amp; Ujian</span></button>
              <button className="active" onClick={() => router.push("/guru/penilaian")}><Activity size={18} /><span>Penilaian</span></button>
              <button onClick={() => router.push("/guru?section=students")}><Users size={18} /><span>Data Siswa</span></button>
            </nav>
          <div className="teacher-side-bottom"><Link className="teacher-logout" href={backHref}>Kembali ke aktivitas</Link></div>
        </aside>
        <main className="teacher-main">
          <header className="teacher-topbar"><div className="teacher-top-left"><Link href={backHref} className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian <span>/</span> {kind} <span>/</span> Nilai Siswa</div></div></header>
          <div className="teacher-content">
            <section className="teacher-panel"><b>Aktivitas tidak ditemukan.</b><Link href={backHref} className="t-button t-outline">Kembali</Link></section>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="teacher-app">
      <aside className="teacher-sidebar">
        <Link href="/guru" className="teacher-brand"><span className="teacher-brand-mark">C</span><span>Citt<span>Class</span><small>RUANG GURU</small></span></Link>
        <span className="teacher-nav-label">MENU UTAMA</span>
        <nav className="teacher-nav">
              <button onClick={() => router.push("/guru")}><LayoutDashboard size={18} /><span>Dashboard</span></button>
              <button onClick={() => router.push("/guru?section=materials")}><BookOpen size={18} /><span>Materi</span></button>
              <button onClick={() => router.push("/guru?section=assignments")}><ClipboardList size={18} /><span>Tugas &amp; Project</span></button>
              <button onClick={() => router.push("/guru?section=quizzes")}><CircleHelp size={18} /><span>Quiz &amp; Ujian</span></button>
              <button className="active" onClick={() => router.push("/guru/penilaian")}><Activity size={18} /><span>Penilaian</span></button>
              <button onClick={() => router.push("/guru?section=students")}><Users size={18} /><span>Data Siswa</span></button>
            </nav>
        <div className="teacher-side-bottom"><Link className="teacher-logout" href={backHref}>Kembali ke aktivitas</Link></div>
      </aside>
      <main className="teacher-main">
        <header className="teacher-topbar"><div className="teacher-top-left"><Link href={backHref} className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian <span>/</span> {kind} <span>/</span> {assessment.title}</div></div></header>
        <div className="teacher-content">
          <div className="teacher-page-heading">
            <div>
              <span className="teacher-date"><CalendarDays size={14} />Nilai Siswa</span>
              <h1>{assessment.title}</h1>
              <p>{assessment.kind} · {summary.total} peserta · Rata-rata: {formatScore(summary.avg)}</p>
            </div>
            <Link href={backHref} className="t-button t-outline"><ArrowLeft size={14} /> Kembali ke Daftar Aktivitas</Link>
          </div>

          {notice && <div className={`teacher-toast${noticeError ? " teacher-toast-error" : ""}`} role={noticeError ? "alert" : "status"}>
            {!noticeError && <Check size={14} />}{notice}<button onClick={clearNotice} aria-label="Tutup"><X size={13} /></button>
          </div>}

          {error && <div className="teacher-toast teacher-toast-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Tutup">Tutup</button></div>}

          {/* Ringkasan */}
          <section className="teacher-panel work-panel" style={{ marginBottom: 16 }}>
            <div className="panel-heading"><div><h2>Ringkasan Penilaian</h2><p>Ringkasan hasil pengerjaan dan nilai seluruh peserta.</p></div></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginTop: 10 }}>
              <div style={{ padding: 12, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                <small style={{ color: "#9FADEB", display: "block", marginBottom: 4, fontSize: 10 }}>Total Peserta</small>
                <b style={{ font: "700 18px Manrope", color: "#FFFFFF", display: "block" }}>{summary.total}</b>
              </div>
              <div style={{ padding: 12, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                <small style={{ color: "#9FADEB", display: "block", marginBottom: 4, fontSize: 10 }}>Belum Mengerjakan</small>
                <b style={{ font: "700 18px Manrope", color: "#A7D8FF", display: "block" }}>{summary.notStarted}</b>
              </div>
              <div style={{ padding: 12, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                <small style={{ color: "#9FADEB", display: "block", marginBottom: 4, fontSize: 10 }}>Sedang Mengerjakan</small>
                <b style={{ font: "700 18px Manrope", color: "#9FADEB", display: "block" }}>{summary.inProgress}</b>
              </div>
              <div style={{ padding: 12, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                <small style={{ color: "#9FADEB", display: "block", marginBottom: 4, fontSize: 10 }}>Menunggu Penilaian</small>
                <b style={{ font: "700 18px Manrope", color: "#9FADEB", display: "block" }}>{summary.pending}</b>
              </div>
              <div style={{ padding: 12, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                <small style={{ color: "#9FADEB", display: "block", marginBottom: 4, fontSize: 10 }}>Sudah Dinilai</small>
                <b style={{ font: "700 18px Manrope", color: "#A7D8FF", display: "block" }}>{summary.graded}</b>
              </div>
              <div style={{ padding: 12, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                <small style={{ color: "#9FADEB", display: "block", marginBottom: 4, fontSize: 10 }}>Rata-rata Nilai</small>
                <b style={{ font: "700 18px Manrope", color: "#FFFFFF", display: "block" }}>{formatScore(summary.avg)}</b>
              </div>
              {summary.high != null && (
                <div style={{ padding: 12, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                  <small style={{ color: "#9FADEB", display: "block", marginBottom: 4, fontSize: 10 }}>Nilai Tertinggi</small>
                  <b style={{ font: "700 18px Manrope", color: "#FFFFFF", display: "block" }}>{summary.high}</b>
                </div>
              )}
              {summary.low != null && (
                <div style={{ padding: 12, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920" }}>
                  <small style={{ color: "#9FADEB", display: "block", marginBottom: 4, fontSize: 10 }}>Nilai Terendah</small>
                  <b style={{ font: "700 18px Manrope", color: "#FFFFFF", display: "block" }}>{summary.low}</b>
                </div>
              )}
            </div>
          </section>

          {/* Tabel nilai siswa */}
          <section className="teacher-panel work-panel">
            <div className="panel-heading"><div><h2>Daftar Nilai Siswa</h2><p>Kelola nilai dan umpan balik untuk setiap peserta.</p></div>
              <div className="table-tools">
                <label className="teacher-search"><Search size={16} /><input id="teacher-search" placeholder="Cari nama siswa..." value={query} onChange={e => setQuery(e.target.value)} /></label>
                <select className="period-select" aria-label="Filter kelas" value={classFilter} onChange={e => setClassFilter(e.target.value)}>
                  <option value="all">Semua Kelas</option>
                  {classes.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                </select>
                <select className="period-select" aria-label="Filter status pengerjaan" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                  <option value="all">Semua Status</option>
                  {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <select className="period-select" aria-label="Filter status penilaian" value={gradeStatusFilter} onChange={e => setGradeStatusFilter(e.target.value as "all" | "graded" | "ungraded")}>
                  <option value="all">Semua Status Penilaian</option>
                  <option value="graded">Sudah Dinilai</option>
                  <option value="ungraded">Belum Dinilai</option>
                </select>
                <div style={{ display: "flex", gap: 8, fontSize: 10, color: "#9FADEB" }}>
                  <span>Urutkan: </span>
                  <select className="period-select" value={`${sortField}-${sortDir}`} onChange={e => {
                    const [f, d] = e.target.value.split("-");
                    setSortField(f as "name" | "class" | "score" | "submitted");
                    setSortDir(d as "asc" | "desc");
                  }}>
                    <option value="name-asc">Nama A-Z</option>
                    <option value="name-desc">Nama Z-A</option>
                    <option value="class-asc">Kelas A-Z</option>
                    <option value="class-desc">Kelas Z-A</option>
                    <option value="score-asc">Nilai Rendah → Tinggi</option>
                    <option value="score-desc">Nilai Tinggi → Rendah</option>
                    <option value="submitted-asc">Pengumpulan Terlama</option>
                    <option value="submitted-desc">Pengumpulan Terbaru</option>
                  </select>
                </div>
                <button className="t-button t-primary" onClick={handleExportExcel} disabled={exportLoading} style={{ height: 27, padding: "0 10px", fontSize: 11 }}>
                  {exportLoading ? "Mengunduh…" : "Ekspor Excel (.xlsx)"}
                </button>
              </div>
            </div>

            <div className="activity-table-wrap">
              <table className="activity-table">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>No.</th>
                    <th>Nama Siswa</th>
                    <th style={{ width: 120 }}>Kelas</th>
                    <th style={{ width: 140 }}>Tgl. Pengumpulan</th>
                    <th style={{ width: 110 }}>Nilai</th>
                    <th style={{ width: 120 }}>Feedback</th>
                    <th style={{ width: 140 }}>Status Pengumpulan</th>
                    <th style={{ width: 150 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleStudents.length ? visibleStudents.map((s, idx) => {
                    const draft = gradeDrafts[s.student_id] || { score: String(s.final_score ?? ""), feedback: s.feedback || "", questionScores: {} };
                    const hasSubmission = s.submission_id != null;
                    const isEditable = s.status !== "NOT_STARTED" && s.status !== "IN_PROGRESS";
                    return (
                      <tr key={s.student_id}>
                        <td style={{ fontSize: 10, color: "#9FADEB" }}>{idx + 1}</td>
                        <td>
                          <b style={{ color: "#FFFFFF" }}>{s.name}</b>
                          {s.nis && <><br /><small style={{ color: "#9FADEB" }}>NIS: {s.nis}</small></>}
                        </td>
                        <td style={{ fontSize: 10, color: "#9FADEB" }}>{s.class_name}</td>
                        <td style={{ fontSize: 10, color: "#9FADEB" }}>{formatDateTime(s.submitted_at)}</td>
                        <td>
                          {isEditable && hasSubmission ? (
                            <input
                              className="grade-input"
                              type="number"
                              min="0"
                              max={assessment.max_score}
                              value={draft.score}
                              onChange={e => setDraftScore(s.student_id, e.target.value)}
                              placeholder="0"
                            />
                          ) : (
                            <span style={{ fontSize: 10, color: s.final_score != null ? "#A7D8FF" : "#9FADEB", fontWeight: s.final_score != null ? 700 : 400 }}>
                              {s.final_score != null ? formatScore(s.final_score) : "—"}
                            </span>
                          )}
                        </td>
                        <td>
                          {isEditable && hasSubmission && s.submission_id ? (
                            <textarea
                              className="grade-feedback"
                              value={draft.feedback}
                              onChange={e => setDraftFeedback(s.student_id, e.target.value)}
                              placeholder="Umpan balik…"
                            />
                          ) : (
                            <span style={{ fontSize: 9, color: s.feedback ? "#A7D8FF" : "#9FADEB" }}>
                              {s.feedback ? s.feedback : "—"}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className={`status-chip ${STATUS_CHIP_CLASS[s.status]}`} style={{ fontSize: 9, padding: "2px 8px" }}><i />{STATUS_LABEL[s.status]}</span>
                        </td>
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            {isEditable && hasSubmission ? (
                              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                                <button
                                  className="t-button t-primary"
                                  disabled={saving}
                                  onClick={() => void saveGrade(s.student_id)}
                                  style={{ height: 27, padding: "0 8px", fontSize: 9 }}
                                  type="button"
                                >
                                  <Check size={12} /> Simpan
                                </button>
                              </div>
                            ) : (
                              <span style={{ fontSize: 9, color: "#9FADEB" }}>{s.status === "IN_PROGRESS" ? "Tunggu selesai" : "Belum mengumpulkan"}</span>
                            )}
                            {hasSubmission && (
                              <Link href={detailHref(s.student_id)} className="t-button t-outline" style={{ height: 27, padding: "0 8px", fontSize: 9 }} type="button">
                                Lihat Jawaban
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  }) : (
                    <tr>
                      <td colSpan={8} className="table-empty">
                        <b>{students.length ? "Tidak ada siswa yang cocok" : "Belum ada peserta"}</b>
                        <small>{students.length ? "Ubah pencarian atau filter status." : "Backend belum mengirim peserta untuk penilaian ini."}</small>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {essayQuestions.length > 0 && visibleStudents.some(s => s.status === "SUBMITTED_PENDING_GRADING") && (
              <div style={{ marginTop: 14, padding: 12, border: "1px solid #25234A", borderRadius: 8, background: "#25234A", color: "#9FADEB", fontSize: 10 }}>
                <b>Ada jawaban essay yang belum dinilai.</b> Nilai pilihan ganda telah dihitung otomatis, tetapi nilai final belum tersedia hingga seluruh essay dinilai.
              </div>
            )}

            {/* Per-essay-question score editor (inline per student row handled above via questionScores drafts) */}
            {hasEssayQuestions && (
              <div style={{ marginTop: 14, padding: 12, border: "1px solid #25234A", borderRadius: 8, background: "#0F0920" }}>
                <div className="panel-heading" style={{ marginBottom: 8 }}>
                  <div><h2 style={{ fontSize: 12, margin: 0, color: "#FFFFFF" }}>Nilai Essay per Soal</h2><p style={{ fontSize: 9, color: "#9FADEB", margin: "2px 0 0" }}>Masukkan nilai untuk setiap soal essay yang telah dijawab siswa.</p></div>
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  {essayQuestions.map(q => (
                    <div key={q.number} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 9 }}>
                      <b style={{ color: "#FFFFFF", minWidth: 200, fontSize: 10 }}>{`Soal ${q.number}`}</b>
                      <span style={{ color: "#9FADEB", flex: 1, fontSize: 9, whiteSpace: "pre-wrap", maxWidth: 300 }}>{q.text}</span>
                      <small style={{ color: "#9FADEB" }}>{q.points != null ? `Maks ${q.points} poin` : ""}</small>
                    </div>
                  ))}
                  <p style={{ fontSize: 8, color: "#9FADEB", marginTop: 6 }}>Nilai essay diinput pada baris siswa di atas (kolom nilai) dan disimpan bersama umpan balik.</p>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
