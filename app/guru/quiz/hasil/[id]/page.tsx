"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, CircleHelp, Search } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

type AssessmentResults = {
  assessment: { id: number; title: string; kind: "Quiz" | "Ujian"; class_id: number | null; total_participants: number };
  summary: {
    not_started: number; in_progress: number; pending_grading: number; graded: number;
    average_final_score: number | null; highest_final_score: number | null; lowest_final_score: number | null;
  };
  students: StudentResult[];
};
type StudentResult = {
  student_id: string; name: string; nis?: string; nisn?: string; class_id: number | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED_PENDING_GRADING" | "GRADED";
  submission_id?: number; final_score?: number | null; submitted_at?: string | null; grading_status: string;
};
type TeacherContext = { classes: { id: number; name: string }[] };

const STATUS_LABEL: Record<StudentResult["status"], string> = {
  NOT_STARTED: "Belum mengerjakan", IN_PROGRESS: "Sedang mengerjakan",
  SUBMITTED_PENDING_GRADING: "Menunggu penilaian", GRADED: "Sudah dinilai",
};

async function fetchDirect<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.text();
  let result: unknown;
  try { result = body ? JSON.parse(body) : {}; } catch { throw new Error(`Backend mengirim respons bukan JSON (HTTP ${response.status}).`); }
  if (!response.ok) {
    const error = result && typeof result === "object" && "error" in result ? String(result.error) : "Permintaan ke backend gagal.";
    throw Object.assign(new Error(error), { status: response.status });
  }
  return result as T;
}

function formatScore(value: number | null | undefined) {
  return value == null ? "Belum tersedia" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value);
}

function formatSubmittedAt(value?: string | null) {
  if (!value || value.startsWith("0001-01-01")) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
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

export default function QuizResultsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [loaded, setLoaded] = useState<{ routeId: string; data: AssessmentResults; classes: TeacherContext["classes"] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportLoading, setExportLoading] = useState(false);
  const [requestedId, setRequestedId] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua status");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setRequestedId(id);
    setError("");
    setLoaded(null);
    const token = localStorage.getItem("cittclass_session_v1");
    if (localStorage.getItem("cittclass_demo_role") !== "guru" || !token) { router.replace("/login"); return; }
    Promise.all([
      fetchDirect<AssessmentResults>(`/teacher/quizzes/${encodeURIComponent(id)}/results`, token),
      fetchDirect<{ data: TeacherContext }>("/teacher/context", token),
    ]).then(([results, context]) => {
      if (!active) return;
      setLoaded({ routeId: id, data: results, classes: context.data?.classes || [] });
    }).catch((reason: unknown) => {
      if (!active) return;
      const status = reason && typeof reason === "object" && "status" in reason ? Number(reason.status) : 0;
      if (status === 401) {
        localStorage.removeItem("cittclass_session_v1");
        localStorage.removeItem("cittclass_demo_role");
        router.replace("/login");
      } else setError(reason instanceof Error ? reason.message : "Gagal memuat hasil penilaian.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, router]);

  const data = loaded?.routeId === id ? loaded.data : null;
  const classes = loaded?.routeId === id ? loaded.classes : [];
  const routeLoading = loading || requestedId !== id;
  const visibleStudents = useMemo(() => (data?.students || []).filter(student =>
    student.name.toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID"))
    && (statusFilter === "Semua status" || student.status === statusFilter)), [data, query, statusFilter]);
  const className = data?.assessment.class_id == null ? "—" : classes.find(item => item.id === data.assessment.class_id)?.name || `Kelas ${data.assessment.class_id}`;

  const handleExportExcel = async () => {
    const token = localStorage.getItem("cittclass_session_v1");
    if (!token) return;
    try {
      setExportLoading(true);
      const title = data?.assessment.title || "Penilaian";
      const safeTitle = String(title).replace(/[^A-Za-z0-9]/g, "_");
      await downloadExcel(`/teacher/quizzes/${encodeURIComponent(id)}/results/export`, token, `Hasil_${data?.assessment.kind || "Quiz"}_${safeTitle}.xlsx`);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Gagal mengunduh Excel.");
    } finally {
      setExportLoading(false);
    }
  };

  return <div className="teacher-app">
    <aside className="teacher-sidebar">
      <Link href="/guru" className="teacher-brand"><span className="teacher-brand-mark">C</span><span>Citt<span>Class</span><small>RUANG GURU</small></span></Link>
      <span className="teacher-nav-label">MENU UTAMA</span>
      <nav className="teacher-nav"><Link href="/guru" className="active"><CircleHelp size={18} /><span>Quiz &amp; Ujian</span></Link></nav>
      <div className="teacher-side-bottom"><Link className="teacher-logout" href="/guru">Kembali ke dashboard</Link></div>
    </aside>
    <main className="teacher-main">
      <header className="teacher-topbar"><div className="teacher-top-left"><Link href="/guru" className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Quiz &amp; Ujian <span>/</span> Hasil</div></div></header>
      <div className="teacher-content">
        <div className="teacher-page-heading"><div><span className="teacher-date"><CalendarDays size={14} />Hasil penilaian</span><h1>{data?.assessment.title || "Hasil Quiz & Ujian"}</h1><p>Ringkasan pengerjaan dan penilaian peserta.</p></div></div>
        {routeLoading ? <section className="teacher-panel"><p>Memuat hasil penilaian…</p></section> : error ? <section className="teacher-panel"><b>Hasil tidak dapat dimuat</b><p>{error}</p><Link href="/guru" className="t-button t-outline">Kembali ke Quiz &amp; Ujian</Link></section> : data && <>
          <section className="teacher-panel work-panel" style={{ marginBottom: 14 }}>
            <div className="panel-heading"><div><h2>{data.assessment.kind} · {className}</h2><p>{data.assessment.total_participants} peserta terdaftar</p></div></div>
            <div className="stats-grid">
              <div><small>Total peserta</small><b>{data.assessment.total_participants}</b></div>
              <div><small>Belum mengerjakan</small><b>{data.summary.not_started}</b></div>
              <div><small>Sedang mengerjakan</small><b>{data.summary.in_progress}</b></div>
              <div><small>Menunggu penilaian</small><b>{data.summary.pending_grading}</b></div>
              <div><small>Sudah dinilai</small><b>{data.summary.graded}</b></div>
              <div><small>Rata-rata nilai final</small><b>{formatScore(data.summary.average_final_score)}</b></div>
              <div><small>Nilai tertinggi</small><b>{formatScore(data.summary.highest_final_score)}</b></div>
              <div><small>Nilai terendah</small><b>{formatScore(data.summary.lowest_final_score)}</b></div>
            </div>
          </section>
          <section className="teacher-panel work-panel">
            <div className="panel-heading"><div><h2>Peserta</h2><p>Progres dan nilai seluruh siswa pada kelas ini.</p></div><div className="table-tools">
              <label className="teacher-search"><Search size={16} /><input aria-label="Cari nama siswa" placeholder="Cari nama siswa..." value={query} onChange={event => setQuery(event.target.value)} /></label>
              <select className="period-select" aria-label="Filter status pengerjaan" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>Semua status</option>{Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              <button className="t-button t-primary" onClick={handleExportExcel} disabled={exportLoading} style={{ height: 27, padding: "0 10px", fontSize: 11 }}>
                {exportLoading ? "Mengunduh…" : "Ekspor Excel (.xlsx)"}
              </button>
            </div></div>
            <div className="activity-table-wrap"><table className="activity-table"><thead><tr><th>NAMA SISWA</th><th>NIS</th><th>NISN</th><th>STATUS PENGERJAAN</th><th>STATUS PENILAIAN</th><th>NILAI FINAL</th><th>WAKTU PENGUMPULAN</th><th>AKSI</th></tr></thead>
              <tbody>{visibleStudents.length ? visibleStudents.map(student => <tr key={student.student_id}>
                <td><b>{student.name}</b></td><td>{student.nis || "—"}</td><td>{student.nisn || "—"}</td>
                <td><span className={`status-chip ${student.status === "GRADED" ? "status-green" : student.status === "SUBMITTED_PENDING_GRADING" ? "status-gray" : "status-gray"}`}><i />{STATUS_LABEL[student.status] || student.status}</span></td>
                <td>{student.grading_status === "graded" ? "Selesai" : student.grading_status === "pending" ? "Menunggu" : "Belum dinilai"}</td>
                <td>{formatScore(student.final_score)}</td><td>{formatSubmittedAt(student.submitted_at)}</td>
                <td>{student.submission_id ? <Link className="t-button t-outline" href={`/guru/quiz/hasil/${encodeURIComponent(id)}/siswa/${encodeURIComponent(student.student_id)}`}>Lihat Detail</Link> : "—"}</td>
              </tr>) : <tr><td colSpan={8} className="table-empty"><b>{data.students.length ? "Tidak ada siswa yang cocok" : "Belum ada peserta"}</b><small>{data.students.length ? "Ubah pencarian atau filter status." : "Backend belum mengirim peserta untuk penilaian ini."}</small></td></tr>}</tbody>
            </table></div>
          </section>
        </>}
      </div>
    </main>
  </div>;
}
