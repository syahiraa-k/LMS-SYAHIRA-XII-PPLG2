import Link from "next/link";
import { ArrowDown, ArrowRight, BookOpen, Check, GraduationCap, Layers3, Sparkles } from "lucide-react";

export default function LandingHero() {
  return (
    <section className="landing-hero landing-shell" id="beranda" data-landing-hero>
      <div className="landing-hero-copy">
        <span className="landing-eyebrow"><Sparkles size={14} /> BELAJAR LEBIH MUDAH, LEBIH TERARAH.</span>
        <h1 data-hero-headline>CittClass, Teman Belajarmu di Era Digital.</h1>
        <p className="landing-hero-description" data-hero-step>
          Satu ruang digital untuk materi, tugas, dan aktivitas kelas—agar belajar dan mengajar terasa lebih terhubung setiap hari.
        </p>
        <div className="landing-hero-actions" data-hero-step>
          <a className="landing-button landing-button-primary" href="#fitur">Jelajahi Fitur <ArrowRight size={17} /></a>
          <Link className="landing-button landing-button-soft" href="/login">Masuk ke akun <ArrowRight size={16} /></Link>
        </div>
        <div className="landing-hero-note" data-hero-step>
          <span className="landing-note-icon"><GraduationCap size={17} /></span>
          <span>Dirancang untuk guru, siswa, dan seluruh sekolah</span>
        </div>
      </div>

      <div className="landing-hero-visual" aria-label="Ilustrasi perangkat CittClass untuk pembelajaran digital">
        <div className="hero-orbit hero-orbit-one" />
        <div className="hero-orbit hero-orbit-two" />
        <div className="hero-sunwash" />
        <div className="hero-float-card hero-book-card"><span><BookOpen size={18} /></span><div><b>Ruang belajar</b><small>Semua dalam satu tempat</small></div><Sparkles size={15} /></div>
        <div className="hero-device hero-float">
          <div className="device-camera" />
          <div className="device-screen">
            <div className="device-topbar"><span className="device-brand-mark">C</span><b>CittClass</b><span className="device-topbar-pill">RUANG BELAJAR</span></div>
            <div className="device-content">
              <div className="device-welcome"><small>SELAMAT DATANG</small><b>Belajar hari ini,<br />bertumbuh esok hari.</b><span>Ruang kelasmu sudah siap.</span></div>
              <div className="device-course"><span className="device-course-icon"><Layers3 size={15} /></span><div><small>MATERI TERBARU</small><b>Dasar Pemrograman Web</b></div><ArrowRight size={14} /></div>
              <div className="device-progress"><div><span>Progres belajar</span><b>82%</b></div><i><span /></i><small>Terus melangkah, sedikit demi sedikit.</small></div>
            </div>
          </div>
          <div className="device-base" />
        </div>
        <div className="hero-float-card hero-check-card"><span><Check size={17} /></span><div><b>Tugas terorganisir</b><small>Lebih mudah diikuti</small></div></div>
        <div className="hero-visual-caption"><span /> Teman belajar di setiap langkah <ArrowDown size={13} /></div>
      </div>
    </section>
  );
}
