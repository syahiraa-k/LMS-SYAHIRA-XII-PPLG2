import { motion } from "motion/react";
import { BookOpenCheck, ChartNoAxesCombined, ClipboardList, UsersRound } from "lucide-react";

const features = [
  { icon: BookOpenCheck, number: "01", title: "Akses Materi Lengkap", text: "Belajar kembali materi kelas kapan saja, dari satu ruang yang mudah dijangkau.", color: "lilac" },
  { icon: ClipboardList, number: "02", title: "Kelola Tugas & Ujian", text: "Ikuti tugas dan penilaian dengan alur yang lebih jelas dan terstruktur.", color: "rose" },
  { icon: ChartNoAxesCombined, number: "03", title: "Pantau Progres", text: "Lihat perkembangan belajar dan ketahui langkah berikutnya.", color: "peach" },
  { icon: UsersRound, number: "04", title: "Untuk Semua", text: "Ruang terhubung untuk siswa, guru, dan pengelola sekolah.", color: "lavender" },
];

const cardVariants = {
  hidden: { opacity: 0, y: 22 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease: "easeOut" as const } },
};

const gridVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1, delayChildren: 0.06 } },
};

export default function LandingFeatures() {
  return (
    <section className="landing-section landing-features" id="fitur" data-nav-section data-section-reveal>
      <div className="landing-shell">
        <div className="landing-section-heading">
          <span className="landing-eyebrow"><span className="eyebrow-dot" /> BELAJAR DALAM SATU RUANG</span>
          <h2 data-word-reveal>Lebih fokus belajar.<br /><span>Lebih leluasa bertumbuh.</span></h2>
          <p>Alat yang tepat membantu setiap orang menjalani proses belajar dengan lebih nyaman dan terarah.</p>
        </div>
        <motion.div className="landing-feature-grid" variants={gridVariants} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.18 }}>
          {features.map(({ icon: Icon, number, title, text, color }) => (
            <motion.article className="landing-feature-card" key={title} variants={cardVariants} whileHover={{ y: -6, transition: { duration: 0.2 } }}>
              <div className="feature-card-top"><span className={`feature-icon-box ${color}`}><Icon size={21} strokeWidth={1.8} /></span><span className="feature-number">{number}</span></div>
              <h3>{title}</h3>
              <p>{text}</p>
              <span className="feature-card-spark" aria-hidden="true">✳</span>
            </motion.article>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
