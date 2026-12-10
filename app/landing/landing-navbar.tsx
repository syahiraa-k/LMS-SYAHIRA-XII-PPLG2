"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";

const links = [
  { id: "beranda", label: "Beranda" },
  { id: "fitur", label: "Fitur" },
  { id: "jurusan", label: "Jurusan" },
  { id: "tentang", label: "Tentang" },
  { id: "bantuan", label: "Bantuan" },
];

export default function LandingNavbar() {
  const [active, setActive] = useState("beranda");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sections = links
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);
    if (!sections.length) return;

    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActive(visible.target.id);
    }, { rootMargin: "-20% 0px -58% 0px", threshold: [0, 0.15, 0.4, 0.65] });

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const closeMenu = () => setOpen(false);

  return (
    <header className="landing-nav-wrap">
      <nav className="landing-nav" aria-label="Navigasi utama">
        <a className="landing-brand" href="#beranda" onClick={closeMenu} aria-label="CittClass, beranda">
          <span className="landing-brand-mark">C</span>
          <span>Citt<span>Class</span></span>
        </a>
        <div id="landing-navigation" className={`landing-nav-links${open ? " is-open" : ""}`}>
          {links.map(({ id, label }) => (
            <a key={id} href={`#${id}`} className={active === id ? "is-active" : ""} aria-current={active === id ? "location" : undefined} onClick={closeMenu}>
              {label}
            </a>
          ))}
          <Link href="/login" className="landing-nav-login mobile-login" onClick={closeMenu}>Masuk <ArrowUpRight size={15} /></Link>
        </div>
        <Link href="/login" className="landing-nav-login desktop-login">Masuk <ArrowUpRight size={15} /></Link>
        <button className="landing-menu-toggle" type="button" aria-label={open ? "Tutup menu" : "Buka menu"} aria-expanded={open} aria-controls="landing-navigation" onClick={() => setOpen((value) => !value)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </nav>
      {open && <button className="landing-nav-scrim" aria-label="Tutup menu" onClick={closeMenu} />}
    </header>
  );
}
