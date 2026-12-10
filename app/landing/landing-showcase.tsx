import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, LayoutDashboard, Play, Sparkles } from "lucide-react";

const classes = [
  { tone: "plum", label: "Pemrograman Web", detail: "Materi · 6 topik", progress: "72%" },
  { tone: "gold", label: "Matematika", detail: "Latihan · 4 tugas", progress: "48%" },
  { tone: "pink", label: "Desain Antarmuka", detail: "Proyek · 3 topik", progress: "86%" },
];

export default function LandingShowcase() {
  return (
    <section className="landing-showcase landing-section" id="tentang" data-nav-section data-section-reveal>
      <div className="landing-shell showcase-layout">
        <div className="showcase-copy">
          <span className="landing-eyebrow"><span className="eyebrow-dot" /> PENGALAMAN BELAJAR MODERN</span>
          <h2 data-word-reveal>Platform LMS Modern untuk Pendidikan Lebih Baik.</h2>
          <p>CittClass menyatukan materi, kegiatan kelas, tugas, dan penilaian dalam pengalaman digital yang lebih rapi dan mudah diikuti.</p>
          <ul className="showcase-benefits">
            <li><span><CheckCircle2 size={15} /></span> Aktivitas kelas tertata dalam satu alur</li>
            <li><span><CheckCircle2 size={15} /></span> Materi dan tugas mudah ditemukan</li>
            <li><span><CheckCircle2 size={15} /></span> Tampilan menyesuaikan kebutuhan setiap peran</li>
          </ul>
          <Link className="landing-text-link" href="/login">Pelajari lebih lanjut <ArrowRight size={16} /></Link>
        </div>

        <div className="showcase-visual" aria-label="Mockup ilustratif dashboard pembelajaran CittClass, bukan tangkapan layar data pengguna">
          <div className="showcase-visual-glow" />
          <div className="dashboard-mockup">
            <div className="mock-window-bar"><span /><span /><span /><div className="mock-window-label">Pratinjau tampilan</div><Sparkles size={14} /></div>
            <div className="mock-app">
              <aside className="mock-sidebar">
                <div className="mock-brand"><span>C</span><b>CittClass</b></div>
                <span className="mock-nav-label">MENU</span>
                <div className="mock-nav-item selected"><LayoutDashboard size={14} /> Ringkasan</div>
                <div className="mock-nav-item"><BookOpen size={14} /> Materi</div>
                <div className="mock-nav-item"><ClipboardCheck size={14} /> Tugas</div>
                <div className="mock-nav-item"><CalendarDays size={14} /> Jadwal</div>
                <div className="mock-sidebar-bottom"><span>Belajar bersama</span><i><Sparkles size={14} /></i></div>
              </aside>
              <div className="mock-main">
                <div className="mock-main-top"><span>Ruang belajar / Ringkasan</span><div className="mock-avatar">C</div></div>
                <div className="mock-welcome"><div><small>RUANG BELAJAR DIGITAL</small><h3>Halo, siap belajar?</h3><p>Yuk lanjutkan langkah kecilmu hari ini.</p></div><span className="mock-welcome-art"><BookOpen size={24} /></span></div>
                <div className="mock-section-title"><b>Kelas yang sedang diikuti</b><small>Lihat semua <ArrowUpRight size={11} /></small></div>
                <div className="mock-class-grid">
                  {classes.map((item) => (
                    <article className="mock-class-card" key={item.label}>
                      <span className={`mock-class-icon ${item.tone}`}><Play size={13} fill="currentColor" /></span>
                      <b>{item.label}</b><small>{item.detail}</small>
                      <div className="mock-progress"><i className={item.tone} style={{ width: item.progress }} /></div>
                      <span className="mock-percent">{item.progress} selesai</span>
                    </article>
                  ))}
                </div>
                <div className="mock-upcoming"><span className="mock-upcoming-icon"><ClipboardCheck size={14} /></span><div><small>SELANJUTNYA</small><b>Lanjutkan aktivitas belajarmu</b></div><ArrowRight size={14} /></div>
              </div>
            </div>
          </div>
          <div className="showcase-caption"><span className="caption-dot" /> Ilustrasi antarmuka CittClass</div>
        </div>
      </div>
    </section>
  );
}
