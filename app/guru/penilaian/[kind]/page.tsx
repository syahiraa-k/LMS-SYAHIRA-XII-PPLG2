"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, ArrowRight, BookOpen, CalendarDays, CircleHelp, ClipboardList, FileText, GraduationCap, LayoutDashboard, Plus, Search, Users } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

type ActivityItem = {
  id: number;
  title: string;
  subject: string;
  subjectId: number;
  classId: number | null;
  group: string;
  date: string;
  status: "Draft" | "Aktif";
  kind: "Quiz" | "Ujian" | "Tugas" | "Project";
  contentUrl: string;
  description: string;
  deadline: string;
  maxScore: number;
  durationMinutes: number;
  questions?: any[];
  scoringMode?: "legacy" | "points_v1";
  created_at: string;
};

type CategoryInfo = {
  key: "quiz" | "ujian" | "tugas" | "project";
  label: string;
  kinds: string[];
  icon: React.ElementType;
};

const CATEGORY_MAP: Record<string, CategoryInfo> = {
  quiz: { key: "quiz", label: "Quiz", kinds: ["Quiz"], icon: CircleHelp },
  ujian: { key: "ujian", label: "Ujian", kinds: ["Ujian"], icon: CalendarDays },
  tugas: { key: "tugas", label: "Tugas", kinds: ["Tugas"], icon: ClipboardList },
  project: { key: "project", label: "Project", kinds: ["Project"], icon: GraduationCap },
};

async function fetchDirect<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const text = await response.text();
  let result: unknown;
  try { result = text ? JSON.parse(text) : {}; } catch { throw new Error(`Backend mengirim respons bukan JSON (HTTP ${response.status}).`); }
  if (!response.ok) {
    const error = result && typeof result === "object" && "error" in result ? String((result as { error?: string }).error) : "Permintaan ke backend gagal.";
    throw Object.assign(new Error(error), { status: response.status });
  }
  return result as T;
}

function formatDate(value: string) {
  if (!value || value.startsWith("0001-01-01")) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export default function PenilaianCategoryPage() {
  const { kind } = useParams<{ kind: string }>();
  const router = useRouter();
  const category = CATEGORY_MAP[kind];
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"baru" | "lama">("baru");
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([]);
  const [subjects, setSubjects] = useState<{ id: number; name: string }[]>([]);

  const loadData = useCallback(async () => {
    let active = true;
    const token = localStorage.getItem("cittclass_session_v1");
    if (localStorage.getItem("cittclass_demo_role") !== "guru" || !token) { router.replace("/login"); return; }

    setLoading(true);
    setError("");

    try {
      const [quizRes, assignRes, ctxRes] = await Promise.all([
        fetchDirect<{ data: any[] }>("/teacher/quizzes", token),
        fetchDirect<{ data: any[] }>("/teacher/assignments", token),
        fetchDirect<{ data: any }>("/teacher/context", token),
      ]);

      if (!active) return;

      const quizItems = (quizRes.data || []).filter((item: any) => category.kinds.includes(item.kind));
      const assignItems = (assignRes.data || []).filter((item: any) => category.kinds.includes(item.kind));

      const allItems: ActivityItem[] = [
        ...quizItems.map((item: any) => ({
          id: item.id,
          title: item.title,
          subject: item.subject || "Mata pelajaran",
          subjectId: item.subject_id,
          classId: item.class_id,
          group: item.group || "Semua kelas",
          date: formatDate(item.created_at),
          status: item.status,
          kind: item.kind,
          contentUrl: item.content_url || "",
          description: item.description || "",
          deadline: item.deadline && !item.deadline.startsWith("0001-01-01") ? item.deadline : "",
          maxScore: item.max_score || 100,
          durationMinutes: item.duration_minutes || 30,
          questions: item.questions,
          scoringMode: item.scoring_mode,
          created_at: item.created_at,
        })),
        ...assignItems.map((item: any) => ({
          id: item.id,
          title: item.title,
          subject: item.subject || "Mata pelajaran",
          subjectId: item.subject_id,
          classId: item.class_id,
          group: item.group || "Semua kelas",
          date: formatDate(item.created_at),
          status: item.status,
          kind: item.kind,
          contentUrl: item.content_url || "",
          description: item.description || "",
          deadline: item.deadline && !item.deadline.startsWith("0001-01-01") ? item.deadline : "",
          maxScore: item.max_score || 100,
          durationMinutes: item.duration_minutes || 30,
          questions: item.questions,
          scoringMode: item.scoring_mode,
          created_at: item.created_at,
        })),
      ];

      setActivities(allItems);
      setClasses(ctxRes.data?.classes || []);
      setSubjects(ctxRes.data?.subjects || []);
    } catch (reason: unknown) {
      if (!active) return;
      const status = reason && typeof reason === "object" && "status" in reason ? Number(reason.status) : 0;
      if (status === 401) {
        localStorage.removeItem("cittclass_session_v1");
        localStorage.removeItem("cittclass_demo_role");
        router.replace("/login");
      } else setError(reason instanceof Error ? reason.message : "Gagal memuat daftar aktivitas.");
    } finally {
      if (active) setLoading(false);
    }
  }, [kind, category, router]);

  useEffect(() => { void loadData(); }, [loadData]);

  const visibleActivities = useMemo(() => {
    let list = activities.filter(item => {
      const matchesQuery = item.title.toLowerCase().includes(query.toLowerCase()) || item.subject.toLowerCase().includes(query.toLowerCase());
      const matchesClass = classFilter === "all" || (item.classId != null && String(item.classId) === classFilter);
      const matchesSubject = subjectFilter === "all" || item.subjectId != null && String(item.subjectId) === subjectFilter;
      return matchesQuery && matchesClass && matchesSubject;
    });

    list.sort((a, b) => {
      const da = new Date(a.created_at).getTime();
      const db = new Date(b.created_at).getTime();
      return sortOrder === "baru" ? db - da : da - db;
    });

    return list;
  }, [activities, query, classFilter, subjectFilter, sortOrder]);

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
          <div className="teacher-side-bottom"><Link className="teacher-logout" href="/guru">Kembali ke dashboard</Link></div>
        </aside>
        <main className="teacher-main">
          <header className="teacher-topbar"><div className="teacher-top-left"><Link href="/guru/penilaian" className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian <span>/</span> {category?.label}</div></div></header>
          <div className="teacher-content"><section className="teacher-panel"><p>Memuat daftar aktivitas…</p></section></div>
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
          <div className="teacher-side-bottom"><Link className="teacher-logout" href="/guru">Kembali ke dashboard</Link></div>
        </aside>
        <main className="teacher-main">
          <header className="teacher-topbar"><div className="teacher-top-left"><Link href="/guru/penilaian" className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian <span>/</span> {category?.label}</div></div></header>
          <div className="teacher-content">
            <section className="teacher-panel">
              <b>Data tidak dapat dimuat</b><p>{error}</p>
              <Link href="/guru/penilaian" className="t-button t-outline">Kembali ke kategori penilaian</Link>
            </section>
          </div>
        </main>
      </div>
    );
  }

  const Icon = category?.icon || CircleHelp;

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
        <div className="teacher-side-bottom"><Link className="teacher-logout" href="/guru/penilaian">Kembali ke kategori penilaian</Link></div>
      </aside>
      <main className="teacher-main">
        <header className="teacher-topbar"><div className="teacher-top-left"><Link href="/guru/penilaian" className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian <span>/</span> {category?.label}</div></div></header>
        <div className="teacher-content">
          <div className="teacher-page-heading">
            <div>
              <span className="teacher-date"><CalendarDays size={14} />{category?.label}</span>
              <h1>{category?.label}</h1>
              <p>Daftar seluruh {category?.label.toLowerCase()} yang telah kamu buat.</p>
            </div>
            <Link href={`/guru/quiz/buat?type=${category.kinds[0].toLowerCase()}`} className="t-button t-primary">
              <FileText size={16} /> Buat {category.label} Baru
            </Link>
          </div>

          {error && <div className="teacher-toast teacher-toast-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Tutup">Tutup</button></div>}

          <section className="teacher-panel work-panel">
            <div className="panel-heading"><div><h2>Daftar Aktivitas</h2><p>{visibleActivities.length} {category?.label.toLowerCase()} tersedia.</p></div>
              <div className="table-tools">
                <label className="teacher-search"><Search size={16} /><input id="teacher-search" placeholder={`Cari ${category.label.toLowerCase()}...`} value={query} onChange={e => setQuery(e.target.value)} /></label>
                <select className="period-select" aria-label="Filter kelas" value={classFilter} onChange={e => setClassFilter(e.target.value)}>
                  <option value="all">Semua Kelas</option>
                  {classes.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                </select>
                <select className="period-select" aria-label="Filter mata pelajaran" value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)}>
                  <option value="all">Semua Mata Pelajaran</option>
                  {subjects.map(s => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
                </select>
                <select className="period-select" aria-label="Urutan tanggal" value={sortOrder} onChange={e => setSortOrder(e.target.value as "baru" | "lama")}>
                  <option value="baru">Tanggal Terbaru</option>
                  <option value="lama">Tanggal Terlama</option>
                </select>
              </div>
            </div>

            {visibleActivities.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "#9FADEB", border: "1px dashed #25234A", borderRadius: 12, background: "#0F0920" }}>
                <FileText size={32} style={{ color: "#A7D8FF", marginBottom: 8 }} />
                <p><b>Belum ada {category.label.toLowerCase()}</b></p>
                <small>Klik tombol di atas untuk membuat {category.label.toLowerCase()} baru.</small>
                <br /><br />
                <Link href={`/guru/quiz/buat?type=${category.kinds[0].toLowerCase()}`} className="t-button t-primary">
                  <Plus size={15} /> Buat {category.label} Baru
                </Link>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
                {visibleActivities.map(item => {
                  const submittedCount = item.questions?.length || 0;
                  const href = `/guru/penilaian/${kind}/${item.id}`;
                  return (
                    <Link key={item.id} href={href} style={{ textDecoration: "none", color: "inherit" }}>
                      <article className="penilaian-activity-card">
                        <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
                          <div style={{ width: 48, height: 48, borderRadius: 10, background: "#25234A", color: "#FFFFFF", display: "grid", placeItems: "center", fontSize: 20, flex: "none" }}>
                            <Icon size={20} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
                              <h3 style={{ font: "700 14px Manrope, sans-serif", color: "#FFFFFF", margin: 0, lineHeight: 1.3 }}>{item.title}</h3>
                              <span style={{ fontSize: 10, color: item.status === "Aktif" ? "#A7D8FF" : "#A7D8FF", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px" }}>{item.status}</span>
                            </div>
                            <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 6, flexWrap: "wrap" }}>
                              <span style={{ fontSize: 10, color: "#9FADEB" }}><b>Mapel:</b> {item.subject}</span>
                              <span style={{ fontSize: 10, color: "#9FADEB" }}><b>Kelas:</b> {item.group}</span>
                              <span style={{ fontSize: 10, color: "#9FADEB" }}><b>Dibuat:</b> {item.date}</span>
                            </div>
                            {item.deadline && (
                              <div style={{ fontSize: 10, color: "#9FADEB", marginBottom: 8 }}><b>Deadline:</b> {formatDate(item.deadline)}</div>
                            )}
                            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                              <span style={{ fontSize: 10, color: "#FFFFFF", fontWeight: 700 }}>{submittedCount} soal</span>
                              <span style={{ fontSize: 10, color: "#9FADEB" }}>{item.kind === "Quiz" || item.kind === "Ujian" ? `${item.durationMinutes} menit` : item.maxScore + " poin"}</span>
                            </div>
                          </div>
                          <ArrowRight size={14} style={{ color: "#A7D8FF", flex: "none" }} />
                        </div>
                      </article>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}