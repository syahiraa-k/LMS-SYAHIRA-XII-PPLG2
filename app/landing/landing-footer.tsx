import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

const navLinks = [
  ["Beranda", "#beranda"],
  ["Fitur", "#fitur"],
  ["Jurusan", "#jurusan"],
  ["Tentang", "#tentang"],
  ["Bantuan", "#bantuan"],
];

export default function LandingFooter() {
  return (
    <footer className="landing-footer" id="bantuan" data-nav-section>
      <div className="landing-shell">
        <div className="footer-main">
          <div className="footer-brand-col">
            <a className="landing-brand footer-brand" href="#beranda" aria-label="CittClass, kembali ke beranda"><span className="landing-brand-mark">C</span><span>Citt<span>Class</span></span></a>
            <p>Belajar · Berkembang · Berprestasi.</p>
            <span className="footer-brand-note">Ruang belajar digital untuk komunitas sekolah.</span>
          </div>
          <div className="footer-nav-col">
            <h2>Navigasi</h2>
            <ul>{navLinks.map(([label, href]) => <li key={label}><a href={href}>{label}</a></li>)}</ul>
          </div>
          <div className="footer-contact-col">
            <h2>Kontak</h2>
            <p>Perlu bantuan akses? Hubungi administrator sekolah melalui jalur resmi sekolahmu.</p>
            <Link href="/login" className="footer-contact-link">Masuk ke CittClass <ArrowRight size={14} /></Link>
          </div>
          <div className="footer-social-col">
            <h2>Media sosial</h2>
            <p>Kanal media sosial resmi belum dicantumkan.</p>
            <span className="social-hint"><ArrowUpRight size={14} /> CittClass · Learning Management System</span>
          </div>
        </div>
        <div className="footer-bottom"><span>© 2026 CittClass. All rights reserved.</span><span>Belajar bersama, tumbuh bersama.</span></div>
      </div>
    </footer>
  );
}
