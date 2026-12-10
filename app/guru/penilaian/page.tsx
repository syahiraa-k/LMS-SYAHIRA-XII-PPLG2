"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, ArrowLeft, BookOpen, CalendarDays, CircleHelp, ClipboardList, GraduationCap, LayoutDashboard, Users, LogOut, CircleHelp as CircleHelpIcon } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

type CategoryCard = {
  kind: "Quiz" | "Ujian" | "Tugas" | "Project";
  label: string;
  description: string;
  icon: React.ElementType;
  count: number;
};

const CATEGORIES: CategoryCard[] = [
  {
    kind: "Quiz",
    label: "Quiz",
    description: "Kelola dan pantau hasil penilaian quiz siswa.",    icon: CircleHelp,
    count: 0,
  },
  {
    kind: "Ujian",
    label: "Ujian",
    description: "Pantau hasil ujian dan lakukan pemeriksaan jawaban essay.",    icon: CalendarDays,
    count: 0,
  },
  {
    kind: "Tugas",
    label: "Tugas",
    description: "Periksa pengumpulan tugas dan berikan nilai kepada siswa.",    icon: ClipboardList,
    count: 0,
  },
  {
    kind: "Project",
    label: "Project",
    description: "Periksa hasil project dan lakukan penilaian siswa.",    icon: GraduationCap,
    count: 0,
  },
];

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

export default function PenilaianHomePage() {
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, number>>({ Quiz: 0, Ujian: 0, Tugas: 0, Project: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("cittclass_session_v1");
    if (localStorage.getItem("cittclass_demo_role") !== "guru" || !token) { router.replace("/login"); return; }

    Promise.all([
      fetchDirect<{ data: any[] }>("/teacher/quizzes", token),
      fetchDirect<{ data: any[] }>("/teacher/assignments", token),
    ]).then(([quizzes, assignments]) => {
      if (!active) return;
      const quizItems = quizzes.data || [];
      const assignmentItems = assignments.data || [];
      setCounts({
        Quiz: quizItems.filter((item: any) => item.kind === "Quiz").length,
        Ujian: quizItems.filter((item: any) => item.kind === "Ujian").length,
        Tugas: assignmentItems.filter((item: any) => item.kind === "Tugas").length,
        Project: assignmentItems.filter((item: any) => item.kind === "Project").length,
      });
    }).catch((reason: unknown) => {
      if (!active) return;
      const status = reason && typeof reason === "object" && "status" in reason ? Number(reason.status) : 0;
      if (status === 401) {
        localStorage.removeItem("cittclass_session_v1");
        localStorage.removeItem("cittclass_demo_role");
        router.replace("/login");
      } else setError(reason instanceof Error ? reason.message : "Gagal memuat jumlah aktivitas.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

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
          <div className="teacher-side-bottom"><button className="teacher-logout" onClick={() => router.push("/guru")}>Kembali ke dashboard</button></div>
        </aside>
        <main className="teacher-main">
          <header className="teacher-topbar"><div className="teacher-top-left"><Link href="/guru" className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian</div></div></header>
          <div className="teacher-content"><section className="teacher-panel"><p>Memuat data penilaian…</p></section></div>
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
          <header className="teacher-topbar"><div className="teacher-top-left"><Link href="/guru" className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian</div></div></header>
          <div className="teacher-content">
            <section className="teacher-panel">
              <b>Data tidak dapat dimuat</b><p>{error}</p>
              <Link href="/guru" className="t-button t-outline">Kembali ke dashboard</Link>
            </section>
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
        <div className="teacher-side-bottom"><Link className="teacher-logout" href="/guru">Kembali ke dashboard</Link></div>
      </aside>
      <main className="teacher-main">
        <header className="teacher-topbar"><div className="teacher-top-left"><Link href="/guru" className="more-button" aria-label="Kembali"><ArrowLeft size={16} /></Link><div className="teacher-breadcrumb">Portal Guru <span>/</span> Penilaian</div></div></header>
        <div className="teacher-content">
          <div className="teacher-page-heading">
            <div>
              <span className="teacher-date"><CalendarDays size={14} />Penilaian</span>
              <h1>Penilaian</h1>
              <p>Kelola dan pantau hasil penilaian dari seluruh aktivitas pembelajaranmu.</p>
            </div>
          </div>

          {error && <div className="teacher-toast teacher-toast-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Tutup">Tutup</button></div>}

          <section className="teacher-panel work-panel">
            <div className="panel-heading"><div><h2>Kategori Penilaian</h2><p>Pilih jenis aktivitas yang ingin kelola nilainya.</p></div></div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16, marginTop: 16 }}>
              {CATEGORIES.map(cat => {
                const Icon = cat.icon;
                const href = `/guru/penilaian/${cat.kind.toLowerCase()}`;
                return (
                  <Link key={cat.kind} href={href} className="penilaian-category-card" style={{ textDecoration: "none", color: "inherit" }}>
                    <div className="penilaian-card">
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                        <div style={{ width: 38, height: 38, borderRadius: 9, background: "#25234A", color: "#FFFFFF", display: "grid", placeItems: "center", fontSize: 18, flex: "none" }}>
                          <Icon size={18} />
                        </div>
                        <span style={{ fontSize: 11, color: "#9FADEB", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px" }}>{cat.kind}</span>
                      </div>
                      <h3 style={{ font: "700 16px Manrope, sans-serif", color: "#FFFFFF", margin: "0 0 6px", lineHeight: 1.3 }}>{cat.label}</h3>
                      <p style={{ fontSize: 11, color: "#9FADEB", lineHeight: 1.5, margin: "0 0 14px" }}>{cat.description}</p>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 10, borderTop: "1px solid #25234A" }}>
                        <span style={{ fontSize: 11, color: "#9FADEB" }}>{counts[cat.kind]} aktivitas</span>                        <span style={{ color: "#A7D8FF", fontSize: 12, fontWeight: 700 }}>Lihat semua →</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="teacher-panel work-panel" style={{ marginTop: 20 }}>
            <div className="panel-heading"><div><h2>Panduan Singkat</h2><p>Alur kerja penilaian berdasarkan jenis aktivitas.</p></div></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginTop: 12 }}>
              <div style={{ padding: 14, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920", fontSize: 11, color: "#9FADEB" }}>
                <b style={{ color: "#FFFFFF", display: "block", marginBottom: 4 }}>Quiz</b>
                Nilai dihitung otomatis dari kunci jawaban.
              </div>
              <div style={{ padding: 14, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920", fontSize: 11, color: "#9FADEB" }}>
                <b style={{ color: "#FFFFFF", display: "block", marginBottom: 4 }}>Ujian</b>
                Pilihan ganda otomatis, essay dinilai manual.
              </div>
              <div style={{ padding: 14, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920", fontSize: 11, color: "#9FADEB" }}>
                <b style={{ color: "#FFFFFF", display: "block", marginBottom: 4 }}>Tugas</b>
                Nilai dan umpan balik diberikan manual.
              </div>
              <div style={{ padding: 14, border: "1px solid #25234A", borderRadius: 10, background: "#0F0920", fontSize: 11, color: "#9FADEB" }}>
                <b style={{ color: "#FFFFFF", display: "block", marginBottom: 4 }}>Project</b>
                Penilaian manual terhadap hasil project.
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}