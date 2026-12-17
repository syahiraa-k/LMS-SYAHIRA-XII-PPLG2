"use client";

/* ============================================================
   CITTCLASS — Learning Management System · Panel Admin
   File tunggal untuk app/page.tsx (Next.js App Router)
   ============================================================ */

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import type { ReactNode, FormEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
/* ---------------- Tipe data ---------------- */
type Role = "admin" | "guru" | "siswa" | "kepsek" | "kurikulum";
type Status = "aktif" | "nonaktif";
type ActivityKind = "sesi" | "akun" | "jurusan" | "mapel" | "kelas";
type PageKey = "home" | "accounts" | "classes" | "majors" | "teachers" | "activity";

interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  status: Status;
  createdAt: number;
  nis?: string;
  nisn?: string;
  nip?: string;
  jurusanId?: string;
  /** Kunci kanonis kelas untuk filter: id lokal SchoolClass (data lama boleh berisi String(backendId)). */
  classId?: string;
  /** class_id backend asli dari API — sumber utama resolusi filter kelas. */
  backendClassId?: number;
  kelas?: string;
  subjects?: string[];
  specialty?: string;
}
interface Major { id: string; code: string; name: string; desc: string; }
interface SchoolClass { id: string; backendId?: number; name: string; level: string; majorId: string; homeroom: string; year: string; status: Status; }
interface Activity { id: string; ts: number; actor: string; action: string; target?: string; kind: ActivityKind; }
interface DB { users: User[]; majors: Major[]; classes: SchoolClass[]; activities: Activity[]; }
interface Toast { id: string; msg: string; type: "ok" | "err"; }

/* ---------------- Import Siswa Types ---------------- */
type StudentImportStatus = "ready" | "imported" | "already_registered" | "duplicate_in_file" | "needs_check" | "invalid";
interface StudentImportRowResult {
  sheet: string; row: number; name: string; email: string; nisn: string; nis?: string;
  class_name: string; class_id?: number;
  stored_name?: string; stored_email?: string; stored_class_name?: string; stored_class_id?: number;
  status: StudentImportStatus; reason: string;
}
interface ImportSummary {
  total: number; ready: number; imported: number; already_registered: number;
  duplicate_in_file: number; needs_check: number; invalid: number; duplicates_skipped: number;
}
interface CreatedImportedStudent {
  id: string; name: string; email: string; nis: string; nisn: string;
  class_id: number | null; class_name: string; status: string;
}
interface ImportResponse {
  message: string; mode: string; scope: string; summary: ImportSummary;
  rows: StudentImportRowResult[]; created_students: CreatedImportedStudent[];
  failed_rows: { sheet: string; row: number; error: string }[];
}

interface UserFormState {
  name: string; email: string; password: string; role: Role; status: Status;
  nis: string; nisn: string; nip: string; jurusanId: string; kelas: string;
  /** ID lokal SchoolClass — diisi otomatis saat tambah siswa dari kelas terpilih (filter berbasis class_id). */
  classId?: string;
  /** class_id backend numerik dari kelas terpilih, bila sudah terhubung ke backend. */
  backendClassId?: number;
}

/* ---------------- Konstanta ---------------- */
const DB_KEY = "cittclass_db_v1";
const ADMIN_USER_SESSION_KEY = "cittclass_admin_user_id";
const ADMIN_BACKEND_SESSION_KEY = "cittclass_admin_session_v1";
const BACKEND_SESSION_KEY = "cittclass_session_v1";

const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin", guru: "Guru", siswa: "Siswa",
  kepsek: "Kepala Sekolah", kurikulum: "Kurikulum",
};
const KIND_LABEL: Record<ActivityKind, string> = { sesi: "Sesi", akun: "Akun", jurusan: "Jurusan", mapel: "Mapel", kelas: "Kelas" };
const KIND_COLOR: Record<ActivityKind, string> = { sesi: "#A7D8FF", akun: "#FFFFFF", jurusan: "#9FADEB", mapel: "#A7D8FF", kelas: "#A7D8FF" };
const ROLE_BAR: Record<Role, string> = {
  admin: "#A7D8FF", guru: "#A7D8FF", siswa: "#9FADEB", kepsek: "#9FADEB", kurikulum: "#9FADEB",
};
const AVATAR_COLORS = ["#A7D8FF", "#A7D8FF", "#9FADEB", "#9FADEB", "#9FADEB"];

const SUBJECT_SUGGEST = [
  "Matematika", "Fisika", "Kimia", "Biologi", "Bahasa Indonesia", "Bahasa Inggris",
  "Pemrograman Web", "Basis Data", "Jaringan Komputer", "Keamanan Jaringan",
  "Desain Grafis", "Ilustrasi", "Akuntansi", "Ekonomi", "Geografi", "Sejarah",
  "Sosiologi", "PPKn", "PJOK", "Seni Budaya", "Prakarya & Kewirausahaan",
];

/* ---------------- Helper ---------------- */
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
const daysAgo = (n: number, h = 9) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 12, 0, 0); return d.getTime(); };
const pad2 = (n: number) => String(n).padStart(2, "0");
const hashStr = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join("") || "?";

function genPass() {
  const c = "abcdefghjkmnpqrstuvwxyz23456789ACDEFGH";
  let s = "";
  for (let i = 0; i < 10; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}
function relTime(ts: number) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d === 1) return "kemarin";
  if (d < 7) return `${d} hari lalu`;
  return new Date(ts).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}
const fmtDate = (ts: number) => new Date(ts).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
function dayLabel(ts: number) {
  const d = new Date(ts), now = new Date();
  if (d.toDateString() === now.toDateString()) return "Hari ini";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Kemarin";
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/* ---------------- Seed data ---------------- */
function makeSeed(): DB {
  const majors: Major[] = [
    { id: "mj-rpl", code: "RPL", name: "Rekayasa Perangkat Lunak", desc: "Pengembangan perangkat lunak, web, dan mobile." },
    { id: "mj-tkj", code: "TKJ", name: "Teknik Komputer & Jaringan", desc: "Instalasi, administrasi, dan keamanan jaringan." },
    { id: "mj-dkv", code: "DKV", name: "Desain Komunikasi Visual", desc: "Grafis, ilustrasi, fotografi, dan videografi." },
    { id: "mj-akl", code: "AKL", name: "Akuntansi & Keuangan Lembaga", desc: "Pelaporan keuangan dan perpajakan dasar." },
    { id: "mj-otkp", code: "OTKP", name: "Otomatisasi & Tata Kelola Perkantoran", desc: "Administrasi perkantoran modern dan kearsipan." },
    { id: "mj-tbs", code: "TBS", name: "Teknik Bisnis Sepeda Motor", desc: "Perawatan dan perbaikan kendaraan sepeda motor." },
  ];
  let seq = 0;
  const mk = (name: string, email: string, password: string, role: Role, ago: number, extra: Partial<User> = {}): User => ({
    id: uid("u"), name, email, password, role, status: "aktif", createdAt: daysAgo(ago, 9 + (seq++ % 8)), ...extra,
  });
  const users: User[] = [
    mk("Administrator Cittclass", "admin@cittclass.sch.id", "admin123", "admin", 210, { nip: "198701012010011001" }),
    mk("Drs. Suryana Hadi, M.Pd.", "suryana.hadi@cittclass.sch.id", "kepsek123", "kepsek", 205, { nip: "196503122005011002" }),
    mk("Nurul Hidayati, S.Pd.", "nurul.hidayati@cittclass.sch.id", "kurikulum123", "kurikulum", 203, { nip: "198203142009012003" }),
    mk("Hendra Gunawan, S.Kom.", "hendra.gunawan@cittclass.sch.id", "guru123", "guru", 180, { nip: "198505172011011004", subjects: ["Pemrograman Web", "Basis Data"] }),
    mk("Ratna Kusuma Dewi, S.Pd.", "ratna.kusuma@cittclass.sch.id", "guru123", "guru", 178, { nip: "198809212012012005", subjects: ["Matematika", "Fisika"] }),
    mk("Slamat Riadi, S.T.", "slamat.riadi@cittclass.sch.id", "guru123", "guru", 175, { nip: "198402152010011006", subjects: ["Jaringan Komputer", "Keamanan Jaringan"] }),
    mk("Maya Anggraini, S.Pd.", "maya.anggraini@cittclass.sch.id", "guru123", "guru", 170, { nip: "199001182014012007", subjects: ["Bahasa Inggris"] }),
    mk("Bagus Wicaksono, S.Ds.", "bagus.wicaksono@cittclass.sch.id", "guru123", "guru", 166, { nip: "198911252013011008", subjects: ["Desain Grafis", "Ilustrasi"] }),
    mk("Sri Wahyuni, S.E.", "sri.wahyuni@cittclass.sch.id", "guru123", "guru", 160, { nip: "199204052016012009", subjects: ["Akuntansi", "Ekonomi"] }),
    mk("Ahmad Fauzan, S.Pd.", "ahmad.fauzan@cittclass.sch.id", "guru123", "guru", 150, { nip: "199107192017011010", subjects: ["Bahasa Indonesia", "Sejarah"] }),
    mk("Dewi Sartika, S.Pd.", "dewi.sartika@cittclass.sch.id", "guru123", "guru", 145, { nip: "199309272018012011", subjects: ["PJOK"], status: "nonaktif" }),
    mk("Aisyah Putri Ramadhani", "aisyah.putri@siswa.cittclass.sch.id", "siswa123", "siswa", 120, { nis: "2210001", jurusanId: "mj-rpl", kelas: "XII RPL 1" }),
    mk("Bima Arya Saputra", "bima.arya@siswa.cittclass.sch.id", "siswa123", "siswa", 96, { nis: "2220014", jurusanId: "mj-tkj", kelas: "XI TKJ 2" }),
    mk("Citra Maharani", "citra.maharani@siswa.cittclass.sch.id", "siswa123", "siswa", 118, { nis: "2210032", jurusanId: "mj-dkv", kelas: "XII DKV 1" }),
    mk("Dimas Prasetyo", "dimas.prasetyo@siswa.cittclass.sch.id", "siswa123", "siswa", 92, { nis: "2230007", jurusanId: "mj-akl", kelas: "XI AKL 1" }),
    mk("Eka Wijaya", "eka.wijaya@siswa.cittclass.sch.id", "siswa123", "siswa", 117, { nis: "2210002", jurusanId: "mj-rpl", kelas: "XII RPL 2" }),
    mk("Farah Nabila", "farah.nabila@siswa.cittclass.sch.id", "siswa123", "siswa", 40, { nis: "2240019", jurusanId: "mj-otkp", kelas: "X OTKP 1" }),
    mk("Gilang Ramadhan", "gilang.ramadhan@siswa.cittclass.sch.id", "siswa123", "siswa", 88, { nis: "2250003", jurusanId: "mj-tbs", kelas: "XI TBS 1" }),
    mk("Hana Salsabila", "hana.salsabila@siswa.cittclass.sch.id", "siswa123", "siswa", 38, { nis: "2240041", jurusanId: "mj-rpl", kelas: "X RPL 1" }),
    mk("Ibrahim Musa", "ibrahim.musa@siswa.cittclass.sch.id", "siswa123", "siswa", 115, { nis: "2220006", jurusanId: "mj-tkj", kelas: "XII TKJ 1" }),
    mk("Joko Anugrah", "joko.anugrah@siswa.cittclass.sch.id", "siswa123", "siswa", 85, { nis: "2230028", jurusanId: "mj-dkv", kelas: "XI DKV 2" }),
    mk("Kirana Dewi Lestari", "kirana.lestari@siswa.cittclass.sch.id", "siswa123", "siswa", 112, { nis: "2230011", jurusanId: "mj-akl", kelas: "XII AKL 2" }),
    mk("Louis Ardiansyah", "louis.ardiansyah@siswa.cittclass.sch.id", "siswa123", "siswa", 0, { nis: "2220033", jurusanId: "mj-tkj", kelas: "X TKJ 1", createdAt: Date.now() - 26 * 60000 }),
    mk("Naufal Hakim", "naufal.hakim@siswa.cittclass.sch.id", "siswa123", "siswa", 108, { nis: "2240012", jurusanId: "mj-otkp", kelas: "XII OTKP 2" }),
    mk("Olivia Zahra", "olivia.zahra@siswa.cittclass.sch.id", "siswa123", "siswa", 84, { nis: "2210005", jurusanId: "mj-rpl", kelas: "XI RPL 1", status: "nonaktif" }),
  ];
  const mkAct = (kind: ActivityKind, action: string, target: string | undefined, ts: number): Activity =>
    ({ id: uid("a"), kind, action, target, ts, actor: "Administrator Cittclass" });
  const activities: Activity[] = [
    mkAct("sesi", "Masuk ke panel admin", undefined, Date.now() - 4 * 60000),
    mkAct("akun", "Menambahkan akun siswa", "Louis Ardiansyah", Date.now() - 26 * 60000),
    mkAct("mapel", "Memperbarui daftar mapel", "Hendra Gunawan, S.Kom.", Date.now() - 2 * 3600000),
    mkAct("akun", "Menonaktifkan akun siswa", "Olivia Zahra", Date.now() - 3 * 3600000),
    mkAct("jurusan", "Menambahkan jurusan", "Teknik Bisnis Sepeda Motor", daysAgo(1, 16)),
    mkAct("sesi", "Keluar dari panel admin", undefined, daysAgo(1, 17)),
    mkAct("akun", "Menambahkan akun guru", "Dewi Sartika, S.Pd.", daysAgo(1, 10)),
    mkAct("akun", "Menghapus akun siswa", "Rian Hidayat", daysAgo(3, 9)),
  ];
  const classes: SchoolClass[] = [
    { id: "cl-xii-rpl-1", name: "XII RPL 1", level: "XII", majorId: "mj-rpl", homeroom: "Hendra Gunawan, S.Kom.", year: "2026/2027", status: "aktif" },
    { id: "cl-xii-rpl-2", name: "XII RPL 2", level: "XII", majorId: "mj-rpl", homeroom: "Ratna Kusuma Dewi, S.Pd.", year: "2026/2027", status: "aktif" },
    { id: "cl-xi-rpl-1", name: "XI RPL 1", level: "XI", majorId: "mj-rpl", homeroom: "Hendra Gunawan, S.Kom.", year: "2026/2027", status: "aktif" },
    { id: "cl-xi-tkj-2", name: "XI TKJ 2", level: "XI", majorId: "mj-tkj", homeroom: "Slamat Riadi, S.T.", year: "2026/2027", status: "aktif" },
    { id: "cl-xii-dkv-1", name: "XII DKV 1", level: "XII", majorId: "mj-dkv", homeroom: "Bagus Wicaksono, S.Ds.", year: "2026/2027", status: "aktif" },
    { id: "cl-xi-akl-1", name: "XI AKL 1", level: "XI", majorId: "mj-akl", homeroom: "Sri Wahyuni, S.E.", year: "2026/2027", status: "aktif" },
  ];
  return { users, majors, classes, activities };
}

/* ---------------- Ikon (stroke SVG) ---------------- */
const ICONS: Record<string, ReactNode> = {
  home: <><path d="m3 9.4 9-6.9 9 6.9V20a1.4 1.4 0 0 1-1.4 1.4H4.4A1.4 1.4 0 0 1 3 20Z" /><path d="M9.5 21.3v-7.6h5v7.6" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  userPlus: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><line x1="19" y1="8" x2="19" y2="14" /><line x1="22" y1="11" x2="16" y2="11" /></>,
  layers: <><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></>,
  cap: <><path d="M22 10 12 5 2 10l10 5 10-5z" /><path d="M6 12.5V17c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5" /><path d="M22 10v6" /></>,
  book: <><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" /><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" /></>,
  activity: <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />,
  search: <><circle cx="11" cy="11" r="7.5" /><line x1="21" y1="21" x2="16.5" y2="16.5" /></>,
  school: <><path d="M5 3 1 7.5v10l4 3.5 4-3.5v-10Z" /><path d="m9 22.5-4-3.5" /><path d="M12 3v18" /><path d="m19 22.5-4-3.5" /><path d="M19 7.5v10l4 3.5 4-3.5v-10Z" /></>,
  userCheck: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m22 15-5 5" /><path d="m18 12 3 3" /></>,
  pencil: <path d="M17 3a2.83 2.83 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />,
  trash: <><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><line x1="10" y1="11" x2="10" y2="17" /><line x1="14" y1="11" x2="14" y2="17" /></>,
  x: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
  plus: <><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></>,
  check: <polyline points="20 6 9 17 4 12" />,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M17.94 17.94A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a17.6 17.6 0 0 1 5.06-5.94" /><path d="M9.9 4.74A9.9 9.9 0 0 1 12 4.5c6.5 0 10 7 10 7a17.7 17.7 0 0 1-2.16 3.19" /><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" /><line x1="2" y1="2" x2="22" y2="22" /></>,
  arrowRight: <><line x1="4" y1="12" x2="19" y2="12" /><polyline points="13 6 19 12 13 18" /></>,
  key: <><path d="m21 2-2 2" /><path d="m15.5 7.5 3 3L22 7l-3-3z" /><path d="m15.5 7.5-6.09 6.09a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78Z" /></>,
  info: <><circle cx="12" cy="12" r="9.5" /><line x1="12" y1="16" x2="12" y2="11" /><line x1="12" y1="8" x2="12.01" y2="8" /></>,
  upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></>,
};
function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name] ?? null}
    </svg>
  );
}

/* ---------------- Styles ---------------- */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600&display=swap');

#cc-root, #cc-root *{ box-sizing:border-box; margin:0; padding:0; }
#cc-root{
  --paper:#0F0920; --paper2:#ffffff; --paper3:#25234A; --line:#25234A;
  --ink:#FFFFFF; --ink-soft:#9FADEB; --cream:#ffffff;
  --green:#FFFFFF; --green-deep:#9FADEB; --terra:#9FADEB; --ochre:#9FADEB; --brown:#FFFFFF;
  font-family:'Inter',sans-serif; background:var(--paper); color:var(--ink);
  min-height:100vh; font-size:15px; line-height:1.5; -webkit-font-smoothing:antialiased;
}
#cc-root ::selection{ background:var(--green); color:var(--cream); }
#cc-root button{ font-family:inherit; color:inherit; background:none; border:none; cursor:pointer; font-size:inherit; }
#cc-root input,#cc-root select{ font-family:inherit; }
#cc-root ul{ list-style:none; }
#cc-root .mono{ font-family:'IBM Plex Mono',monospace !important; }
#cc-root :focus-visible{ outline:2.5px solid var(--green); outline-offset:2px; border-radius:4px; }
#cc-root ::-webkit-scrollbar{ width:10px; height:10px; }
#cc-root ::-webkit-scrollbar-thumb{ background:#9FADEB; border-radius:99px; border:2.5px solid var(--paper); }
#cc-root ::-webkit-scrollbar-track{ background:transparent; }

/* --- splash --- */
#cc-root .cc-splash{ min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; }
#cc-root .cc-splash .cc-mark{ animation:cc-pulse 1.2s ease-in-out infinite; }
@keyframes cc-pulse{ 0%,100%{opacity:.4} 50%{opacity:1} }
#cc-root .cc-mark{ width:40px; height:40px; border:1.8px solid currentColor; border-radius:9px; display:inline-flex; align-items:center; justify-content:center; font-family:'Inter',sans-serif; font-style:normal; font-weight:700; font-size:20px; flex:none; }

/* --- login --- */
#cc-root .cc-login{ min-height:100vh; display:grid; grid-template-columns:1.15fr 1fr; }
#cc-root .cc-login-left{ background:var(--green-deep); color:var(--cream); padding:38px 46px; display:flex; flex-direction:column; overflow:hidden; }
#cc-root .cc-login-brand{ display:flex; align-items:center; gap:12px; }
#cc-root .cc-login-brand strong{ font-family:'Fraunces',serif; font-size:21px; font-weight:600; }
#cc-root .cc-login-brand strong em{ font-style:italic; font-weight:500; }
#cc-root .cc-login-brand span{ margin-left:auto; font-family:'IBM Plex Mono',monospace; font-size:10.5px; letter-spacing:.14em; text-transform:uppercase; opacity:.7; border:1px solid rgba(159, 173, 235, .4); padding:5px 10px; border-radius:999px; }
#cc-root .cc-login-clock{ margin-top:auto; padding:30px 0 6px; }
#cc-root .cc-login-time{ font-family:'IBM Plex Mono',monospace; font-weight:500; font-size:clamp(52px,6.5vw,82px); line-height:1; letter-spacing:-.02em; }
#cc-root .cc-login-time small{ font-size:.38em; opacity:.55; font-weight:400; }
#cc-root .cc-login-date{ margin-top:12px; font-size:15px; opacity:.88; }
#cc-root .cc-login-day{ margin-top:7px; font-family:'IBM Plex Mono',monospace; font-size:11px; letter-spacing:.12em; text-transform:uppercase; color:#A7D8FF; }
#cc-root .cc-login-quote{ margin-top:26px; max-width:430px; border-left:2px solid rgba(159, 173, 235, .35); padding-left:14px; font-size:13.5px; line-height:1.7; opacity:.8; }
#cc-root .cc-marquee{ margin-top:34px; border-top:1px solid rgba(159, 173, 235, .22); padding-top:14px; overflow:hidden; white-space:nowrap; }
#cc-root .cc-marquee-track{ display:inline-flex; animation:cc-marquee 26s linear infinite; }
#cc-root .cc-marquee-track span{ flex:none; font-family:'IBM Plex Mono',monospace; font-size:10.5px; letter-spacing:.22em; text-transform:uppercase; opacity:.55; }
@keyframes cc-marquee{ from{transform:translateX(0)} to{transform:translateX(-50%)} }
#cc-root .cc-login-right{ display:flex; align-items:center; justify-content:center; padding:48px 30px; }
#cc-root .cc-login-form{ width:100%; max-width:396px; }
#cc-root .cc-kicker{ display:flex; align-items:center; gap:12px; font-family:'IBM Plex Mono',monospace; font-size:10.5px; letter-spacing:.16em; text-transform:uppercase; color:var(--ink-soft); }
#cc-root .cc-kicker::after{ content:""; flex:1; height:1px; background:var(--line); }
#cc-root .cc-login-form h1{ font-family:'Fraunces',serif; font-weight:600; font-size:34px; line-height:1.15; margin:14px 0 8px; letter-spacing:-.01em; }
#cc-root .cc-login-form h1 em{ font-style:italic; font-weight:500; }
#cc-root .cc-login-sub{ color:var(--ink-soft); font-size:14px; margin-bottom:24px; }
#cc-root .cc-login-foot{ margin-top:24px; text-align:center; font-size:11.5px; color:var(--ink-soft); }

/* --- form umum --- */
#cc-root .cc-field{ margin-bottom:15px; }
#cc-root .cc-label{ display:block; font-family:'IBM Plex Mono',monospace; font-size:10.5px; font-weight:600; letter-spacing:.12em; text-transform:uppercase; color:var(--ink-soft); margin-bottom:7px; }
#cc-root .cc-input,#cc-root .cc-select{ width:100%; background:#25234A; border:1.5px solid var(--ink); border-radius:9px; padding:10px 13px; font-size:14px; font-weight:500; color:var(--ink); transition:box-shadow .15s,border-color .15s; }
#cc-root .cc-input::placeholder{ color:#9FADEB; font-weight:400; }
#cc-root .cc-input:focus,#cc-root .cc-select:focus{ outline:none; border-color:var(--green); box-shadow:3px 3px 0 rgba(159, 173, 235, .28); }
#cc-root .cc-select{ appearance:none; -webkit-appearance:none; padding-right:34px; cursor:pointer;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%239FADEB' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
  background-repeat:no-repeat; background-position:right 11px center; }
#cc-root .cc-pass{ position:relative; }
#cc-root .cc-pass .cc-input{ padding-right:44px; }
#cc-root .cc-pass > button{ position:absolute; right:6px; top:50%; transform:translateY(-50%); width:30px; height:30px; display:flex; align-items:center; justify-content:center; border-radius:7px; color:var(--ink-soft); }
#cc-root .cc-pass > button:hover{ background:var(--paper3); color:var(--ink); }
#cc-root .cc-minibtn{ display:inline-flex; align-items:center; gap:6px; font-family:'IBM Plex Mono',monospace; font-size:10.5px; letter-spacing:.06em; text-transform:uppercase; color:var(--green); font-weight:600; margin-top:7px; }
#cc-root .cc-minibtn:hover{ text-decoration:underline; text-underline-offset:3px; }
#cc-root .cc-err{ display:flex; gap:9px; align-items:flex-start; background:#25234A; border:1.2px solid var(--terra); color:#A7D8FF; border-radius:9px; padding:10px 12px; font-size:13px; margin-bottom:16px; }
#cc-root .cc-err svg{ flex:none; margin-top:2px; }
#cc-root .cc-ferr{ font-size:11.5px; color:#A7D8FF; margin-top:5px; font-weight:500; }
#cc-root .cc-input.bad,#cc-root .cc-select.bad{ border-color:var(--terra); }
#cc-root .cc-subnote{ background:var(--paper3); border:1px dashed var(--ink-soft); border-radius:9px; padding:9px 12px; font-size:12px; color:var(--ink-soft); display:flex; gap:8px; align-items:flex-start; }
#cc-root .cc-seg{ display:inline-flex; border:1.5px solid var(--ink); border-radius:9px; overflow:hidden; background:#25234A; }
#cc-root .cc-seg button{ padding:8px 16px; font-size:12.5px; font-weight:600; color:var(--ink-soft); transition:all .13s; }
#cc-root .cc-seg button.on{ background:var(--ink); color:var(--cream); }

/* --- tombol --- */
#cc-root .cc-btn{ display:inline-flex; align-items:center; gap:8px; font-size:13.5px; font-weight:600; padding:10px 17px; border:1.5px solid var(--ink); border-radius:9px; background:#25234A; color:var(--ink); transition:transform .12s,box-shadow .12s,background .15s; white-space:nowrap; }
#cc-root .cc-btn:hover{ transform:translate(1px,1px); box-shadow:2px 2px 0 var(--ink); }
#cc-root .cc-btn:active{ transform:translate(3px,3px); box-shadow:0 0 0 var(--ink); }
#cc-root .cc-btn-primary{ background:var(--green); color:var(--cream); box-shadow:3px 3px 0 var(--ink); }
#cc-root .cc-btn-danger{ background:var(--terra); color:#25234A; box-shadow:3px 3px 0 var(--ink); }
#cc-root .cc-btn-ghost{ background:transparent; border-color:rgba(159, 173, 235, .35); }
#cc-root .cc-btn-danger-ghost{ background:transparent; border-color:rgba(159, 173, 235, .5); color:var(--terra); }
#cc-root .cc-btn-danger-ghost:hover{ box-shadow:2px 2px 0 rgba(159, 173, 235, .35); }
#cc-root .cc-btn:disabled{ opacity:.5; cursor:not-allowed; transform:none; box-shadow:none; }
#cc-root .cc-iconbtn{ width:31px; height:31px; display:inline-flex; align-items:center; justify-content:center; border-radius:8px; color:var(--ink-soft); transition:all .13s; flex:none; }
#cc-root .cc-iconbtn:hover{ color:var(--cream); background:var(--ink); }
#cc-root .cc-iconbtn.green:hover{ background:var(--green); }
#cc-root .cc-iconbtn.danger:hover{ background:var(--terra); }
#cc-root .cc-iconbtn:disabled{ opacity:.3; cursor:not-allowed; }
#cc-root .cc-linkbtn{ display:inline-flex; align-items:center; gap:7px; font-size:12.5px; font-weight:600; color:var(--green); }
#cc-root .cc-linkbtn:hover{ text-decoration:underline; text-underline-offset:3px; }

/* --- shell --- */
#cc-root .cc-app{ display:grid; grid-template-columns:240px minmax(0,1fr); min-height:100vh; }
#cc-root .cc-side{ background:var(--green-deep); color:var(--cream); position:sticky; top:0; height:100vh; display:flex; flex-direction:column; padding:22px 15px 18px; overflow-y:auto; }
#cc-root .cc-side-brand{ display:flex; align-items:center; gap:11px; padding:2px 6px 18px; border-bottom:1px solid rgba(159, 173, 235, .18); }
#cc-root .cc-side-brand .cc-mark{ width:36px; height:36px; font-size:18px; }
#cc-root .cc-side-brand strong{ display:block; font-family:'Fraunces',serif; font-size:18.5px; font-weight:600; line-height:1.1; }
#cc-root .cc-side-brand strong em{ font-style:italic; font-weight:500; }
#cc-root .cc-side-brand small{ display:block; font-family:'IBM Plex Mono',monospace; font-size:9.5px; letter-spacing:.18em; text-transform:uppercase; opacity:.6; margin-top:3px; }
#cc-root .cc-nav{ margin-top:16px; display:flex; flex-direction:column; gap:3px; flex:1; }
#cc-root .cc-nav-label{ font-family:'IBM Plex Mono',monospace; font-size:9.5px; letter-spacing:.2em; text-transform:uppercase; opacity:.45; padding:0 10px 8px; }
#cc-root .cc-nav-item{ display:flex; align-items:center; gap:10px; width:100%; padding:10px 11px; border-radius:9px; font-size:13.5px; font-weight:500; color:rgba(159, 173, 235, .78); transition:background .13s,color .13s; text-align:left; }
#cc-root .cc-nav-item .cc-no{ font-family:'IBM Plex Mono',monospace; font-size:10px; opacity:.5; width:18px; flex:none; }
#cc-root .cc-nav-item svg{ flex:none; opacity:.85; }
#cc-root .cc-nav-item:hover{ background:rgba(159, 173, 235, .09); color:var(--cream); }
#cc-root .cc-nav-item.on{ background:var(--cream); color:var(--ink); font-weight:600; }
#cc-root .cc-nav-count{ margin-left:auto; font-family:'IBM Plex Mono',monospace; font-size:10px; background:rgba(159, 173, 235, .14); border-radius:999px; padding:2px 7px; }
#cc-root .cc-nav-item.on .cc-nav-count{ background:rgba(159, 173, 235, .12); }
#cc-root .cc-side-user{ border-top:1px solid rgba(159, 173, 235, .18); padding-top:14px; margin-top:14px; display:flex; align-items:center; gap:10px; }
#cc-root .cc-side-user .cc-who{ min-width:0; flex:1; }
#cc-root .cc-side-user .cc-who b{ display:block; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
#cc-root .cc-side-user .cc-who span{ font-family:'IBM Plex Mono',monospace; font-size:10px; letter-spacing:.1em; text-transform:uppercase; opacity:.6; }
#cc-root .cc-side-exit{ width:34px; height:34px; border-radius:8px; display:flex; align-items:center; justify-content:center; color:rgba(159, 173, 235, .75); border:1px solid rgba(159, 173, 235, .25); flex:none; transition:all .13s; }
#cc-root .cc-side-exit:hover{ background:var(--terra); border-color:var(--terra); color:#ffffff; }
#cc-root .cc-main{ display:flex; flex-direction:column; min-width:0; }
#cc-root .cc-topbar{ display:flex; align-items:flex-end; justify-content:space-between; gap:16px; padding:22px 36px 18px; border-bottom:1.5px solid var(--ink); background:var(--paper); position:sticky; top:0; z-index:10; }
#cc-root .cc-topbar .cc-crumb{ font-family:'IBM Plex Mono',monospace; font-size:10px; letter-spacing:.18em; text-transform:uppercase; color:var(--ink-soft); }
#cc-root .cc-topbar h2{ font-family:'Fraunces',serif; font-size:25px; font-weight:600; letter-spacing:-.01em; line-height:1.15; margin-top:3px; }
#cc-root .cc-topbar h2 em{ font-style:italic; font-weight:500; }
#cc-root .cc-topbar .cc-clock{ text-align:right; font-family:'IBM Plex Mono',monospace; font-size:12px; color:var(--ink-soft); line-height:1.6; }
#cc-root .cc-topbar .cc-clock b{ display:block; font-size:16px; color:var(--ink); font-weight:600; }
#cc-root .cc-content{ padding:30px 36px 70px; width:100%; max-width:1148px; animation:cc-rise .28s ease; }
@keyframes cc-rise{ from{opacity:0; transform:translateY(8px)} to{opacity:1; transform:none} }

/* --- panel --- */
#cc-root .cc-panel{ background:var(--paper2); border:1.5px solid var(--ink); border-radius:13px; box-shadow:5px 5px 0 var(--paper3); }
#cc-root .cc-panel-head{ display:flex; align-items:center; gap:12px; padding:15px 20px; border-bottom:1.5px solid var(--ink); flex-wrap:wrap; }
#cc-root .cc-panel-head h3{ font-family:'Fraunces',serif; font-size:18px; font-weight:600; }
#cc-root .cc-panel-head h3 em{ font-style:italic; font-weight:500; }
#cc-root .cc-spacer{ flex:1; }
#cc-root .cc-panel-foot{ padding:10px 20px; border-top:1px solid var(--line); }

/* --- beranda --- */
#cc-root .cc-greet h1{ font-family:'Fraunces',serif; font-size:clamp(28px,3.4vw,40px); font-weight:600; letter-spacing:-.015em; line-height:1.12; }
#cc-root .cc-greet h1 em{ font-style:italic; font-weight:500; }
#cc-root .cc-greet p{ color:var(--ink-soft); margin-top:8px; font-size:14.5px; max-width:620px; }
#cc-root .cc-greet p button{ color:var(--green); font-weight:600; text-decoration:underline; text-underline-offset:3px; }
#cc-root .cc-stats{ display:grid; grid-template-columns:repeat(3,1fr); margin-top:22px; border:1.5px solid var(--ink); border-radius:13px; background:var(--paper2); box-shadow:5px 5px 0 var(--paper3); overflow:hidden; }
#cc-root .cc-stat{ padding:20px 22px; border-left:1.5px solid var(--ink); }
#cc-root .cc-stat:nth-child(3n+1){ border-left:none; }
#cc-root .cc-stat:nth-child(n+4){ border-top:1.5px solid var(--ink); }
#cc-root .cc-stat small{ display:block; font-family:'IBM Plex Mono',monospace; font-size:10px; letter-spacing:.16em; text-transform:uppercase; color:var(--ink-soft); }
#cc-root .cc-stat b{ display:block; font-family:'Fraunces',serif; font-size:clamp(34px,3.2vw,46px); font-weight:600; line-height:1.15; margin-top:6px; letter-spacing:-.02em; }
#cc-root .cc-stat span{ display:block; font-size:11.5px; color:var(--ink-soft); margin-top:2px; }
#cc-root .cc-stat span em{ font-style:normal; color:var(--green); font-weight:600; }
#cc-root .cc-home-grid{ display:grid; grid-template-columns:1.4fr 1fr; gap:26px; margin-top:30px; align-items:start; }
#cc-root .cc-stack{ display:flex; flex-direction:column; gap:26px; }
#cc-root .cc-acts{ padding:8px 20px 14px; }
#cc-root .cc-act{ position:relative; padding:10px 0 12px 24px; border-left:1.5px solid var(--line); margin-left:4px; }
#cc-root .cc-act:last-child{ border-left-color:transparent; }
#cc-root .cc-act-dot{ position:absolute; left:-5.5px; top:16px; width:9px; height:9px; border-radius:50%; border:2px solid var(--paper2); }
#cc-root .cc-act p{ font-size:13.5px; }
#cc-root .cc-act p strong{ font-weight:600; }
#cc-root .cc-act small{ display:block; font-family:'IBM Plex Mono',monospace; font-size:10.5px; color:var(--ink-soft); margin-top:3px; }
#cc-root .cc-chips{ display:flex; gap:6px; flex-wrap:wrap; }
#cc-root .cc-chipf{ font-family:'IBM Plex Mono',monospace; font-size:10.5px; letter-spacing:.06em; padding:4px 11px; border:1.2px solid var(--line); border-radius:999px; color:var(--ink-soft); transition:all .13s; }
#cc-root .cc-chipf:hover{ border-color:var(--ink); color:var(--ink); }
#cc-root .cc-chipf.on{ background:var(--ink); border-color:var(--ink); color:var(--cream); }
#cc-root .cc-dist{ padding:16px 20px 18px; display:flex; flex-direction:column; gap:13px; }
#cc-root .cc-dist-row{ display:grid; grid-template-columns:92px 1fr 30px; align-items:center; gap:10px; }
#cc-root .cc-dist-row small{ font-family:'IBM Plex Mono',monospace; font-size:10.5px; letter-spacing:.08em; text-transform:uppercase; color:var(--ink-soft); }
#cc-root .cc-dist-track{ height:11px; border:1px solid rgba(159, 173, 235, .28); border-radius:99px; background:#25234A; overflow:hidden; }
#cc-root .cc-dist-fill{ height:100%; border-radius:99px; min-width:4px; transition:width .5s cubic-bezier(.22,1,.36,1); }
#cc-root .cc-dist-row b{ font-family:'IBM Plex Mono',monospace; font-size:12px; text-align:right; }
#cc-root .cc-quick{ padding:6px 8px; }
#cc-root .cc-quick button{ display:flex; align-items:center; gap:12px; width:100%; padding:12px 12px; font-size:13.5px; font-weight:500; text-align:left; transition:all .14s; border-bottom:1px solid var(--line); }
#cc-root .cc-quick button:last-child{ border-bottom:none; }
#cc-root .cc-quick button svg:first-child{ color:var(--green); }
#cc-root .cc-quick button .cc-go{ margin-left:auto; opacity:0; transform:translateX(-4px); transition:all .14s; }
#cc-root .cc-quick button:hover{ background:var(--ink); color:var(--cream); padding-left:17px; }
#cc-root .cc-quick button:hover svg:first-child{ color:var(--cream); }
#cc-root .cc-quick button:hover .cc-go{ opacity:1; transform:none; }

/* --- toolbar & tabel --- */
#cc-root .cc-toolbar{ display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:16px; }
#cc-root .cc-tspacer{ flex:1; }
#cc-root .cc-search{ position:relative; width:270px; max-width:100%; }
#cc-root .cc-search svg{ position:absolute; left:11px; top:50%; transform:translateY(-50%); color:var(--ink-soft); pointer-events:none; }
#cc-root .cc-search .cc-input{ padding-left:36px; }
#cc-root .cc-count{ font-family:'IBM Plex Mono',monospace; font-size:11px; color:var(--ink-soft); margin-bottom:10px; }
#cc-root .cc-twrap{ border:1.5px solid var(--ink); border-radius:13px; background:var(--paper2); overflow-x:auto; box-shadow:5px 5px 0 var(--paper3); }
#cc-root .cc-twrap table{ width:100%; border-collapse:collapse; min-width:620px; }
#cc-root .cc-twrap th{ background:var(--ink); color:var(--cream); font-family:'IBM Plex Mono',monospace; font-size:10px; font-weight:500; letter-spacing:.14em; text-transform:uppercase; text-align:left; padding:11px 16px; }
#cc-root .cc-twrap td{ padding:12px 16px; border-top:1px solid var(--line); font-size:13.5px; vertical-align:middle; }
#cc-root .cc-twrap tbody tr{ transition:background .12s; }
#cc-root .cc-twrap tbody tr:hover{ background:#25234A; }
#cc-root .cc-cell-user{ display:flex; align-items:center; gap:11px; min-width:0; }
#cc-root .cc-cell-user .cc-u{ min-width:0; }
#cc-root .cc-cell-user .cc-u b{ display:block; font-weight:600; font-size:13.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
#cc-root .cc-cell-user .cc-u span{ display:block; font-family:'IBM Plex Mono',monospace; font-size:11px; color:var(--ink-soft); }
#cc-root .cc-td-actions{ white-space:nowrap; text-align:right; }
#cc-root .cc-td-actions .cc-iconbtn{ margin-left:4px; }
#cc-root .cc-empty{ padding:46px 20px; text-align:center; color:var(--ink-soft); }
#cc-root .cc-empty svg{ opacity:.35; margin-bottom:10px; }
#cc-root .cc-empty b{ display:block; color:var(--ink); font-size:15px; font-weight:600; }
#cc-root .cc-empty p{ font-size:13px; margin-top:3px; }

/* --- badge & avatar --- */
#cc-root .cc-ava{ border-radius:9px; display:inline-flex; align-items:center; justify-content:center; font-weight:700; color:#25234A; flex:none; letter-spacing:.02em; }
#cc-root .cc-badge{ display:inline-flex; align-items:center; gap:6px; font-size:11.5px; font-weight:600; border-radius:999px; padding:3px 10px; border:1px solid transparent; white-space:nowrap; }
#cc-root .cc-role-admin{ background:var(--ink); color:var(--cream); }
#cc-root .cc-role-guru{ background:#25234A; color:#A7D8FF; border-color:rgba(159, 173, 235, .3); }
#cc-root .cc-role-siswa{ background:#25234A; color:#9FADEB; border-color:rgba(159, 173, 235, .3); }
#cc-root .cc-role-kepsek{ background:#25234A; color:#A7D8FF; border-color:rgba(159, 173, 235, .3); }
#cc-root .cc-role-kurikulum{ background:#25234A; color:#9FADEB; border-color:rgba(159, 173, 235, .3); }
#cc-root .cc-status{ display:inline-flex; align-items:center; gap:7px; font-size:12.5px; font-weight:600; white-space:nowrap; }
#cc-root .cc-status i{ width:7px; height:7px; border-radius:50%; }
#cc-root .cc-status.ok{ color:var(--green); }
#cc-root .cc-status.ok i{ background:var(--green); }
#cc-root .cc-status.off{ color:#A7D8FF; }
#cc-root .cc-status.off i{ background:#A7D8FF; }
#cc-root .cc-mj-chip{ font-family:'IBM Plex Mono',monospace; font-size:10.5px; font-weight:600; border:1.2px solid var(--ink); border-radius:7px; padding:3px 8px; background:var(--paper3); white-space:nowrap; }

/* --- modal --- */
#cc-root .cc-overlay{ position:fixed; inset:0; background:rgba(159, 173, 235, .55); display:flex; align-items:center; justify-content:center; padding:22px; z-index:90; animation:cc-fade .16s; }
@keyframes cc-fade{ from{opacity:0} }
#cc-root .cc-modal{ background:var(--paper2); border:1.5px solid var(--ink); border-radius:15px; width:100%; box-shadow:8px 8px 0 rgba(159, 173, 235, .8); animation:cc-pop .2s cubic-bezier(.21,1.02,.55,1.1); max-height:calc(100vh - 44px); display:flex; flex-direction:column; }
@keyframes cc-pop{ from{opacity:0; transform:translateY(14px) scale(.97)} }
#cc-root .cc-modal-head{ display:flex; align-items:flex-start; gap:14px; padding:18px 22px; border-bottom:1.5px solid var(--ink); }
#cc-root .cc-modal-head > div{ flex:1; }
#cc-root .cc-modal-head h3{ font-family:'Fraunces',serif; font-size:20px; font-weight:600; }
#cc-root .cc-modal-head p{ font-size:12.5px; color:var(--ink-soft); margin-top:2px; }
#cc-root .cc-modal-body{ padding:20px 22px; overflow-y:auto; }
#cc-root .cc-modal-foot{ padding:15px 22px; border-top:1px solid var(--line); display:flex; justify-content:flex-end; gap:10px; }
#cc-root .cc-fgrid{ display:grid; grid-template-columns:1fr 1fr; gap:14px 16px; }
#cc-root .cc-span2{ grid-column:span 2; }
#cc-root .cc-confirm-msg{ font-size:14px; line-height:1.65; color:var(--ink-soft); }
#cc-root .cc-confirm-msg strong{ color:var(--ink); }

/* --- jurusan & guru --- */
#cc-root .cc-two{ display:grid; grid-template-columns:340px minmax(0,1fr); gap:26px; align-items:start; }
#cc-root .cc-mj-list{ padding:10px; display:flex; flex-direction:column; gap:4px; }
#cc-root .cc-mj-item{ display:flex; align-items:center; gap:12px; padding:11px 12px; border-radius:9px; border:1.2px solid transparent; transition:all .13s; cursor:pointer; }
#cc-root .cc-mj-item:hover{ background:#25234A; }
#cc-root .cc-mj-item.on{ border-color:var(--ink); background:#25234A; box-shadow:3px 3px 0 var(--paper3); }
#cc-root .cc-mj-code{ font-family:'IBM Plex Mono',monospace; font-size:11px; font-weight:600; border:1.2px solid var(--ink); border-radius:7px; padding:5px 8px; background:var(--paper2); flex:none; min-width:46px; text-align:center; }
#cc-root .cc-mj-info{ min-width:0; flex:1; }
#cc-root .cc-mj-info b{ display:block; font-size:13.5px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
#cc-root .cc-mj-info span{ font-family:'IBM Plex Mono',monospace; font-size:10.5px; color:var(--ink-soft); }
#cc-root .cc-tch-list{ padding:10px 10px 12px; display:flex; flex-direction:column; gap:4px; max-height:540px; overflow-y:auto; }
#cc-root .cc-tch-item{ display:flex; align-items:center; gap:11px; padding:10px 11px; border-radius:9px; border:1.2px solid transparent; cursor:pointer; transition:all .13s; }
#cc-root .cc-tch-item:hover{ background:#25234A; }
#cc-root .cc-tch-item.on{ border-color:var(--ink); background:#25234A; box-shadow:3px 3px 0 var(--paper3); }
#cc-root .cc-tch-info{ min-width:0; }
#cc-root .cc-tch-info b{ display:block; font-size:13.5px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
#cc-root .cc-tch-info span{ font-family:'IBM Plex Mono',monospace; font-size:10.5px; color:var(--ink-soft); }
#cc-root .cc-tch-detail-head{ display:flex; align-items:center; gap:16px; padding:20px 22px; border-bottom:1.5px solid var(--ink); flex-wrap:wrap; }
#cc-root .cc-tch-name h3{ font-family:'Fraunces',serif; font-size:22px; font-weight:600; }
#cc-root .cc-tch-name p{ font-family:'IBM Plex Mono',monospace; font-size:11.5px; color:var(--ink-soft); margin-top:3px; }
#cc-root .cc-subjects{ padding:18px 22px 22px; }
#cc-root .cc-subjects h4{ font-family:'IBM Plex Mono',monospace; font-size:10.5px; letter-spacing:.14em; text-transform:uppercase; color:var(--ink-soft); margin-bottom:12px; }
#cc-root .cc-chiplist{ display:flex; gap:8px; flex-wrap:wrap; margin-bottom:16px; }
#cc-root .cc-chip{ display:inline-flex; align-items:center; gap:7px; background:#25234A; border:1.3px solid var(--ink); border-radius:999px; padding:5px 6px 5px 13px; font-size:12.5px; font-weight:600; }
#cc-root .cc-chip button{ width:19px; height:19px; border-radius:50%; display:flex; align-items:center; justify-content:center; color:var(--ink-soft); transition:all .12s; }
#cc-root .cc-chip button:hover{ background:var(--terra); color:#ffffff; }
#cc-root .cc-addsub{ display:flex; gap:9px; flex-wrap:wrap; }
#cc-root .cc-addsub .cc-input{ flex:1; min-width:180px; width:auto; }

/* --- aktivitas --- */
#cc-root .cc-day{ display:flex; align-items:center; gap:12px; margin:20px 0 4px; }
#cc-root .cc-day b{ font-family:'IBM Plex Mono',monospace; font-size:10.5px; letter-spacing:.16em; text-transform:uppercase; color:var(--ink-soft); font-weight:600; }
#cc-root .cc-day::after{ content:""; flex:1; height:1px; background:var(--line); }

/* --- demo box login --- */
#cc-root .cc-demo{ margin-top:22px; border:1.5px dashed var(--ink-soft); border-radius:10px; padding:12px 14px; display:flex; align-items:center; gap:12px; font-family:'IBM Plex Mono',monospace; font-size:12px; color:var(--ink-soft); flex-wrap:wrap; }
#cc-root .cc-demo b{ color:var(--ink); font-weight:600; }
#cc-root .cc-demo button{ margin-left:auto; font-family:'IBM Plex Mono',monospace; font-size:11px; letter-spacing:.08em; text-transform:uppercase; text-decoration:underline; text-underline-offset:3px; color:var(--green); font-weight:600; }

#cc-root .cc-side{ background:#ffffff; border-right:1px solid var(--line); }
#cc-root .cc-topbar{ background:#ffffff; border-bottom:1px solid var(--line); }
#cc-root .cc-panel,#cc-root .cc-stats,#cc-root .cc-twrap{ background:#ffffff; border:1px solid var(--line); box-shadow:0 3px 14px rgba(4, 9, 16, .045); }
#cc-root .cc-page-head{ display:flex; align-items:center; justify-content:space-between; gap:14px; margin-bottom:15px; }
#cc-root .cc-form-grid{ display:grid; grid-template-columns:1fr 1fr; gap:12px; }
#cc-root .cc-btn-primary{ background:#A7D8FF; color:#ffffff; box-shadow:none; border-radius:9px; }
#cc-root .cc-nav-item.on{ background:#25234A; color:#A7D8FF; }
#cc-root .cc-login-left{ background:#FFFFFF; }
#cc-root .cc-login-right{ background:#25234A; }
#cc-root .cc-login-form .cc-btn-primary{ background:#A7D8FF; }

/* --- toast --- */
#cc-root .cc-toasts{ position:fixed; right:22px; bottom:22px; z-index:120; display:flex; flex-direction:column; gap:10px; }
#cc-root .cc-toast{ display:flex; align-items:flex-start; gap:10px; background:var(--ink); color:var(--cream); border-radius:11px; padding:12px 15px; max-width:370px; font-size:13px; box-shadow:5px 5px 0 rgba(159, 173, 235, .25); animation:cc-toast-in .25s cubic-bezier(.21,1.02,.55,1.2); }
#cc-root .cc-toast svg{ flex:none; margin-top:1px; }
#cc-root .cc-toast.ok svg{ color:#A7D8FF; }
#cc-root .cc-toast.err svg{ color:#9FADEB; }
@keyframes cc-toast-in{ from{opacity:0; transform:translateY(10px) scale(.96)} to{opacity:1; transform:none} }

/* --- responsif --- */
@media (max-width:960px){
  #cc-root .cc-login{ grid-template-columns:1fr; }
  #cc-root .cc-login-left{ padding:26px 24px 22px; }
  #cc-root .cc-login-clock{ margin-top:22px; padding-top:14px; }
  #cc-root .cc-app{ grid-template-columns:1fr; }
  #cc-root .cc-side{ position:sticky; top:0; height:auto; z-index:30; padding:14px; }
  #cc-root .cc-side-brand{ border-bottom:none; padding-bottom:10px; }
  #cc-root .cc-nav{ flex-direction:row; overflow-x:auto; margin-top:4px; gap:6px; }
  #cc-root .cc-nav-label,#cc-root .cc-side-user{ display:none; }
  #cc-root .cc-nav-item{ white-space:nowrap; padding:8px 12px; }
  #cc-root .cc-nav-item .cc-no{ display:none; }
  #cc-root .cc-topbar{ padding:16px 18px 14px; }
  #cc-root .cc-topbar h2{ font-size:21px; }
  #cc-root .cc-content{ padding:20px 18px 60px; }
  #cc-root .cc-home-grid,#cc-root .cc-two{ grid-template-columns:1fr; }
  #cc-root .cc-stats{ grid-template-columns:1fr 1fr; }
  #cc-root .cc-stat{ border-left:none; }
  #cc-root .cc-stat:nth-child(even){ border-left:1.5px solid var(--ink); }
  #cc-root .cc-stat:nth-child(n+3){ border-top:1.5px solid var(--ink); }
  #cc-root .cc-fgrid{ grid-template-columns:1fr; }
  #cc-root .cc-form-grid{ grid-template-columns:1fr; gap:0; }
  #cc-root .cc-span2{ grid-column:span 1; }
  #cc-root .cc-modal{ box-shadow:5px 5px 0 rgba(159, 173, 235, .8); }
}

/* ============================================================
   VISUAL REFRESH — Cittclass Admin
   Perubahan hanya pada presentasi visual; logika dan fitur tetap.
   ============================================================ */
#cc-root{
  --paper:#0F0920; --paper2:#ffffff; --paper3:#25234A; --line:#25234A;
  --ink:#FFFFFF; --ink-soft:#9FADEB; --cream:#ffffff;
  --green:#FFFFFF; --green-deep:#9FADEB; --terra:#9FADEB; --ochre:#9FADEB; --brown:#FFFFFF;
  background:var(--paper); color:var(--ink); font-size:14px;
}
#cc-root ::selection{background:#25234A;color:#FFFFFF}
#cc-root .cc-app{grid-template-columns:252px minmax(0,1fr);background:var(--paper)}
#cc-root .cc-side{background:#FFFFFF;color:#25234A;border:0;padding:25px 16px 20px;box-shadow:8px 0 28px rgba(4, 9, 16, .06)}
#cc-root .cc-side-brand{padding:0 8px 24px;border-bottom:1px solid rgba(37, 35, 74, .12);gap:12px}
#cc-root .cc-side-brand .cc-mark{border:0;border-radius:12px;background:linear-gradient(145deg,#A7D8FF,#A7D8FF);color:#ffffff;width:40px;height:40px;font-size:20px;box-shadow:0 7px 18px rgba(167, 216, 255, .3)}
#cc-root .cc-side-brand strong{font-family:'Inter',sans-serif;font-size:19px;font-weight:800;letter-spacing:-.04em}
#cc-root .cc-side-brand strong em{color:#25234A;font-style:normal}
#cc-root .cc-side-brand small{font-family:'Inter',sans-serif;font-size:10px;letter-spacing:.13em;color:#A7D8FF;opacity:1;margin-top:5px}
#cc-root .cc-nav{margin-top:25px;gap:6px}
#cc-root .cc-nav-label{font-family:'Inter',sans-serif;font-size:10px;letter-spacing:.13em;font-weight:700;color:#A7D8FF;opacity:1;padding:0 12px 10px}
#cc-root .cc-nav-item{padding:11px 12px;border-radius:10px;gap:11px;color:#25234A;font-size:13px;font-weight:500}
#cc-root .cc-nav-item .cc-no{display:none}
#cc-root .cc-nav-item svg{width:18px;height:18px;color:#A7D8FF}
#cc-root .cc-nav-item:hover{background:rgba(255, 255, 255, .07);color:#ffffff}
#cc-root .cc-nav-item.on{background:linear-gradient(100deg,#A7D8FF,#A7D8FF);color:#ffffff;box-shadow:0 7px 18px rgba(167, 216, 255, .22)}
#cc-root .cc-nav-item.on svg{color:#ffffff}
#cc-root .cc-nav-count{background:rgba(255, 255, 255, .18);font-family:'Inter',sans-serif;font-size:10px}
#cc-root .cc-side-user{border-top:1px solid rgba(37, 35, 74, .12);padding:18px 5px 0;margin-top:20px}
#cc-root .cc-side-user .cc-ava{border-radius:12px;border:2px solid rgba(255, 255, 255, .16)}
#cc-root .cc-side-user .cc-who b{font-size:12px;color:#ffffff}
#cc-root .cc-side-user .cc-who span{font-family:'Inter',sans-serif;font-size:10px;color:#A7D8FF;letter-spacing:.06em}
#cc-root .cc-side-exit{border:1px solid rgba(255, 255, 255, .16);border-radius:10px}
#cc-root .cc-side-exit:hover{background:#9FADEB;border-color:#9FADEB}
#cc-root .cc-main{min-width:0}
#cc-root .cc-topbar{padding:23px 38px 20px;background:rgba(255, 255, 255, .92);border-bottom:1px solid var(--line);align-items:center;backdrop-filter:blur(14px)}
#cc-root .cc-topbar .cc-crumb{font-family:'Inter',sans-serif;font-size:10px;font-weight:700;letter-spacing:.12em;color:#A7D8FF}
#cc-root .cc-topbar h2{font-family:'Inter',sans-serif;font-size:23px;font-weight:750;letter-spacing:-.04em;color:#FFFFFF;margin-top:5px}
#cc-root .cc-topbar h2 em{font-style:normal;color:#A7D8FF}
#cc-root .cc-topbar .cc-clock{font-family:'Inter',sans-serif;font-size:11px;color:#A7D8FF}
#cc-root .cc-topbar .cc-clock b{font-size:17px;font-weight:750;color:#FFFFFF}
#cc-root .cc-content{padding:32px 38px 64px;max-width:1500px;animation:cc-rise .24s ease}
#cc-root .cc-greet h1{font-family:'Inter',sans-serif;font-size:clamp(28px,3vw,37px);font-weight:800;letter-spacing:-.055em;color:#FFFFFF}
#cc-root .cc-greet h1 em{font-style:normal;color:#A7D8FF}
#cc-root .cc-greet p{color:#9FADEB;font-size:14px;line-height:1.75;margin-top:10px}
#cc-root .cc-greet p button{color:#A7D8FF}
#cc-root .cc-stats{margin-top:25px;border:0;border-radius:16px;box-shadow:none;background:transparent;gap:16px;overflow:visible}
#cc-root .cc-stat{position:relative;padding:22px 23px;background:#ffffff;border:1px solid #25234A!important;border-radius:15px;box-shadow:0 5px 20px rgba(4, 9, 16, .035);min-width:0}
#cc-root .cc-stat:nth-child(3n+1),#cc-root .cc-stat:nth-child(even){border-left:1px solid #25234A}
#cc-root .cc-stat:nth-child(n+4){border-top:1px solid #25234A}
#cc-root .cc-stat small{font-family:'Inter',sans-serif;font-size:10px;letter-spacing:.09em;font-weight:700;color:#A7D8FF}
#cc-root .cc-stat b{font-family:'Inter',sans-serif;font-size:clamp(30px,3vw,40px);font-weight:800;letter-spacing:-.05em;color:#FFFFFF;margin-top:12px}
#cc-root .cc-stat span{font-size:11px;color:#A7D8FF;margin-top:5px}
#cc-root .cc-stat span em{color:#A7D8FF}
#cc-root .cc-home-grid{gap:22px;margin-top:26px}
#cc-root .cc-stack{gap:22px}
#cc-root .cc-panel{border:1px solid #25234A;border-radius:15px;box-shadow:0 5px 22px rgba(4, 9, 16, .035);overflow:hidden}
#cc-root .cc-panel-head{padding:17px 21px;border-bottom:1px solid #25234A;gap:10px}
#cc-root .cc-panel-head h3{font-family:'Inter',sans-serif;font-size:14px;font-weight:750;letter-spacing:-.02em;color:#FFFFFF}
#cc-root .cc-panel-head h3 em{font-style:normal;color:#A7D8FF}
#cc-root .cc-panel-foot{padding:12px 20px;border-top:1px solid #25234A}
#cc-root .cc-act{border-left:1px solid #25234A;padding:11px 0 13px 24px}
#cc-root .cc-act p{font-size:12.5px;color:#FFFFFF}
#cc-root .cc-act small{font-family:'Inter',sans-serif;font-size:10.5px;color:#9FADEB}
#cc-root .cc-chipf{font-family:'Inter',sans-serif;font-size:10.5px;border:1px solid #25234A;background:#ffffff;border-radius:8px;padding:6px 11px;color:#9FADEB}
#cc-root .cc-chipf:hover{border-color:#25234A;color:#A7D8FF}
#cc-root .cc-chipf.on{background:#25234A;border-color:#25234A;color:#A7D8FF}
#cc-root .cc-dist{padding:18px 20px 20px;gap:15px}
#cc-root .cc-dist-row small{font-family:'Inter',sans-serif;font-size:10px;font-weight:700;letter-spacing:.04em;color:#A7D8FF}
#cc-root .cc-dist-track{height:8px;border:0;background:#25234A}
#cc-root .cc-dist-row b{font-family:'Inter',sans-serif;font-size:11px;color:#FFFFFF}
#cc-root .cc-quick{padding:5px 9px}
#cc-root .cc-quick button{padding:13px 12px;border-bottom:1px solid #25234A;font-size:12.5px;color:#FFFFFF}
#cc-root .cc-quick button svg:first-child{color:#A7D8FF}
#cc-root .cc-quick button:hover{background:#25234A;color:#A7D8FF;padding-left:15px}
#cc-root .cc-quick button:hover svg:first-child{color:#A7D8FF}
#cc-root .cc-toolbar{gap:11px;margin-bottom:17px}
#cc-root .cc-search{width:300px}
#cc-root .cc-input,#cc-root .cc-select{background:#ffffff;border:1px solid #25234A;border-radius:10px;padding:10px 13px;color:#FFFFFF;font-size:13px;font-weight:450;transition:border-color .15s,box-shadow .15s}
#cc-root .cc-input::placeholder{color:#9FADEB}
#cc-root .cc-input:focus,#cc-root .cc-select:focus{border-color:#A7D8FF;box-shadow:0 0 0 3px rgba(167, 216, 255, .11)}
#cc-root .cc-select{background-color:#ffffff}
#cc-root .cc-label{font-family:'Inter',sans-serif;font-size:10px;font-weight:750;letter-spacing:.08em;color:#9FADEB}
#cc-root .cc-btn{border:1px solid #25234A;border-radius:10px;background:#ffffff;padding:10px 15px;font-size:12.5px;font-weight:650;box-shadow:none;transition:background .15s,border-color .15s,transform .15s}
#cc-root .cc-btn:hover{transform:translateY(-1px);box-shadow:0 4px 12px rgba(4, 9, 16, .08);border-color:#25234A}
#cc-root .cc-btn:active{transform:translateY(0);box-shadow:none}
#cc-root .cc-btn-primary{background:#A7D8FF;border-color:#A7D8FF;color:#ffffff;box-shadow:0 5px 12px rgba(167, 216, 255, .18)}
#cc-root .cc-btn-primary:hover{background:#A7D8FF;border-color:#A7D8FF;box-shadow:0 7px 16px rgba(167, 216, 255, .24)}
#cc-root .cc-btn-danger{background:#9FADEB;border-color:#9FADEB;color:#ffffff;box-shadow:none}
#cc-root .cc-btn-ghost{background:#25234A;border-color:#25234A;color:#FFFFFF}
#cc-root .cc-btn-danger-ghost{border-color:#25234A;color:#9FADEB}
#cc-root .cc-iconbtn{border-radius:9px;color:#A7D8FF}
#cc-root .cc-iconbtn:hover{background:#25234A;color:#A7D8FF}
#cc-root .cc-iconbtn.danger:hover{background:#25234A;color:#9FADEB}
#cc-root .cc-linkbtn{color:#A7D8FF}
#cc-root .cc-count{font-family:'Inter',sans-serif;font-size:11px;color:#A7D8FF}
#cc-root .cc-twrap{border:1px solid #25234A;border-radius:14px;box-shadow:0 5px 22px rgba(4, 9, 16, .035);overflow-x:auto}
#cc-root .cc-twrap table{min-width:640px}
#cc-root .cc-twrap th{background:#25234A;color:#9FADEB;border-bottom:1px solid #25234A;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:750;letter-spacing:.09em;padding:13px 16px}
#cc-root .cc-twrap td{padding:13px 16px;border-top:1px solid #25234A;font-size:12.5px;color:#FFFFFF}
#cc-root .cc-twrap tbody tr:hover{background:#25234A}
#cc-root .cc-cell-user .cc-u b{font-size:12.5px;color:#FFFFFF}
#cc-root .cc-cell-user .cc-u span{font-family:'Inter',sans-serif;font-size:10.5px;color:#9FADEB}
#cc-root .cc-ava{border-radius:11px;color:#ffffff}
#cc-root .cc-role-admin{background:#25234A;color:#A7D8FF;border-color:#25234A}
#cc-root .cc-role-guru{background:#25234A;color:#A7D8FF;border-color:#25234A}
#cc-root .cc-role-siswa{background:#25234A;color:#9FADEB;border-color:#25234A}
#cc-root .cc-role-kepsek{background:#25234A;color:#9FADEB;border-color:#25234A}
#cc-root .cc-role-kurikulum{background:#25234A;color:#A7D8FF;border-color:#25234A}
#cc-root .cc-status.ok{color:#A7D8FF}
#cc-root .cc-status.ok i{background:#A7D8FF;box-shadow:0 0 0 3px #25234A}
#cc-root .cc-status.off{color:#9FADEB}
#cc-root .cc-status.off i{background:#9FADEB;box-shadow:0 0 0 3px #25234A}
#cc-root .cc-mj-chip{font-family:'Inter',sans-serif;font-size:10px;border:1px solid #25234A;border-radius:7px;padding:4px 8px;background:#25234A;color:#A7D8FF}
#cc-root .cc-overlay{background:rgba(4, 9, 16, .48);backdrop-filter:blur(5px)}
#cc-root .cc-modal{border:1px solid #25234A;border-radius:18px;box-shadow:0 24px 70px rgba(4, 9, 16, .22);overflow:hidden}
#cc-root .cc-modal-head{padding:20px 24px;border-bottom:1px solid #25234A}
#cc-root .cc-modal-head h3{font-family:'Inter',sans-serif;font-size:17px;font-weight:750;letter-spacing:-.025em;color:#FFFFFF}
#cc-root .cc-modal-head p{font-size:12px;color:#9FADEB}
#cc-root .cc-modal-body{padding:22px 24px}
#cc-root .cc-modal-foot{padding:15px 24px;border-top:1px solid #25234A;background:#ffffff}
#cc-root .cc-fgrid{gap:16px}
#cc-root .cc-seg{border:1px solid #25234A;border-radius:10px;background:#ffffff}
#cc-root .cc-seg button{font-size:12px}
#cc-root .cc-seg button.on{background:#A7D8FF;color:#ffffff}
#cc-root .cc-subnote{background:#25234A;border:1px solid #25234A;border-radius:10px;color:#A7D8FF}
#cc-root .cc-err{background:#25234A;border:1px solid #25234A;color:#9FADEB;border-radius:10px}
#cc-root .cc-demo{background:#25234A;border:1px dashed #25234A;border-radius:12px;font-family:'Inter',sans-serif;font-size:11.5px}
#cc-root .cc-demo b{color:#FFFFFF}
#cc-root .cc-demo button{font-family:'Inter',sans-serif;color:#A7D8FF}
#cc-root .cc-login{background:#25234A}
#cc-root .cc-login-left{position:relative;background:radial-gradient(circle at 15% 15%,rgba(167, 216, 255, .32),transparent 34%),linear-gradient(145deg,#FFFFFF,#FFFFFF 70%,#FFFFFF);padding:42px 48px}
#cc-root .cc-login-brand strong{font-family:'Inter',sans-serif;font-weight:800;letter-spacing:-.04em}
#cc-root .cc-login-brand strong em{color:#25234A}
#cc-root .cc-login-brand span{font-family:'Inter',sans-serif;border-color:rgba(255, 255, 255, .22);border-radius:7px}
#cc-root .cc-login-time{font-family:'Inter',sans-serif;font-weight:750;letter-spacing:-.055em}
#cc-root .cc-login-day{font-family:'Inter',sans-serif;color:#25234A;font-size:10px;letter-spacing:.13em}
#cc-root .cc-login-quote{border-left:2px solid #A7D8FF}
#cc-root .cc-marquee-track span{font-family:'Inter',sans-serif;letter-spacing:.16em}
#cc-root .cc-login-right{background:#25234A}
#cc-root .cc-login-form h1{font-family:'Inter',sans-serif;font-size:32px;font-weight:800;letter-spacing:-.05em;color:#FFFFFF}
#cc-root .cc-login-form h1 em{font-style:normal;color:#A7D8FF}
#cc-root .cc-login-form .cc-kicker{font-family:'Inter',sans-serif;font-size:10px;font-weight:750;letter-spacing:.13em}
#cc-root .cc-login-sub{color:#A7D8FF}
#cc-root .cc-login-foot{font-family:'Inter',sans-serif;color:#9FADEB}
#cc-root .cc-splash .cc-mark{border:0;background:#A7D8FF;color:#ffffff;border-radius:12px}
#cc-root .cc-toast{background:#FFFFFF;border-radius:12px;box-shadow:0 10px 28px rgba(4, 9, 16, .18)}
#cc-root .cc-day b{font-family:'Inter',sans-serif;font-size:10px;letter-spacing:.1em;color:#A7D8FF}
#cc-root .cc-mj-item,#cc-root .cc-tch-item{border-radius:11px}
#cc-root .cc-mj-item:hover,#cc-root .cc-tch-item:hover{background:#25234A}
#cc-root .cc-mj-item.on,#cc-root .cc-tch-item.on{border-color:#25234A;background:#25234A;box-shadow:0 3px 10px rgba(167, 216, 255, .07)}
#cc-root .cc-mj-code{font-family:'Inter',sans-serif;border:1px solid #25234A;border-radius:8px;background:#ffffff;color:#A7D8FF}
#cc-root .cc-mj-info span,#cc-root .cc-tch-info span{font-family:'Inter',sans-serif;font-size:10.5px;color:#9FADEB}
#cc-root .cc-tch-detail-head{border-bottom:1px solid #25234A}
#cc-root .cc-tch-name h3{font-family:'Inter',sans-serif;font-size:19px;font-weight:750}
#cc-root .cc-tch-name p,#cc-root .cc-subjects h4{font-family:'Inter',sans-serif;color:#A7D8FF}
#cc-root .cc-chip{background:#25234A;border:1px solid #25234A;color:#A7D8FF}
#cc-root .cc-chip button:hover{background:#9FADEB;color:#ffffff}
#cc-root .cc-nav-item:focus-visible,#cc-root button:focus-visible{outline-color:#A7D8FF}
#cc-root ::-webkit-scrollbar-thumb{background:#25234A;border:2px solid var(--paper)}
@media(max-width:960px){
 #cc-root .cc-app{grid-template-columns:1fr}
 #cc-root .cc-side{padding:13px 14px 12px;box-shadow:0 5px 18px rgba(4, 9, 16, .08)}
 #cc-root .cc-side-brand{padding:0 5px 10px;border-bottom:0}
 #cc-root .cc-side-brand .cc-mark{width:34px;height:34px;font-size:17px}
 #cc-root .cc-side-brand strong{font-size:17px}
 #cc-root .cc-nav{margin-top:3px;gap:5px}
 #cc-root .cc-nav-item{padding:9px 11px;font-size:12px}
 #cc-root .cc-topbar{padding:16px 20px}
 #cc-root .cc-content{padding:22px 20px 48px}
 #cc-root .cc-stats{gap:10px}
 #cc-root .cc-stat{padding:17px}
 #cc-root .cc-home-grid,#cc-root .cc-two{gap:18px}
}
@media(max-width:560px){
 #cc-root .cc-topbar{align-items:flex-start;gap:10px}
 #cc-root .cc-topbar .cc-clock{font-size:9px}
 #cc-root .cc-topbar .cc-clock b{font-size:14px}
 #cc-root .cc-content{padding:19px 13px 38px}
 #cc-root .cc-stats{grid-template-columns:1fr 1fr}
 #cc-root .cc-stat{padding:15px 13px}
 #cc-root .cc-stat small{font-size:9px;letter-spacing:.04em}
 #cc-root .cc-stat b{font-size:29px}
 #cc-root .cc-page-head{align-items:flex-start;flex-direction:column}
 #cc-root .cc-toolbar{align-items:stretch}
 #cc-root .cc-search{width:100%}
 #cc-root .cc-tspacer{display:none}
 #cc-root .cc-modal-body{padding:18px 16px}
 #cc-root .cc-modal-head,#cc-root .cc-modal-foot{padding:16px}
 #cc-root .cc-login-left{padding:28px 23px 22px}
 #cc-root .cc-login-right{padding:35px 22px}
}


/* ============================================================
   REFERENSI VISUAL SISWA — diterapkan ke panel admin
   Layout, komponen, dan fitur tetap; hanya gaya visual.
   ============================================================ */
#cc-root{
  --paper:#0F0920; --paper2:#ffffff; --paper3:#25234A; --line:#25234A;
  --ink:#FFFFFF; --ink-soft:#9FADEB; --cream:#ffffff;
  --green:#FFFFFF; --green-deep:#9FADEB; --terra:#9FADEB; --ochre:#9FADEB; --brown:#FFFFFF;
  background:#25234A;color:#FFFFFF;font-family:'Inter',sans-serif;
}
#cc-root .cc-app{grid-template-columns:286px minmax(0,1fr);background:#25234A;min-height:100vh}
#cc-root .cc-side{background:#ffffff;color:#FFFFFF;border-right:1px solid #25234A;box-shadow:none;padding:26px 22px 20px}
#cc-root .cc-side-brand{padding:0 10px 25px;border-bottom:0;gap:13px}
#cc-root .cc-side-brand .cc-mark{width:42px;height:42px;border:0;border-radius:13px;background:#A7D8FF;color:#ffffff;font-size:21px;box-shadow:none}
#cc-root .cc-side-brand strong{font-family:'Inter',sans-serif;font-size:21px;font-weight:800;letter-spacing:-.045em;color:#FFFFFF}
#cc-root .cc-side-brand strong em{font-style:normal;color:#A7D8FF}
#cc-root .cc-side-brand small{font-family:'Inter',sans-serif;font-size:10px;letter-spacing:.15em;color:#A7D8FF;font-weight:700}
#cc-root .cc-nav{margin-top:19px;gap:7px}
#cc-root .cc-nav-label{font-family:'Inter',sans-serif;font-size:10px;letter-spacing:.15em;font-weight:800;color:#A7D8FF;padding:0 13px 10px}
#cc-root .cc-nav-item{position:relative;padding:13px 14px;border-radius:12px;gap:12px;color:#A7D8FF;font-size:13px;font-weight:650;transition:background .16s,color .16s}
#cc-root .cc-nav-item svg{width:19px;height:19px;color:#A7D8FF}
#cc-root .cc-nav-item .cc-no{display:none}
#cc-root .cc-nav-item:hover{background:#25234A;color:#A7D8FF}
#cc-root .cc-nav-item.on{background:#25234A;color:#A7D8FF;box-shadow:none}
#cc-root .cc-nav-item.on:before{content:"";position:absolute;left:0;top:20%;bottom:20%;width:4px;border-radius:0 5px 5px 0;background:#A7D8FF}
#cc-root .cc-nav-item.on svg{color:#A7D8FF}
#cc-root .cc-nav-count{background:#25234A;color:#9FADEB;font-family:'Inter',sans-serif;font-size:10px;font-weight:700}
#cc-root .cc-side-user{border-top:1px solid #25234A;padding:17px 5px 0;margin-top:20px}
#cc-root .cc-side-user .cc-ava{border:0;border-radius:50%;background:#25234A;color:#A7D8FF}
#cc-root .cc-side-user .cc-who b{font-size:12px;color:#FFFFFF}
#cc-root .cc-side-user .cc-who span{font-family:'Inter',sans-serif;font-size:10px;color:#A7D8FF;letter-spacing:0}
#cc-root .cc-side-exit{border:1px solid #25234A;border-radius:10px;color:#A7D8FF}
#cc-root .cc-side-exit:hover{background:#25234A;border-color:#25234A;color:#9FADEB}
#cc-root .cc-main{min-width:0;background:#25234A}
#cc-root .cc-topbar{padding:22px 36px;background:#ffffff;border-bottom:1px solid #25234A;backdrop-filter:none;box-shadow:none}
#cc-root .cc-topbar .cc-crumb{font-family:'Inter',sans-serif;font-size:12px;font-weight:500;letter-spacing:0;color:#A7D8FF}
#cc-root .cc-topbar h2{font-family:'Inter',sans-serif;font-size:23px;font-weight:750;letter-spacing:-.04em;color:#FFFFFF;margin-top:4px}
#cc-root .cc-topbar h2 em{font-style:normal;color:#A7D8FF}
#cc-root .cc-topbar .cc-clock{font-family:'Inter',sans-serif;font-size:11px;color:#A7D8FF}
#cc-root .cc-topbar .cc-clock b{font-size:16px;font-weight:750;color:#FFFFFF}
#cc-root .cc-content{padding:32px 36px 58px;max-width:1600px;animation:cc-rise .24s ease}
#cc-root .cc-greet h1{font-family:'Inter',sans-serif;font-size:clamp(27px,2.8vw,36px);font-weight:800;letter-spacing:-.055em;color:#FFFFFF}
#cc-root .cc-greet h1 em{font-style:normal;color:#A7D8FF}
#cc-root .cc-greet p{color:#9FADEB;font-size:13px;line-height:1.75;margin-top:8px}
#cc-root .cc-greet p button{color:#A7D8FF}
#cc-root .cc-stats{margin-top:25px;border:0;border-radius:0;box-shadow:none;background:transparent;gap:16px;overflow:visible}
#cc-root .cc-stat{padding:21px 22px;background:#ffffff;border:1px solid #25234A!important;border-radius:15px;box-shadow:none;min-width:0}
#cc-root .cc-stat:nth-child(n){border-left:1px solid #25234A!important;border-top:1px solid #25234A!important}
#cc-root .cc-stat small{font-family:'Inter',sans-serif;font-size:11px;letter-spacing:0;font-weight:500;color:#A7D8FF}
#cc-root .cc-stat b{font-family:'Inter',sans-serif;font-size:clamp(28px,2.7vw,36px);font-weight:800;letter-spacing:-.045em;color:#FFFFFF;margin-top:8px}
#cc-root .cc-stat span{font-size:11px;color:#A7D8FF;margin-top:5px}
#cc-root .cc-stat span em{color:#A7D8FF}
#cc-root .cc-home-grid{gap:19px;margin-top:21px}
#cc-root .cc-stack{gap:19px}
#cc-root .cc-panel{background:#ffffff;border:1px solid #25234A;border-radius:17px;box-shadow:none;overflow:hidden}
#cc-root .cc-panel-head{padding:18px 22px;border-bottom:1px solid #25234A;gap:10px}
#cc-root .cc-panel-head h3{font-family:'Inter',sans-serif;font-size:15px;font-weight:750;letter-spacing:-.025em;color:#FFFFFF}
#cc-root .cc-panel-head h3 em{font-style:normal;color:#A7D8FF}
#cc-root .cc-panel-foot{padding:13px 21px;border-top:1px solid #25234A}
#cc-root .cc-act{border-left:1px solid #25234A;padding:11px 0 13px 22px}
#cc-root .cc-act p{font-size:12.5px;color:#FFFFFF}
#cc-root .cc-act small{font-family:'Inter',sans-serif;font-size:10.5px;color:#A7D8FF}
#cc-root .cc-chipf{font-family:'Inter',sans-serif;font-size:10.5px;border:1px solid #25234A;background:#ffffff;border-radius:8px;padding:6px 11px;color:#9FADEB}
#cc-root .cc-chipf:hover{border-color:#25234A;color:#A7D8FF}
#cc-root .cc-chipf.on{background:#25234A;border-color:#25234A;color:#A7D8FF}
#cc-root .cc-dist{padding:18px 21px 20px;gap:15px}
#cc-root .cc-dist-row small{font-family:'Inter',sans-serif;font-size:10px;font-weight:700;letter-spacing:.04em;color:#A7D8FF}
#cc-root .cc-dist-track{height:8px;border:0;background:#25234A}
#cc-root .cc-dist-row b{font-family:'Inter',sans-serif;font-size:11px;color:#FFFFFF}
#cc-root .cc-quick{padding:5px 9px}
#cc-root .cc-quick button{padding:13px 12px;border-bottom:1px solid #25234A;font-size:12.5px;color:#FFFFFF}
#cc-root .cc-quick button svg:first-child{color:#A7D8FF}
#cc-root .cc-quick button:hover{background:#25234A;color:#A7D8FF;padding-left:15px}
#cc-root .cc-toolbar{gap:11px;margin-bottom:17px}
#cc-root .cc-search{width:300px}
#cc-root .cc-input,#cc-root .cc-select{background:#ffffff;border:1px solid #25234A;border-radius:10px;padding:10px 13px;color:#FFFFFF;font-size:13px;font-weight:450;transition:border-color .15s,box-shadow .15s}
#cc-root .cc-input::placeholder{color:#A7D8FF}
#cc-root .cc-input:focus,#cc-root .cc-select:focus{border-color:#A7D8FF;box-shadow:0 0 0 3px rgba(167, 216, 255, .10)}
#cc-root .cc-select{background-color:#ffffff}
#cc-root .cc-label{font-family:'Inter',sans-serif;font-size:10px;font-weight:750;letter-spacing:.08em;color:#A7D8FF}
#cc-root .cc-btn{border:1px solid #25234A;border-radius:10px;background:#ffffff;padding:10px 15px;font-size:12.5px;font-weight:650;box-shadow:none;transition:background .15s,border-color .15s,transform .15s}
#cc-root .cc-btn:hover{transform:translateY(-1px);box-shadow:0 4px 12px rgba(4, 9, 16, .07);border-color:#25234A}
#cc-root .cc-btn:active{transform:translateY(0);box-shadow:none}
#cc-root .cc-btn-primary{background:#A7D8FF;border-color:#A7D8FF;color:#ffffff;box-shadow:none}
#cc-root .cc-btn-primary:hover{background:#A7D8FF;border-color:#A7D8FF;box-shadow:0 5px 13px rgba(167, 216, 255, .18)}
#cc-root .cc-btn-danger{background:#9FADEB;border-color:#9FADEB;color:#ffffff;box-shadow:none}
#cc-root .cc-btn-ghost{background:#25234A;border-color:#25234A;color:#FFFFFF}
#cc-root .cc-btn-danger-ghost{border-color:#25234A;color:#9FADEB}
#cc-root .cc-iconbtn{border-radius:9px;color:#A7D8FF}
#cc-root .cc-iconbtn:hover{background:#25234A;color:#A7D8FF}
#cc-root .cc-iconbtn.danger:hover{background:#25234A;color:#9FADEB}
#cc-root .cc-linkbtn{color:#A7D8FF}
#cc-root .cc-count{font-family:'Inter',sans-serif;font-size:11px;color:#A7D8FF}
#cc-root .cc-twrap{border:1px solid #25234A;border-radius:14px;box-shadow:none;overflow-x:auto;background:#ffffff}
#cc-root .cc-twrap table{min-width:640px}
#cc-root .cc-twrap th{background:#25234A;color:#9FADEB;border-bottom:1px solid #25234A;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:750;letter-spacing:.09em;padding:13px 16px}
#cc-root .cc-twrap td{padding:13px 16px;border-top:1px solid #25234A;font-size:12.5px;color:#FFFFFF}
#cc-root .cc-twrap tbody tr:hover{background:#25234A}
#cc-root .cc-cell-user .cc-u b{font-size:12.5px;color:#FFFFFF}
#cc-root .cc-cell-user .cc-u span{font-family:'Inter',sans-serif;font-size:10.5px;color:#9FADEB}
#cc-root .cc-ava{border-radius:11px;color:#ffffff}
#cc-root .cc-role-admin{background:#25234A;color:#A7D8FF;border-color:#25234A}
#cc-root .cc-role-guru{background:#25234A;color:#A7D8FF;border-color:#25234A}
#cc-root .cc-role-siswa{background:#25234A;color:#9FADEB;border-color:#25234A}
#cc-root .cc-role-kepsek{background:#25234A;color:#9FADEB;border-color:#25234A}
#cc-root .cc-role-kurikulum{background:#25234A;color:#A7D8FF;border-color:#25234A}
#cc-root .cc-status.ok{color:#A7D8FF}
#cc-root .cc-status.ok i{background:#A7D8FF;box-shadow:0 0 0 3px #25234A}
#cc-root .cc-status.off{color:#9FADEB}
#cc-root .cc-status.off i{background:#9FADEB;box-shadow:0 0 0 3px #25234A}
#cc-root .cc-mj-chip{font-family:'Inter',sans-serif;font-size:10px;border:1px solid #25234A;border-radius:7px;padding:4px 8px;background:#25234A;color:#A7D8FF}
#cc-root .cc-overlay{background:rgba(4, 9, 16, .40);backdrop-filter:blur(5px)}
#cc-root .cc-modal{border:1px solid #25234A;border-radius:17px;box-shadow:0 24px 70px rgba(4, 9, 16, .18);overflow:hidden}
#cc-root .cc-modal-head{padding:20px 24px;border-bottom:1px solid #25234A}
#cc-root .cc-modal-head h3{font-family:'Inter',sans-serif;font-size:17px;font-weight:750;letter-spacing:-.025em;color:#FFFFFF}
#cc-root .cc-modal-head p{font-size:12px;color:#9FADEB}
#cc-root .cc-modal-body{padding:22px 24px}
#cc-root .cc-modal-foot{padding:15px 24px;border-top:1px solid #25234A;background:#ffffff}
#cc-root .cc-fgrid{gap:16px}
#cc-root .cc-seg{border:1px solid #25234A;border-radius:10px;background:#ffffff}
#cc-root .cc-seg button{font-size:12px}
#cc-root .cc-seg button.on{background:#A7D8FF;color:#ffffff}
#cc-root .cc-subnote{background:#25234A;border:1px solid #25234A;border-radius:10px;color:#A7D8FF}
#cc-root .cc-err{background:#25234A;border:1px solid #25234A;color:#9FADEB;border-radius:10px}
#cc-root .cc-demo{background:#25234A;border:1px dashed #25234A;border-radius:12px;font-family:'Inter',sans-serif;font-size:11.5px}
#cc-root .cc-demo b{color:#FFFFFF}
#cc-root .cc-demo button{font-family:'Inter',sans-serif;color:#A7D8FF}
#cc-root .cc-login{background:#25234A}
#cc-root .cc-login-left{position:relative;background:linear-gradient(145deg,#FFFFFF,#FFFFFF 75%,#A7D8FF);padding:42px 48px}
#cc-root .cc-login-brand strong{font-family:'Inter',sans-serif;font-weight:800;letter-spacing:-.04em}
#cc-root .cc-login-brand strong em{color:#25234A}
#cc-root .cc-login-brand span{font-family:'Inter',sans-serif;border-color:rgba(255, 255, 255, .22);border-radius:7px}
#cc-root .cc-login-time{font-family:'Inter',sans-serif;font-weight:750;letter-spacing:-.055em}
#cc-root .cc-login-day{font-family:'Inter',sans-serif;color:#25234A;font-size:10px;letter-spacing:.13em}
#cc-root .cc-login-quote{border-left:2px solid #25234A}
#cc-root .cc-marquee-track span{font-family:'Inter',sans-serif;letter-spacing:.16em}
#cc-root .cc-login-right{background:#25234A}
#cc-root .cc-login-form h1{font-family:'Inter',sans-serif;font-size:32px;font-weight:800;letter-spacing:-.05em;color:#FFFFFF}
#cc-root .cc-login-form h1 em{font-style:normal;color:#A7D8FF}
#cc-root .cc-login-form .cc-kicker{font-family:'Inter',sans-serif;font-size:10px;font-weight:750;letter-spacing:.13em}
#cc-root .cc-login-sub{color:#A7D8FF}
#cc-root .cc-login-foot{font-family:'Inter',sans-serif;color:#9FADEB}
#cc-root .cc-splash .cc-mark{border:0;background:#A7D8FF;color:#ffffff;border-radius:12px}
#cc-root .cc-toast{background:#FFFFFF;border-radius:12px;box-shadow:0 10px 28px rgba(4, 9, 16, .16)}
#cc-root .cc-day b{font-family:'Inter',sans-serif;font-size:10px;letter-spacing:.1em;color:#A7D8FF}
#cc-root .cc-mj-item,#cc-root .cc-tch-item{border-radius:11px}
#cc-root .cc-mj-item:hover,#cc-root .cc-tch-item:hover{background:#25234A}
#cc-root .cc-mj-item.on,#cc-root .cc-tch-item.on{border-color:#25234A;background:#25234A;box-shadow:0 3px 10px rgba(167, 216, 255, .05)}
#cc-root .cc-mj-code{font-family:'Inter',sans-serif;border:1px solid #25234A;border-radius:8px;background:#ffffff;color:#A7D8FF}
#cc-root .cc-mj-info span,#cc-root .cc-tch-info span{font-family:'Inter',sans-serif;font-size:10.5px;color:#9FADEB}
#cc-root .cc-tch-detail-head{border-bottom:1px solid #25234A}
#cc-root .cc-tch-name h3{font-family:'Inter',sans-serif;font-size:19px;font-weight:750}
#cc-root .cc-tch-name p,#cc-root .cc-subjects h4{font-family:'Inter',sans-serif;color:#A7D8FF}
#cc-root .cc-chip{background:#25234A;border:1px solid #25234A;color:#A7D8FF}
#cc-root .cc-chip button:hover{background:#9FADEB;color:#ffffff}
#cc-root .cc-nav-item:focus-visible,#cc-root button:focus-visible{outline-color:#A7D8FF}
#cc-root ::-webkit-scrollbar-thumb{background:#25234A;border:2px solid var(--paper)}
@media(max-width:960px){
 #cc-root .cc-app{grid-template-columns:1fr}
 #cc-root .cc-side{padding:13px 14px 12px;box-shadow:0 5px 18px rgba(4, 9, 16, .05);border-right:0;border-bottom:1px solid #25234A}
 #cc-root .cc-side-brand{padding:0 5px 10px;border-bottom:0}
 #cc-root .cc-side-brand .cc-mark{width:34px;height:34px;font-size:17px}
 #cc-root .cc-side-brand strong{font-size:17px}
 #cc-root .cc-nav{margin-top:3px;gap:5px}
 #cc-root .cc-nav-item{padding:9px 11px;font-size:12px}
 #cc-root .cc-nav-item.on:before{display:none}
 #cc-root .cc-topbar{padding:16px 20px}
 #cc-root .cc-content{padding:22px 20px 48px}
 #cc-root .cc-stats{gap:10px}
 #cc-root .cc-stat{padding:17px}
 #cc-root .cc-home-grid,#cc-root .cc-two{gap:18px}
}
@media(max-width:560px){
 #cc-root .cc-topbar{align-items:flex-start;gap:10px}
 #cc-root .cc-topbar .cc-clock{font-size:9px}
 #cc-root .cc-topbar .cc-clock b{font-size:14px}
 #cc-root .cc-content{padding:19px 13px 38px}
 #cc-root .cc-stats{grid-template-columns:1fr 1fr}
 #cc-root .cc-stat{padding:15px 13px}
 #cc-root .cc-stat small{font-size:9px;letter-spacing:.04em}
 #cc-root .cc-stat b{font-size:29px}
 #cc-root .cc-page-head{align-items:flex-start;flex-direction:column}
 #cc-root .cc-toolbar{align-items:stretch}
 #cc-root .cc-search{width:100%}
 #cc-root .cc-tspacer{display:none}
 #cc-root .cc-modal-body{padding:18px 16px}
 #cc-root .cc-modal-head,#cc-root .cc-modal-foot{padding:16px}
 #cc-root .cc-login-left{padding:28px 23px 22px}
 #cc-root .cc-login-right{padding:35px 22px}
}


/* --- FIX: modal responsif dan area form dapat di-scroll --- */
#cc-root .cc-overlay{
  overflow-y:auto;
  min-height:100vh;
  min-height:100dvh;
  align-items:flex-start;
  overscroll-behavior:contain;
  -webkit-overflow-scrolling:touch;
}
#cc-root .cc-modal{
  max-height:calc(100vh - 32px);
  max-height:calc(100dvh - 32px);
  min-height:0;
  display:block;
  overflow-x:hidden;
  overflow-y:auto;
  margin-block:auto;
  overscroll-behavior:contain;
  -webkit-overflow-scrolling:touch;
}
#cc-root .cc-modal > form{
  display:block;
  max-height:none;
  overflow:visible;
}
#cc-root .cc-modal-body{
  display:block;
  min-height:auto;
  overflow:visible;
}


/* --- Tata letak baru: tabel kelas dan siswa --- */
#cc-root .cc-class-student-grid{display:grid;grid-template-columns:minmax(280px,.85fr) minmax(0,1.4fr);gap:18px;align-items:start}
#cc-root .cc-click-row{cursor:pointer;transition:background .13s}
#cc-root .cc-click-row:hover{background:#25234A}
#cc-root .cc-click-row.selected{background:#25234A;box-shadow:inset 3px 0 0 #A7D8FF}
#cc-root .cc-click-row td:first-child{padding-left:18px}
@media(max-width:1100px){#cc-root .cc-class-student-grid{grid-template-columns:1fr}}

/* --- Kartu manajemen jurusan --- */
#cc-root .cc-major-list{margin-top:20px}
#cc-root .cc-major-list-head{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:14px}
#cc-root .cc-major-list-head h3{font-size:14px;font-weight:750;color:#FFFFFF}
#cc-root .cc-major-tools{display:flex;align-items:center;gap:12px;width:min(100%,520px)}
#cc-root .cc-major-tools .cc-input{min-width:0;flex:1}
#cc-root .cc-major-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr));gap:16px}
#cc-root .cc-major-card{display:flex;flex-direction:column;min-width:0;min-height:184px;padding:18px;background:#0F0920;border:1px solid #25234A;border-radius:15px;box-shadow:0 4px 16px rgba(4, 9, 16, .035);transition:transform .16s,border-color .16s,box-shadow .16s}
#cc-root .cc-major-card:hover{transform:translateY(-2px);border-color:#25234A;box-shadow:0 10px 24px rgba(4, 9, 16, .08)}
#cc-root .cc-major-card-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
#cc-root .cc-major-card h4{margin:8px 0 5px;color:#FFFFFF;font-size:15px;font-weight:750;letter-spacing:-.02em;line-height:1.35}
#cc-root .cc-major-card p{min-height:34px;color:#9FADEB;font-size:11.5px;line-height:1.55}
#cc-root .cc-major-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;padding:10px;border-radius:9px;background:#25234A}
#cc-root .cc-major-stats span{color:#9FADEB;font-size:10px}
#cc-root .cc-major-stats b{display:block;margin-top:3px;color:#FFFFFF;font-size:12px;font-weight:700}
#cc-root .cc-major-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:auto;padding-top:13px}
#cc-root .cc-major-actions button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:0;padding:7px 5px;border:1px solid transparent;border-radius:8px;background:#25234A;color:#A7D8FF;font-size:10.5px;font-weight:600;transition:background .14s,color .14s}
#cc-root .cc-major-actions button:hover{background:#25234A;color:#A7D8FF}
#cc-root .cc-major-actions button.danger{background:#25234A;color:#9FADEB}
#cc-root .cc-major-actions button.danger:hover{background:#25234A;color:#9FADEB}
@media(max-width:640px){
 #cc-root .cc-major-list-head{align-items:flex-start;flex-direction:column}
 #cc-root .cc-major-tools{width:100%}
 #cc-root .cc-major-card{padding:16px}
}

#cc-root .cc-input,#cc-root .cc-select{background:#fff;border-color:#25234A}
#cc-root .cc-input:focus,#cc-root .cc-select:focus{border-color:#FFFFFF;box-shadow:0 0 0 3px rgba(4,9,16,.14)}
#cc-root .cc-seg{background:#fff;border-color:#25234A}
#cc-root .cc-seg button.on{background:#FFFFFF}
#cc-root .cc-btn{background:#fff;border-color:#25234A}
#cc-root .cc-err{background:#25234A}
#cc-root .cc-dist-track{background:#0F0920}
#cc-root .cc-ava{color:#fff}
#cc-root .cc-tch-item:hover,#cc-root .cc-tch-item.on{background:#25234A}
#cc-root .cc-role-admin,#cc-root .cc-role-guru,#cc-root .cc-role-siswa,#cc-root .cc-role-kepsek,#cc-root .cc-role-kurikulum{background:#25234A;color:#A7D8FF;border-color:#25234A}

/* Final palette mapping for admin surfaces; color only. */
#cc-root{
  --paper:#040910;--paper2:#0F0920;--paper3:#25234A;--line:#25234A;
  --ink:#FFFFFF;--ink-soft:#9FADEB;--cream:#040910;
  --green:#A7D8FF;--green-deep:#0F0920;--terra:#9FADEB;--ochre:#9FADEB;--brown:#FFFFFF;
  background:#040910!important;color:#FFFFFF!important;
}
#cc-root .cc-login,#cc-root .cc-main{background:#040910!important}
#cc-root .cc-login-left,#cc-root .cc-side,#cc-root .cc-topbar{background:#0F0920!important;color:#FFFFFF!important}
#cc-root .cc-login-right{background:#040910!important;color:#FFFFFF!important}
#cc-root .cc-panel,#cc-root .cc-stats,#cc-root .cc-twrap,#cc-root .cc-stat,
#cc-root .cc-modal,#cc-root .cc-toast{background:#0F0920!important;color:#FFFFFF!important}
#cc-root .cc-input,#cc-root .cc-select,#cc-root .cc-seg{background:#25234A!important;color:#FFFFFF!important;border-color:#25234A!important}
#cc-root .cc-input::placeholder{color:#9FADEB!important}
#cc-root .cc-btn{background:#25234A!important;color:#FFFFFF!important;border-color:#25234A!important}
#cc-root .cc-btn-primary,#cc-root .cc-btn-primary:hover,
#cc-root .cc-seg button.on,#cc-root .cc-nav-item.on{background:#A7D8FF!important;color:#040910!important;border-color:#A7D8FF!important}
#cc-root .cc-nav-item,#cc-root .cc-nav-item svg{color:#9FADEB!important}
#cc-root .cc-nav-item:hover{background:#25234A!important;color:#FFFFFF!important}
#cc-root .cc-nav-item.on svg{color:#040910!important}
#cc-root .cc-twrap th,#cc-root .cc-chipf,#cc-root .cc-mj-chip,
#cc-root .cc-subnote,#cc-root .cc-err{background:#25234A!important}
#cc-root .cc-twrap td,#cc-root .cc-panel-head h3,#cc-root .cc-modal-head h3,
#cc-root .cc-page-head,#cc-root .cc-cell-user .cc-u b{color:#FFFFFF!important}
#cc-root .cc-label,#cc-root .cc-kicker,#cc-root .cc-login-sub,
#cc-root .cc-login-foot,#cc-root .cc-topbar .cc-crumb,#cc-root .cc-topbar .cc-clock,
#cc-root .cc-stat small,#cc-root .cc-stat span,#cc-root .cc-modal-head p{color:#9FADEB!important}
#cc-root .cc-ava,#cc-root .cc-splash .cc-mark{background:#A7D8FF!important;color:#040910!important}
#cc-root .cc-status.ok{color:#A7D8FF!important}
#cc-root .cc-status.ok i{background-color:#A7D8FF!important}
#cc-root .cc-status.off,#cc-root .cc-status.off i,#cc-root .cc-btn-danger,
#cc-root .cc-btn-danger-ghost,#cc-root .cc-iconbtn.danger{color:#9FADEB!important}
#cc-root .cc-btn-danger{background:#9FADEB!important;border-color:#9FADEB!important;color:#040910!important}
#cc-root .cc-overlay{background:rgba(4,9,16,.8)!important}
#cc-root .cc-input:focus,#cc-root .cc-select:focus{border-color:#A7D8FF!important}
#cc-root .cc-panel,#cc-root .cc-stat,#cc-root .cc-twrap,#cc-root .cc-modal,
#cc-root .cc-modal-head,#cc-root .cc-modal-foot,#cc-root .cc-twrap td,
#cc-root .cc-twrap th{border-color:#25234A!important}
#cc-root .cc-modal-head,#cc-root .cc-modal-foot{background:#0F0920!important}

/* --- Kelas & Siswa premium (scoped, palet Dark Ice Blue) --- */
@keyframes cc-ks-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
#cc-root .cc-ks-page{display:flex;flex-direction:column;gap:18px;min-width:0}
#cc-root .cc-ks-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
#cc-root .cc-ks-desc{color:#9FADEB;font-size:13.5px;line-height:1.55;max-width:640px}
#cc-root .cc-ks-year{display:inline-flex;align-items:center;background:#25234A;border:1px solid #25234A;color:#A7D8FF;border-radius:999px;padding:6px 12px;font-size:11.5px;font-weight:600;letter-spacing:.02em}

#cc-root .cc-ks-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
#cc-root .cc-ks-stat{display:flex;align-items:center;gap:14px;min-width:0;background:#0F0920;border:1px solid #25234A;border-radius:16px;padding:18px;box-shadow:0 10px 24px rgba(4,9,16,.35);transition:transform .16s ease,border-color .16s ease}
#cc-root .cc-ks-stat:hover{transform:translateY(-2px);border-color:rgba(167,216,255,.45)}
#cc-root .cc-ks-stat-icon{flex:none;width:48px;height:48px;border-radius:13px;display:flex;align-items:center;justify-content:center;background:#25234A;color:#A7D8FF}
#cc-root .cc-ks-stat-body{min-width:0;display:flex;flex-direction:column;gap:2px}
#cc-root .cc-ks-stat-label{font-size:12px;font-weight:600;color:#9FADEB;letter-spacing:.02em}
#cc-root .cc-ks-stat-value{font-size:26px;line-height:1.1;font-weight:800;color:#FFFFFF;letter-spacing:-.02em}

#cc-root .cc-ks-grid{display:grid;grid-template-columns:320px minmax(0,1fr);gap:18px;align-items:start}
#cc-root .cc-ks-panel{background:#0F0920;border:1px solid #25234A;border-radius:16px;box-shadow:0 10px 24px rgba(4,9,16,.35);overflow:hidden;min-width:0;animation:cc-ks-in .3s ease both}
#cc-root .cc-ks-grid .cc-ks-panel:nth-child(2){animation-delay:.06s}
#cc-root .cc-ks-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 18px;border-bottom:1px solid #25234A}
#cc-root .cc-ks-panel-title{font-size:15px;font-weight:700;color:#FFFFFF;letter-spacing:-.01em}
#cc-root .cc-ks-panel-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#cc-root .cc-ks-panel-count{display:inline-flex;align-items:center;background:#25234A;border:1px solid #25234A;color:#A7D8FF;border-radius:999px;padding:5px 11px;font-size:12px;font-weight:600;white-space:nowrap}
#cc-root .cc-ks-panel-filter-hint{color:#9FADEB;font-weight:500}

#cc-root .cc-ks-btn-primary{display:inline-flex;align-items:center;gap:7px;background:#A7D8FF;border:1px solid #A7D8FF;color:#040910;border-radius:10px;padding:9px 14px;font-size:13px;font-weight:700;line-height:1;transition:transform .15s ease,box-shadow .15s ease,background .15s ease;box-shadow:0 6px 16px rgba(167,216,255,.18)}
#cc-root .cc-ks-btn-primary svg{flex:none}
#cc-root .cc-ks-btn-primary:hover{background:#FFFFFF;border-color:#FFFFFF;transform:translateY(-1px);box-shadow:0 10px 22px rgba(167,216,255,.28)}
#cc-root .cc-ks-btn-primary:active{transform:translateY(0) scale(.98)}
#cc-root .cc-ks-btn-primary:focus-visible{outline:2px solid #A7D8FF;outline-offset:2px}

#cc-root .cc-ks-class-list{display:flex;flex-direction:column;gap:8px;padding:14px}
#cc-root .cc-ks-class-item{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;text-align:left;background:rgba(37,35,74,.35);border:1px solid #25234A;border-radius:12px;padding:12px 14px;transition:transform .15s ease,border-color .15s ease,background .15s ease}
#cc-root .cc-ks-class-item:hover{transform:translateY(-1px);border-color:#9FADEB;background:#25234A}
#cc-root .cc-ks-class-item:active{transform:scale(.99)}
#cc-root .cc-ks-class-item.active{background:#A7D8FF;border-color:#A7D8FF;box-shadow:0 8px 18px rgba(167,216,255,.22)}
#cc-root .cc-ks-class-info{min-width:0}
#cc-root .cc-ks-class-name{display:block;font-size:13.5px;font-weight:700;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-root .cc-ks-class-desc{display:block;margin-top:2px;font-size:11.5px;color:#9FADEB;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-root .cc-ks-class-item.active .cc-ks-class-name{color:#040910}
#cc-root .cc-ks-class-item.active .cc-ks-class-desc{color:#25234A}
#cc-root .cc-ks-class-count{flex:none;min-width:32px;text-align:center;background:#25234A;color:#A7D8FF;border-radius:999px;padding:4px 9px;font-size:12px;font-weight:700}
#cc-root .cc-ks-class-item.active .cc-ks-class-count{background:#040910;color:#A7D8FF}

#cc-root .cc-ks-toolbar{padding:14px 18px 0}
#cc-root .cc-ks-search{position:relative}
#cc-root .cc-ks-search svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#9FADEB;pointer-events:none}
#cc-root .cc-ks-input{width:100%;background:#25234A;border:1px solid #25234A;color:#FFFFFF;border-radius:11px;padding:10px 12px 10px 38px;font-size:13.5px;transition:border-color .15s ease,box-shadow .15s ease}
#cc-root .cc-ks-input::placeholder{color:#9FADEB}
#cc-root .cc-ks-input:focus{border-color:#A7D8FF;box-shadow:0 0 0 3px rgba(167,216,255,.22);outline:none}

#cc-root .cc-ks-table-wrap{overflow-x:auto;padding:14px 18px 18px}
#cc-root .cc-ks-table{width:100%;min-width:600px;border-collapse:collapse}
#cc-root .cc-ks-table th{text-align:left;font-size:10.5px;font-weight:600;letter-spacing:.08em;color:#9FADEB;padding:10px 12px;border-bottom:1px solid #25234A;white-space:nowrap}
#cc-root .cc-ks-table td{padding:12px;font-size:13.5px;color:#FFFFFF;border-bottom:1px solid rgba(37,35,74,.7);vertical-align:middle}
#cc-root .cc-ks-table tbody tr{transition:background .14s ease}
#cc-root .cc-ks-table tbody tr:hover{background:rgba(37,35,74,.35)}
#cc-root .cc-ks-cell-user{display:flex;align-items:center;gap:11px;min-width:0}
#cc-root .cc-ks-u{min-width:0}
#cc-root .cc-ks-u b{display:block;font-size:13.5px;font-weight:600;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:230px}
#cc-root .cc-ks-u span{display:block;font-size:12px;color:#9FADEB;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:230px;margin-top:1px}
#cc-root .cc-ks-nis{font-size:12px;color:#A7D8FF}
#cc-root .cc-ks-status{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;padding:5px 10px;border-radius:999px;border:1px solid #25234A;background:#25234A;color:#9FADEB;white-space:nowrap}
#cc-root .cc-ks-status i{width:7px;height:7px;border-radius:50%;background:#9FADEB;flex:none}
#cc-root .cc-ks-status.ok{color:#A7D8FF}
#cc-root .cc-ks-status.ok i{background:#A7D8FF;box-shadow:0 0 0 3px rgba(167,216,255,.18)}
#cc-root .cc-ks-td-actions{text-align:right;white-space:nowrap}
#cc-root .cc-ks-iconbtn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9px;border:1px solid #25234A;background:#25234A;color:#A7D8FF;margin-left:6px;transition:background .14s ease,color .14s ease,transform .14s ease}
#cc-root .cc-ks-iconbtn:hover{background:#A7D8FF;color:#040910;transform:translateY(-1px)}
#cc-root .cc-ks-iconbtn:active{transform:scale(.96)}
#cc-root .cc-ks-iconbtn.danger{color:#9FADEB}
#cc-root .cc-ks-iconbtn.danger:hover{background:#9FADEB;color:#040910}
#cc-root .cc-ks-table-wrap .cc-empty{border:1px dashed #25234A;border-radius:12px;background:rgba(4,9,16,.35);padding:26px 14px}
#cc-root .cc-ks-table-wrap .cc-empty b{color:#FFFFFF}
#cc-root .cc-ks-table-wrap .cc-empty p{color:#9FADEB}

/* Tombol sekunder (Import Excel) — palet sama, tanpa warna tambahan */
#cc-root .cc-ks-btn-secondary{display:inline-flex;align-items:center;gap:7px;background:#25234A;border:1px solid #25234A;color:#A7D8FF;border-radius:10px;padding:9px 14px;font-size:13px;font-weight:700;line-height:1;transition:transform .15s ease,background .15s ease,color .15s ease,border-color .15s ease}
#cc-root .cc-ks-btn-secondary svg{flex:none}
#cc-root .cc-ks-btn-secondary:hover{background:#0F0920;color:#FFFFFF;border-color:#9FADEB;transform:translateY(-1px)}
#cc-root .cc-ks-btn-secondary:active{transform:translateY(0) scale(.98)}
#cc-root .cc-ks-btn-secondary:focus-visible{outline:2px solid #A7D8FF;outline-offset:2px}

/* Modal Import Excel Siswa */
#cc-root .cc-ks-imp-info{background:#040910;border:1px solid #25234A;border-radius:12px;padding:12px 14px;margin-bottom:14px}
#cc-root .cc-ks-imp-info p{font-size:12.5px;line-height:1.55;color:#9FADEB}
#cc-root .cc-ks-imp-info p+p{margin-top:6px}
#cc-root .cc-ks-imp-info strong{color:#FFFFFF}
#cc-root .cc-ks-imp-drop{display:flex;align-items:center;gap:14px;background:#25234A;border:1.5px dashed #9FADEB;border-radius:14px;padding:16px 18px;color:#A7D8FF}
#cc-root .cc-ks-imp-drop-text{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
#cc-root .cc-ks-imp-drop-text b{font-size:13.5px;font-weight:700;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-root .cc-ks-imp-drop-text span{font-size:12px;color:#9FADEB}
#cc-root .cc-ks-imp-error{background:#25234A;border:1px solid #9FADEB;color:#FFFFFF;border-radius:10px;padding:10px 14px;font-size:13px;margin-top:12px}
#cc-root .cc-ks-imp-summary{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
#cc-root .cc-ks-imp-chip{display:inline-flex;align-items:center;gap:6px;background:#25234A;border:1px solid #25234A;color:#9FADEB;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:600}
#cc-root .cc-ks-imp-chip b{color:#FFFFFF;font-weight:800}
#cc-root .cc-ks-imp-chip.ok{background:#A7D8FF;border-color:#A7D8FF;color:#040910}
#cc-root .cc-ks-imp-chip.ok b{color:#040910}
#cc-root .cc-ks-imp-chip.warn{border-color:#9FADEB;color:#FFFFFF}
#cc-root .cc-ks-imp-chip.bad{color:#9FADEB}
#cc-root .cc-ks-imp-message{font-size:12.5px;color:#9FADEB;line-height:1.55;margin-top:10px}
#cc-root .cc-ks-imp-desc{font-size:13px;color:#9FADEB;margin-top:14px}
#cc-root .cc-ks-imp-group{margin-top:18px}
#cc-root .cc-ks-imp-group-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:10px}
#cc-root .cc-ks-imp-group-head h4{font-size:13.5px;font-weight:700;color:#FFFFFF}
#cc-root .cc-ks-imp-group-head p{font-size:12px;color:#9FADEB;line-height:1.5;margin-top:2px;max-width:560px}
#cc-root .cc-ks-imp-rows{display:flex;flex-direction:column;gap:8px}
#cc-root .cc-ks-imp-row{background:#0F0920;border:1px solid #25234A;border-radius:12px;padding:12px 14px}
#cc-root .cc-ks-imp-row-main{display:flex;align-items:flex-start;gap:12px}
#cc-root .cc-ks-imp-rownum{flex:none;font-size:11px;font-weight:700;color:#A7D8FF;background:#25234A;border-radius:999px;padding:4px 9px;margin-top:2px}
#cc-root .cc-ks-imp-row-id{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}
#cc-root .cc-ks-imp-row-id b{font-size:13.5px;font-weight:700;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-root .cc-ks-imp-row-id span{font-size:12px;color:#9FADEB;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-root .cc-ks-imp-badge{flex:none;font-size:11px;font-weight:700;border-radius:999px;padding:5px 10px;border:1px solid #25234A;background:#25234A;color:#9FADEB;white-space:nowrap}
#cc-root .cc-ks-imp-badge.is-ready,#cc-root .cc-ks-imp-badge.is-imported{background:#A7D8FF;border-color:#A7D8FF;color:#040910}
#cc-root .cc-ks-imp-badge.is-already_registered{background:#25234A;border-color:#9FADEB;color:#A7D8FF}
#cc-root .cc-ks-imp-badge.is-duplicate_in_file{background:#9FADEB;border-color:#9FADEB;color:#040910}
#cc-root .cc-ks-imp-badge.is-needs_check{background:#FFFFFF;border-color:#FFFFFF;color:#040910}
#cc-root .cc-ks-imp-badge.is-invalid{background:#040910;border-color:#25234A;color:#9FADEB}
#cc-root .cc-ks-imp-reason{font-size:12.5px;line-height:1.55;color:#FFFFFF;margin-top:8px}
#cc-root .cc-ks-imp-meta{font-size:12px;line-height:1.55;color:#9FADEB;margin-top:4px}
#cc-root .cc-ks-imp-meta strong{color:#A7D8FF}

@media(max-width:1100px){
  #cc-root .cc-ks-grid{grid-template-columns:1fr}
  #cc-root .cc-ks-class-list{flex-direction:row;flex-wrap:wrap}
  #cc-root .cc-ks-class-item{flex:1 1 200px}
}
@media(max-width:640px){
  #cc-root .cc-ks-stats{grid-template-columns:1fr}
  #cc-root .cc-ks-stat{padding:15px}
  #cc-root .cc-ks-class-list{flex-direction:column}
  #cc-root .cc-ks-class-item{flex:none}
  #cc-root .cc-ks-panel-head{padding:14px}
  #cc-root .cc-ks-panel-actions{width:100%}
  #cc-root .cc-ks-btn-primary{flex:1;justify-content:center}
  #cc-root .cc-ks-btn-secondary{flex:1;justify-content:center}
  #cc-root .cc-ks-imp-drop{flex-wrap:wrap}
  #cc-root .cc-ks-toolbar{padding:12px 14px 0}
  #cc-root .cc-ks-table-wrap{padding:12px 14px 14px}
}
@media(prefers-reduced-motion:reduce){
  #cc-root .cc-ks-page *,#cc-root .cc-ks-page *::before,#cc-root .cc-ks-page *::after{animation:none!important;transition:none!important}
}

/* --- Chrome Admin bersama: perapian sidebar/topbar (tanpa mengubah menu) --- */
#cc-root .cc-side{border-right:1px solid #25234A}
#cc-root .cc-nav-item{border:1px solid transparent;border-radius:11px}
#cc-root .cc-nav-item:hover{border-color:#25234A}
#cc-root .cc-topbar{border-bottom:1px solid #25234A}
`;

/* ---------------- Komponen kecil ---------------- */
function useNow() {
  const [n, setN] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setN(new Date()), 1000); return () => window.clearInterval(t); }, []);
  return n;
}
function Avatar({ user, size = 36 }: { user: Pick<User, "name" | "id">; size?: number }) {
  const c = AVATAR_COLORS[hashStr(user.id) % AVATAR_COLORS.length];
  return (
    <span className="cc-ava" style={{ width: size, height: size, background: c, fontSize: Math.max(10, Math.round(size * 0.34)) }}>
      {initials(user.name)}
    </span>
  );
}
function EmptyState({ icon = "search", title, sub }: { icon?: string; title: string; sub?: string }) {
  return (
    <div className="cc-empty">
      <Icon name={icon} size={34} />
      <b>{title}</b>
      {sub ? <p>{sub}</p> : null}
    </div>
  );
}
function Modal({ open, onClose, title, sub, children, width }:
  { open: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const h = (ev: KeyboardEvent) => { if (ev.key === "Escape") onClose(); };
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="cc-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cc-modal" style={width ? { maxWidth: width } : undefined} role="dialog" aria-modal="true">
        <div className="cc-modal-head">
          <div><h3>{title}</h3>{sub ? <p>{sub}</p> : null}</div>
          <button type="button" className="cc-iconbtn" onClick={onClose} aria-label="Tutup"><Icon name="x" size={17} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
function ConfirmModal({ open, onClose, onConfirm, title, message, confirmLabel = "Hapus" }:
  { open: boolean; onClose: () => void; onConfirm: () => void | Promise<void>; title: string; message: ReactNode; confirmLabel?: string }) {
  return (
    <Modal open={open} onClose={onClose} title={title} width={440}>
      <div className="cc-modal-body"><p className="cc-confirm-msg">{message}</p></div>
      <div className="cc-modal-foot">
        <button type="button" className="cc-btn" onClick={onClose}>Batal</button>
        <button type="button" className="cc-btn cc-btn-danger" onClick={onConfirm}><Icon name="trash" size={15} />{confirmLabel}</button>
      </div>
    </Modal>
  );
}
function ToastHost({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="cc-toasts">
      {toasts.map(t => (
        <div key={t.id} className={`cc-toast ${t.type}`}>
          <Icon name={t.type === "ok" ? "check" : "info"} size={16} /><span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
function ActivityRow({ a }: { a: Activity }) {
  return (
    <li className="cc-act">
      <span className="cc-act-dot" style={{ background: KIND_COLOR[a.kind] }} />
      <div>
        <p>{a.action}{a.target ? <> — <strong>{a.target}</strong></> : null}</p>
        <small>{a.actor} · {relTime(a.ts)}</small>
      </div>
    </li>
  );
}

/* ---------------- Modal akun (tambah/edit semua peran) ---------------- */
function AccountModal({ open, initial, lockRole, majors, presetClass, onClose, onSave }:
  {
    open: boolean; initial: User | null; lockRole?: Role; majors: Major[];
    /** Kelas terpilih dari halaman — hanya dipakai saat menambah akun baru (bukan edit). */
    presetClass?: SchoolClass | null;
    onClose: () => void; onSave: (f: UserFormState, editingId: string | null) => string | null | Promise<string | null>;
  }) {
  const [f, setF] = useState<UserFormState>({ name: "", email: "", password: "", role: "siswa", status: "aktif", nis: "", nisn: "", nip: "", jurusanId: "", kelas: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [initId, setInitId] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setInitId(initial.id);
      setF({
        name: initial.name, email: initial.email, password: initial.password, role: initial.role, status: initial.status,
        nis: initial.nis ?? "", nisn: initial.nisn ?? "", nip: initial.nip ?? "", jurusanId: initial.jurusanId ?? majors[0]?.id ?? "", kelas: initial.kelas ?? "",
      });
    } else {
      setInitId(null);
      /* Tambah siswa dari kelas terpilih: kelas & jurusan (relasi majorId kelas) terisi otomatis.
         Jika kelas tidak memiliki jurusan yang valid, jurusan dibiarkan kosong untuk dipilih manual. */
      const presetMajorId = presetClass && majors.some(m => m.id === presetClass.majorId) ? presetClass.majorId : "";
      setF({
        name: "", email: "", password: genPass(), role: lockRole ?? "siswa", status: "aktif", nis: "", nisn: "", nip: "",
        jurusanId: presetClass ? presetMajorId : (majors[0]?.id ?? ""),
        kelas: presetClass?.name ?? "",
        classId: presetClass?.id,
        backendClassId: presetClass?.backendId,
      });
    }
    setErrs({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  const set = <K extends keyof UserFormState>(k: K, v: UserFormState[K]) => setF(p => ({ ...p, [k]: v }));

  /* Preset hanya berlaku saat menambah (bukan edit): kelas terkunci, jurusan terkunci bila relasi valid. */
  const lockedClass = !initial ? (presetClass ?? null) : null;
  const presetMajor = lockedClass ? majors.find(m => m.id === lockedClass.majorId) : undefined;
  const majorLocked = !!presetMajor;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    /* Nilai efektif: kelas & jurusan preset selalu diambil dari kelas terpilih, bukan state lama. */
    const effective: UserFormState = lockedClass
      ? {
          ...f,
          kelas: lockedClass.name,
          classId: lockedClass.id,
          backendClassId: lockedClass.backendId,
          jurusanId: presetMajor ? presetMajor.id : f.jurusanId,
        }
      : f;
    const er: Record<string, string> = {};
    if (effective.name.trim().length < 3) er.name = "Nama minimal 3 karakter.";
    if (!/^\S+@\S+\.\S+$/.test(effective.email.trim())) er.email = "Format email tidak valid.";
    if ((!initId || effective.password) && effective.password.length < 6) er.password = "Minimal 6 karakter.";
    if (effective.role === "siswa" && !effective.jurusanId) er.jurusanId = "Pilih jurusan.";
    if (effective.role === "siswa" && !initId && !effective.nisn.trim()) er.nisn = "NISN wajib diisi untuk siswa.";
    if (Object.keys(er).length) { setErrs(er); return; }
    setSaving(true);
    try {
      const res = await onSave(effective, initId);
      if (res) setErrs(/nisn/i.test(res) ? { nisn: res } : { email: res }); else onClose();
    } finally {
      setSaving(false);
    }
  };

  const isSiswa = f.role === "siswa";
  const isGuru = f.role === "guru";

  return (
    <Modal open={open} onClose={onClose} width={600}
      title={initId ? "Edit Akun" : "Tambah Akun Baru"}
      sub={initId ? "Perbarui data akun pengguna." : "Lengkapi data pengguna baru, pilih perannya, lalu simpan."}>
      <form onSubmit={submit} noValidate>
        <div className="cc-modal-body">
          <div className="cc-fgrid">
            <div className="cc-field">
              <label className="cc-label">Nama lengkap</label>
              <input className={`cc-input${errs.name ? " bad" : ""}`} value={f.name} onChange={e => set("name", e.target.value)} placeholder="cth. Aisyah Putri Ramadhani" />
              {errs.name && <p className="cc-ferr">{errs.name}</p>}
            </div>
            <div className="cc-field">
              <label className="cc-label">Email</label>
              <input className={`cc-input${errs.email ? " bad" : ""}`} type="email" value={f.email} onChange={e => set("email", e.target.value)} placeholder="nama@cittclass.sch.id" />
              {errs.email && <p className="cc-ferr">{errs.email}</p>}
            </div>
            <div className="cc-field">
              <label className="cc-label">Kata sandi</label>
              <div className="cc-pass">
                <input className={`cc-input${errs.password ? " bad" : ""}`} type={show ? "text" : "password"} value={f.password} onChange={e => set("password", e.target.value)} />
                <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "Sembunyikan sandi" : "Tampilkan sandi"}>
                  <Icon name={show ? "eyeOff" : "eye"} size={15} />
                </button>
              </div>
              {errs.password && <p className="cc-ferr">{errs.password}</p>}
              <button type="button" className="cc-minibtn" onClick={() => { set("password", genPass()); setShow(true); }}>
                <Icon name="key" size={13} />Buat otomatis
              </button>
            </div>
            <div className="cc-field">
              <label className="cc-label">{isSiswa ? "NIS" : "NIP / Nomor induk"}</label>
              <input className="cc-input" value={isSiswa ? f.nis : f.nip}
                onChange={e => set(isSiswa ? "nis" : "nip", e.target.value)}
                placeholder={isSiswa ? "cth. 2210001" : "opsional"} />
            </div>
            {isSiswa && <div className="cc-field">
              <label className="cc-label">NISN</label>
              <input className={`cc-input${errs.nisn ? " bad" : ""}`} value={f.nisn}
                onChange={e => set("nisn", e.target.value)} placeholder="Nomor Induk Siswa Nasional" />
              {errs.nisn && <p className="cc-ferr">{errs.nisn}</p>}
            </div>}
            <div className="cc-field">
              <label className="cc-label">Peran</label>
              <select className="cc-select" value={f.role} disabled={!!lockRole} onChange={e => set("role", e.target.value as Role)}>
                {(Object.keys(ROLE_LABEL) as Role[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </div>
            <div className="cc-field">
              <label className="cc-label">Status akun</label>
              <div className="cc-seg">
                <button type="button" className={f.status === "aktif" ? "on" : ""} onClick={() => set("status", "aktif")}>Aktif</button>
                <button type="button" className={f.status === "nonaktif" ? "on" : ""} onClick={() => set("status", "nonaktif")}>Nonaktif</button>
              </div>
            </div>
            {isSiswa && (
              <>
                <div className="cc-field">
                  <label className="cc-label">Jurusan</label>
                  {majorLocked && presetMajor ? (
                    <>
                      <div className="cc-input" style={{ cursor: "not-allowed" }}>{presetMajor.code} — {presetMajor.name}</div>
                      <p className="cc-subnote"><Icon name="lock" size={13} /> Jurusan mengikuti kelas yang dipilih (otomatis).</p>
                    </>
                  ) : (
                    <>
                      <select className={`cc-select${errs.jurusanId ? " bad" : ""}`} value={f.jurusanId} onChange={e => set("jurusanId", e.target.value)}>
                        {majors.length === 0 && <option value="">Belum ada jurusan</option>}
                        {majors.map(m => <option key={m.id} value={m.id}>{m.code} — {m.name}</option>)}
                      </select>
                      {errs.jurusanId && <p className="cc-ferr">{errs.jurusanId}</p>}
                    </>
                  )}
                </div>
                <div className="cc-field">
                  <label className="cc-label">Kelas</label>
                  {lockedClass ? (
                    <>
                      <div className="cc-input" style={{ cursor: "not-allowed" }}>{lockedClass.name}</div>
                      <p className="cc-subnote"><Icon name="lock" size={13} /> Kelas terisi otomatis dari daftar kelas yang dipilih.</p>
                    </>
                  ) : (
                    <input className="cc-input" value={f.kelas} onChange={e => set("kelas", e.target.value)} placeholder="cth. XI RPL 1" />
                  )}
                </div>
              </>
            )}
            {isGuru && (
              <div className="cc-subnote cc-span2">
                <Icon name="info" size={14} />
                <span>Mata pelajaran yang diampu diatur pada menu <b>&nbsp;Guru &amp; Mapel&nbsp;</b> setelah akun dibuat.</span>
              </div>
            )}
          </div>
        </div>
        <div className="cc-modal-foot">
          <button type="button" className="cc-btn" onClick={onClose}>Batal</button>
          <button type="submit" className="cc-btn cc-btn-primary" disabled={saving}><Icon name="check" size={15} />{saving ? "Menyimpan…" : initId ? "Simpan Perubahan" : "Buat Akun"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- Modal jurusan ---------------- */
function MajorModal({ open, initial, onClose, onSave }:
  { open: boolean; initial: Major | null; onClose: () => void; onSave: (d: { code: string; name: string; desc: string }, editingId: string | null) => Promise<string | null> }) {
  const [form, setForm] = useState({ code: "", name: "", desc: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [initId, setInitId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setInitId(initial?.id ?? null);
    setForm(initial ? { code: initial.code, name: initial.name, desc: initial.desc } : { code: "", name: "", desc: "" });
    setErrs({});
  }, [open, initial]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (form.code.trim().length < 2) er.code = "Kode 2–5 karakter.";
    if (form.name.trim().length < 3) er.name = "Nama minimal 3 karakter.";
    if (Object.keys(er).length) { setErrs(er); return; }
    setSaving(true);
    try {
      const res = await onSave(form, initId);
      if (res) setErrs({ code: res }); else onClose();
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} width={520}
      title={initId ? "Edit Jurusan" : "Tambah Jurusan"} sub="Program keahlian yang tersedia bagi siswa.">
      <form onSubmit={submit} noValidate>
        <div className="cc-modal-body">
          <div className="cc-fgrid">
            <div className="cc-field">
              <label className="cc-label">Kode</label>
              <input className={`cc-input${errs.code ? " bad" : ""}`} value={form.code} onChange={e => setForm(p => ({ ...p, code: e.target.value.toUpperCase() }))} maxLength={5} placeholder="cth. RPL" />
              {errs.code && <p className="cc-ferr">{errs.code}</p>}
            </div>
            <div className="cc-field">
              <label className="cc-label">Nama jurusan</label>
              <input className={`cc-input${errs.name ? " bad" : ""}`} value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="cth. Rekayasa Perangkat Lunak" />
              {errs.name && <p className="cc-ferr">{errs.name}</p>}
            </div>
            <div className="cc-field cc-span2">
              <label className="cc-label">Deskripsi singkat</label>
              <input className="cc-input" value={form.desc} onChange={e => setForm(p => ({ ...p, desc: e.target.value }))} placeholder="Fokus pembelajaran jurusan ini…" />
            </div>
          </div>
        </div>
        <div className="cc-modal-foot">
          <button type="button" className="cc-btn" onClick={onClose} disabled={saving}>Batal</button>
          <button type="submit" className="cc-btn cc-btn-primary" disabled={saving}><Icon name="check" size={15} />{saving ? "Menyimpan…" : "Simpan"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- Halaman: Beranda ---------------- */
function PageHome({ db, adminName, goto }: { db: DB; adminName: string; goto: (p: PageKey) => void }) {
  const now = new Date();
  const h = now.getHours();
  const greet = h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 19 ? "Selamat sore" : "Selamat malam";
  const [af, setAf] = useState<"semua" | ActivityKind>("semua");

  const siswa = db.users.filter(u => u.role === "siswa").length;
  const guru = db.users.filter(u => u.role === "guru").length;
  const aktif = db.users.filter(u => u.status === "aktif").length;
  const totalKelas = db.classes.filter(c => c.status === "aktif").length;
  const totalMapel = new Set(db.users.flatMap(u => u.subjects ?? [])).size;
  const baru = db.users.filter(u => now.getTime() - u.createdAt < 7 * 864e5).length;
  const hariIni = db.activities.filter(a => new Date(a.ts).toDateString() === now.toDateString()).length;

  const acts = useMemo(() =>
    db.activities.filter(a => af === "semua" || a.kind === af).slice(0, 6),
    [db.activities, af]);

  const roleOrder: Role[] = ["siswa", "guru", "admin", "kurikulum", "kepsek"];
  const maxRole = Math.max(1, ...roleOrder.map(r => db.users.filter(u => u.role === r).length));

  const QUICK: { icon: string; label: string; page: PageKey }[] = [
    { icon: "userPlus", label: "Tambah akun pengguna baru", page: "accounts" },
    { icon: "plus", label: "Tambah kelas baru", page: "classes" },
    { icon: "layers", label: "Kelola jurusan & data siswa", page: "majors" },
    { icon: "book", label: "Atur mapel yang diampu guru", page: "teachers" },
    { icon: "activity", label: "Lihat seluruh riwayat aktivitas", page: "activity" },
  ];

  return (
    <div>
      <div className="cc-greet">
        <h1>{greet}, <em>{adminName}</em>.</h1>
        <p>
          Ada {hariIni} aktivitas tercatat hari ini — semuanya berjalan tertib.{" "}
          <button onClick={() => goto("activity")}>Lihat riwayat lengkap</button>
        </p>
      </div>

      <div className="cc-stats">
        <div className="cc-stat"><small>Total Akun</small><b>{db.users.length}</b><span>{aktif} akun aktif</span></div>
        <div className="cc-stat"><small>Guru</small><b>{guru}</b><span>{db.users.filter(u => u.role === "guru" && u.status === "aktif").length} aktif mengajar</span></div>
        <div className="cc-stat"><small>Siswa</small><b>{siswa}</b><span>{baru > 0 ? <><em>+{baru}</em> baru minggu ini</> : "terdaftar"}</span></div>
        <div className="cc-stat"><small>Kelas</small><b>{totalKelas}</b><span>kelas terdaftar</span></div>
        <div className="cc-stat"><small>Jurusan</small><b>{db.majors.length}</b><span>program keahlian</span></div>
        <div className="cc-stat"><small>Mata Pelajaran</small><b>{totalMapel}</b><span>diampu oleh guru</span></div>
      </div>

      <div className="cc-home-grid">
        <section className="cc-panel">
          <div className="cc-panel-head">
            <h3>Aktivitas <em>Terbaru</em></h3>
            <span className="cc-spacer" />
            <div className="cc-chips">
              {(["semua", "akun", "jurusan", "mapel", "sesi"] as const).map(k => (
                <button key={k} className={`cc-chipf${af === k ? " on" : ""}`} onClick={() => setAf(k)}>
                  {k === "semua" ? "Semua" : KIND_LABEL[k]}
                </button>
              ))}
            </div>
          </div>
          {acts.length === 0
            ? <EmptyState icon="activity" title="Belum ada aktivitas" sub="Setiap perubahan akan tercatat otomatis di sini." />
            : <ul className="cc-acts">{acts.map(a => <ActivityRow key={a.id} a={a} />)}</ul>}
          <div className="cc-panel-foot">
            <button className="cc-linkbtn" onClick={() => goto("activity")}>Lihat semua aktivitas <Icon name="arrowRight" size={14} /></button>
          </div>
        </section>

        <div className="cc-stack">
          <section className="cc-panel">
            <div className="cc-panel-head"><h3>Distribusi <em>Peran</em></h3></div>
            <div className="cc-dist">
              {roleOrder.map(r => {
                const c = db.users.filter(u => u.role === r).length;
                return (
                  <div className="cc-dist-row" key={r}>
                    <small>{ROLE_LABEL[r]}</small>
                    <div className="cc-dist-track">
                      <div className="cc-dist-fill" style={{ width: `${Math.round((c / maxRole) * 100)}%`, background: ROLE_BAR[r] }} />
                    </div>
                    <b>{c}</b>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="cc-panel">
            <div className="cc-panel-head"><h3>Akses <em>Cepat</em></h3></div>
            <div className="cc-quick">
              {QUICK.map(q => (
                <button key={q.label} onClick={() => goto(q.page)}>
                  <Icon name={q.icon} size={16} /><span>{q.label}</span>
                  <Icon name="arrowRight" size={15} className="cc-go" />
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Halaman: Manajemen Jurusan ---------------- */
function PageClasses({ classes, majors, users, onSave, onDeactivate, onSaveMajor, onDeleteMajor }: {
  classes: SchoolClass[]; majors: Major[]; users: User[];
  onSave: (data: Omit<SchoolClass, "id" | "backendId">, editingId: string | null) => string | null | Promise<string | null>;
  onDeactivate: (id: string) => void;
  onSaveMajor: (data: { code: string; name: string; desc: string }, editingId: string | null) => Promise<string | null>;
  onDeleteMajor: (id: string) => Promise<boolean>;
}) {
  const [selectedMajorId, setSelectedMajorId] = useState<string | null>(null);
  const [majorModal, setMajorModal] = useState<{ open: boolean; editing: Major | null } | null>(null);
  const [majorToDelete, setMajorToDelete] = useState<Major | null>(null);
  const [deletingMajor, setDeletingMajor] = useState(false);
  const [classModal, setClassModal] = useState<SchoolClass | "new" | null>(null);
  const [classToDeactivate, setClassToDeactivate] = useState<SchoolClass | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [savingClass, setSavingClass] = useState(false);
  const teachers = users.filter(u => u.role === "guru" && u.status === "aktif");
  const selectedMajor = majors.find(m => m.id === selectedMajorId) ?? null;
  const majorClasses = classes.filter(c => c.majorId === selectedMajorId);
  const filteredMajors = majors.filter(m => `${m.code} ${m.name}`.toLowerCase().includes(query.toLowerCase()));

  const saveClass = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSavingClass(true);
    try {
      const problem = await onSave({
        name: String(form.get("name") ?? "").trim(),
        level: String(form.get("level") ?? "X"),
        majorId: selectedMajorId ?? "",
        homeroom: String(form.get("homeroom") ?? ""),
        year: String(form.get("year") ?? "2026/2027"),
        status: String(form.get("status") ?? "aktif") as Status,
      }, classModal !== "new" && classModal ? classModal.id : null);
      if (problem) { setError(problem); return; }
      setClassModal(null); setError("");
    } finally {
      setSavingClass(false);
    }
  };

  if (selectedMajor) {
    return <div>
      <div className="cc-page-head">
        <div>
          <button className="cc-btn" onClick={() => { setSelectedMajorId(null); setQuery(""); }} style={{ marginBottom: 10 }}>
            <Icon name="arrowLeft" size={14} />Kembali ke daftar jurusan
          </button>
          <p className="cc-page-sub">Daftar kelas pada jurusan {selectedMajor.code} — {selectedMajor.name}.</p>
        </div>
        <button className="cc-btn cc-btn-primary" onClick={() => setClassModal("new")}>
          <Icon name="plus" size={15} />Tambah Kelas
        </button>
      </div>
      <section className="cc-panel">
        <div className="cc-panel-head">
          <h3>Kelas <em>{selectedMajor.code}</em></h3>
          <span className="cc-spacer" />
          <span className="cc-count">{majorClasses.length} kelas</span>
        </div>
        {majorClasses.length === 0 ? <EmptyState icon="layers" title="Belum ada kelas" sub={`Tambahkan kelas pertama untuk jurusan ${selectedMajor.code}.`} /> : (
          <div className="cc-twrap"><table className="cc-table">
            <thead><tr><th>KELAS</th><th>WALI KELAS</th><th>JUMLAH MURID</th><th>TAHUN AJARAN</th><th>STATUS</th><th /></tr></thead>
            <tbody>{majorClasses.map(c => (
              <tr key={c.id}>
                <td><b>{c.name}</b><small>Tingkat {c.level}</small></td>
                <td>{c.homeroom || "Belum ditentukan"}</td>
                <td>{users.filter(u => u.role === "siswa" && u.kelas === c.name).length} murid</td>
                <td>{c.year}</td>
                <td><span className={`cc-status ${c.status === "aktif" ? "ok" : "off"}`}><i />{c.status === "aktif" ? "Aktif" : "Nonaktif"}</span></td>
                <td><div className="cc-row-actions">
                  <button className="cc-iconbtn" title="Edit kelas" aria-label={`Edit ${c.name}`} onClick={() => setClassModal(c)}><Icon name="pencil" size={14} /></button>
                  {c.status === "aktif" && <button className="cc-iconbtn danger" title="Nonaktifkan kelas" aria-label={`Nonaktifkan ${c.name}`} onClick={() => setClassToDeactivate(c)}><Icon name="trash" size={14} /></button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      {classModal && <Modal open title={classModal === "new" ? "Tambah kelas" : "Edit kelas"} sub={`Lengkapi informasi kelas untuk jurusan ${selectedMajor.code}.`} onClose={() => { setClassModal(null); setError(""); }}>
        <form onSubmit={saveClass}>
          <div className="cc-modal-body">
            <div className="cc-field"><label className="cc-label">Nama kelas <b>*</b></label><input name="name" className="cc-input" required placeholder={`Contoh: XI ${selectedMajor.code} 1`} defaultValue={classModal === "new" ? "" : classModal.name} /></div>
            <div className="cc-form-grid">
              <div className="cc-field"><label className="cc-label">Tingkat <b>*</b></label><select name="level" className="cc-select" defaultValue={classModal === "new" ? "X" : classModal.level}><option>X</option><option>XI</option><option>XII</option></select></div>
              <div className="cc-field"><label className="cc-label">Tahun ajaran <b>*</b></label><input name="year" className="cc-input" required defaultValue={classModal === "new" ? "2026/2027" : classModal.year} /></div>
            </div>
            <div className="cc-field"><label className="cc-label">Wali kelas</label><select name="homeroom" className="cc-select" defaultValue={classModal === "new" ? "" : classModal.homeroom}><option value="">Belum ditentukan</option>{teachers.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}</select></div>
            <p className="cc-subnote cc-span2"><Icon name="info" size={14} /><span>Kelas dan siswanya akan terlihat di Guru setelah wali kelas dipilih atau kelas ditugaskan melalui menu <b>Guru &amp; Mapel</b>.</span></p>
            <div className="cc-field"><label className="cc-label">Status</label><select name="status" className="cc-select" defaultValue={classModal === "new" ? "aktif" : classModal.status}><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></div>
            {error && <div className="cc-err"><Icon name="info" size={15} />{error}</div>}
          </div>
          <div className="cc-modal-foot"><button type="button" className="cc-btn" onClick={() => setClassModal(null)} disabled={savingClass}>Batal</button><button type="submit" className="cc-btn cc-btn-primary" disabled={savingClass}><Icon name="check" size={15} />{savingClass ? "Menyimpan…" : "Simpan kelas"}</button></div>
        </form>
      </Modal>}
      <ConfirmModal open={!!classToDeactivate} title="Nonaktifkan kelas?" confirmLabel="Nonaktifkan" onClose={() => setClassToDeactivate(null)} message={<>Kelas <strong>{classToDeactivate?.name}</strong> akan dinonaktifkan. Data siswa tetap tersimpan.</>} onConfirm={() => { if (classToDeactivate) onDeactivate(classToDeactivate.id); setClassToDeactivate(null); }} />
    </div>;
  }

  return <div>
    <div className="cc-page-head"><div><p className="cc-page-sub">Pilih jurusan untuk melihat seluruh kelas, wali kelas, dan jumlah murid di dalamnya.</p></div><button className="cc-btn cc-btn-primary" onClick={() => setMajorModal({ open: true, editing: null })}><Icon name="plus" size={15} />Tambah Jurusan</button></div>
    <section className="cc-major-list" aria-label="Daftar jurusan">
      <div className="cc-major-list-head"><h3>Daftar Jurusan</h3><div className="cc-major-tools"><input className="cc-input" placeholder="Cari kode atau nama jurusan…" value={query} onChange={e => setQuery(e.target.value)} aria-label="Cari jurusan" /><span className="cc-count">{filteredMajors.length} jurusan</span></div></div>
      {filteredMajors.length === 0 ? <EmptyState icon="layers" title="Jurusan belum tersedia" sub="Tambahkan jurusan untuk mulai mengelola kelas." /> : (
        <div className="cc-major-grid">{filteredMajors.map(m => {
            const majorClassesCount = classes.filter(c => c.majorId === m.id).length;
            const studentCount = users.filter(u => u.role === "siswa" && u.jurusanId === m.id).length;
            return <article key={m.id} className="cc-major-card">
              <div className="cc-major-card-top"><span className="cc-mj-chip">{m.code}</span></div>
              <h4>{m.name}</h4>
              <p>{m.desc}</p>
              <div className="cc-major-stats">
                <span>Jumlah kelas<b>{majorClassesCount} kelas</b></span>
                <span>Jumlah murid<b>{studentCount} murid</b></span>
              </div>
              <div className="cc-major-actions">
                <button title="Lihat kelas" aria-label={`Lihat kelas jurusan ${m.code}`} onClick={() => setSelectedMajorId(m.id)}><Icon name="arrowRight" size={13} />Lihat</button>
                <button title="Edit jurusan" aria-label={`Edit ${m.name}`} onClick={() => setMajorModal({ open: true, editing: m })}><Icon name="pencil" size={13} />Edit</button>
                <button className="danger" title="Hapus jurusan" aria-label={`Hapus ${m.name}`} onClick={() => setMajorToDelete(m)}><Icon name="trash" size={13} />Hapus</button>
              </div>
            </article>;
          })}
        </div>
      )}
    </section>
    <MajorModal open={!!majorModal?.open} initial={majorModal?.editing ?? null} onClose={() => setMajorModal(null)} onSave={onSaveMajor} />
    <ConfirmModal open={!!majorToDelete} title="Hapus jurusan?" onClose={() => setMajorToDelete(null)}
      message={<>Jurusan <strong>{majorToDelete?.name}</strong> akan dihapus. Data kelas yang terhubung tidak ikut terhapus, tetapi perlu diperiksa kembali.</>}
      onConfirm={async () => {
        if (!majorToDelete || deletingMajor) return;
        setDeletingMajor(true);
        try {
          if (await onDeleteMajor(majorToDelete.id)) setMajorToDelete(null);
        } finally {
          setDeletingMajor(false);
        }
      }} />
  </div>;
}

/* ---------------- Halaman: Kelola Akun ---------------- */
function PageAccounts({ users, majors, currentUserId, onSave, onDelete }:
  {
    users: User[]; majors: Major[]; currentUserId: string;
    onSave: (f: UserFormState, editingId: string | null) => string | null | Promise<string | null>;
    onDelete: (id: string) => void;
  }) {
  const [q, setQ] = useState("");
  const [rf, setRf] = useState<"semua" | Role>("semua");
  const [modal, setModal] = useState<{ open: boolean; editing: User | null } | null>(null);
  const [del, setDel] = useState<User | null>(null);

  const list = useMemo(() => users
    .filter(u => rf === "semua" || u.role === rf)
    .filter(u => {
      const s = q.trim().toLowerCase();
      return !s || u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s);
    })
    .sort((a, b) => a.name.localeCompare(b.name)), [users, q, rf]);

  return (
    <div>
      <div className="cc-toolbar">
        <div className="cc-search">
          <Icon name="search" size={15} />
          <input className="cc-input" placeholder="Cari nama atau email…" value={q} onChange={e => setQ(e.target.value)} aria-label="Cari akun" />
        </div>
        <select className="cc-select" style={{ width: 190 }} value={rf} onChange={e => setRf(e.target.value as Role | "semua")} aria-label="Filter peran">
          <option value="semua">Semua peran</option>
          {(Object.keys(ROLE_LABEL) as Role[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
        <span className="cc-tspacer" />
        <button className="cc-btn cc-btn-primary" onClick={() => setModal({ open: true, editing: null })}>
          <Icon name="plus" size={15} />Tambah Akun
        </button>
      </div>
      <p className="cc-count">Menampilkan {list.length} dari {users.length} akun</p>

      <div className="cc-twrap">
        {list.length === 0
          ? <EmptyState title="Tidak ada akun yang cocok" sub="Coba ubah kata kunci atau filter peran." />
          : (
            <table>
              <thead>
                <tr><th>Pengguna</th><th>Peran</th><th>Status</th><th>Dibuat</th><th style={{ textAlign: "right" }}>Aksi</th></tr>
              </thead>
              <tbody>
                {list.map(u => (
                  <tr key={u.id}>
                    <td>
                      <div className="cc-cell-user">
                        <Avatar user={u} size={36} />
                        <div className="cc-u"><b>{u.name}</b><span>{u.email}</span></div>
                      </div>
                    </td>
                    <td><span className={`cc-badge cc-role-${u.role}`}>{ROLE_LABEL[u.role]}</span></td>
                    <td>
                      <span className={`cc-status ${u.status === "aktif" ? "ok" : "off"}`}><i />{u.status === "aktif" ? "Aktif" : "Nonaktif"}</span>
                    </td>
                    <td><span className="mono" style={{ fontSize: 11.5 }}>{fmtDate(u.createdAt)}</span></td>
                    <td className="cc-td-actions">
                      <button className="cc-iconbtn green" title="Edit akun" aria-label={`Edit ${u.name}`} onClick={() => setModal({ open: true, editing: u })}><Icon name="pencil" size={15} /></button>
        <button className="cc-iconbtn danger" title={u.id === currentUserId ? "Tidak dapat menonaktifkan akun sendiri" : "Nonaktifkan akun"}
          aria-label={`Nonaktifkan ${u.name}`} disabled={u.id === currentUserId} onClick={() => setDel(u)}>
                        <Icon name="trash" size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>

      <AccountModal open={!!modal?.open} initial={modal?.editing ?? null} majors={majors}
        onClose={() => setModal(null)} onSave={onSave} />
      <ConfirmModal open={!!del} title="Nonaktifkan akun?" confirmLabel="Nonaktifkan" onClose={() => setDel(null)}
        message={<>Akun <strong>{del?.name}</strong> ({del ? ROLE_LABEL[del.role].toLowerCase() : ""}) akan dinonaktifkan. Riwayat dan data terkait tetap tersimpan.</>}
        onConfirm={() => { if (del) onDelete(del.id); setDel(null); }} />
    </div>
  );
}

/* ---------------- Modal: Import Excel Siswa (preview + safe import) ---------------- */
const IMPORT_GROUP_META: Record<string, { title: string; desc: string; badge: string }> = {
  ready: { title: "Siap Diimport", desc: "Siswa baru yang valid dan akan dibuatkan akun.", badge: "Siap" },
  imported: { title: "Berhasil Diimport", desc: "Siswa baru yang berhasil dibuatkan akun.", badge: "Terimport" },
  already_registered: { title: "Sudah Terdaftar", desc: "NISN/email sudah ada di sistem. Akun lama tidak dibuat ulang atau diubah.", badge: "Sudah Terdaftar" },
  duplicate_in_file: { title: "Duplikat di File", desc: "NISN/email muncul lebih dari satu kali pada file yang sama.", badge: "Duplikat" },
  needs_check: { title: "Perlu Pemeriksaan", desc: "NISN sudah terdaftar dengan data berbeda. Siswa tidak dipindahkan dan data lama tidak ditimpa.", badge: "Perlu Pemeriksaan" },
  invalid: { title: "Tidak Valid", desc: "Data tidak lengkap atau kelas belum terdaftar.", badge: "Tidak Valid" },
};

function StudentImportModal({ open, classes, majors, onClose, onImported }: {
  open: boolean; classes: SchoolClass[]; majors: Major[];
  onClose: () => void; onImported: (created: CreatedImportedStudent[]) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResponse | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [busy, setBusy] = useState<"preview" | "import" | "template" | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setFile(null); setPreview(null); setResult(null); setBusy(null); setError("");
    if (fileRef.current) fileRef.current.value = "";
  }, [open]);

  const handleClose = () => { if (!busy) onClose(); };

  const pickFile = (f: File | null) => {
    setError(""); setPreview(null); setResult(null);
    if (!f) { setFile(null); return; }
    if (!/\.xlsx$/i.test(f.name)) { setError("File harus berformat .xlsx. Unduh template untuk format yang benar."); setFile(null); return; }
    setFile(f);
  };

  const buildFormData = (mode: "preview" | "import") => {
    const fd = new FormData();
    if (file) fd.append("file", file);
    fd.append("mode", mode);
    fd.append("scope", "siswa");
    return fd;
  };

  const runPreview = async () => {
    if (!file || busy) return;
    setBusy("preview"); setError("");
    try {
      const res = await adminImportAPI("/admin/import", buildFormData("preview"));
      setPreview(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memeriksa file Excel.");
    } finally { setBusy(null); }
  };

  const runImport = async () => {
    if (!file || busy) return;
    setBusy("import"); setError("");
    try {
      const res = await adminImportAPI("/admin/import", buildFormData("import"));
      setResult(res);
      onImported(res.created_students || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import gagal. Periksa kembali file Anda.");
    } finally { setBusy(null); }
  };

  const downloadTemplate = async () => {
    if (busy) return;
    setBusy("template"); setError("");
    try {
      let token = localStorage.getItem(ADMIN_BACKEND_SESSION_KEY);
      if (!token && localStorage.getItem("cittclass_demo_role") === "admin") {
        token = localStorage.getItem(BACKEND_SESSION_KEY);
      }
      if (!token) throw new Error("Sesi backend admin tidak ditemukan. Keluar lalu masuk kembali sebagai admin.");
      const resp = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"}/api/admin/import/template`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Gagal mengunduh template (HTTP ${resp.status}).`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "template-import-siswa.xlsx";
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunduh template Excel.");
    } finally { setBusy(null); }
  };

  const majorNameFor = (backendId?: number, className?: string) => {
    const sc = (backendId != null ? classes.find(c => c.backendId === backendId) : undefined)
      || classes.find(c => c.name.trim().toLowerCase() === (className ?? "").trim().toLowerCase());
    return sc ? majors.find(m => m.id === sc.majorId)?.name : undefined;
  };

  const renderRows = (rows: StudentImportRowResult[]) => (
    <div className="cc-ks-imp-rows">
      {rows.map((r, i) => {
        const meta = IMPORT_GROUP_META[r.status] ?? IMPORT_GROUP_META.invalid;
        const storedMajor = majorNameFor(r.stored_class_id, r.stored_class_name);
        const excelMajor = majorNameFor(r.class_id, r.class_name);
        return (
          <div className="cc-ks-imp-row" key={`${r.sheet}-${r.row}-${i}`}>
            <div className="cc-ks-imp-row-main">
              <span className="cc-ks-imp-rownum mono">Baris {r.row}</span>
              <div className="cc-ks-imp-row-id">
                <b>{r.name || "—"}</b>
                <span>{r.nisn ? `NISN ${r.nisn}` : "NISN —"}{r.nis ? ` · NIS ${r.nis}` : ""}</span>
                <span>{r.email || "Email —"}</span>
              </div>
              <span className={`cc-ks-imp-badge is-${r.status}`}>{meta.badge}</span>
            </div>
            <p className="cc-ks-imp-reason">{r.reason}</p>
            <p className="cc-ks-imp-meta">
              Kelas Excel: <strong>{r.class_name || "—"}</strong>{excelMajor ? ` · ${excelMajor}` : ""}
              {r.status === "needs_check" && (
                <> · Kelas tersimpan: <strong>{r.stored_class_name || "—"}</strong>{storedMajor ? ` · ${storedMajor}` : ""}{r.stored_name ? ` · ${r.stored_name}` : ""}</>
              )}
              {r.status === "already_registered" && r.stored_name && r.stored_name !== r.name && (
                <> · Tersimpan sebagai <strong>{r.stored_name}</strong></>
              )}
            </p>
          </div>
        );
      })}
    </div>
  );

  const renderGroups = (data: ImportResponse, phase: "preview" | "result") => {
    const order = phase === "preview"
      ? ["ready", "already_registered", "duplicate_in_file", "needs_check", "invalid"]
      : ["imported", "already_registered", "duplicate_in_file", "needs_check", "invalid"];
    return order.map(status => {
      const rows = (data.rows || []).filter(r => r.status === status);
      if (!rows.length) return null;
      const meta = IMPORT_GROUP_META[status];
      return (
        <section className="cc-ks-imp-group" key={status} aria-label={meta.title}>
          <div className="cc-ks-imp-group-head">
            <div>
              <h4>{meta.title}</h4>
              <p>{meta.desc}</p>
            </div>
            <span className="cc-ks-panel-count">{rows.length}</span>
          </div>
          {renderRows(rows)}
        </section>
      );
    });
  };

  const summaryChips = (s?: ImportSummary, phase?: "preview" | "result") => s ? (
    <div className="cc-ks-imp-summary" aria-label="Ringkasan import">
      <span className="cc-ks-imp-chip">Total <b>{s.total}</b></span>
      {phase === "preview"
        ? <span className="cc-ks-imp-chip ok">Siap <b>{s.ready}</b></span>
        : <span className="cc-ks-imp-chip ok">Diimport <b>{s.imported}</b></span>}
      <span className="cc-ks-imp-chip">Sudah Terdaftar <b>{s.already_registered}</b></span>
      <span className="cc-ks-imp-chip">Duplikat <b>{s.duplicate_in_file}</b></span>
      <span className="cc-ks-imp-chip warn">Perlu Pemeriksaan <b>{s.needs_check}</b></span>
      <span className="cc-ks-imp-chip bad">Tidak Valid <b>{s.invalid}</b></span>
    </div>
  ) : null;

  const active = result ?? preview;
  const activePhase: "preview" | "result" = result ? "result" : "preview";

  return (
    <Modal open={open} onClose={handleClose} width={760}
      title="Import Excel Siswa"
      sub="Unggah file, periksa hasil validasinya, lalu konfirmasi import. Siswa baru yang valid saja yang dibuatkan akun.">
      <div className="cc-modal-body">
        <div className="cc-ks-imp-info">
          <p><strong>Format kolom:</strong> Nama, Email, Password, NISN, NIS, Tempat Lahir, Tanggal Lahir, Jenis Kelamin, Kelas.</p>
          <p>NISN adalah identitas utama siswa dan wajib diisi. Kelas harus sudah terdaftar di Daftar Kelas. Password boleh kosong (otomatis <span className="mono">siswa123</span>). NISN/email yang sudah terdaftar, duplikat di file, dan data tidak valid akan dilewati — akun lama tidak diubah.</p>
        </div>

        <div className="cc-ks-imp-drop">
          <Icon name="file" size={26} />
          <div className="cc-ks-imp-drop-text">
            <b>{file ? file.name : "Belum ada file dipilih"}</b>
            <span>{file ? `${(file.size / 1024).toFixed(1)} KB · .xlsx` : "Pilih file .xlsx sesuai template."}</span>
          </div>
          <button type="button" className="cc-btn" onClick={() => fileRef.current?.click()} disabled={!!busy}>
            <Icon name="upload" size={15} /> Pilih File
          </button>
          <input ref={fileRef} type="file" accept=".xlsx" hidden
            onChange={e => { pickFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
        </div>

        {error && <p className="cc-ks-imp-error" role="alert">{error}</p>}

        {active && (
          <>
            {summaryChips(active.summary, activePhase)}
            {active.message && <p className="cc-ks-imp-message">{active.message}</p>}
            {(active.rows || []).length === 0
              ? <p className="cc-ks-imp-desc">Tidak ada data siswa pada file yang diunggah.</p>
              : renderGroups(active, activePhase)}
          </>
        )}
      </div>
      <div className="cc-modal-foot">
        <button type="button" className="cc-btn" onClick={downloadTemplate} disabled={!!busy}>
          <Icon name="download" size={15} />{busy === "template" ? "Mengunduh…" : "Download Template"}
        </button>
        <span className="cc-spacer" />
        {!result && (
          <>
            <button type="button" className="cc-btn" onClick={handleClose} disabled={!!busy}>Batal</button>
            {!preview ? (
              <button type="button" className="cc-btn cc-btn-primary" onClick={runPreview} disabled={!file || !!busy}>
                <Icon name="check" size={15} />{busy === "preview" ? "Memeriksa…" : "Periksa File"}
              </button>
            ) : (
              <button type="button" className="cc-btn cc-btn-primary" onClick={runImport}
                disabled={!file || !!busy || (preview.summary?.ready ?? 0) === 0}>
                <Icon name="upload" size={15} />{busy === "import" ? "Mengimport…" : `Import ${(preview.summary?.ready ?? 0)} Siswa Baru`}
              </button>
            )}
          </>
        )}
        {result && (
          <button type="button" className="cc-btn cc-btn-primary" onClick={handleClose} disabled={!!busy}>
            <Icon name="check" size={15} />Selesai
          </button>
        )}
      </div>
    </Modal>
  );
}

/* ---------------- Halaman: Kelas & Siswa (Premium Redesign) ---------------- */
function PageMajors({ classes, majors, users, onSaveUser, onDeleteUser, onImportedStudents }: {
  classes: SchoolClass[]; majors: Major[]; users: User[];
  onSaveUser: (f: UserFormState, editingId: string | null) => string | null | Promise<string | null>;
  onDeleteUser: (id: string) => void;
  onImportedStudents: (created: CreatedImportedStudent[]) => void;
}) {
  const [selectedClass, setSelectedClass] = useState<string | "all">("all");
  const [studentQuery, setStudentQuery] = useState("");
  const [studentModal, setStudentModal] = useState<{ open: boolean; editing: User | null } | null>(null);
  const [studentToDeactivate, setStudentToDeactivate] = useState<User | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const reduceMotion = useReducedMotion();

  /*
   * Resolusi kelas siswa berbasis class_id:
   * 1) backendClassId / classId numerik -> SchoolClass.backendId
   * 2) classId lokal -> SchoolClass.id
   * 3) fallback nama kelas (data lama localStorage/seed)
   */
  const students = useMemo(() => {
    const byName = new Map<string, SchoolClass>();
    const byLocalId = new Map<string, SchoolClass>();
    const byBackendId = new Map<string, SchoolClass>();
    classes.forEach(c => {
      byName.set(c.name.trim().toLowerCase(), c);
      byLocalId.set(c.id, c);
      if (c.backendId != null) byBackendId.set(String(c.backendId), c);
    });
    const resolveClass = (u: User): SchoolClass | undefined => {
      if (u.backendClassId != null) {
        const hit = byBackendId.get(String(u.backendClassId));
        if (hit) return hit;
      }
      if (u.classId) {
        const hit = byLocalId.get(u.classId) || byBackendId.get(u.classId);
        if (hit) return hit;
      }
      return byName.get((u.kelas ?? "").trim().toLowerCase());
    };
    return users
      .filter(u => u.role === "siswa")
      .map(u => {
        const resolved = resolveClass(u);
        return {
          ...u,
          classId: resolved?.id ?? u.classId,
          backendClassId: u.backendClassId ?? resolved?.backendId,
          kelas: u.kelas ?? resolved?.name,
        };
      });
  }, [users, classes]);

  const selectedClassData = classes.find(c => c.id === selectedClass);
  const targetClassId = selectedClass === "all" ? null : selectedClass;

  const visibleStudents = useMemo(() => students
    .filter(u => targetClassId === null || u.classId === targetClassId)
    .filter(u => {
      const q = studentQuery.trim().toLowerCase();
      return !q || u.name.toLowerCase().includes(q) || (u.nis ?? "").toLowerCase().includes(q);
    })
    .sort((a, b) => a.name.localeCompare(b.name)), [students, targetClassId, studentQuery]);

  /* Statistik dari data aktual */
  const totalKelas = classes.length;
  const totalSiswa = students.length;
  const aktifSiswa = students.filter(u => u.status === "aktif").length;
  const filteredTotal = visibleStudents.length;
  const academicYear = classes.find(c => c.year?.trim())?.year.trim();

  return (
    <div className="cc-ks-page">
      {/* Header halaman */}
      <div className="cc-ks-head">
        <p className="cc-ks-desc">Kelola data kelas dan peserta didik dalam satu tempat.</p>
        {academicYear ? <span className="cc-ks-year">Tahun Ajaran {academicYear}</span> : null}
      </div>

      {/* Statistik */}
      <div className="cc-ks-stats" role="region" aria-label="Statistik Kelas & Siswa">
        <motion.div className="cc-ks-stat" initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.05 }}>
          <div className="cc-ks-stat-icon" aria-hidden="true"><Icon name="school" size={22} /></div>
          <div className="cc-ks-stat-body">
            <span className="cc-ks-stat-label">Total Kelas</span>
            <span className="cc-ks-stat-value">{totalKelas}</span>
          </div>
        </motion.div>
        <motion.div className="cc-ks-stat" initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.1 }}>
          <div className="cc-ks-stat-icon" aria-hidden="true"><Icon name="users" size={22} /></div>
          <div className="cc-ks-stat-body">
            <span className="cc-ks-stat-label">Total Siswa</span>
            <span className="cc-ks-stat-value">{totalSiswa}</span>
          </div>
        </motion.div>
        <motion.div className="cc-ks-stat" initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.15 }}>
          <div className="cc-ks-stat-icon" aria-hidden="true"><Icon name="userCheck" size={22} /></div>
          <div className="cc-ks-stat-body">
            <span className="cc-ks-stat-label">Siswa Aktif</span>
            <span className="cc-ks-stat-value">{aktifSiswa}</span>
          </div>
        </motion.div>
      </div>

      {/* Grid utama */}
      <div className="cc-ks-grid">
        {/* Panel Daftar Kelas */}
        <section className="cc-ks-panel" aria-labelledby="ks-classes-heading">
          <div className="cc-ks-panel-head">
            <h2 id="ks-classes-heading" className="cc-ks-panel-title">Daftar Kelas</h2>
            <span className="cc-ks-panel-count">{classes.length} kelas</span>
          </div>
          <div className="cc-ks-class-list" role="group" aria-label="Pilih kelas untuk memfilter siswa">
            <button
              key="all"
              aria-pressed={selectedClass === "all"}
              className={`cc-ks-class-item${selectedClass === "all" ? " active" : ""}`}
              onClick={() => setSelectedClass("all")}
            >
              <div className="cc-ks-class-info">
                <span className="cc-ks-class-name">Semua Kelas</span>
                <span className="cc-ks-class-desc">Seluruh rombongan belajar</span>
              </div>
              <span className="cc-ks-class-count">{students.length}</span>
            </button>
            {classes.map(c => {
              const studentCount = students.filter(u => u.classId === c.id).length;
              return (
                <button
                  key={c.id}
                  aria-pressed={selectedClass === c.id}
                  className={`cc-ks-class-item${selectedClass === c.id ? " active" : ""}`}
                  onClick={() => setSelectedClass(c.id)}
                >
                  <div className="cc-ks-class-info">
                    <span className="cc-ks-class-name">{c.name}</span>
                    <span className="cc-ks-class-desc">{c.status === "aktif" ? "Aktif" : "Nonaktif"} · {majors.find(m => m.id === c.majorId)?.code ?? "—"}</span>
                  </div>
                  <span className="cc-ks-class-count">{studentCount}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Panel Data Siswa */}
        <section className="cc-ks-panel" aria-labelledby="ks-students-heading">
          <div className="cc-ks-panel-head">
            <h2 id="ks-students-heading" className="cc-ks-panel-title">Data Siswa</h2>
            <div className="cc-ks-panel-actions">
              <span className="cc-ks-panel-count">
                {filteredTotal} siswa{targetClassId && selectedClassData ? ` · Kelas ${selectedClassData.name}` : ""}
                {filteredTotal !== totalSiswa && <span className="cc-ks-panel-filter-hint"> (difilter)</span>}
              </span>
              <button type="button" className="cc-ks-btn-secondary" onClick={() => setImportOpen(true)}>
                <Icon name="upload" size={15} /> Import Excel
              </button>
              <button type="button" className="cc-ks-btn-primary" onClick={() => setStudentModal({ open: true, editing: null })}>
                <Icon name="plus" size={15} /> Tambah Siswa
              </button>
            </div>
          </div>
          <div className="cc-ks-toolbar">
            <div className="cc-ks-search">
              <Icon name="search" size={16} />
              <input
                className="cc-ks-input"
                type="search"
                placeholder="Cari nama atau NIS siswa…"
                value={studentQuery}
                onChange={e => setStudentQuery(e.target.value)}
                aria-label="Cari siswa"
              />
            </div>
          </div>
          <div className="cc-ks-table-wrap">
            {visibleStudents.length === 0 ? (
              <EmptyState
                icon={studentQuery.trim() ? "search" : "users"}
                title={studentQuery.trim()
                  ? "Hasil pencarian tidak ditemukan"
                  : targetClassId
                    ? "Tidak ada siswa pada kelas ini"
                    : "Belum ada siswa"}
                sub={studentQuery.trim()
                  ? `Tidak ada nama atau NIS yang cocok${targetClassId && selectedClassData ? ` pada kelas ${selectedClassData.name}` : ""}.`
                  : targetClassId
                    ? "Kelas ini belum memiliki peserta didik."
                    : "Tambahkan siswa melalui tombol Tambah Siswa."}
              />
            ) : (
              <table className="cc-ks-table">
                <thead>
                  <tr>
                    <th>NAMA SISWA</th>
                    <th>NIS</th>
                    <th>KELAS</th>
                    <th>STATUS</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visibleStudents.map(u => (
                    <tr key={u.id}>
                      <td>
                        <div className="cc-ks-cell-user">
                          <Avatar user={u} size={34} />
                          <div className="cc-ks-u">
                            <b>{u.name}</b>
                            <span>{u.email}</span>
                          </div>
                        </div>
                      </td>
                      <td><span className="mono cc-ks-nis">{u.nis ?? "—"}</span></td>
                      <td>{u.kelas ?? "—"}</td>
                      <td>
                        <span className={`cc-ks-status ${u.status === "aktif" ? "ok" : "off"}`}>
                          <i aria-hidden="true" />{u.status === "aktif" ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="cc-ks-td-actions">
                        <button className="cc-ks-iconbtn" title="Edit siswa" aria-label={`Edit ${u.name}`} onClick={() => setStudentModal({ open: true, editing: u })}>
                          <Icon name="pencil" size={14} />
                        </button>
                        <button className="cc-ks-iconbtn danger" title="Nonaktifkan siswa" aria-label={`Nonaktifkan ${u.name}`} onClick={() => setStudentToDeactivate(u)}>
                          <Icon name="trash" size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {/* Modal tetap sama */}
      <AccountModal open={!!studentModal?.open} initial={studentModal?.editing ?? null} lockRole="siswa" majors={majors} presetClass={studentModal?.editing ? null : selectedClassData ?? null} onClose={() => setStudentModal(null)} onSave={onSaveUser} />
      <ConfirmModal open={!!studentToDeactivate} title="Nonaktifkan akun siswa?" confirmLabel="Nonaktifkan" onClose={() => setStudentToDeactivate(null)} message={<>Akun siswa <strong>{studentToDeactivate?.name}</strong> akan dinonaktifkan. Riwayat pembelajaran tetap tersimpan.</>} onConfirm={() => { if (studentToDeactivate) onDeleteUser(studentToDeactivate.id); setStudentToDeactivate(null); }} />
      <StudentImportModal open={importOpen} classes={classes} majors={majors} onClose={() => setImportOpen(false)} onImported={onImportedStudents} />
    </div>
  );
}

/* ---------------- Halaman: Guru & Mapel ---------------- */
type AdminTeacherRow = {
  id: string;
  name: string;
  email: string;
  nip: string;
  specialty: string;
  subjects: string[];
  classes: { id: number; name: string }[];
  class_ids: number[];
};
type AdminClassOption = { id: number; name: string };
type AdminAPIResult<T> = { data?: T; message?: string; error?: string };
type BackendClassRecord = { ID: number; ClassName: string; HomeroomTeacherID?: string | null };
type BackendMajorRecord = { id: string; code: string; name: string; desc: string };
type BackendUserRecord = {
  ID: string; Name: string; Email: string; RoleID: number; NIS?: string; NISN_NIP?: string;
  ClassID?: number | null; Status?: string; Specialty?: string; TempatLahir?: string;
  TanggalLahir?: string; JenisKelamin?: string;
};

function majorFromBackend(major: BackendMajorRecord): Major {
  return { id: major.id, code: major.code, name: major.name, desc: major.desc };
}

async function adminAPI<T>(path: string, init?: RequestInit): Promise<AdminAPIResult<T>> {
  let token = localStorage.getItem(ADMIN_BACKEND_SESSION_KEY);
  if (!token && localStorage.getItem("cittclass_demo_role") === "admin") {
    token = localStorage.getItem(BACKEND_SESSION_KEY);
    if (token) localStorage.setItem(ADMIN_BACKEND_SESSION_KEY, token);
  }
  if (!token) throw new Error("Sesi backend admin tidak ditemukan. Keluar lalu masuk kembali sebagai admin.");
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"}/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const text = await response.text();
  let result: AdminAPIResult<T>;
  try {
    result = text ? JSON.parse(text) as AdminAPIResult<T> : {};
  } catch {
    throw new Error(`Backend mengirim respons bukan JSON (HTTP ${response.status}).`);
  }
  if (response.status === 401) {
    localStorage.removeItem(ADMIN_BACKEND_SESSION_KEY);
    if (localStorage.getItem("cittclass_demo_role") === "admin") {
      localStorage.removeItem(BACKEND_SESSION_KEY);
      localStorage.removeItem("cittclass_demo_role");
      localStorage.removeItem("cittclass_demo_name");
    }
    window.location.replace("/login");
    throw new Error("Sesi Admin tidak valid atau sudah kedaluwarsa. Silakan login kembali.");
  }
  if (!response.ok) throw new Error(result.error || `Permintaan admin gagal (HTTP ${response.status}).`);
  return result;
}

/* Helper khusus import: jangan memaksa Content-Type JSON untuk FormData,
   dan baca response body meski HTTP 207/400 agar summary/rows terbaca.
   Endpoint /admin/import mengembalikan body flat (tanpa pembungkus `data`). */
async function adminImportAPI(path: string, formData: FormData): Promise<ImportResponse & { error?: string }> {
  let token = localStorage.getItem(ADMIN_BACKEND_SESSION_KEY);
  if (!token && localStorage.getItem("cittclass_demo_role") === "admin") {
    token = localStorage.getItem(BACKEND_SESSION_KEY);
    if (token) localStorage.setItem(ADMIN_BACKEND_SESSION_KEY, token);
  }
  if (!token) throw new Error("Sesi backend admin tidak ditemukan. Keluar lalu masuk kembali sebagai admin.");
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"}/api${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const text = await response.text();
  let result: ImportResponse & { error?: string };
  try {
    result = text ? JSON.parse(text) as ImportResponse & { error?: string } : {} as ImportResponse & { error?: string };
  } catch {
    throw new Error(`Backend mengirim respons bukan JSON (HTTP ${response.status}).`);
  }
  if (response.status === 401) {
    localStorage.removeItem(ADMIN_BACKEND_SESSION_KEY);
    if (localStorage.getItem("cittclass_demo_role") === "admin") {
      localStorage.removeItem(BACKEND_SESSION_KEY);
      localStorage.removeItem("cittclass_demo_role");
      localStorage.removeItem("cittclass_demo_name");
    }
    window.location.replace("/login");
    throw new Error("Sesi Admin tidak valid atau sudah kedaluwarsa. Silakan login kembali.");
  }
  // Jangan lempar error untuk HTTP 207 (Multi-Status) atau bila body sudah memuat summary —
  // tetap kembalikan result agar summary/rows hasil DB sebenarnya terbaca.
  if (!response.ok && response.status !== 207 && !result.summary) throw new Error(result.error || `Permintaan admin gagal (HTTP ${response.status}).`);
  return result;
}

async function saveBackendClass(
  classroom: Omit<SchoolClass, "id" | "backendId">,
  users: User[],
  existingClass?: SchoolClass,
): Promise<number> {
  const name = classroom.name.trim();
  const backendUsers = classroom.homeroom
    ? (await adminAPI<BackendUserRecord[]>("/admin/users")).data || []
    : [];
  let homeroomTeacherID: string | null = null;
  if (classroom.homeroom) {
    const localTeacher = users.find(user => user.role === "guru" && user.name === classroom.homeroom);
    const backendTeacher = backendUsers.find(user => user.RoleID === 2
      && user.Email.toLowerCase() === localTeacher?.email.toLowerCase());
    if (!backendTeacher) {
      throw new Error(`Wali kelas "${classroom.homeroom}" belum terhubung ke backend. Pastikan akun guru dibuat melalui menu Guru & Mapel.`);
    }
    homeroomTeacherID = backendTeacher.ID;
  }

  const backendClasses = (await adminAPI<BackendClassRecord[]>("/admin/classes")).data || [];
  const backendClass = (existingClass?.backendId
    ? backendClasses.find(item => item.ID === existingClass.backendId)
    : undefined)
    || (existingClass
      ? backendClasses.find(item => item.ClassName.toLowerCase() === existingClass.name.toLowerCase())
      : undefined)
    || backendClasses.find(item => item.ClassName.toLowerCase() === name.toLowerCase());
  const body = JSON.stringify({ class_name: name, homeroom_teacher_id: homeroomTeacherID });
  const response = backendClass
    ? await adminAPI<BackendClassRecord>(`/admin/classes/${backendClass.ID}`, { method: "PUT", body })
    : await adminAPI<BackendClassRecord>("/admin/classes", { method: "POST", body });
  const savedID = response.data?.ID ?? backendClass?.ID;
  if (!savedID) throw new Error("Backend tidak mengembalikan ID kelas yang tersimpan.");
  return savedID;
}

const BACKEND_ROLE_ID: Record<Role, number> = { admin: 1, guru: 2, siswa: 3, kepsek: 4, kurikulum: 5 };

type BackendUserSaveResult = { localUserId?: string; classNeedsAssignment: boolean; classID?: number | null };

async function saveBackendUser(form: UserFormState, editingId: string | null, db: DB): Promise<BackendUserSaveResult> {
  const backendUsers = (await adminAPI<BackendUserRecord[]>("/admin/users")).data || [];
  const requestedBackendUser = editingId
    ? backendUsers.find(user => user.ID === editingId)
    : undefined;
  const localUser = db.users.find(user => user.id === editingId)
    || (requestedBackendUser
      ? db.users.find(user => user.email.toLowerCase() === requestedBackendUser.Email.toLowerCase())
      : undefined);
  const previousEmail = localUser?.email || requestedBackendUser?.Email;
  const backendUser = requestedBackendUser
    || (previousEmail
      ? backendUsers.find(user => user.Email.toLowerCase() === previousEmail.toLowerCase())
      : undefined);
  const email = form.email.trim().toLowerCase();
  if (db.users.some(user => user.email.toLowerCase() === email && user.id !== localUser?.id)) {
    throw new Error("Email sudah dipakai akun lain.");
  }
  const emailConflict = backendUsers.find(user => user.Email.toLowerCase() === email);
  if (emailConflict && emailConflict.ID !== backendUser?.ID) {
    throw new Error("Email sudah digunakan pada akun backend.");
  }

  let classID: number | null = null;
  let classNeedsAssignment = false;
  const className = form.role === "siswa" ? form.kelas.trim() : "";
  if (className) {
    const backendClasses = (await adminAPI<BackendClassRecord[]>("/admin/classes")).data || [];
    const existingClass = backendClasses.find(item => item.ClassName.toLowerCase() === className.toLowerCase());
    if (existingClass) {
      classID = existingClass.ID;
    } else {
      const localClass = db.classes.find(item => item.name.toLowerCase() === className.toLowerCase());
      if (!localClass) throw new Error(`Kelas "${className}" belum dibuat di Admin.`);
      classNeedsAssignment = !localClass.homeroom;
      try {
        classID = await saveBackendClass(localClass, db.users, localClass);
      } catch (error) {
        if (!(error instanceof Error) || !error.message.startsWith("Wali kelas ")) throw error;
        classID = await saveBackendClass({ ...localClass, homeroom: "" }, db.users, localClass);
        classNeedsAssignment = true;
      }
    }
  }

  const body = JSON.stringify({
    name: form.name.trim(), email, password: form.password,
    role_id: BACKEND_ROLE_ID[form.role],
    nis: form.role === "siswa" ? form.nis.trim() : backendUser?.NIS || "",
    nisn_nip: form.role === "siswa" ? form.nisn.trim() || backendUser?.NISN_NIP || "" : form.nip.trim(),
    specialty: localUser?.specialty || backendUser?.Specialty || "",
    tempat_lahir: backendUser?.TempatLahir || "",
    tanggal_lahir: backendUser?.TanggalLahir || "",
    jenis_kelamin: backendUser?.JenisKelamin || "",
    class_id: classID,
    major_id: form.role === "siswa" ? (form.jurusanId || null) : null,
    status: form.status,
  });
  await adminAPI<null>(backendUser ? `/admin/users/${encodeURIComponent(backendUser.ID)}` : "/admin/users", {
    method: backendUser ? "PUT" : "POST",
    body,
  });
  return { localUserId: localUser?.id, classNeedsAssignment, classID };
}

function TeacherImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState<"preview" | "import" | "template" | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setFile(null); setPreview(null); setResult(null); setBusy(null); setError("");
    if (fileRef.current) fileRef.current.value = "";
  }, [open]);

  const handleClose = () => { if (!busy) onClose(); };
  const pickFile = (f: File | null) => {
    setError(""); setPreview(null); setResult(null);
    if (!f) { setFile(null); return; }
    if (!/\.xlsx$/i.test(f.name)) { setError("File harus berformat .xlsx. Unduh template untuk format yang benar."); setFile(null); return; }
    setFile(f);
  };
  const buildFormData = (mode: "preview" | "import") => {
    const fd = new FormData();
    if (file) fd.append("file", file);
    fd.append("mode", mode);
    return fd;
  };
  const runPreview = async () => {
    if (!file || busy) return;
    setBusy("preview"); setError("");
    try {
      const res = await adminImportAPI("/admin/import/teachers", buildFormData("preview"));
      setPreview(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memeriksa file Excel.");
    } finally { setBusy(null); }
  };
  const runImport = async () => {
    if (!file || busy) return;
    setBusy("import"); setError("");
    try {
      const res = await adminImportAPI("/admin/import/teachers", buildFormData("import"));
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import gagal. Periksa kembali file Anda.");
    } finally { setBusy(null); }
  };
  const downloadTemplate = async () => {
    if (busy) return;
    setBusy("template"); setError("");
    try {
      let token = localStorage.getItem(ADMIN_BACKEND_SESSION_KEY);
      if (!token && localStorage.getItem("cittclass_demo_role") === "admin") {
        token = localStorage.getItem(BACKEND_SESSION_KEY);
      }
      if (!token) throw new Error("Sesi backend admin tidak ditemukan. Keluar lalu masuk kembali sebagai admin.");
      const resp = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"}/api/admin/import/teacher-template`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Gagal mengunduh template (HTTP ${resp.status}).`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "template-import-guru.xlsx";
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunduh template Excel.");
    } finally { setBusy(null); }
  };

  const active = result ?? preview;
  return (
    <Modal open={open} onClose={handleClose} width={720}
      title="Import Excel Guru"
      sub="Unggah file, periksa validasinya, lalu konfirmasi import. Guru baru yang valid saja yang dibuatkan akun.">
      <div className="cc-modal-body">
        <div className="cc-ks-imp-info">
          <p><strong>Format kolom:</strong> Nama Guru, NIP, Email, Password.</p>
          <p>NIP dan Email harus unik. Password akan disimpan dalam bentuk hash. Akun lama tidak diubah.</p>
        </div>
        <div className="cc-ks-imp-drop">
          <Icon name="file" size={26} />
          <div className="cc-ks-imp-drop-text">
            <b>{file ? file.name : "Belum ada file dipilih"}</b>
            <span>{file ? `${(file.size / 1024).toFixed(1)} KB · .xlsx` : "Pilih file .xlsx sesuai template."}</span>
          </div>
          <button type="button" className="cc-btn" onClick={() => fileRef.current?.click()} disabled={!!busy}>
            <Icon name="upload" size={15} /> Pilih File
          </button>
          <input ref={fileRef} type="file" accept=".xlsx" hidden
            onChange={e => { pickFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
        </div>
        {error && <p className="cc-ks-imp-error" role="alert">{error}</p>}
        {active && (
          <>
            <div className="cc-ks-imp-summary" aria-label="Ringkasan import">
              <span className="cc-ks-imp-chip">Total <b>{active.summary?.total ?? 0}</b></span>
              <span className="cc-ks-imp-chip ok">Diimport <b>{active.summary?.imported ?? 0}</b></span>
              <span className="cc-ks-imp-chip bad">Tidak Valid <b>{active.summary?.invalid ?? 0}</b></span>
            </div>
            {(active.rows || []).length === 0
              ? <p className="cc-ks-imp-desc">Tidak ada data guru pada file yang diunggah.</p>
              : (
                <div className="cc-ks-imp-rows">
                  {(active.rows || []).map((r: any, i: number) => (
                    <div className="cc-ks-imp-row" key={`t-${r.sheet}-${r.row}-${i}`}>
                      <div className="cc-ks-imp-row-main">
                        <span className="cc-ks-imp-rownum mono">Baris {r.row}</span>
                        <div className="cc-ks-imp-row-id">
                          <b>{r.name || "—"}</b>
                          <span>{r.nip ? `NIP ${r.nip}` : "NIP —"}</span>
                          <span>{r.email || "Email —"}</span>
                        </div>
                        <span className={`cc-ks-imp-badge is-${r.status}`}>{r.status}</span>
                      </div>
                      <p className="cc-ks-imp-reason">{r.reason}</p>
                    </div>
                  ))}
                </div>
              )}
          </>
        )}
      </div>
      <div className="cc-modal-foot">
        <button type="button" className="cc-btn" onClick={downloadTemplate} disabled={!!busy}>
          <Icon name="download" size={15} />{busy === "template" ? "Mengunduh…" : "Download Template"}
        </button>
        <span className="cc-spacer" />
        {!result && (
          <>
            <button type="button" className="cc-btn" onClick={handleClose} disabled={!!busy}>Batal</button>
            {!preview ? (
              <button type="button" className="cc-btn cc-btn-primary" onClick={runPreview} disabled={!file || !!busy}>
                <Icon name="check" size={15} />{busy === "preview" ? "Memeriksa…" : "Periksa File"}
              </button>
            ) : (
              <button type="button" className="cc-btn cc-btn-primary" onClick={runImport}
                disabled={!file || !!busy || (preview.summary?.ready ?? 0) === 0}>
                <Icon name="upload" size={15} />{busy === "import" ? "Mengimport…" : `Import ${(preview.summary?.ready ?? 0)} Guru Baru`}
              </button>
            )}
          </>
        )}
        {result && (
          <button type="button" className="cc-btn cc-btn-primary" onClick={handleClose} disabled={!!busy}>
            <Icon name="check" size={15} />Selesai
          </button>
        )}
      </div>
    </Modal>
  );
}

function PageTeachers({ majors, onSave, onDelete, toast }:
  {
    majors: Major[];
    onSave: (f: UserFormState, editingId: string | null) => string | null | Promise<string | null>;
    onDelete: (id: string) => void;
    toast: (m: string, t?: "ok" | "err") => void;
  }) {
  const [teachers, setTeachers] = useState<User[]>([]);
  const [availableClasses, setAvailableClasses] = useState<AdminClassOption[]>([]);
  const [assignedClassIds, setAssignedClassIds] = useState<Record<string, number[]>>({});
  const [draftClassIds, setDraftClassIds] = useState<number[]>([]);
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [draftTeacherId, setDraftTeacherId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [selId, setSelId] = useState<string | null>(null);
  const [modal, setModal] = useState<{ open: boolean; editing: User | null } | null>(null);
  const [del, setDel] = useState<User | null>(null);
  const [subInput, setSubInput] = useState("");
  const [newClassName, setNewClassName] = useState("");
  const [savingClass, setSavingClass] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const refreshTeachers = useCallback(async () => {
    setLoadError("");
    try {
      const response = await adminAPI<{ teachers: AdminTeacherRow[]; classes: AdminClassOption[] }>("/admin/teachers");
      const rows = response.data?.teachers || [];
      setTeachers(rows.map(teacher => ({
        id: teacher.id, name: teacher.name, email: teacher.email, password: "", role: "guru",
        status: "aktif", createdAt: Date.now(), nip: teacher.nip,
        subjects: teacher.subjects, specialty: teacher.specialty,
      })));
      setAvailableClasses(response.data?.classes || []);
      setAssignedClassIds(Object.fromEntries(rows.map(teacher => [teacher.id, teacher.class_ids || []])));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Gagal mengambil data guru dari backend.");
    } finally {
      setLoadingTeachers(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshTeachers(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshTeachers]);

  const saveAssignments = async (teacherId: string, subjects: string[], classIds: number[]) => {
    const response = await adminAPI<null>(`/admin/teachers/${teacherId}/assignments`, {
      method: "PUT",
      body: JSON.stringify({ subjects, class_ids: classIds }),
    });
    setAssignedClassIds(current => ({ ...current, [teacherId]: classIds }));
    await refreshTeachers();
    return response.message || "Penugasan guru berhasil diperbarui.";
  };

  const saveTeacher = async (form: UserFormState, editingId: string | null): Promise<string | null> => {
    try {
      const error = await onSave(form, editingId);
      if (error) return error;
      await refreshTeachers();
      toast("Akun guru berhasil disimpan.");
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Gagal menyimpan akun guru.";
    }
  };

  const deleteTeacher = async (teacher: User) => {
    try {
      const response = await adminAPI<null>(`/admin/teachers/${teacher.id}`, { method: "DELETE" });
      onDelete(teacher.id);
      await refreshTeachers();
      toast(response.message || "Akun guru berhasil dihapus.");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Gagal menghapus akun guru.", "err");
    }
  };

  const createClass = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const className = newClassName.trim();
    if (!className) return;
    setSavingClass(true);
    try {
      const response = await adminAPI<null>("/admin/classes", {
        method: "POST",
        body: JSON.stringify({ class_name: className }),
      });
      setNewClassName("");
      await refreshTeachers();
      toast(response.message || `Kelas ${className} berhasil dibuat.`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Gagal membuat kelas.", "err");
    } finally {
      setSavingClass(false);
    }
  };

  const filtered = teachers.filter(t => {
    const s = q.trim().toLowerCase();
    return !s || t.name.toLowerCase().includes(s) || (t.subjects ?? []).some(x => x.toLowerCase().includes(s));
  });
  const sel: User | undefined = filtered.find(t => t.id === selId) ?? filtered[0];
  const currentDraftClassIds = sel && draftTeacherId === sel.id ? draftClassIds : sel ? assignedClassIds[sel.id] || [] : [];

  const addSub = async () => {
    if (!sel) return;
    const v = subInput.trim();
    if (!v) return;
    if ((sel.subjects ?? []).some(x => x.toLowerCase() === v.toLowerCase())) {
      toast(`Mapel "${v}" sudah ada untuk ${sel.name}.`, "err");
      return;
    }
    try {
      const message = await saveAssignments(sel.id, [...(sel.subjects ?? []), v], currentDraftClassIds);
      setSubInput("");
      toast(message);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Gagal menambahkan mata pelajaran.", "err");
    }
  };
  const removeSub = async (s: string) => {
    if (!sel) return;
    try {
      const message = await saveAssignments(sel.id, (sel.subjects ?? []).filter(x => x !== s), currentDraftClassIds);
      toast(message);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Gagal melepas mata pelajaran.", "err");
    }
  };

  return (
    <div className="cc-two">
      <section className="cc-panel">
        <div className="cc-panel-head">
          <h3>Guru</h3>
          <span className="cc-spacer" />
          <button className="cc-btn" onClick={() => setModal({ open: true, editing: null })}><Icon name="plus" size={14} />Tambah</button>
          <button className="cc-btn" onClick={() => setImportOpen(true)}><Icon name="upload" size={14} />Import Excel</button>
        </div>
        <div style={{ padding: "12px 12px 0" }}>
          <div className="cc-search" style={{ width: "100%" }}>
            <Icon name="search" size={15} />
            <input className="cc-input" placeholder="Cari guru atau mapel…" value={q} onChange={e => setQ(e.target.value)} aria-label="Cari guru" />
          </div>
        </div>
        <div className="cc-tch-list">
          {loadingTeachers && <div className="cc-empty"><b>Memuat data guru…</b></div>}
          {loadError && <div className="cc-empty"><b>{loadError}</b><button className="cc-btn" onClick={() => void refreshTeachers()}>Coba lagi</button></div>}
          {!loadingTeachers && !loadError && filtered.map(t => (
            <div key={t.id} className={`cc-tch-item${sel?.id === t.id ? " on" : ""}`} role="button" tabIndex={0}
              onClick={() => { setSelId(t.id); setDraftTeacherId(t.id); setDraftClassIds(assignedClassIds[t.id] || []); }}
              onKeyDown={e => { if (e.key === "Enter") { setSelId(t.id); setDraftTeacherId(t.id); setDraftClassIds(assignedClassIds[t.id] || []); } }}>
              <Avatar user={t} size={36} />
              <span className="cc-tch-info">
                <b>{t.name}</b>
                <span>{(t.subjects ?? []).length} mapel · {t.status === "aktif" ? "aktif" : "nonaktif"}</span>
              </span>
            </div>
          ))}
          {!loadingTeachers && !loadError && filtered.length === 0 && <div className="cc-empty"><Icon name="search" size={30} /><b>Tidak ditemukan</b></div>}
        </div>
      </section>

      {sel ? (
        <section className="cc-panel">
          <div className="cc-tch-detail-head">
            <Avatar user={sel} size={54} />
            <div className="cc-tch-name" style={{ flex: 1, minWidth: 180 }}>
              <h3>{sel.name}</h3>
              <p>{sel.email}{sel.nip ? ` · NIP ${sel.nip}` : ""}</p>
            </div>
            <span className={`cc-status ${sel.status === "aktif" ? "ok" : "off"}`}><i />{sel.status === "aktif" ? "Aktif" : "Nonaktif"}</span>
            <button className="cc-btn" onClick={() => setModal({ open: true, editing: sel })}><Icon name="pencil" size={14} />Edit profil</button>
            <button className="cc-btn cc-btn-danger-ghost" onClick={() => setDel(sel)}><Icon name="trash" size={14} />Hapus</button>
          </div>
          <div className="cc-subjects">
            <h4>Mata Pelajaran Diampu — {(sel.subjects ?? []).length}</h4>
            {(sel.subjects ?? []).length > 0 ? (
              <div className="cc-chiplist">
                {(sel.subjects ?? []).map(s => (
                  <span className="cc-chip" key={s}>
                    {s}
                    <button onClick={() => removeSub(s)} aria-label={`Lepas ${s}`} title="Lepas mapel"><Icon name="x" size={12} /></button>
                  </span>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 14 }}>
                Belum mengampu mata pelajaran apa pun — tambahkan lewat kolom di bawah.
              </p>
            )}
            <form className="cc-addsub" onSubmit={e => { e.preventDefault(); addSub(); }}>
              <input className="cc-input" list="cc-subject-suggest" placeholder="Tulis nama mata pelajaran…"
                value={subInput} onChange={e => setSubInput(e.target.value)} aria-label="Mata pelajaran baru" />
              <datalist id="cc-subject-suggest">
                {SUBJECT_SUGGEST.map(s => <option key={s} value={s} />)}
              </datalist>
              <button type="submit" className="cc-btn cc-btn-primary"><Icon name="plus" size={14} />Tambah Mapel</button>
            </form>
          </div>
          <div className="cc-subjects">
            <h4>Kelas yang Diampu</h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8, marginBottom: 14 }}>
              {availableClasses.map(classroom => <label key={classroom.id} style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #25234A", borderRadius: 8, padding: 9, fontSize: 12 }}>
                <input type="checkbox" checked={currentDraftClassIds.includes(classroom.id)} onChange={event => {
                  setDraftTeacherId(sel.id);
                  setDraftClassIds(event.target.checked
                    ? [...new Set([...currentDraftClassIds, classroom.id])]
                    : currentDraftClassIds.filter(id => id !== classroom.id));
                }} />
                <span>{classroom.name}</span>
              </label>)}
              {!availableClasses.length && <p>Belum ada data kelas di backend admin.</p>}
            </div>
            <form className="cc-addsub" onSubmit={createClass}>
              <input className="cc-input" value={newClassName} onChange={event => setNewClassName(event.target.value)} placeholder="Tambah kelas baru…" aria-label="Nama kelas baru" required />
              <button type="submit" className="cc-btn" disabled={savingClass}>{savingClass ? "Menyimpan…" : "Tambah Kelas"}</button>
            </form>
            <button className="cc-btn cc-btn-primary" disabled={JSON.stringify(currentDraftClassIds) === JSON.stringify(assignedClassIds[sel.id] || [])}
              onClick={async () => {
                try {
                  toast(await saveAssignments(sel.id, sel.subjects || [], currentDraftClassIds));
                } catch (error) {
                  toast(error instanceof Error ? error.message : "Gagal menyimpan kelas guru.", "err");
                }
              }}><Icon name="check" size={14} />Simpan Penugasan Kelas</button>
          </div>
        </section>
      ) : (
        <section className="cc-panel">
          <EmptyState icon="users" title="Belum ada guru" sub="Tambahkan guru pertama untuk mulai mengatur mapel." />
        </section>
      )}

      <AccountModal open={!!modal?.open} initial={modal?.editing ?? null} lockRole="guru" majors={majors}
        onClose={() => setModal(null)} onSave={saveTeacher} />
      <ConfirmModal open={!!del} title="Hapus akun guru?" confirmLabel="Hapus" onClose={() => setDel(null)}
        message={<>Akun guru <strong>{del?.name}</strong> akan dihapus. Guru yang masih memiliki materi, tugas, atau jadwal tidak dapat dihapus sampai data tersebut dipindahkan atau dihapus.</>}
        onConfirm={() => { if (del) void deleteTeacher(del); setDel(null); }} />
      <TeacherImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}

/* ---------------- Halaman: Aktivitas ---------------- */
function PageActivity({ activities, onClear }: { activities: Activity[]; onClear: () => void }) {
  const [kind, setKind] = useState<"semua" | ActivityKind>("semua");
  const [confirm, setConfirm] = useState(false);

  const filtered = useMemo(() =>
    [...activities].filter(a => kind === "semua" || a.kind === kind).sort((a, b) => b.ts - a.ts),
    [activities, kind]);

  const groups: { label: string; items: Activity[] }[] = [];
  filtered.forEach(a => {
    const label = dayLabel(a.ts);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(a);
    else groups.push({ label, items: [a] });
  });

  return (
    <div>
      <div className="cc-toolbar">
        <div className="cc-chips">
          {(["semua", "akun", "jurusan", "mapel", "sesi"] as const).map(k => (
            <button key={k} className={`cc-chipf${kind === k ? " on" : ""}`} onClick={() => setKind(k)}>
              {k === "semua" ? "Semua" : KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <span className="cc-tspacer" />
        <button className="cc-btn cc-btn-danger-ghost" onClick={() => setConfirm(true)} disabled={activities.length === 0}>
          <Icon name="trash" size={14} />Bersihkan Log
        </button>
      </div>

      <section className="cc-panel">
        <div className="cc-panel-head">
          <h3>Riwayat <em>Aktivitas</em></h3>
          <span className="cc-spacer" />
          <span className="cc-count" style={{ margin: 0 }}>{filtered.length} entri</span>
        </div>
        {filtered.length === 0
          ? <EmptyState icon="activity" title="Belum ada aktivitas" sub="Semua perubahan pada sistem akan tercatat di sini." />
          : (
            <div style={{ padding: "6px 20px 20px" }}>
              {groups.map(g => (
                <div key={g.label}>
                  <div className="cc-day"><b>{g.label}</b></div>
                  <ul className="cc-acts">{g.items.map(a => <ActivityRow key={a.id} a={a} />)}</ul>
                </div>
              ))}
            </div>
          )}
      </section>

      <ConfirmModal open={confirm} title="Bersihkan riwayat?" confirmLabel="Bersihkan"
        message="Seluruh catatan aktivitas akan dihapus permanen dari panel ini."
        onClose={() => setConfirm(false)}
        onConfirm={() => { onClear(); setConfirm(false); }} />
    </div>
  );
}

/* ---------------- Layar login ---------------- */
function LoginScreen({ onLogin }: { onLogin: (email: string, password: string) => Promise<string | null> }) {
  const now = useNow();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const month = now.getMonth();
  const semester = month >= 6 ? "Ganjil" : "Genap";
  const ay = month >= 6 ? `${now.getFullYear()}/${now.getFullYear() + 1}` : `${now.getFullYear() - 1}/${now.getFullYear()}`;
  const start = new Date(now.getFullYear(), 6, 14).getTime();
  const dayNo = Math.max(1, Math.floor((now.getTime() - start) / 864e5) + 1);
  const TICKER = `Cittclass · Learning Management System · Panel Admin · SMK Negeri 2 Nusantara · Tahun Ajaran ${ay} · `;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!email.trim() || pass.length === 0) {
      setErr("Identitas akun dan kata sandi wajib diisi.");
      return;
    }
    setSubmitting(true);
    try {
      setErr(await onLogin(email, pass));
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Gagal menghubungi backend.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cc-login">
      <div className="cc-login-left">
        <div className="cc-login-brand">
          <span className="cc-mark">C</span>
          <strong>Citt<em>class</em></strong>
          <span>Panel Admin</span>
        </div>
        <div className="cc-login-clock">
          <p className="cc-login-time">{pad2(now.getHours())}:{pad2(now.getMinutes())}<small>:{pad2(now.getSeconds())}</small></p>
          <p className="cc-login-date">{now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          <p className="cc-login-day">Hari sekolah ke-{dayNo} · Semester {semester} · TA {ay}</p>
        </div>
        <p className="cc-login-quote">
          &ldquo;Satu pintu untuk mengelola akun, jurusan, guru, dan seluruh aktivitas pembelajaran —
          agar sekolah berjalan tertib seperti buku induk yang rapi.&rdquo;
        </p>
        <div className="cc-marquee">
          <div className="cc-marquee-track"><span>{TICKER}</span><span aria-hidden="true">{TICKER}</span></div>
        </div>
      </div>

      <div className="cc-login-right">
        <form className="cc-login-form" onSubmit={submit} noValidate>
          <p className="cc-kicker">Masuk · Area Terbatas</p>
          <h1>Panel <em>Admin</em> Cittclass</h1>
          <p className="cc-login-sub">Kelola akun sekolah, jurusan, guru, dan pantau seluruh aktivitas dari satu tempat.</p>

          {err && <div className="cc-err"><Icon name="info" size={15} /><span>{err}</span></div>}

          <div className="cc-field">
            <label className="cc-label" htmlFor="cc-email">Identitas Akun</label>
            <input id="cc-email" className="cc-input" type="text" placeholder="Email, NIP, atau ID Pegawai"
              value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required />
          </div>
          <div className="cc-field">
            <label className="cc-label" htmlFor="cc-pass">Kata sandi</label>
            <div className="cc-pass">
              <input id="cc-pass" className="cc-input" type={show ? "text" : "password"} placeholder="••••••••"
                value={pass} onChange={e => setPass(e.target.value)} autoComplete="current-password" required />
              <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "Sembunyikan sandi" : "Tampilkan sandi"}>
                <Icon name={show ? "eyeOff" : "eye"} size={16} />
              </button>
            </div>
          </div>

          <button type="submit" className="cc-btn cc-btn-primary" disabled={submitting}
            style={{ width: "100%", marginTop: 6, justifyContent: "center", padding: "12px 17px" }}>
            {submitting ? "Menghubungkan…" : "Masuk ke Panel"} <Icon name="arrowRight" size={16} />
          </button>

          <div className="cc-demo">
            <span>Demo — <b>admin@cn.edu</b> / <b>121212</b></span>
            <button type="button" onClick={() => { setEmail("admin@cn.edu"); setPass("121212"); setErr(null); }}>Isi otomatis</button>
          </div>
          <p className="cc-login-foot">Cittclass LMS · Seluruh aktivitas administrator tercatat otomatis.</p>
        </form>
      </div>
    </div>
  );
}

/* ---------------- Metadata halaman ---------------- */
const NAV: { key: PageKey; no: string; label: string; icon: string }[] = [
  { key: "home", no: "01", label: "Beranda", icon: "home" },
  { key: "accounts", no: "02", label: "Kelola Akun", icon: "users" },
  { key: "classes", no: "03", label: "Manajemen Jurusan", icon: "layers" },
  { key: "majors", no: "04", label: "Kelas & Siswa", icon: "users" },
  { key: "teachers", no: "05", label: "Guru & Mapel", icon: "book" },
  { key: "activity", no: "06", label: "Aktivitas", icon: "activity" },
];
const PAGE_META: Record<PageKey, { crumb: string; title: ReactNode }> = {
  home: { crumb: "Beranda", title: <>Beranda <em>Admin</em></> },
  accounts: { crumb: "Kelola Akun", title: <>Kelola <em>Akun</em></> },
  classes: { crumb: "Manajemen Jurusan", title: <>Manajemen <em>Jurusan</em></> },
  majors: { crumb: "Kelas & Siswa", title: <>Kelas &amp; <em>Siswa</em></> },
  teachers: { crumb: "Guru & Mapel", title: <>Guru &amp; <em>Mata Pelajaran</em></> },
  activity: { crumb: "Aktivitas", title: <>Aktivitas <em>Terbaru</em></> },
};

/* ================= Komponen utama ================= */
export default function CittclassAdmin() {
  const [ready, setReady] = useState(false);
  const [db, setDb] = useState<DB | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [page, setPage] = useState<PageKey>("home");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [majorDataReady, setMajorDataReady] = useState(false);
  const majorSyncSessionRef = useRef<string | null>(null);

  /* Muat "database" & sesi dari localStorage saat pertama kali */
  useEffect(() => {
    let d: DB | null = null;
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) d = JSON.parse(raw) as DB;
    } catch { d = null; }
    if (!d || !Array.isArray(d.users) || d.users.length === 0) d = makeSeed();
    else if (!Array.isArray(d.classes)) d.classes = makeSeed().classes;
    setDb(d);
    try {
      const s = localStorage.getItem(ADMIN_USER_SESSION_KEY);
      const demoRole = localStorage.getItem("cittclass_demo_role");
      let adminToken = localStorage.getItem(ADMIN_BACKEND_SESSION_KEY);
      if (!adminToken && demoRole === "admin") {
        adminToken = localStorage.getItem(BACKEND_SESSION_KEY);
        if (adminToken) localStorage.setItem(ADMIN_BACKEND_SESSION_KEY, adminToken);
      }
      if (adminToken && s && d.users.some(u => u.id === s && u.role === "admin" && u.status === "aktif")) setSessionId(s);
      else if (demoRole === "admin") {
        const admin = d.users.find(u => u.role === "admin" && u.status === "aktif");
        if (adminToken && admin) { setSessionId(admin.id); localStorage.setItem(ADMIN_USER_SESSION_KEY, admin.id); }
      }
    } catch { /* abaikan */ }
    setReady(true);
  }, []);

  /* Simpan setiap perubahan */
  useEffect(() => {
    if (ready && db) { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch { /* abaikan */ } }
  }, [db, ready]);

  const toast = useCallback((msg: string, type: "ok" | "err" = "ok") => {
    const id = uid("t");
    setToasts(ts => [...ts.slice(-3), { id, msg, type }]);
    window.setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 3400);
  }, []);

  const localMajors = db?.majors;
  useEffect(() => {
    if (!ready || !sessionId || !localMajors || majorSyncSessionRef.current === sessionId) return;
    majorSyncSessionRef.current = sessionId;

    void (async () => {
      try {
        let records = (await adminAPI<BackendMajorRecord[]>("/admin/majors")).data;
        if (!records) throw new Error("Backend tidak mengembalikan daftar jurusan.");
        if (records.length === 0 && localMajors.length > 0) {
          records = (await adminAPI<BackendMajorRecord[]>("/admin/majors/import", {
            method: "POST",
            body: JSON.stringify({
              majors: localMajors.map(({ id, code, name, desc }) => ({ id, code, name, desc })),
            }),
          })).data;
          if (!records) throw new Error("Backend tidak mengembalikan hasil migrasi jurusan.");
        }
        const majors = records.map(majorFromBackend);
        setDb(current => current ? { ...current, majors } : current);
        setMajorDataReady(true);
      } catch (error) {
        majorSyncSessionRef.current = null;
        toast(error instanceof Error ? `Gagal memuat jurusan dari database: ${error.message}` : "Gagal memuat jurusan dari database.", "err");
      }
    })();
  }, [ready, sessionId, localMajors, toast]);

  const pushActivity = (kind: ActivityKind, action: string, target?: string, actor = "Administrator") => {
    setDb(prev => prev
      ? { ...prev, activities: [{ id: uid("a"), ts: Date.now(), kind, action, target, actor }, ...prev.activities].slice(0, 250) }
      : prev);
  };

  const sessionUser = db && sessionId ? db.users.find(u => u.id === sessionId && u.role === "admin" && u.status === "aktif") : undefined;
  const actorName = sessionUser?.name ?? "Administrator";

  /* ---------- Autentikasi ---------- */
  async function attemptLogin(email: string, password: string): Promise<string | null> {
    if (!db) return "Database belum siap, coba muat ulang.";
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: email.trim(), password }),
    });
    const text = await response.text();
    let result: { error?: string; token?: string; role_id?: number; user_name?: string };
    try {
      if (!text) throw new Error("Respons backend kosong.");
      result = JSON.parse(text) as typeof result;
    } catch {
      return `Backend mengirim respons bukan JSON (HTTP ${response.status}).`;
    }
    if (!response.ok) return result.error || "Email atau kata sandi tidak cocok.";
    if (result.role_id !== 1 || !result.token) return "Akun ini tidak memiliki role admin.";
    const u = db.users.find(x => x.role === "admin" && x.status === "aktif");
    if (!u) return "Akun admin aktif belum tersedia di panel.";
    setSessionId(u.id);
    try {
      localStorage.setItem(ADMIN_USER_SESSION_KEY, u.id);
      localStorage.setItem(ADMIN_BACKEND_SESSION_KEY, result.token);
      localStorage.setItem(BACKEND_SESSION_KEY, result.token);
      localStorage.setItem("cittclass_demo_role", "admin");
      localStorage.setItem("cittclass_demo_name", result.user_name || u.name);
    } catch {
      return "Sesi admin gagal disimpan di browser.";
    }
    pushActivity("sesi", "Masuk ke panel admin", undefined, result.user_name || u.name);
    toast(`Selamat datang kembali, ${(result.user_name || u.name).split(" ")[0]}.`);
    setPage("home");
    return null;
  }
  function logout() {
    pushActivity("sesi", "Keluar dari panel admin", undefined, actorName);
    setSessionId(null);
    const currentRole = localStorage.getItem("cittclass_demo_role");
    try { localStorage.removeItem(ADMIN_USER_SESSION_KEY); } catch { /* abaikan */ }
    try { localStorage.removeItem(ADMIN_BACKEND_SESSION_KEY); } catch { /* abaikan */ }
    if (currentRole === "admin") {
      try { localStorage.removeItem(BACKEND_SESSION_KEY); } catch { /* abaikan */ }
      try { localStorage.removeItem("cittclass_demo_role"); } catch { /* abaikan */ }
      try { localStorage.removeItem("cittclass_demo_name"); } catch { /* abaikan */ }
    }
    setPage("home");
  }

  /* ---------- CRUD akun ---------- */
  async function saveUser(form: UserFormState, editingId: string | null): Promise<string | null> {
    if (!db) return null;
    const email = form.email.trim().toLowerCase();
    let backendSave: BackendUserSaveResult;
    try {
      backendSave = await saveBackendUser(form, editingId, db);
    } catch (error) {
      return error instanceof Error ? error.message : "Gagal menyimpan akun ke backend.";
    }
    const localEditingId = backendSave.localUserId
      || (editingId && db.users.some(user => user.id === editingId) ? editingId : null);
    const classNameKey = form.kelas.trim().toLowerCase();
    /* Prioritas: ID kelas dari form (auto-fill dari kelas terpilih), lalu cocokkan nama untuk data manual. */
    const localClass = form.role !== "siswa"
      ? undefined
      : (form.classId && db.classes.find(c => c.id === form.classId))
        || (form.backendClassId != null && db.classes.find(c => c.backendId === form.backendClassId))
        || (classNameKey ? db.classes.find(c => c.name.trim().toLowerCase() === classNameKey) : undefined);
    const backendClassId = form.role === "siswa"
      ? (backendSave.classID ?? form.backendClassId ?? localClass?.backendId)
      : undefined;
    const common = {
      name: form.name.trim(), email, password: form.password, role: form.role, status: form.status,
      nis: form.nis.trim() || undefined, nisn: form.nisn.trim() || undefined, nip: form.nip.trim() || undefined,
      jurusanId: form.role === "siswa" ? (form.jurusanId || undefined) : undefined,
      kelas: form.role === "siswa" ? (form.kelas.trim() || undefined) : undefined,
      classId: form.role === "siswa"
        ? (localClass?.id ?? (backendClassId != null ? String(backendClassId) : undefined))
        : undefined,
      backendClassId: form.role === "siswa" && backendClassId != null ? backendClassId : undefined,
    };
    const syncClassBackendId = (prev: DB): DB => localClass && backendClassId != null
      ? { ...prev, classes: prev.classes.map(c => c.id === localClass.id ? { ...c, backendId: backendClassId } : c) }
      : prev;
    if (localEditingId) {
      setDb(prev => !prev ? prev : syncClassBackendId({
        ...prev,
        users: prev.users.map(u => u.id === localEditingId
          ? { ...u, ...common, subjects: form.role === "guru" ? (u.subjects ?? []) : undefined }
          : u),
      }));
      pushActivity("akun", "Memperbarui akun", form.name.trim(), actorName);
      toast(backendSave.classNeedsAssignment
        ? `Akun ${form.name.trim()} diperbarui. Kelas ${form.kelas} perlu ditugaskan ke guru melalui menu Guru & Mapel.`
        : `Akun ${form.name.trim()} diperbarui.`);
    } else {
      const nu: User = { id: uid("u"), createdAt: Date.now(), ...common, subjects: form.role === "guru" ? [] : undefined };
      setDb(prev => prev ? syncClassBackendId({ ...prev, users: [nu, ...prev.users] }) : prev);
      pushActivity("akun", `Menambahkan akun ${ROLE_LABEL[form.role].toLowerCase()}`, nu.name, actorName);
      toast(backendSave.classNeedsAssignment
        ? `Akun ${nu.name} berhasil dibuat. Kelas ${form.kelas} perlu ditugaskan ke guru melalui menu Guru & Mapel.`
        : `Akun ${nu.name} berhasil dibuat.`);
    }
    return null;
  }
  async function deleteUser(id: string) {
    if (!db) return;
    const u = db.users.find(x => x.id === id);
    if (!u) return;
    if (u.id === sessionId) { toast("Anda tidak dapat menghapus akun yang sedang digunakan.", "err"); return; }
    try {
      const backendUsers = (await adminAPI<BackendUserRecord[]>("/admin/users")).data || [];
      const backendUser = backendUsers.find(user => user.Email.toLowerCase() === u.email.toLowerCase());
      if (backendUser) {
        await adminAPI<null>(`/admin/users/${encodeURIComponent(backendUser.ID)}`, {
          method: "PUT",
          body: JSON.stringify({
            name: backendUser.Name, email: backendUser.Email, password: "",
            role_id: backendUser.RoleID, nis: backendUser.NIS || "",
            nisn_nip: backendUser.NISN_NIP || "", specialty: backendUser.Specialty || "",
            tempat_lahir: backendUser.TempatLahir || "", tanggal_lahir: backendUser.TanggalLahir || "",
            jenis_kelamin: backendUser.JenisKelamin || "", class_id: backendUser.ClassID ?? null,
            status: "nonaktif",
          }),
        });
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : "Gagal menonaktifkan akun di backend.", "err");
      return;
    }
    setDb(prev => prev ? { ...prev, users: prev.users.map(x => x.id === id ? { ...x, status: "nonaktif" } : x) } : prev);
    pushActivity("akun", `Menonaktifkan akun ${ROLE_LABEL[u.role].toLowerCase()}`, u.name, actorName);
    toast(`Akun ${u.name} dinonaktifkan.`);
  }

  /* ---------- Merge hasil import Excel ke state lokal ----------
     Hanya siswa di created_students (sudah pasti tersimpan di DB) yang disisipkan.
     Dedupe per id backend/email/NISN agar import ulang tidak menggandakan baris. */
  function mergeImportedStudents(created: CreatedImportedStudent[]) {
    if (!created.length) return;
    setDb(prev => {
      if (!prev) return prev;
      const byBackendId = new Map(prev.classes.filter(c => c.backendId != null).map(c => [c.backendId as number, c]));
      const byName = new Map(prev.classes.map(c => [c.name.trim().toLowerCase(), c]));
      const knownIds = new Set(prev.users.map(u => u.id));
      const knownEmails = new Set(prev.users.map(u => u.email.trim().toLowerCase()));
      const knownNisn = new Set(prev.users.map(u => (u.nisn ?? "").trim().toUpperCase()).filter(Boolean));
      const additions: User[] = [];
      for (const cs of created) {
        const nisnKey = (cs.nisn ?? "").trim().toUpperCase();
        if (knownIds.has(cs.id) || knownEmails.has(cs.email.trim().toLowerCase()) || (nisnKey && knownNisn.has(nisnKey))) continue;
        const schoolClass = (cs.class_id != null ? byBackendId.get(cs.class_id) : undefined)
          || byName.get((cs.class_name ?? "").trim().toLowerCase());
        const jurusanId = schoolClass ? prev.majors.find(m => m.id === schoolClass.majorId)?.id : undefined;
        additions.push({
          id: cs.id,
          name: cs.name,
          email: cs.email.trim().toLowerCase(),
          password: "",
          role: "siswa",
          status: cs.status?.toLowerCase() === "nonaktif" ? "nonaktif" : "aktif",
          createdAt: Date.now(),
          nis: cs.nis?.trim() || undefined,
          nisn: cs.nisn?.trim() || undefined,
          jurusanId,
          classId: schoolClass?.id ?? (cs.class_id != null ? String(cs.class_id) : undefined),
          backendClassId: cs.class_id ?? schoolClass?.backendId,
          kelas: cs.class_name?.trim() || schoolClass?.name || undefined,
        });
        knownIds.add(cs.id);
        knownEmails.add(cs.email.trim().toLowerCase());
        if (nisnKey) knownNisn.add(nisnKey);
      }
      if (!additions.length) return prev;
      return { ...prev, users: [...additions, ...prev.users] };
    });
    pushActivity("akun", `Mengimport ${created.length} siswa dari Excel`, undefined, actorName);
    toast(`${created.length} siswa berhasil diimport dan ditambahkan ke daftar.`);
  }

  /* ---------- CRUD jurusan ---------- */
  async function saveMajor(data: { code: string; name: string; desc: string }, editingId: string | null): Promise<string | null> {
    if (!db) return "Data admin belum siap. Coba muat ulang halaman.";
    if (!majorDataReady) return "Daftar jurusan belum tersinkron dengan database. Coba muat ulang halaman.";
    const code = data.code.trim().toUpperCase();
    const name = data.name.trim();
    if (db.majors.some(m => m.code.toUpperCase() === code && m.id !== editingId)) return "Kode jurusan sudah dipakai.";
    try {
      const response = await adminAPI<BackendMajorRecord>(
        editingId ? `/admin/majors/${encodeURIComponent(editingId)}` : "/admin/majors",
        {
          method: editingId ? "PUT" : "POST",
          body: JSON.stringify({ code, name, desc: data.desc.trim() }),
        },
      );
      if (!response.data) return "Backend tidak mengembalikan data jurusan yang tersimpan.";
      const savedMajor = majorFromBackend(response.data);
      setDb(prev => prev ? {
        ...prev,
        majors: editingId
          ? prev.majors.map(major => major.id === editingId ? savedMajor : major)
          : [...prev.majors, savedMajor],
      } : prev);
      pushActivity("jurusan", editingId ? "Memperbarui jurusan" : "Menambahkan jurusan", savedMajor.name, actorName);
      toast(`Jurusan ${savedMajor.name} ${editingId ? "diperbarui" : "ditambahkan"}.`);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Jurusan gagal disimpan ke database.";
    }
  }
  async function deleteMajor(id: string): Promise<boolean> {
    if (!db) return false;
    if (!majorDataReady) {
      toast("Daftar jurusan belum tersinkron dengan database. Coba muat ulang halaman.", "err");
      return false;
    }
    const m = db.majors.find(x => x.id === id);
    if (!m) return false;
    try {
      await adminAPI<null>(`/admin/majors/${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch (error) {
      toast(error instanceof Error ? error.message : "Jurusan gagal dihapus dari database.", "err");
      return false;
    }
    const affected = db.users.filter(u => u.jurusanId === id).length;
    setDb(prev => prev
      ? {
        ...prev,
        majors: prev.majors.filter(x => x.id !== id),
        users: prev.users.map(u => u.jurusanId === id ? { ...u, jurusanId: undefined } : u),
      }
      : prev);
    pushActivity("jurusan", "Menghapus jurusan", m.name, actorName);
    toast(`Jurusan ${m.name} dihapus.${affected ? ` ${affected} siswa dilepas dari jurusan.` : ""}`);
    return true;
  }

  async function saveClass(data: Omit<SchoolClass, "id" | "backendId">, editingId: string | null): Promise<string | null> {
    if (!db) return null;
    const name = data.name.trim();
    if (db.classes.some(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== editingId)) return "Nama kelas sudah digunakan.";
    const existingClass = editingId ? db.classes.find(classroom => classroom.id === editingId) : undefined;
    let backendId: number;
    let savedData = { ...data, name };
    let classNeedsAssignment = false;
    try {
      backendId = await saveBackendClass(savedData, db.users, existingClass);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith("Wali kelas ")) {
        return error instanceof Error ? error.message : "Gagal menyimpan kelas ke backend.";
      }
      savedData = { ...savedData, homeroom: "" };
      try {
        backendId = await saveBackendClass(savedData, db.users, existingClass);
        classNeedsAssignment = true;
      } catch (retryError) {
        return retryError instanceof Error ? retryError.message : "Gagal menyimpan kelas ke backend.";
      }
    }
    if (editingId) {
      setDb(prev => prev ? {
        ...prev,
        classes: prev.classes.map(c => c.id === editingId ? { ...c, ...savedData, backendId } : c),
        users: prev.users.map(user => user.role === "siswa" && user.kelas === existingClass?.name
          ? { ...user, kelas: name, classId: editingId, backendClassId: backendId }
          : user),
      } : prev);
      pushActivity("kelas", "Memperbarui data kelas", name, actorName);
      toast(classNeedsAssignment
        ? `Kelas ${name} diperbarui tanpa wali kelas backend. Tugaskan guru melalui menu Guru & Mapel.`
        : `Kelas ${name} diperbarui.`);
    } else {
      const classroom: SchoolClass = { id: uid("cl"), backendId, ...savedData };
      setDb(prev => prev ? { ...prev, classes: [...prev.classes, classroom] } : prev);
      pushActivity("kelas", "Menambahkan kelas", name, actorName);
      toast(classNeedsAssignment
        ? `Kelas ${name} ditambahkan tanpa wali kelas backend. Tugaskan guru melalui menu Guru & Mapel.`
        : `Kelas ${name} ditambahkan.`);
    }
    return null;
  }
  function deactivateClass(id: string) {
    const classroom = db?.classes.find(c => c.id === id);
    if (!classroom || !db) return;
    setDb(prev => prev ? { ...prev, classes: prev.classes.map(c => c.id === id ? { ...c, status: "nonaktif" } : c) } : prev);
    pushActivity("kelas", "Menonaktifkan kelas", classroom.name, actorName);
    toast(`Kelas ${classroom.name} dinonaktifkan.`);
  }

  function clearActivities() {
    setDb(prev => prev ? { ...prev, activities: [] } : prev);
    toast("Riwayat aktivitas dibersihkan.");
  }

  /* ---------- Render ---------- */
  const frame = (node: ReactNode) => (
    <div id="cc-root">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {node}
    </div>
  );

  if (!ready || !db) {
    return frame(
      <div className="cc-splash">
        <span className="cc-mark">C</span>
        <p className="mono" style={{ fontSize: 11, letterSpacing: ".2em", textTransform: "uppercase", color: "var(--ink-soft)" }}>Memuat panel…</p>
      </div>
    );
  }

  if (!sessionUser) {
    return frame(<LoginScreen onLogin={attemptLogin} />);
  }

  const todayCount = db.activities.filter(a => new Date(a.ts).toDateString() === new Date().toDateString()).length;
  const adminFirstName = sessionUser.name.split(" ")[0];

  return frame(
    <div className="cc-app">
      <aside className="cc-side">
        <div className="cc-side-brand">
          <span className="cc-mark">C</span>
          <div><strong>Citt<em>class</em></strong><small>Panel Admin</small></div>
        </div>
        <nav className="cc-nav">
          <span className="cc-nav-label">Menu Utama</span>
          {NAV.map(n => (
            <button key={n.key} className={`cc-nav-item${page === n.key ? " on" : ""}`} onClick={() => setPage(n.key)}>
              <span className="cc-no">{n.no}</span>
              <Icon name={n.icon} size={16} />
              <span>{n.label}</span>
              {n.key === "activity" && todayCount > 0 ? <span className="cc-nav-count">{todayCount}</span> : null}
            </button>
          ))}
        </nav>
        <div className="cc-side-user">
          <Avatar user={sessionUser} size={38} />
          <div className="cc-who"><b>{sessionUser.name}</b><span>Administrator</span></div>
          <button className="cc-side-exit" onClick={() => setShowLogoutConfirm(true)} title="Keluar" aria-label="Keluar"><Icon name="logout" size={16} /></button>
        </div>
      </aside>

      <div className="cc-main">
        <header className="cc-topbar">
          <div>
            <p className="cc-crumb">{page === "majors" ? "ADMIN / MANAJEMEN" : `Admin / ${PAGE_META[page].crumb}`}</p>
            <h2>{PAGE_META[page].title}</h2>
          </div>
          <TopClock />
        </header>
        <main className="cc-content" key={page}>
          {page === "home" && <PageHome db={db} adminName={adminFirstName} goto={setPage} />}
          {page === "accounts" && (
            <PageAccounts users={db.users} majors={db.majors} currentUserId={sessionUser.id}
              onSave={saveUser} onDelete={deleteUser} />
          )}
          {page === "classes" && <PageClasses classes={db.classes} majors={db.majors} users={db.users} onSave={saveClass} onDeactivate={deactivateClass} onSaveMajor={saveMajor} onDeleteMajor={deleteMajor} />}
          {page === "majors" && (
            <PageMajors classes={db.classes} majors={db.majors} users={db.users}
              onSaveUser={saveUser} onDeleteUser={deleteUser} onImportedStudents={mergeImportedStudents} />
          )}
          {page === "teachers" && (
            <PageTeachers majors={db.majors}
              onSave={saveUser} onDelete={deleteUser} toast={toast} />
          )}
          {page === "activity" && <PageActivity activities={db.activities} onClear={clearActivities} />}
        </main>
      </div>

      <ToastHost toasts={toasts} />
      <ConfirmModal
        open={showLogoutConfirm}
        title="Keluar dari panel admin?"
        message="Kamu akan mengakhiri sesi administrator dan kembali ke halaman login CittClass. Kamu perlu masuk lagi untuk membuka panel admin."
        confirmLabel="Ya, kembali ke login"
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          logout();
        }}
      />
    </div>
  );
}

function TopClock() {
  const now = useNow();
  return (
    <div className="cc-clock">
      <b>{pad2(now.getHours())}:{pad2(now.getMinutes())}</b>
      {now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric" })}
    </div>
  );
}
