"use client";

import { useEffect, useRef, useState } from "react";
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
  const scrollTarget = useRef<HTMLElement | null>(null);

  const closeMenu = () => setOpen(false);

  useEffect(() => {
    const sections = links
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);
    if (!sections.length) return;

    const syncActiveSection = () => {
      const activationY = window.innerHeight * 0.3;
      const atPageBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const target = scrollTarget.current;

      if (target) {
        const targetBounds = target.getBoundingClientRect();
        const targetIsActive = targetBounds.top <= activationY && targetBounds.bottom > activationY;
        const targetIsFooterAtBottom = target.id === "bantuan" && atPageBottom;
        if (!targetIsActive && !targetIsFooterAtBottom) return;
        scrollTarget.current = null;
      }

      if (atPageBottom) {
        setActive(links[links.length - 1].id);
        return;
      }

      const current = sections.find((section) => {
        const bounds = section.getBoundingClientRect();
        return bounds.top <= activationY && bounds.bottom > activationY;
      });
      if (current) {
        setActive(current.id);
        return;
      }

      const visible = sections
        .filter((section) => {
          const bounds = section.getBoundingClientRect();
          return bounds.bottom > 0 && bounds.top < window.innerHeight;
        })
        .sort((a, b) => Math.abs(a.getBoundingClientRect().top - activationY) - Math.abs(b.getBoundingClientRect().top - activationY))[0];
      if (visible) setActive(visible.id);
    };

    const observer = new IntersectionObserver(syncActiveSection, {
      rootMargin: "-10% 0px -65% 0px",
      threshold: [0, 0.1, 0.25, 0.5],
    });

    let scrollFrame = 0;
    const handleScroll = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        syncActiveSection();
      });
    };
    const handleResize = () => syncActiveSection();

    sections.forEach((section) => observer.observe(section));
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize);
    syncActiveSection();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
      scrollTarget.current = null;
    };
  }, []);

  const navigateToSection = (id: string) => {
    const section = document.getElementById(id);
    if (section) {
      setActive(id);
      scrollTarget.current = section;
    }
    setOpen(false);
  };

  return (
    <header className="landing-nav-wrap">
      <nav className="landing-nav" aria-label="Navigasi utama">
        <a className="landing-brand" href="#beranda" onClick={() => navigateToSection("beranda")} aria-label="CittClass, beranda">
          <span className="landing-brand-mark">C</span>
          <span>Citt<span>Class</span></span>
        </a>
        <div id="landing-navigation" className={`landing-nav-links${open ? " is-open" : ""}`}>
          {links.map(({ id, label }) => (
            <a key={id} href={`#${id}`} className={active === id ? "is-active" : ""} aria-current={active === id ? "location" : undefined} onClick={() => navigateToSection(id)}>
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
