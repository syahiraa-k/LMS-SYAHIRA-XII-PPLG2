import { ArrowUpRight, BookOpenCheck, HeartHandshake, ShieldCheck, Sparkles } from "lucide-react";

export default function LandingTrust() {
  return (
    <section className="landing-trust landing-section" data-section-reveal>
      <div className="landing-shell trust-panel">
        <div className="trust-emblem" aria-hidden="true">
          <span className="trust-emblem-orbit" />
          <span className="trust-emblem-core"><BookOpenCheck size={34} strokeWidth={1.5} /></span>
          <i className="trust-spark spark-a"><Sparkles size={14} /></i>
          <i className="trust-spark spark-b"><HeartHandshake size={17} /></i>
        </div>
        <div className="trust-copy">
          <span className="landing-eyebrow">BELAJAR · BERKEMBANG · BERPRESTASI</span>
          <h2 data-word-reveal>Dipercaya untuk mewujudkan pendidikan yang lebih baik.</h2>
          <p>CittClass hadir sebagai ruang belajar digital yang mendukung kolaborasi dan perjalanan belajar di lingkungan sekolah.</p>
          <div className="trust-points"><span><ShieldCheck size={15} /> Ruang belajar terarah</span><span><HeartHandshake size={15} /> Dibangun untuk komunitas sekolah</span></div>
        </div>
        <div className="trust-aside"><span className="trust-monogram">C</span><small>RUANG BELAJAR<br />DIGITAL SEKOLAH</small><ArrowUpRight size={16} /></div>
      </div>
    </section>
  );
}
