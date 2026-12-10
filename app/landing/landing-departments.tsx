import { motion } from "motion/react";
import { BriefcaseBusiness, Calculator, Code2, Palette, Network, Wrench, ArrowUpRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

// Names and descriptions are taken from the current majors table in lms_data.db.
const departments: { code: string; name: string; description: string; icon: LucideIcon; tone: string }[] = [
  { code: "AKL", name: "Akuntansi & Keuangan Lembaga", description: "Pelaporan keuangan dan perpajakan dasar.", icon: Calculator, tone: "lilac" },
  { code: "DKV", name: "Desain Komunikasi Visual", description: "Grafis, ilustrasi, fotografi, dan videografi.", icon: Palette, tone: "peach" },
  { code: "OTKP", name: "Otomatisasi & Tata Kelola Perkantoran", description: "Administrasi perkantoran modern dan kearsipan.", icon: BriefcaseBusiness, tone: "rose" },
  { code: "RPL", name: "Rekayasa Perangkat Lunak", description: "Pengembangan perangkat lunak, web, dan mobile.", icon: Code2, tone: "lavender" },
  { code: "TBS", name: "Teknik Bisnis Sepeda Motor", description: "Perawatan dan perbaikan kendaraan sepeda motor.", icon: Wrench, tone: "peach" },
  { code: "TKJ", name: "Teknik Komputer & Jaringan", description: "Instalasi, administrasi, dan keamanan jaringan.", icon: Network, tone: "lilac" },
];

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: "easeOut" as const } },
};

export default function LandingDepartments() {
  return (
    <section className="landing-section landing-departments" id="jurusan" data-nav-section data-section-reveal>
      <div className="landing-shell">
        <div className="landing-department-heading">
          <div className="landing-section-heading">
            <span className="landing-eyebrow"><span className="eyebrow-dot" /> TEMUKAN RUANGMU</span>
            <h2 data-word-reveal>Berbagai Jurusan,<br /><span>Satu Platform.</span></h2>
            <p>CittClass mendukung jurusan yang tersedia di sekolah untuk pengalaman belajar yang lebih terhubung.</p>
          </div>
          <span className="department-count"><b>06</b><small>bidang<br />keahlian</small></span>
        </div>
        <motion.div className="landing-department-grid" initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.1 }} transition={{ staggerChildren: 0.075 }}>
          {departments.map(({ code, name, description, icon: Icon, tone }) => (
            <motion.article className="landing-department-card" key={code} variants={cardVariants} whileHover={{ y: -5, transition: { duration: 0.18 } }}>
              <div className="department-card-top"><span className={`department-icon ${tone}`}><Icon size={20} strokeWidth={1.8} /></span><span className="department-code">{code}</span></div>
              <h3>{name}</h3>
              <p>{description}</p>
              <span className="department-arrow" aria-hidden="true"><ArrowUpRight size={15} /></span>
            </motion.article>
          ))}
        </motion.div>
        <p className="department-source">Daftar jurusan mengikuti data sekolah yang tersedia saat ini.</p>
      </div>
    </section>
  );
}
