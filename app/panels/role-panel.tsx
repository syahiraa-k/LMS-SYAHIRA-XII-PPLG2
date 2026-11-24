"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Activity, ArrowDownToLine, ArrowLeft, ArrowRight, Bell, BookOpen, CalendarDays, Check, ChevronDown, CircleHelp, ClipboardCheck, ClipboardList, Clock3, FileText, GraduationCap, LayoutDashboard, LogOut, Menu, MoreHorizontal, Search, ShieldCheck, Users, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type PanelRole = "siswa" | "kepsek" | "kurikulum";
type StudentSection = "dashboard" | "materials" | "quizzes" | "assignments" | "projects" | "exams" | "grades" | "profile";
type MonitorSection = "dashboard" | "teachers" | "students" | "tasks" | "learning" | "schedule" | "reports";
type StudentTask = { title: string; subject: string; teacher: string; due: string; status: string };
type QuizData = { title: string; subject: string; teacher: string; questions: number; duration: string; due: string; status: string };

const studentNav: { id: StudentSection; label: string; icon: LucideIcon }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard }, { id: "materials", label: "Materi", icon: BookOpen },
  { id: "quizzes", label: "Quiz & Latihan", icon: CircleHelp }, { id: "assignments", label: "Tugas", icon: ClipboardList },
  { id: "projects", label: "Project", icon: GraduationCap }, { id: "exams", label: "Ujian", icon: ClipboardCheck },
  { id: "grades", label: "Nilai", icon: Activity }, { id: "profile", label: "Profil", icon: Users },
];
const monitorNav: Record<"kepsek" | "kurikulum", { id: MonitorSection; label: string; icon: LucideIcon }[]> = {
  kepsek: [
    { id: "dashboard", label: "Ringkasan Sekolah", icon: LayoutDashboard }, { id: "teachers", label: "Data Guru", icon: Users },
    { id: "students", label: "Data Siswa", icon: GraduationCap }, { id: "tasks", label: "Monitoring Tugas", icon: ClipboardList },
  ],
  kurikulum: [
    { id: "dashboard", label: "Ringkasan Akademik", icon: LayoutDashboard }, { id: "learning", label: "Pembelajaran", icon: BookOpen },
    { id: "teachers", label: "Data Guru", icon: Users }, { id: "students", label: "Data Siswa", icon: GraduationCap },
    { id: "tasks", label: "Monitoring Tugas", icon: ClipboardList }, { id: "schedule", label: "Jadwal Akademik", icon: CalendarDays },
    { id: "reports", label: "Laporan", icon: Activity },
  ],
};

const learningMaterials = [
  { title: "Dasar HTML dan Semantic Tag", subject: "Pemrograman Web", teacher: "Hendra Gunawan", type: "PDF", date: "6 Okt 2026", progress: 100 },
  { title: "Mengenal CSS Layout", subject: "Pemrograman Web", teacher: "Hendra Gunawan", type: "Video", date: "8 Okt 2026", progress: 65 },
  { title: "Basis Data Relasional", subject: "Basis Data", teacher: "Ratna Kusuma", type: "PDF", date: "9 Okt 2026", progress: 0 },
  { title: "Prinsip Desain Antarmuka", subject: "Desain Antarmuka", teacher: "Bagus Wicaksono", type: "Video", date: "10 Okt 2026", progress: 0 },
];
const initialTasks: StudentTask[] = [
  { title: "Membangun Halaman Web Responsif", subject: "Pemrograman Web", teacher: "Hendra Gunawan", due: "20 Okt 2026", status: "Belum dikerjakan" },
  { title: "Latihan Query SELECT", subject: "Basis Data", teacher: "Ratna Kusuma", due: "22 Okt 2026", status: "Sedang dikerjakan" },
  { title: "Refleksi Materi Desain", subject: "Desain Antarmuka", teacher: "Bagus Wicaksono", due: "16 Okt 2026", status: "Dinilai" },
  { title: "Project Profil Portofolio", subject: "Pemrograman Web", teacher: "Hendra Gunawan", due: "25 Okt 2026", status: "Belum dikerjakan" },
];
const quizzes: QuizData[] = [
  { title: "Quiz CSS Layout dan Flexbox", subject: "Pemrograman Web", teacher: "Hendra Gunawan", questions: 20, duration: "30 menit", due: "21 Okt 2026", status: "Belum dikerjakan" },
  { title: "Quiz Basis Data Relasional", subject: "Basis Data", teacher: "Ratna Kusuma", questions: 15, duration: "25 menit", due: "24 Okt 2026", status: "Sedang dikerjakan" },
  { title: "Latihan Dasar HTML", subject: "Pemrograman Web", teacher: "Hendra Gunawan", questions: 10, duration: "15 menit", due: "Selesai", status: "Selesai" },
];
const studentStats: { label: string; value: string; icon: LucideIcon; bg: string; fg: string }[] = [
  { label: "Materi tersedia", value: "24", icon: BookOpen, bg: "#edf4ff", fg: "#4179dc" },
  { label: "Tugas aktif", value: "3", icon: ClipboardList, bg: "#fff5e9", fg: "#d9963e" },
  { label: "Quiz & latihan", value: "3", icon: CircleHelp, bg: "#f3efff", fg: "#876ad8" },
  { label: "Progress belajar", value: "82%", icon: Activity, bg: "#eaf8f0", fg: "#36a477" },
];
const students = [
  ["Aisyah Putri Ramadhani", "2210001", "XII RPL 1", "Aktif", "88%"], ["Bima Arya Saputra", "2220014", "XI TKJ 2", "Aktif", "74%"],
  ["Citra Maharani", "2210032", "XII DKV 1", "Aktif", "92%"], ["Dimas Prasetyo", "2230007", "XI AKL 1", "Aktif", "69%"],
  ["Eka Wijaya", "2210002", "XII RPL 2", "Aktif", "81%"], ["Farah Nabila", "2240019", "X OTKP 1", "Aktif", "77%"],
];
const teachers = [
  ["Hendra Gunawan, S.Kom.", "198505172011011004", "Pemrograman Web, Basis Data", "XII RPL 1, XII RPL 2", "12", "Aktif"],
  ["Ratna Kusuma Dewi, S.Pd.", "198809212012012005", "Matematika, Fisika", "XII RPL 2, XI TKJ 2", "9", "Aktif"],
  ["Slamat Riadi, S.T.", "198402152010011006", "Jaringan Komputer", "XI TKJ 2, XII TKJ 1", "8", "Aktif"],
  ["Bagus Wicaksono, S.Ds.", "198911252013011008", "Desain Grafis", "XII DKV 1, XI DKV 2", "7", "Aktif"],
];
const principalStats: { label: string; value: string; icon: LucideIcon; bg: string; fg: string }[] = [
  { label: "Total Guru", value: "42", icon: Users, bg: "#edf4ff", fg: "#4079d6" },
  { label: "Total Siswa", value: "684", icon: GraduationCap, bg: "#edf8f2", fg: "#36a579" },
  { label: "Total Kelas", value: "24", icon: LayoutDashboard, bg: "#fff5e9", fg: "#d7953f" },
  { label: "Mata Pelajaran", value: "38", icon: BookOpen, bg: "#f3efff", fg: "#8769d7" },
];
const curriculumStats: { label: string; value: string; icon: LucideIcon; bg: string; fg: string }[] = [
  { label: "Guru Aktif", value: "42", icon: Users, bg: "#edf4ff", fg: "#4079d6" },
  { label: "Kelas Aktif", value: "24", icon: LayoutDashboard, bg: "#edf8f2", fg: "#36a579" },
  { label: "Tugas Berjalan", value: "18", icon: ClipboardList, bg: "#fff5e9", fg: "#d7953f" },
  { label: "Aktivitas Belajar", value: "86%", icon: Activity, bg: "#f3efff", fg: "#8769d7" },
];
const monitoredTasks = [
  ["Membangun Halaman Web Responsif", "Hendra Gunawan", "Pemrograman Web", "XII RPL 1", "20 Okt 2026", "24 / 32", "Berlangsung"],
  ["Latihan Query SELECT", "Ratna Kusuma Dewi", "Basis Data", "XI RPL 1", "22 Okt 2026", "19 / 30", "Berlangsung"],
  ["Proyek Identitas Visual", "Bagus Wicaksono", "Desain Grafis", "XII DKV 1", "16 Okt 2026", "28 / 30", "Perlu dipantau"],
  ["Rangkuman Sistem Jaringan", "Slamat Riadi", "Jaringan Komputer", "XI TKJ 2", "14 Okt 2026", "31 / 32", "Selesai"],
];

const roleTitles: Record<PanelRole, string> = { siswa: "Ruang Siswa", kepsek: "Monitoring Sekolah", kurikulum: "Monitoring Akademik" };
const studentTitles: Record<StudentSection, string> = { dashboard: "Dashboard", materials: "Materi belajar", quizzes: "Quiz & latihan", assignments: "Tugas", projects: "Project", exams: "Ujian", grades: "Nilai", profile: "Profil saya" };
const monitorTitles: Record<MonitorSection, string> = { dashboard: "Dashboard", teachers: "Data guru", students: "Data siswa", tasks: "Monitoring tugas", learning: "Monitoring pembelajaran", schedule: "Jadwal akademik", reports: "Laporan akademik" };

export default function RolePanel({ role }: { role: PanelRole }) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [name, setName] = useState("");
  const [studentSection, setStudentSection] = useState<StudentSection>("dashboard");
  const [monitorSection, setMonitorSection] = useState<MonitorSection>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tasks, setTasks] = useState(initialTasks);
  const [notice, setNotice] = useState("");
  const [activeMaterial, setActiveMaterial] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [quizStarted, setQuizStarted] = useState(false);
  const [completedQuizTitles, setCompletedQuizTitles] = useState<string[]>([]);
  const [answer, setAnswer] = useState<number | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [selectedClass, setSelectedClass] = useState("Semua kelas");
  const [range, setRange] = useState("Semester Ganjil 2026/2027");
  const nav = role === "siswa" ? studentNav : monitorNav[role];
  const currentTitle = role === "siswa" ? studentTitles[studentSection] : monitorTitles[monitorSection];
  const currentSection = role === "siswa" ? studentSection : monitorSection;

  useEffect(() => {
    if (localStorage.getItem("cittclass_demo_role") !== role) { router.replace("/login"); return; }
    const saved = localStorage.getItem("cittclass_demo_name");
    setName(role === "siswa" ? "Aisyah" : role === "kepsek" ? "Suryana" : "Nurul");
    if (saved) setName(role === "siswa" ? "Aisyah" : role === "kepsek" ? "Suryana" : "Nurul");
    setAuthorized(true);
  }, [role, router]);

  const filteredStudents = useMemo(() => students.filter(s => (selectedClass === "Semua kelas" || s[2] === selectedClass) && s.join(" ").toLowerCase().includes(query.toLowerCase())), [selectedClass, query]);
  const filteredTeachers = useMemo(() => teachers.filter(t => t.join(" ").toLowerCase().includes(query.toLowerCase())), [query]);
  const filteredTasks = useMemo(() => monitoredTasks.filter(t => t.join(" ").toLowerCase().includes(query.toLowerCase())), [query]);
  const switchSection = (id: StudentSection | MonitorSection) => {
    if (role === "siswa") setStudentSection(id as StudentSection);
    else setMonitorSection(id as MonitorSection);
    setQuery(""); setMobileOpen(false); setActiveMaterial(null); setQuizStarted(false); setQuiz(null);
  };
  const signOut = () => { localStorage.removeItem("cittclass_demo_role"); localStorage.removeItem("cittclass_demo_name"); localStorage.removeItem("cittclass_session_v1"); router.replace("/login"); };
  const submitQuiz = () => { if (quiz) setCompletedQuizTitles(previous => [...new Set([...previous, quiz.title])]); setQuizStarted(false); setConfirmSubmit(false); setQuiz(null); setAnswer(null); setNotice("Quiz berhasil dikumpulkan pada pratinjau ini."); window.setTimeout(() => setNotice(""), 3500); };

  if (!authorized) return <main className="role-loading"><span className="role-brand-mark">C</span><p>Menyiapkan {roleTitles[role].toLowerCase()}…</p></main>;

  return <div className={`role-app role-${role}`}>
    {mobileOpen && <button className="role-scrim" aria-label="Tutup menu" onClick={() => setMobileOpen(false)} />}
    <aside className={`role-sidebar${mobileOpen ? " mobile-open" : ""}`}>
      <Link href="/" className="role-brand"><span className="role-brand-mark">C</span><span>Citt<span>Class</span><small>{roleTitles[role].toUpperCase()}</small></span></Link>
      <div className="role-school"><span className="role-school-emblem">S</span><span><b>SMK Negeri 2 Nusantara</b><small>Tahun Ajaran 2026/2027</small></span><ChevronDown size={14}/></div>
      <span className="role-nav-caption">MENU UTAMA</span>
      <nav className="role-nav">{nav.map(({ id, label, icon: Icon }) => <button key={id} className={currentSection === id ? "active" : ""} onClick={() => switchSection(id)}><Icon size={17}/><span>{label}</span>{role === "siswa" && id === "assignments" && <i>2</i>}</button>)}</nav>
      <div className="role-sidebar-bottom"><div className="role-help"><span><ShieldCheck size={17}/></span><b>{role === "siswa" ? "Butuh bantuan belajar?" : "Akses monitoring"}</b><small>{role === "siswa" ? "Hubungi guru mata pelajaranmu." : "Data ditampilkan untuk pemantauan."}</small></div><button className="role-logout" onClick={signOut}><LogOut size={16}/>Keluar dari akun</button></div>
    </aside>
    <main className="role-main">
      <header className="role-topbar"><div className="role-top-left"><button className="role-menu-button" onClick={() => setMobileOpen(true)} aria-label="Buka menu"><Menu size={19}/></button><div className="role-breadcrumb">{roleTitles[role]} <span>/</span> {currentTitle}</div></div><div className="role-top-actions"><span className="role-year"><span/>{range}<ChevronDown size={13}/></span><button className="role-icon-button" aria-label="Notifikasi"><Bell size={17}/><i/></button><div className="role-profile"><span className="role-avatar">{role === "siswa" ? "AP" : role === "kepsek" ? "SH" : "NH"}</span><span><b>{role === "siswa" ? "Aisyah Putri Ramadhani" : role === "kepsek" ? "Drs. Suryana Hadi, M.Pd." : "Nurul Hidayati, S.Pd."}</b><small>{role === "siswa" ? "Siswa · XII RPL 1" : role === "kepsek" ? "Kepala Sekolah" : "Wakil Kepala Sekolah · Kurikulum"}</small></span><ChevronDown size={13}/></div></div></header>
      <div className="role-content">
        <div className="role-heading"><div><span className="role-date"><CalendarDays size={13}/>{new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span><h1>{role === "siswa" && studentSection === "dashboard" ? `Selamat datang, ${name}` : currentTitle}<span>{role === "siswa" && studentSection === "dashboard" ? " ✦" : ""}</span></h1><p>{role === "siswa" ? studentSection === "dashboard" ? "Lanjutkan kegiatan belajar dan lihat progresmu hari ini." : "Semua informasi yang kamu perlukan untuk belajar di sekolah." : role === "kepsek" ? "Gambaran umum aktivitas sekolah dan perkembangan pembelajaran." : "Pantau pelaksanaan akademik, kelas, dan aktivitas pembelajaran."}</p></div>{role !== "siswa" && <label className="role-range"><span>Periode pantauan</span><select value={range} onChange={e => setRange(e.target.value)}><option>Semester Ganjil 2026/2027</option><option>Semester Genap 2025/2026</option></select></label>}</div>
        {notice && <div className="role-notice"><Check size={15}/>{notice}<button onClick={() => setNotice("")} aria-label="Tutup"><X size={14}/></button></div>}
        {role === "siswa" ? <StudentContent section={studentSection} tasks={tasks} setTasks={setTasks} setStudentSection={setStudentSection} setActiveMaterial={setActiveMaterial} activeMaterial={activeMaterial} setQuiz={setQuiz} completedQuizTitles={completedQuizTitles} /> : <MonitoringContent role={role} section={monitorSection} query={query} setQuery={setQuery} students={filteredStudents} teachers={filteredTeachers} tasks={filteredTasks} selectedClass={selectedClass} setSelectedClass={setSelectedClass} setSection={setMonitorSection} />}
      </div>
      <footer className="role-footer"><span>© 2026 CittClass</span><span>{role === "siswa" ? "Terus bertumbuh, satu pelajaran setiap hari." : "Pratinjau monitoring sekolah · data simulasi"}</span><Link href="/login">Pusat bantuan</Link></footer>
    </main>
    {quiz && !quizStarted && <div className="role-modal-layer" onMouseDown={e => { if (e.target === e.currentTarget) setQuiz(null); }}><section className="role-modal"><button className="role-modal-close" onClick={() => setQuiz(null)} aria-label="Tutup"><X size={18}/></button><span className="role-modal-icon"><CircleHelp size={21}/></span><span className="role-overline">KONFIRMASI QUIZ</span><h2>Mulai quiz sekarang?</h2><p>{quiz.title}</p><div className="quiz-facts"><span><b>{quiz.questions}</b><small>Jumlah soal</small></span><span><b>{quiz.duration}</b><small>Durasi</small></span><span><b>1 kali</b><small>Kesempatan</small></span></div><div className="quiz-rules"><b>Sebelum mulai</b><ul><li>Pastikan koneksi internet stabil.</li><li>Waktu dimulai setelah quiz dibuka.</li><li>Jangan menutup halaman sebelum mengirim jawaban.</li></ul><small>Aturan waktu dan kesempatan harus divalidasi server saat backend terhubung.</small></div><div className="role-modal-actions"><button className="role-secondary-button" onClick={() => setQuiz(null)}>Batalkan</button><button className="role-primary-button" onClick={() => { setQuizStarted(true); setAnswer(null); }}>Mulai quiz <ArrowRight size={16}/></button></div></section></div>}
    {quiz && quizStarted && <div className="role-modal-layer"><section className="role-modal quiz-attempt"><div className="attempt-header"><button className="role-secondary-button" onClick={() => setQuizStarted(false)}><ArrowLeft size={15}/>Keluar</button><span><b>{quiz.title}</b><small>Soal 1 dari {quiz.questions} · Timer demo 30:00</small></span><span className="attempt-timer"><Clock3 size={15}/>30:00</span></div><div className="attempt-progress"><i/></div><h2>Tag HTML mana yang digunakan untuk judul utama halaman?</h2><p>Pilih satu jawaban yang paling tepat.</p><div className="answer-options">{["<h1>", "<header>", "<title>", "<strong>"].map((option,index)=><button key={option} className={answer===index?"chosen":""} onClick={() => setAnswer(index)}><i>{String.fromCharCode(65+index)}</i><span>{option}</span>{answer===index&&<Check size={16}/>}</button>)}</div><div className="attempt-footer"><span>Jawaban akan tersimpan otomatis pada pratinjau.</span><button className="role-primary-button" onClick={() => setConfirmSubmit(true)}>Kirim jawaban <ArrowRight size={15}/></button></div></section></div>}
    {confirmSubmit && <div className="role-modal-layer"><section className="role-modal confirm-quiz"><span className="role-modal-icon"><ClipboardCheck size={21}/></span><h2>Kirim jawaban quiz?</h2><p>{answer===null?"Kamu belum memilih jawaban untuk soal ini. Kamu tetap dapat mengirim quiz.":"Pastikan jawabanmu sudah diperiksa. Setelah dikirim, percobaan tidak dapat dibuka kembali."}</p><div className="role-modal-actions"><button className="role-secondary-button" onClick={() => setConfirmSubmit(false)}>Periksa lagi</button><button className="role-primary-button" onClick={submitQuiz}>Kirim quiz</button></div></section></div>}
  </div>;
}

function StudentContent({ section, tasks, setTasks, setStudentSection, setActiveMaterial, activeMaterial, setQuiz, completedQuizTitles }: { section: StudentSection; tasks: StudentTask[]; setTasks: (fn: (prev: StudentTask[]) => StudentTask[]) => void; setStudentSection: (section: StudentSection) => void; setActiveMaterial: (v: string | null) => void; activeMaterial: string | null; setQuiz: (q: QuizData) => void; completedQuizTitles: string[] }) {
  const [subject, setSubject] = useState("Semua mata pelajaran");
  const [search, setSearch] = useState("");
  const dueTasks = tasks.filter(t => t.status !== "Dinilai" && t.status !== "Sudah dikumpulkan");
  if (section === "dashboard") return <>
    <div className="student-stats">{studentStats.map(({label,value,icon:Icon,bg,fg})=><article className="student-stat" key={label}><span className="student-stat-icon" style={{background:bg,color:fg}}><Icon size={18}/></span><div><small>{label}</small><b>{label==="Tugas aktif"?dueTasks.length:value}</b></div><ArrowRight size={14}/></article>)}</div>
    <div className="student-dash-grid"><section className="role-panel-card continue-card"><div className="role-panel-heading"><div><span className="role-overline">LANJUTKAN BELAJAR</span><h2>Materi terakhir dibuka</h2></div><button className="role-text-button" onClick={() => { setStudentSection("materials"); setActiveMaterial("Mengenal CSS Layout"); }}>Lihat materi <ArrowRight size={14}/></button></div><button className="continue-lesson" onClick={() => { setStudentSection("materials"); setActiveMaterial("Mengenal CSS Layout"); }}><span className="lesson-symbol"><BookOpen size={21}/></span><span><b>Mengenal CSS Layout</b><small>Pemrograman Web · Hendra Gunawan</small><i><span style={{width:"65%"}}/></i><small>Progres materi 65%</small></span><ArrowRight size={17}/></button></section>
      <section className="role-panel-card student-progress-card"><div className="role-panel-heading"><div><span className="role-overline">PROGRES MINGGU INI</span><h2>Belajar konsisten!</h2></div><span className="progress-badge">+12%</span></div><div className="student-progress-number">5 <small>hari aktif</small></div><div className="week-bars">{[["Sen",70],["Sel",48],["Rab",84],["Kam",58],["Jum",92],["Sab",32],["Min",20]].map(([day,height])=><div key={String(day)}><i style={{height:`${height}%`}}/><small>{day}</small></div>)}</div></section></div>
    <div className="student-dash-grid"><section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">JANGAN TERLEWAT</span><h2>Tugas yang perlu dikerjakan</h2></div><button className="role-text-button" onClick={() => setStudentSection("assignments")}>Semua tugas <ArrowRight size={14}/></button></div><div className="student-list">{dueTasks.slice(0,3).map(task=><div className="student-list-row" key={task.title}><span className="task-dot"><ClipboardList size={16}/></span><span><b>{task.title}</b><small>{task.subject} · Tenggat {task.due}</small></span><StatusPill status={task.status}/></div>)}</div></section><section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">JADWAL TERDEKAT</span><h2>Aktivitas minggu ini</h2></div><CalendarDays size={17}/></div><div className="timeline-list"><div><i/><b>Quiz CSS Layout</b><small>21 Okt · Pemrograman Web</small></div><div><i/><b>Tugas Halaman Responsif</b><small>20 Okt · Pemrograman Web</small></div><div><i/><b>Project Profil Sekolah</b><small>25 Okt · Pemrograman Web</small></div></div></section></div>
  </>;
  if (section === "materials") return <><div className="student-toolbar"><label><Search size={16}/><input placeholder="Cari materi..." value={search} onChange={e=>setSearch(e.target.value)}/></label><select value={subject} onChange={e=>setSubject(e.target.value)}><option>Semua mata pelajaran</option><option>Pemrograman Web</option><option>Basis Data</option><option>Desain Antarmuka</option></select></div>{activeMaterial&&activeMaterial!=="__assignments__"&&<div className="material-view"><button className="role-text-button" onClick={()=>setActiveMaterial(null)}><ArrowLeft size={14}/> Kembali ke daftar</button><span className="role-overline">PEMROGRAMAN WEB · MATERI PEMBELAJARAN</span><h2>{activeMaterial}</h2><p>Di materi ini, kamu akan mempelajari struktur halaman dan cara menyusun tampilan yang mudah digunakan. Baca ringkasan, lihat contoh, lalu lanjutkan ke latihan untuk menguji pemahaman.</p><div className="material-callout"><BookOpen size={18}/><span><b>Catatan belajar</b><small>Gunakan materi sekolah sebagai acuan utama. Unduhan materi hanya tersedia bagi akun siswa yang terdaftar.</small></span></div><div className="material-actions"><a className="role-secondary-button" download={`${activeMaterial.toLowerCase().replace(/\s+/g,"-")}.txt`} href={`data:text/plain;charset=utf-8,${encodeURIComponent(`${activeMaterial}\n\nRingkasan materi belajar CittClass. Gunakan arahan guru untuk melanjutkan pembelajaran.`)}`}><ArrowDownToLine size={14}/>Unduh ringkasan</a><button className="role-primary-button" onClick={()=>setActiveMaterial(null)}>Tandai selesai <Check size={15}/></button></div></div>}{activeMaterial==="__assignments__"&&<div className="role-panel-card"><div className="role-panel-heading"><h2>Semua tugas aktif</h2><button className="role-text-button" onClick={()=>setActiveMaterial(null)}>Tutup <X size={14}/></button></div><TaskList tasks={tasks} setTasks={setTasks}/></div>}{!activeMaterial&&<section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">PERPUSTAKAAN BELAJAR</span><h2>Materi untuk kelasmu</h2></div><span className="role-count">{learningMaterials.filter(m=>(subject==="Semua mata pelajaran"||m.subject===subject)&&m.title.toLowerCase().includes(search.toLowerCase())).length} materi</span></div><div className="material-grid">{learningMaterials.filter(m=>(subject==="Semua mata pelajaran"||m.subject===subject)&&m.title.toLowerCase().includes(search.toLowerCase())).map(m=><article className="material-card" key={m.title}><div className={`material-type ${m.type==="Video"?"video":""}`}>{m.type==="Video"?<Activity size={18}/>:<FileText size={18}/>}<span>{m.type}</span><button aria-label={`Opsi ${m.title}`}><MoreHorizontal size={17}/></button></div><span className="role-overline">{m.subject}</span><h3>{m.title}</h3><p>Oleh {m.teacher} · {m.date}</p><div className="material-progress"><span><i style={{width:`${m.progress}%`}}/></span><small>{m.progress?`${m.progress}% dipelajari`:"Belum dibuka"}</small></div><button className="role-primary-button small" onClick={()=>setActiveMaterial(m.title)}>Buka materi <ArrowRight size={14}/></button></article>)}</div></section>}</>;
  if (section === "quizzes" || section === "exams") return <section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">{section === "quizzes" ? "LATIHAN PEMAHAMAN" : "JADWAL PENILAIAN"}</span><h2>{section === "quizzes" ? "Quiz yang tersedia" : "Ujian mendatang"}</h2></div><span className="role-count">{section === "quizzes" ? quizzes.length : 2} aktivitas</span></div><div className="quiz-list">{(section === "quizzes" ? quizzes.map(q=>completedQuizTitles.includes(q.title)?{...q,status:"Selesai"}:q) : [{title:"Ujian Tengah Semester — Pemrograman Web",subject:"Pemrograman Web",teacher:"Hendra Gunawan",questions:40,duration:"90 menit",due:"29 Okt 2026",status:"Belum dikerjakan"}, {title:"Ujian Praktik Basis Data",subject:"Basis Data",teacher:"Ratna Kusuma",questions:25,duration:"60 menit",due:"3 Nov 2026",status:"Belum dikerjakan"}]).map(item=><article className="quiz-card" key={item.title}><span className="quiz-icon"><CircleHelp size={19}/></span><div className="quiz-info"><span className="role-overline">{item.subject}</span><h3>{item.title}</h3><p><span><FileText size={13}/>{item.questions} soal</span><span><Clock3 size={13}/>{item.duration}</span><span><CalendarDays size={13}/>{item.due}</span></p><small>Guru: {item.teacher}</small></div><div className="quiz-action"><StatusPill status={item.status}/>{item.status==="Selesai"?<button className="role-secondary-button" onClick={()=>setQuiz(item)}>Lihat hasil</button>:<button className="role-primary-button small" onClick={()=>setQuiz(item)}>Detail & mulai <ArrowRight size={14}/></button>}</div></article>)}</div></section>;
  if (section === "assignments" || section === "projects") return <section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">KEGIATAN KELAS</span><h2>{section === "projects" ? "Project pembelajaran" : "Daftar tugas"}</h2></div><span className="role-count">{tasks.length} aktivitas</span></div><TaskList tasks={tasks.filter(t=>section==="projects"?t.title.toLowerCase().includes("project")||t.title.toLowerCase().includes("profil"):true)} setTasks={setTasks}/></section>;
  if (section === "grades") return <><div className="student-grade-hero"><span className="grade-medal">★</span><div><span className="role-overline">RATA-RATA SEMESTER INI</span><b>86,5</b><small>Nilai terus berkembang. Pertahankan semangat belajarmu!</small></div><span className="grade-trend"><Activity size={15}/> +3,2 poin</span></div><section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">HASIL PEMBELAJARAN</span><h2>Nilai per mata pelajaran</h2></div><span className="role-count">Semester Ganjil 2026/2027</span></div><div className="grade-list">{[["Pemrograman Web","92","A"],["Basis Data","85","B"],["Matematika","82","B"],["Bahasa Indonesia","88","A"],["Desain Antarmuka","86","B"]].map(([subject,score,grade])=><div key={subject}><span className="subject-mark"><BookOpen size={15}/></span><b>{subject}</b><span className="grade-bar"><i style={{width:`${score}%`}}/></span><strong>{score}</strong><small>{grade}</small></div>)}</div><p className="grade-note">Nilai tugas dan quiz yang belum dirilis guru tidak ditampilkan.</p></section></>;
  return <section className="role-panel-card profile-card"><span className="student-avatar-large">AP</span><span className="role-overline">PROFIL SISWA</span><h2>Aisyah Putri Ramadhani</h2><p>Siswa · XII RPL 1 · NIS 2210001</p><div className="profile-details">{[["Email sekolah","aisyah.putri@siswa.cittclass.sch.id"],["Kelas","XII RPL 1"],["Jurusan","Rekayasa Perangkat Lunak"],["Tahun ajaran","2026/2027"]].map(([key,value])=><div key={key}><small>{key}</small><b>{value}</b></div>)}</div><p className="grade-note">Hubungi administrator sekolah untuk pembaruan data profil.</p></section>;
}

function TaskList({ tasks, setTasks }: { tasks: StudentTask[]; setTasks: (fn: (prev: StudentTask[]) => StudentTask[]) => void }) {
  const [submission, setSubmission] = useState<string | null>(null); const [fileSelected, setFileSelected] = useState(false);
  return <div className="student-task-list">{tasks.map(task=><article className="student-task-row" key={task.title}><span className="task-file"><FileText size={18}/></span><span className="task-info"><b>{task.title}</b><small>{task.subject} · Guru {task.teacher}</small><small><CalendarDays size={12}/> Tenggat {task.due}</small></span><StatusPill status={task.status}/>{task.status !== "Dinilai"&&<button className="role-secondary-button" onClick={()=>{setSubmission(task.title);setFileSelected(false);}}>Kumpulkan <ArrowRight size={13}/></button>}</article>)}{submission&&<div className="submission-panel"><div><b>Kumpulkan: {submission}</b><small>Pilih file hasil tugas untuk melengkapi pengumpulan demo.</small></div><input type="file" accept=".pdf,.doc,.docx,.zip,.png,.jpg" aria-label="Pilih file tugas" onChange={e=>setFileSelected(Boolean(e.target.files?.length))}/><button className="role-primary-button small" disabled={!fileSelected} onClick={()=>{setTasks(previous=>previous.map(t=>t.title===submission?{...t,status:"Sudah dikumpulkan"}:t));setSubmission(null);setFileSelected(false);}}>Kirim tugas <ArrowRight size={14}/></button><button className="role-modal-close" onClick={()=>setSubmission(null)} aria-label="Tutup"><X size={15}/></button></div>}</div>;
}

function MonitoringContent({ role, section, query, setQuery, students: visibleStudents, teachers: visibleTeachers, tasks: visibleTasks, selectedClass, setSelectedClass, setSection }: { role: "kepsek" | "kurikulum"; section: MonitorSection; query: string; setQuery: (v: string) => void; students: string[][]; teachers: string[][]; tasks: string[][]; selectedClass: string; setSelectedClass: (v: string) => void; setSection: (v: MonitorSection) => void }) {
  const monitorKind = role === "kepsek" ? "Pemantauan tingkat sekolah" : "Pemantauan proses akademik";
  const stats = role === "kepsek" ? principalStats : curriculumStats;
  if (section === "dashboard") return <>
    <div className="monitor-stat-grid">{stats.map(({label,value,icon:Icon,bg,fg})=><article className="monitor-stat" key={label}><span style={{background:bg,color:fg}}><Icon size={18}/></span><small>{label}</small><b>{value}</b><i>Data pratinjau</i></article>)}</div>
    <div className="monitor-dash-grid"><section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">{monitorKind.toUpperCase()}</span><h2>{role === "kepsek" ? "Ringkasan sekolah" : "Aktivitas pembelajaran"}</h2></div><span className="read-only-badge"><ShieldCheck size={13}/>Baca saja</span></div><div className="monitor-chart-legend"><span><i/>Tugas dikumpulkan</span><span><i/>Tugas belum dikumpulkan</span></div><div className="monitor-bars">{[["Sen",68,32],["Sel",74,26],["Rab",81,19],["Kam",62,38],["Jum",88,12],["Sab",45,55],["Min",57,43]].map(([day,a,b])=><div key={String(day)}><span><i style={{height:`${a}%`}}/><i style={{height:`${b}%`}}/></span><small>{day}</small></div>)}</div><button className="role-text-button" onClick={()=>setSection("tasks")}>Lihat monitoring tugas <ArrowRight size={14}/></button></section>
      <section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">PERLU PERHATIAN</span><h2>Aktivitas terbaru</h2></div><MoreHorizontal size={18}/></div><div className="monitor-activity-list">{[["Tugas proyek dikumpulkan","12 siswa mengumpulkan", "10 menit lalu"],["Materi baru diterbitkan","Pemrograman Web · XII RPL 1","1 jam lalu"],["Quiz selesai dikerjakan","28 siswa · Basis Data","2 jam lalu"],["Tugas mendekati tenggat","XII DKV 1 · Desain Grafis","Hari ini"]].map(([title,sub,time],i)=><div key={title}><span className={`monitor-activity-icon activity-${i}`}><Activity size={15}/></span><span><b>{title}</b><small>{sub}</small></span><time>{time}</time></div>)}</div></section></div>
    <section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">PEMANTAUAN TERKINI</span><h2>Tugas guru</h2></div><button className="role-text-button" onClick={()=>setSection("tasks")}>Buka semua <ArrowRight size={14}/></button></div><MonitorTable kind="tasks" rows={visibleTasks.slice(0,3)}/></section>
  </>;
  if (section === "teachers") return <ReadOnlyPanel overline="DIREKTORI PENDIDIK" title="Data guru" description="Informasi guru dan aktivitas mengajar untuk keperluan monitoring." query={query} setQuery={setQuery}><MonitorTable kind="teachers" rows={visibleTeachers}/></ReadOnlyPanel>;
  if (section === "students") return <><div className="monitor-filter-bar"><label><Search size={15}/><input placeholder="Cari nama, NIS, atau kelas..." value={query} onChange={e=>setQuery(e.target.value)}/></label><select value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}><option>Semua kelas</option>{[...new Set(students.map(s=>s[2]))].map(c=><option key={c}>{c}</option>)}</select><span className="read-only-badge"><ShieldCheck size={13}/>Baca saja</span></div><section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">DATA TERBATAS SESUAI HAK AKSES</span><h2>Data siswa</h2></div><span className="role-count">{visibleStudents.length} ditampilkan</span></div><MonitorTable kind="students" rows={visibleStudents}/></section></>;
  if (section === "tasks") return <ReadOnlyPanel overline="MONITORING AKADEMIK" title="Monitoring tugas" description="Progress pengumpulan tugas berdasarkan guru, mata pelajaran, kelas, dan tenggat." query={query} setQuery={setQuery}><MonitorTable kind="tasks" rows={visibleTasks}/></ReadOnlyPanel>;
  if (section === "learning") return <section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">SEMUA DATA BERSIFAT BACA SAJA</span><h2>Monitoring pembelajaran</h2><p>Ringkasan kegiatan aktif per mata pelajaran.</p></div><span className="read-only-badge"><ShieldCheck size={13}/>Baca saja</span></div><div className="learning-grid">{[["Pemrograman Web","6 kelas","12 materi","4 tugas",82],["Basis Data","5 kelas","9 materi","3 tugas",76],["Matematika","8 kelas","14 materi","5 tugas",71],["Desain Grafis","4 kelas","7 materi","2 tugas",89],["Jaringan Komputer","5 kelas","10 materi","4 tugas",68],["Bahasa Indonesia","9 kelas","16 materi","6 tugas",91]].map(([subject,classes,materials,assignments,progress])=><article key={String(subject)}><span className="learning-subject-icon"><BookOpen size={17}/></span><b>{subject}</b><small>{classes} · {materials} · {assignments}</small><div><i style={{width:`${progress}%`}}/></div><span className="learning-progress">Rata-rata aktivitas <b>{progress}%</b></span></article>)}</div></section>;
  if (section === "schedule") return <section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">KALENDER AKADEMIK</span><h2>Jadwal akademik</h2><p>Agenda sekolah dan jadwal penilaian mendatang.</p></div><span className="read-only-badge"><ShieldCheck size={13}/>Baca saja</span></div><div className="schedule-list">{[["20 Okt","Tenggat tugas halaman web","Pemrograman Web · XII RPL 1","Tugas"],["21 Okt","Quiz CSS Layout dan Flexbox","Pemrograman Web · XI RPL 1","Quiz"],["29 Okt","Ujian Tengah Semester","Semua kelas · Semester Ganjil","Ujian"],["3 Nov","Ujian Praktik Basis Data","XII RPL · XI RPL","Ujian"]].map(([day,title,sub,type])=><div key={title}><span><b>{day.split(" ")[0]}</b><small>{day.split(" ")[1]}</small></span><i className={`schedule-type ${type.toLowerCase()}`}/><div><b>{title}</b><small>{sub}</small></div><span className="role-count">{type}</span></div>)}</div></section>;
  return <section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">LAPORAN AKADEMIK</span><h2>Ringkasan periode</h2><p>Angka masih berupa data contoh untuk pratinjau antarmuka.</p></div><span className="read-only-badge"><ShieldCheck size={13}/>Baca saja</span></div><div className="report-grid">{[["Kehadiran aktivitas kelas","86%","+4,5%"],["Tugas terkumpul tepat waktu","78%","+2,1%"],["Materi aktif digunakan","64","+8 materi"],["Quiz selesai dikerjakan","312","+36 attempt"]].map(([label,value,trend])=><article key={label}><small>{label}</small><b>{value}</b><span>{trend} dari periode sebelumnya</span></article>)}</div><div className="grade-note">Laporan ini hanya untuk monitoring. Perubahan data akademik dilakukan melalui guru atau administrator sesuai kewenangan.</div></section>;
}

function ReadOnlyPanel({ overline, title, description, query, setQuery, children }: { overline: string; title: string; description: string; query: string; setQuery: (v: string) => void; children: ReactNode }) { return <section className="role-panel-card"><div className="role-panel-heading"><div><span className="role-overline">{overline}</span><h2>{title}</h2><p>{description}</p></div><span className="read-only-badge"><ShieldCheck size={13}/>Baca saja</span></div><div className="monitor-filter-bar"><label><Search size={15}/><input placeholder="Cari data..." value={query} onChange={e=>setQuery(e.target.value)}/></label><button className="role-secondary-button"><ArrowDownToLine size={14}/>Unduh ringkasan</button></div>{children}</section>; }

function MonitorTable({ kind, rows }: { kind: "teachers" | "students" | "tasks"; rows: string[][] }) {
  const headers = kind === "teachers" ? ["NAMA GURU", "NIP", "MATA PELAJARAN", "KELAS", "TUGAS AKTIF", "STATUS"] : kind === "students" ? ["NAMA SISWA", "NIS", "KELAS", "STATUS", "PROGRES BELAJAR"] : ["TUGAS", "GURU", "MATA PELAJARAN", "KELAS", "TENGGAT", "PENGUMPULAN", "STATUS"];
  return <div className="monitor-table-wrap"><table className="monitor-table"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}{kind==="students"&&<th>AKTIVITAS</th>}</tr></thead><tbody>{rows.length ? rows.map((row,i)=><tr key={`${row[0]}-${i}`}>{row.map((cell,j)=><td key={`${j}-${cell}`} data-label={headers[j]}>{kind==="tasks"&&j===5?<span className="submission-progress"><i style={{width:`${Math.min(100,parseInt(cell,10)/32*100)}%`}}/>{cell}</span>:kind==="tasks"&&j===6?<span className={`monitor-status ${cell==="Selesai"?"done":""}`}>{cell}</span>:kind==="students"&&j===3?<span className="monitor-status done">{cell}</span>:kind==="students"&&j===4?<span className="submission-progress"><i style={{width:cell}}/>{cell}</span>:kind==="teachers"&&j===5?<span className="monitor-status done">{cell}</span>:cell}</td>)}{kind==="students"&&<td data-label="AKTIVITAS">{["Aktif minggu ini","Aktif 5 hari","Aktif 6 hari","Aktif 3 hari","Aktif 4 hari","Aktif 5 hari"][i]}</td>}</tr>) : <tr><td colSpan={headers.length + (kind==="students"?1:0)} className="monitor-empty">Data belum tersedia untuk pencarian ini.</td></tr>}</tbody></table></div>;
}

function StatusPill({ status }: { status: string }) { const state = status.toLowerCase(); const css = state.includes("selesai") || state.includes("dinilai") || state.includes("dikumpulkan") || state === "aktif" ? "green" : state.includes("terlambat") || state.includes("perlu") ? "amber" : "blue"; return <span className={`role-status ${css}`}><i/>{status}</span>; }
