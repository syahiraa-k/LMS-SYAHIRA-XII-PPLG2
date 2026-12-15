"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Check, CircleHelp,
  Download, FileSpreadsheet, Layers, Plus, Save, Trash2, UploadCloud, X,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
const QUIZ_OPTIONS = ["A", "B", "C", "D", "E"] as const;

type SubjectOption = { id: number; name: string };
type ClassOption = { id: number; name: string };
type TeacherContext = {
  teacher: { id: string; name: string; email: string; specialty: string };
  subjects: SubjectOption[];
  classes: ClassOption[];
};
type QuizQuestion = {
  number: number;
  text: string;
  options: Partial<Record<"A" | "B" | "C" | "D" | "E", string>>;
  answer: string;
  question_type?: "multiple_choice" | "essay";
  points?: number;
  penalty?: number;
};
type AssignmentRecord = {
  id: number;
  subject_id: number;
  class_id: number | null;
  class_ids?: number[];
  classes?: { id: number; name: string }[];
  title: string;
  description: string;
  content_url: string;
  kind: "Quiz" | "Ujian";
  status: "Draft" | "Aktif";
  deadline: string;
  max_score: number;
  duration_minutes: number;
  questions?: QuizQuestion[];
  scoring_mode?: "legacy" | "points_v1";
};
type ApiEnvelope<T> = { data: T; message?: string; error?: string };

function normalizeQuestions(questions: QuizQuestion[] = []): QuizQuestion[] {
  return questions.map((q, i) => ({
    number: i + 1,
    text: q.text || "",
    question_type: q.question_type === "essay" ? "essay" : "multiple_choice",
    options: q.question_type === "essay" ? {} : Object.fromEntries(QUIZ_OPTIONS.map(opt => [opt, q.options?.[opt] || ""])) as QuizQuestion["options"],
    answer: q.question_type === "essay" ? "" : (q.answer || ""),
    points: Number(q.points || 10),
    penalty: Number(q.penalty || 0),
  }));
}

function toLocalDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export default function QuizBuilderPage() {
  return (
    <Suspense fallback={<main className="teacher-loading"><span className="teacher-brand-mark">C</span><p>Memuat builder quiz & ujian…</p></main>}>
      <QuizBuilderContent />
    </Suspense>
  );
}

function QuizBuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawType = searchParams.get("type");
  const kind: "Quiz" | "Ujian" = rawType === "ujian" || rawType === "Ujian" ? "Ujian" : "Quiz";
  const editId = searchParams.get("id");
  const duplicateId = searchParams.get("duplicate");

  const sessionToken = useRef("");
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [context, setContext] = useState<TeacherContext | null>(null);
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState<number | string>("");
  const [classIds, setClassIds] = useState<number[]>([]);
  const [status, setStatus] = useState<"Draft" | "Aktif">("Aktif");
  const [deadline, setDeadline] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [description, setDescription] = useState("");
  const [contentUrl, setContentUrl] = useState("");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);

  const [questionFile, setQuestionFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [importError, setImportError] = useState(false);
  const [defaultScore, setDefaultScore] = useState("10");

  const quizValidation = useMemo(() => {
    const total = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);
    const mcCount = questions.filter(q => q.question_type !== "essay").length;
    const essayCount = questions.length - mcCount;
    const issues: string[] = [];
    questions.forEach((q, idx) => {
      const num = idx + 1;
      if (!q.text.trim()) issues.push(`Soal ${num}: teks pertanyaan wajib diisi.`);
      if (!Number.isInteger(Number(q.points)) || Number(q.points) <= 0) issues.push(`Soal ${num}: PT harus bilangan bulat positif.`);
      if (q.question_type !== "essay") {
        QUIZ_OPTIONS.forEach(opt => {
          if (!q.options?.[opt]?.trim()) issues.push(`Soal ${num}: pilihan opsi ${opt} wajib diisi.`);
        });
        if (!QUIZ_OPTIONS.includes(q.answer as typeof QUIZ_OPTIONS[number])) {
          issues.push(`Soal ${num}: pilih kunci jawaban A sampai E.`);
        }
      }
    });
    if (total !== 100) {
      issues.push(`Total PT harus tepat 100 (saat ini ${total} poin).`);
    }
    return { total, mcCount, essayCount, issues };
  }, [questions]);

  useEffect(() => {
    const token = localStorage.getItem("cittclass_session_v1");
    if (localStorage.getItem("cittclass_demo_role") !== "guru" || !token) {
      router.replace("/login");
      return;
    }
    sessionToken.current = token;
    let active = true;

    async function init() {
      try {
        const ctxRes = await fetch(`${API_URL}/api/teacher/context`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!ctxRes.ok) {
          if (ctxRes.status === 401) {
            localStorage.removeItem("cittclass_session_v1");
            localStorage.removeItem("cittclass_demo_role");
            router.replace("/login");
            return;
          }
          throw new Error("Gagal memuat konteks guru.");
        }
        const ctxJson = await ctxRes.json() as ApiEnvelope<TeacherContext>;
        if (!active) return;
        setContext(ctxJson.data);
        if (ctxJson.data.subjects.length > 0) {
          setSubjectId(ctxJson.data.subjects[0].id);
        }

        const targetId = editId || duplicateId;
        if (targetId) {
          const quizRes = await fetch(`${API_URL}/api/teacher/quizzes`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (quizRes.ok) {
            const quizJson = await quizRes.json() as ApiEnvelope<AssignmentRecord[]>;
            const found = (quizJson.data || []).find(q => String(q.id) === targetId);
            if (found && active) {
              setTitle(duplicateId ? `${found.title} (Salinan)` : found.title);
              setSubjectId(found.subject_id);
              setClassIds((found.classes && found.classes.length ? found.classes.map((c:any) => c.id) : (found.class_id ? [found.class_id] : [])));
              setStatus(duplicateId ? "Draft" : found.status);
              setDeadline(found.deadline && !found.deadline.startsWith("0001-01-01") ? toLocalDateTime(found.deadline) : "");
              setDurationMinutes(found.duration_minutes || 30);
              setDescription(found.description || "");
              setContentUrl(found.content_url || "");
              setQuestions(normalizeQuestions(found.questions || []));
            }
          }
        }
        setAuthorized(true);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat halaman builder.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();
    return () => { active = false; };
  }, [router, editId, duplicateId]);

  const downloadTemplate = async () => {
    if (!sessionToken.current) return;
    try {
      const res = await fetch(`${API_URL}/api/teacher/quizzes/template`, {
        headers: { Authorization: `Bearer ${sessionToken.current}` },
      });
      if (!res.ok) throw new Error("Gagal mengunduh template Excel.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "template-soal-quiz-ujian.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Template Excel berhasil diunduh.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunduh template.");
    }
  };

  const handleImport = async (fileToImport = questionFile) => {
    if (!fileToImport || !sessionToken.current) {
      setImportError(true);
      setImportMessage("Pilih file PDF, Excel, atau Word terlebih dahulu.");
      return;
    }
    if (!/\.(xlsx|xls|pdf|docx)$/i.test(fileToImport.name)) {
      setImportError(true);
      setImportMessage("Format file harus .xlsx, .xls, .pdf, atau .docx.");
      return;
    }
    const form = new FormData();
    form.set("file", fileToImport);
    if (defaultScore.trim()) form.set("default_score", defaultScore.trim());

    setImporting(true);
    setImportError(false);
    setImportMessage("Sedang memproses file dan membaca soal…");
    try {
      const res = await fetch(`${API_URL}/api/teacher/quizzes/import`, {
        method: "POST",
        headers: { Authorization: `Bearer ${sessionToken.current}` },
        body: form,
      });
      const json = await res.json() as ApiEnvelope<{ questions: QuizQuestion[] }>;
      if (!res.ok) throw new Error(json.error || "Gagal membaca soal dari file.");
      if (!json.data?.questions?.length) throw new Error("File tidak mengandung soal yang valid.");

      setQuestions(normalizeQuestions(json.data.questions));
      setImportMessage(`Berhasil membaca ${json.data.questions.length} soal dari ${fileToImport.name}.`);
    } catch (err) {
      setImportError(true);
      setImportMessage(err instanceof Error ? err.message : "Gagal mengimpor file.");
    } finally {
      setImporting(false);
    }
  };

  const addManualQuestion = (type: "multiple_choice" | "essay") => {
    setQuestions(current => [
      ...current,
      {
        number: current.length + 1,
        text: "",
        question_type: type,
        options: type === "essay" ? {} : { A: "", B: "", C: "", D: "", E: "" },
        answer: type === "essay" ? "" : "A",
        points: 10,
        penalty: 0,
      },
    ]);
  };

  const updateQuestion = (index: number, updater: (q: QuizQuestion) => QuizQuestion) => {
    setQuestions(current => current.map((q, i) => i === index ? updater(q) : q));
  };

  const removeQuestion = (index: number) => {
    setQuestions(current => normalizeQuestions(current.filter((_, i) => i !== index)));
  };

  const duplicateQuestion = (index: number) => {
    setQuestions(current => {
      const target = current[index];
      const cloned: QuizQuestion = {
        ...target,
        options: { ...target.options },
      };
      const next = [...current];
      next.splice(index + 1, 0, cloned);
      return normalizeQuestions(next);
    });
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= questions.length) return;
    setQuestions(current => {
      const next = [...current];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return normalizeQuestions(next);
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!sessionToken.current || saving) return;
    if (!title.trim()) {
      setError("Judul wajib diisi.");
      return;
    }
    if (!subjectId) {
      setError("Pilih mata pelajaran.");
      return;
    }
    if (questions.length === 0) {
      setError("Quiz atau Ujian wajib memiliki minimal satu soal.");
      return;
    }
    if (quizValidation.issues.length > 0) {
      setError("Periksa kembali validasi soal dan pastikan total PT tepat 100.");
      return;
    }

    const body = {
      subject_id: Number(subjectId),
      class_ids: classIds,
      class_id: classIds.length ? classIds[0] : null,
      title: title.trim(),
      description: description.trim(),
      content_url: contentUrl.trim(),
      kind,
      status,
      deadline: deadline ? new Date(deadline).toISOString() : null,
      max_score: 100,
      duration_minutes: durationMinutes,
      questions,
    };

    const isEdit = !!editId && !duplicateId;
    const endpoint = `${API_URL}/api/teacher/quizzes${isEdit ? `/${editId}` : ""}`;
    const method = isEdit ? "PUT" : "POST";

    setSaving(true);
    setError("");
    try {
      const res = await fetch(endpoint, {
        method,
        headers: {
          Authorization: `Bearer ${sessionToken.current}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const json = await res.json() as ApiEnvelope<AssignmentRecord>;
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan quiz/ujian.");

      router.push("/guru");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  if (!authorized || loading) {
    return <main className="teacher-loading"><span className="teacher-brand-mark">C</span><p>Memuat builder…</p></main>;
  }

  return (
    <div className="teacher-app" style={{ display: "block" }}>
      <header className="teacher-topbar" style={{ position: "sticky", top: 0, zIndex: 100 }}>
        <div className="teacher-top-left">
          <Link href="/guru" className="t-button t-outline" style={{ height: 33, padding: "0 10px" }}>
            <ArrowLeft size={16} /> Kembali ke Guru
          </Link>
          <div className="teacher-breadcrumb" style={{ marginLeft: 16 }}>Full Page Builder <span>/</span> {editId && !duplicateId ? `Edit ${kind}` : `Buat ${kind} Baru`}</div>
        </div>
        <div className="teacher-top-actions">
          <span className="teacher-school-pill"><span />Mode points_v1 (Total PT: {quizValidation.total}/100)</span>
          <button
            type="button"
            className="t-button t-primary"
            onClick={e => void handleSave(e)}
            disabled={saving || quizValidation.issues.length > 0 || !title.trim()}
          >
            <Save size={16} /> {saving ? "Menyimpan…" : editId && !duplicateId ? "Simpan Perubahan" : `Publikasikan ${kind}`}
          </button>
        </div>
      </header>

      <main style={{ maxWidth: 1080, margin: "24px auto", padding: "0 20px 48px" }}>
        {error && <div className="teacher-toast teacher-toast-error" style={{ marginBottom: 16 }} role="alert">{error}<button onClick={() => setError("")} aria-label="Tutup">Tutup</button></div>}
        {notice && <div className="teacher-toast" style={{ marginBottom: 16 }} role="status"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Tutup">Tutup</button></div>}

        <form onSubmit={handleSave} style={{ display: "grid", gap: 24 }}>
          {/* Section 1: Metadata */}
          <section className="teacher-panel" style={{ display: "grid", gap: 16 }}>
            <div className="panel-heading">
              <div>
                <h2>Informasi Dasar {kind}</h2>
                <p>Pengaturan utama, waktu pengerjaan, dan kelas sasaran.</p>
              </div>
              <select
                className="period-select"
                value={kind}
                onChange={e => router.replace(`/guru/quiz/buat?type=${e.target.value.toLowerCase()}${editId ? `&id=${editId}` : ""}`)}
              >
                <option value="Quiz">Quiz</option>
                <option value="Ujian">Ujian</option>
              </select>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <label style={{ display: "grid", gap: 6, fontWeight: 700, color: "#FFFFFF" }}>
                Judul {kind}
                <input
                  style={{ border: "1px solid #25234A", borderRadius: 8, padding: "10px 12px", background: "#0F0920", color: "#FFFFFF" }}
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder={`Contoh: Ujian Tengah Semester ${kind}`}
                  required
                />
              </label>

              <label style={{ display: "grid", gap: 6, fontWeight: 700, color: "#FFFFFF" }}>
                Mata Pelajaran
                <select
                  style={{ border: "1px solid #25234A", borderRadius: 8, padding: "10px 12px", background: "#0F0920", color: "#FFFFFF" }}
                  value={subjectId}
                  onChange={e => setSubjectId(e.target.value)}
                  required
                >
                  <option value="">Pilih Mata Pelajaran</option>
                  {context?.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
              <label style={{ display: "grid", gap: 6, fontWeight: 700, color: "#FFFFFF" }}>
                Kelas Sasaran
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: 8, border: "1px solid #25234A", borderRadius: 8, background: "#0F0920" }}>
                  {context?.classes.map(c => (
                    <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 6, color: "#FFFFFF", fontSize: 13 }}>
                      <input type="checkbox" checked={classIds.includes(c.id)} onChange={e => {
                        if (e.target.checked) setClassIds(prev => [...prev, c.id]);
                        else setClassIds(prev => prev.filter(x => x !== c.id));
                      }} />
                      {c.name}
                    </label>
                  ))}
                </div>
              </label>

              <label style={{ display: "grid", gap: 6, fontWeight: 700, color: "#FFFFFF" }}>
                Status Publikasi
                <select
                  style={{ border: "1px solid #25234A", borderRadius: 8, padding: "10px 12px", background: "#0F0920", color: "#FFFFFF" }}
                  value={status}
                  onChange={e => setStatus(e.target.value as "Draft" | "Aktif")}
                >
                  <option value="Draft">Draft</option>
                  <option value="Aktif">Aktif (Publikasikan)</option>
                </select>
              </label>

              <label style={{ display: "grid", gap: 6, fontWeight: 700, color: "#FFFFFF" }}>
                Durasi Pengerjaan (Menit)
                <input
                  type="number"
                  min="1"
                  max="360"
                  style={{ border: "1px solid #25234A", borderRadius: 8, padding: "10px 12px", background: "#0F0920", color: "#FFFFFF" }}
                  value={durationMinutes}
                  onChange={e => setDurationMinutes(Number(e.target.value))}
                  required
                />
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <label style={{ display: "grid", gap: 6, fontWeight: 700, color: "#FFFFFF" }}>
                Batas Pengumpulan / Deadline
                <input
                  type="datetime-local"
                  style={{ border: "1px solid #25234A", borderRadius: 8, padding: "10px 12px", background: "#0F0920", color: "#FFFFFF" }}
                  value={deadline}
                  onChange={e => setDeadline(e.target.value)}
                />
              </label>

              <label style={{ display: "grid", gap: 6, fontWeight: 700, color: "#FFFFFF" }}>
                Tautan Pendukung (Opsional)
                <input
                  type="url"
                  style={{ border: "1px solid #25234A", borderRadius: 8, padding: "10px 12px", background: "#0F0920", color: "#FFFFFF" }}
                  value={contentUrl}
                  onChange={e => setContentUrl(e.target.value)}
                  placeholder="https://..."
                />
              </label>
            </div>

            <label style={{ display: "grid", gap: 6, fontWeight: 700, color: "#FFFFFF" }}>
              Deskripsi & Instruksi Pengerjaan
              <textarea
                rows={3}
                style={{ border: "1px solid #25234A", borderRadius: 8, padding: "10px 12px", background: "#0F0920", color: "#FFFFFF", resize: "vertical" }}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Petunjuk khusus bagi siswa sebelum mengerjakan..."
              />
            </label>
          </section>

          {/* Section 2: Smart Import & Authoring Toolbar */}
          <section className="quiz-import-panel" style={{ background: "#25234A", border: "1px solid #25234A", borderRadius: 12, padding: 20 }}>
            <div className="quiz-import-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: 16 }}>
              <div>
                <b style={{ color: "#FFFFFF", fontSize: 14 }}>Smart Import Soal Otomatis</b>
                <p style={{ color: "#9FADEB", fontSize: 11, margin: "4px 0 0" }}>Unggah file .xlsx, .xls, .docx, atau .pdf (Maks. 10MB).</p>
              </div>
              <button type="button" className="t-button t-outline" onClick={() => void downloadTemplate()} disabled={importing || saving}>
                <Download size={15} /> Unduh Template Excel
              </button>
            </div>

            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <label style={{ flex: 1, minWidth: 260, display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", border: "1px dashed #A7D8FF", borderRadius: 8, background: "#0F0920", cursor: "pointer", color: "#FFFFFF" }}>
                <FileSpreadsheet size={18} />
                <span style={{ fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {questionFile ? `${questionFile.name} (${(questionFile.size / 1024 / 1024).toFixed(2)} MB)` : "Pilih file .xlsx, .xls, .docx, atau .pdf..."}
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.pdf,.docx"
                  style={{ display: "none" }}
                  disabled={importing || saving}
                  onChange={e => {
                    const f = e.currentTarget.files?.[0] || null;
                    if (f && f.size > 10 * 1024 * 1024) {
                      setImportError(true);
                      setImportMessage("Ukuran file maksimal 10 MB.");
                      return;
                    }
                    setQuestionFile(f);
                    setImportError(false);
                    setImportMessage("");
                  }}
                />
              </label>

              {questionFile && (
                <button
                  type="button"
                  className="t-button t-outline"
                  style={{ color: "#9FADEB", height: 40 }}
                  title="Batalkan / Hapus file"
                  onClick={() => {
                    setQuestionFile(null);
                    setImportMessage("");
                    setImportError(false);
                  }}
                  disabled={importing || saving}
                >
                  <X size={16} /> Batal
                </button>
              )}

              <button
                type="button"
                className="t-button t-primary"
                onClick={() => void handleImport()}
                disabled={importing || saving || !questionFile}
                style={{ height: 40 }}
              >
                {importing ? "Memproses…" : <><UploadCloud size={16} /> Proses Import</>}
              </button>
            </div>

            <div style={{ display: "flex", gap: 16, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 11, color: "#FFFFFF" }}>
                Default PT per Soal:
                <input
                  type="number"
                  min="1"
                  max="100"
                  style={{ width: 80, padding: 6, border: "1px solid #25234A", borderRadius: 6, background: "#0F0920" }}
                  value={defaultScore}
                  onChange={e => setDefaultScore(e.target.value)}
                  disabled={importing || saving}
                />
              </label>
              {importMessage && (
                <span style={{ fontSize: 11, color: importError ? "#9FADEB" : "#A7D8FF", fontWeight: 700 }}>
                  {importMessage}
                </span>
              )}
            </div>
          </section>

          {/* Section 3: Interactive Question Builder & Preview */}
          <section className="teacher-panel" style={{ display: "grid", gap: 16 }}>
            <div className="panel-heading">
              <div>
                <h2>Daftar & Penataan Soal ({questions.length} Soal)</h2>
                <p>Tambah manual, edit opsi, sesuaikan poin (PT), dan pastikan total PT tepat 100.</p>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="t-button t-outline" onClick={() => addManualQuestion("multiple_choice")}>
                  <Plus size={15} /> + Pilihan Ganda
                </button>
                <button type="button" className="t-button t-outline" onClick={() => addManualQuestion("essay")}>
                  <Plus size={15} /> + Essay
                </button>
              </div>
            </div>

            {/* Validation Banner */}
            <div className="quiz-validation-summary" role="status">
              <b>{questions.length} Soal Total</b>
              <span>{quizValidation.mcCount} Pilihan Ganda · {quizValidation.essayCount} Essay</span>
              <span>Total PT: <b>{quizValidation.total}/100</b></span>
              <strong className={quizValidation.issues.length ? "is-invalid" : "is-valid"}>
                {quizValidation.issues.length ? "Belum Valid (Total PT harus 100)" : "Valid & Siap Disimpan"}
              </strong>
            </div>

            {quizValidation.issues.length > 0 && (
              <ul className="quiz-validation-issues">
                {quizValidation.issues.map((iss, idx) => (
                  <li key={idx}>• {iss}</li>
                ))}
              </ul>
            )}

            {/* Questions List */}
            <div style={{ display: "grid", gap: 14 }}>
              {questions.map((q, idx) => (
                <div key={idx} className="quiz-editor-card" style={{ border: "1px solid #25234A", borderRadius: 12, padding: 16, background: "#0F0920" }}>
                  <div className="quiz-editor-title" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span style={{ background: "#25234A", padding: "4px 8px", borderRadius: 6, fontWeight: 800, fontSize: 11 }}>Q{idx + 1}</span>
                      <select
                        style={{ border: "1px solid #25234A", borderRadius: 6, padding: "4px 8px", fontSize: 11, background: "#0F0920" }}
                        value={q.question_type}
                        onChange={e => updateQuestion(idx, item => ({
                          ...item,
                          question_type: e.target.value as "multiple_choice" | "essay",
                          options: e.target.value === "essay" ? {} : { A: "", B: "", C: "", D: "", E: "" },
                          answer: e.target.value === "essay" ? "" : "A",
                        }))}
                      >
                        <option value="multiple_choice">Pilihan Ganda</option>
                        <option value="essay">Essay</option>
                      </select>
                    </div>

                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="quiz-clear-button" onClick={() => moveQuestion(idx, -1)} title="Geser ke atas">⬆️</button>
                      <button type="button" className="quiz-clear-button" onClick={() => moveQuestion(idx, 1)} title="Geser ke bawah">⬇️</button>
                      <button type="button" className="quiz-clear-button" onClick={() => duplicateQuestion(idx)} title="Duplikat">📋</button>
                      <button type="button" className="quiz-clear-button" onClick={() => removeQuestion(idx)} title="Hapus" style={{ color: "#9FADEB" }}><Trash2 size={15} /></button>
                    </div>
                  </div>

                  <label style={{ display: "grid", gap: 4, fontSize: 11, color: "#FFFFFF", fontWeight: 700 }}>
                    Pertanyaan
                    <textarea
                      rows={2}
                      style={{ border: "1px solid #25234A", borderRadius: 6, padding: 8, font: "inherit" }}
                      value={q.text}
                      onChange={e => updateQuestion(idx, item => ({ ...item, text: e.target.value }))}
                      placeholder="Tuliskan teks pertanyaan di sini..."
                    />
                  </label>

                  {q.question_type !== "essay" && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8, marginTop: 10 }}>
                      {QUIZ_OPTIONS.map(opt => (
                        <label key={opt} style={{ display: "grid", gap: 4, fontSize: 10, color: "#9FADEB" }}>
                          Opsi {opt}
                          <input
                            style={{ border: "1px solid #25234A", borderRadius: 6, padding: 6, font: "inherit", fontSize: 11 }}
                            value={q.options?.[opt] || ""}
                            onChange={e => updateQuestion(idx, item => ({
                              ...item,
                              options: { ...item.options, [opt]: e.target.value },
                            }))}
                            placeholder={`Pilihan ${opt}`}
                          />
                        </label>
                      ))}
                    </div>
                  )}

                  <div style={{ display: "grid", gridTemplateColumns: q.question_type !== "essay" ? "1fr 1fr 1fr" : "1fr", gap: 12, marginTop: 12, paddingTop: 10, borderTop: "1px solid #25234A" }}>
                    {q.question_type !== "essay" && (
                      <label style={{ display: "grid", gap: 4, fontSize: 11, color: "#FFFFFF", fontWeight: 700 }}>
                        Kunci Jawaban Benar
                        <select
                          style={{ border: "1px solid #25234A", borderRadius: 6, padding: 6, background: "#0F0920" }}
                          value={q.answer}
                          onChange={e => updateQuestion(idx, item => ({ ...item, answer: e.target.value }))}
                        >
                          {QUIZ_OPTIONS.map(opt => <option key={opt} value={opt}>Opsi {opt}</option>)}
                        </select>
                      </label>
                    )}

                    <label style={{ display: "grid", gap: 4, fontSize: 11, color: "#FFFFFF", fontWeight: 700 }}>
                      Poin (PT)
                      <input
                        type="number"
                        min="1"
                        max="100"
                        style={{ border: "1px solid #25234A", borderRadius: 6, padding: 6 }}
                        value={q.points || 10}
                        onChange={e => updateQuestion(idx, item => ({ ...item, points: Number(e.target.value) }))}
                      />
                    </label>

                    <label style={{ display: "grid", gap: 4, fontSize: 11, color: "#FFFFFF", fontWeight: 700 }}>
                      Penalti (PF)
                      <input
                        type="number"
                        min="0"
                        max="100"
                        style={{ border: "1px solid #25234A", borderRadius: 6, padding: 6 }}
                        value={q.penalty || 0}
                        onChange={e => updateQuestion(idx, item => ({ ...item, penalty: Number(e.target.value) }))}
                      />
                    </label>
                  </div>
                </div>
              ))}

              {questions.length === 0 && (
                <div style={{ padding: 32, textAlign: "center", color: "#9FADEB", border: "1px dashed #25234A", borderRadius: 12 }}>
                  <Layers size={32} style={{ color: "#A7D8FF", marginBottom: 8 }} />
                  <p><b>Belum ada soal dalam quiz ini.</b></p>
                  <small>Gunakan Smart Import di atas atau tambah soal secara manual.</small>
                </div>
              )}
            </div>
          </section>

          {/* Bottom Actions Bar */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, paddingBottom: 32 }}>
            <Link href="/guru" className="t-button t-outline">Batal</Link>
            <button
              type="submit"
              className="t-button t-primary"
              disabled={saving || quizValidation.issues.length > 0 || !title.trim()}
            >
              <Save size={16} /> {saving ? "Menyimpan…" : editId && !duplicateId ? "Simpan Perubahan" : `Publikasikan ${kind}`}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
