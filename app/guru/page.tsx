"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Activity, ArrowRight, Bell, BookOpen, CalendarDays, Check, CircleHelp,
  ClipboardList, Download, FileSpreadsheet, FileText, GraduationCap, LayoutDashboard, LogOut, Menu, Plus, Search, UploadCloud,
  Users, X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Section = "overview" | "materials" | "assignments" | "quizzes" | "grades" | "students";
type ItemKind = "Materi" | "Tugas" | "Project" | "Quiz" | "Ujian";
type Status = "Draft" | "Aktif";
type SubjectOption = { id: number; name: string };
type ClassOption = { id: number; name: string };
type TeacherContext = {
  teacher: { id: string; name: string; email: string; specialty: string };
  subjects: SubjectOption[];
  classes: ClassOption[];
  students: { id: string; name: string; nis: string; class_id: number | null; class: string }[];
};
type MaterialRecord = {
  id: number; subject_id: number; class_id: number | null; title: string; content_url: string;
  status: Status; created_at: string;
};
type AssignmentRecord = {
  id: number; subject_id: number; class_id: number | null; title: string; description: string;
  content_url: string; kind: Exclude<ItemKind, "Materi">; status: Status; deadline: string;
  max_score: number; duration_minutes?: number; created_at: string; questions?: QuizQuestion[]; scoring_mode?: "legacy" | "points_v1";
};
type QuizQuestion = {
  number: number; text: string; options: Partial<Record<"A" | "B" | "C" | "D" | "E", string>>;
  answer: string;
  question_type?: "multiple_choice" | "multiple_answer" | "true_false" | "essay" | "short_answer";
  correct_answer?: string; explanation?: string; points?: number; penalty?: number; needs_review?: boolean;
};
type GradeRecord = {
  id: number; assignment_id: number; assignment: string; kind: string; student_id: string;
  student: string; score: number; max_score: number; feedback: string; file_url: string; response_text: string;
  submitted_at: string; scoring_mode?: "legacy" | "points_v1"; status?: string; graded?: boolean;
  questions?: QuizQuestion[]; answers?: Record<number, string>; question_scores?: Record<number, number>;
};
type Item = {
  id: number; title: string; subject: string; subjectId: number; group: string;
  classId: number | null; date: string; status: Status; kind: ItemKind; contentUrl: string;
  description: string; deadline: string; maxScore: number; durationMinutes: number; questions?: QuizQuestion[]; scoringMode?: "legacy" | "points_v1";
};
type ApiEnvelope<T> = { data: T; message?: string; error?: string };
type UploadedMaterial = { url: string; name: string; size: number };
type TeacherData = {
  context: TeacherContext;
  materials: MaterialRecord[];
  assignments: AssignmentRecord[];
  quizzes: AssignmentRecord[];
  grades: GradeRecord[];
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
const SECTION_TITLE: Record<Section, string> = {
  overview: "Dashboard", materials: "Materi pembelajaran", assignments: "Tugas & project",
  quizzes: "Quiz & ujian", grades: "Penilaian", students: "Data siswa",
};
const NAVIGATION: { id: Section; title: string; icon: LucideIcon }[] = [
  { id: "overview", title: "Dashboard", icon: LayoutDashboard },
  { id: "materials", title: "Materi", icon: BookOpen },
  { id: "assignments", title: "Tugas & Project", icon: ClipboardList },
  { id: "quizzes", title: "Quiz & Ujian", icon: CircleHelp },
  { id: "grades", title: "Penilaian", icon: Activity },
  { id: "students", title: "Data Siswa", icon: Users },
];

class APIError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function apiRequest<T>(path: string, token: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
  const response = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const text = await response.text();
  let result: ApiEnvelope<T>;
  try {
    result = text ? JSON.parse(text) as ApiEnvelope<T> : { data: undefined as T };
  } catch {
    const body = text.replace(/\s+/g, " ").trim().slice(0, 160);
    if (response.status === 404) {
      throw new APIError(`Endpoint /api${path} tidak ditemukan pada backend yang aktif. Restart backend dari folder lms-backend agar route guru terbaru terdaftar.${body ? ` Respons: ${body}` : ""}`, response.status);
    }
    throw new APIError(`Backend mengirim respons bukan JSON (HTTP ${response.status})${body ? `: ${body}` : "."}`, response.status);
  }
  if (!response.ok) throw new APIError(result.error || "Permintaan ke backend gagal.", response.status);
  return result;
}

async function loadTeacherData(token: string): Promise<TeacherData> {
  const [context, materials, assignments, quizzes, grades] = await Promise.all([
    apiRequest<TeacherContext>("/teacher/context", token),
    apiRequest<MaterialRecord[]>("/teacher/materials", token),
    apiRequest<AssignmentRecord[]>("/teacher/assignments", token),
    apiRequest<AssignmentRecord[]>("/teacher/quizzes", token),
    apiRequest<GradeRecord[]>("/teacher/grades", token),
  ]);
  return {
    context: context.data,
    materials: materials.data || [],
    assignments: assignments.data || [],
    quizzes: quizzes.data || [],
    grades: grades.data || [],
  };
}

function initials(value: string) {
  return value.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || "").join("") || "G";
}

function formatDate(value: string) {
  if (!value || value.startsWith("0001-01-01")) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function toLocalDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

const QUIZ_OPTIONS = ["A", "B", "C", "D", "E"] as const;
function normalizeQuizQuestions(questions: QuizQuestion[] = []): QuizQuestion[] {
  return questions.map((question, index) => ({
    ...question,
    number: index + 1,
    text: question.text || "",
    question_type: question.question_type || "multiple_choice",
    options: Object.fromEntries(QUIZ_OPTIONS.map(key => [key, question.options?.[key] || ""])) as QuizQuestion["options"],
    answer: question.answer || "",
    points: Number(question.points || 0),
    penalty: Number(question.penalty || 0),
  }));
}

type GradeDraft = { score: string; feedback: string; questionScores: Record<number, string> };
function initialGradeDraft(grade: GradeRecord): GradeDraft {
  return {
    score: String(grade.score),
    feedback: grade.feedback || "",
    questionScores: Object.fromEntries(Object.entries(grade.question_scores || {}).map(([number, score]) => [Number(number), String(score)])),
  };
}

function toItem(record: MaterialRecord | AssignmentRecord, kind: ItemKind, context: TeacherContext): Item {
  const assignment = kind !== "Materi" ? record as AssignmentRecord : null;
  return {
    id: record.id,
    title: record.title,
    subjectId: record.subject_id,
    subject: context.subjects.find(subject => subject.id === record.subject_id)?.name || "Mata pelajaran",
    classId: record.class_id,
    group: context.classes.find(item => item.id === record.class_id)?.name || "Semua kelas",
    date: assignment ? formatDate(assignment.deadline) : formatDate(record.created_at),
    status: record.status || "Draft",
    kind,
    contentUrl: record.content_url || "",
    description: assignment?.description || "",
    deadline: assignment?.deadline && !assignment.deadline.startsWith("0001-01-01") ? assignment.deadline : "",
    maxScore: assignment?.max_score || 100,
    durationMinutes: assignment?.duration_minutes || 30,
    questions: assignment?.questions || [],
    scoringMode: assignment?.scoring_mode || "legacy",
  };
}

export default function TeacherDashboard() {
  const router = useRouter();
  const [section, setSection] = useState<Section>("overview");
  const [context, setContext] = useState<TeacherContext | null>(null);
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([]);
  const [quizzes, setQuizzes] = useState<AssignmentRecord[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const sessionToken = useRef("");
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua status");
  const [quizKindFilter, setQuizKindFilter] = useState<"Semua" | "Quiz" | "Ujian">("Semua");
  const [viewingQuiz, setViewingQuiz] = useState<Item | null>(null);
  const [selectedClass, setSelectedClass] = useState("all");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modalKind, setModalKind] = useState<ItemKind | null>(null);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [questionFile, setQuestionFile] = useState<File | null>(null);
  const [importingQuestions, setImportingQuestions] = useState(false);
  const [questionImportMessage, setQuestionImportMessage] = useState("");
  const [questionImportError, setQuestionImportError] = useState(false);
  const [defaultScore, setDefaultScore] = useState("10");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [gradeDrafts, setGradeDrafts] = useState<Record<number, { score: string; feedback: string; questionScores: Record<number, string> }>>({});
  const [today] = useState(() => new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  }));

  const quizValidation = useMemo(() => {
    const total = quizQuestions.reduce((sum, question) => sum + (Number(question.points) || 0), 0);
    const multipleChoiceCount = quizQuestions.filter(question => question.question_type !== "essay").length;
    const essayCount = quizQuestions.length - multipleChoiceCount;
    const issues: string[] = [];
    quizQuestions.forEach((question, index) => {
      const number = index + 1;
      if (!question.text.trim()) issues.push(`Soal ${number}: pertanyaan wajib diisi.`);
      if (!Number.isInteger(Number(question.points)) || Number(question.points) <= 0) issues.push(`Soal ${number}: PT harus bilangan bulat lebih dari 0.`);
      if (!Number.isInteger(Number(question.penalty)) || Number(question.penalty) < 0) issues.push(`Soal ${number}: PF tidak boleh negatif.`);
      if (question.question_type !== "essay") {
        if (QUIZ_OPTIONS.some(option => !question.options?.[option]?.trim())) issues.push(`Soal ${number}: pilihan A sampai E wajib diisi.`);
        if (!QUIZ_OPTIONS.includes(question.answer as typeof QUIZ_OPTIONS[number])) issues.push(`Soal ${number}: pilih kunci jawaban A sampai E.`);
      }
    });
    if (total !== 100) issues.push(`Total PT harus tepat 100 (saat ini ${total}; ${total < 100 ? `kurang ${100 - total}` : `lebih ${total - 100}`} poin).`);
    return { total, multipleChoiceCount, essayCount, issues };
  }, [quizQuestions]);
  const requiresPointsValidation = !!modalKind && (modalKind === "Quiz" || modalKind === "Ujian")
    && (!editingItem || editingItem.scoringMode === "points_v1");

  const refresh = async (token = sessionToken.current) => {
    if (!token) return;
    setLoadError("");
    try {
      const data = await loadTeacherData(token);
      setContext(data.context);
      setMaterials(data.materials);
      setAssignments(data.assignments);
      setQuizzes(data.quizzes);
      setGrades(data.grades);
    } catch (error) {
      if (error instanceof APIError && error.status === 401) {
        localStorage.removeItem("cittclass_session_v1");
        localStorage.removeItem("cittclass_demo_role");
        router.replace("/login");
        return;
      }
      setLoadError(error instanceof Error ? error.message : "Gagal memuat data guru.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem("cittclass_session_v1");
    if (localStorage.getItem("cittclass_demo_role") !== "guru" || !token) {
      router.replace("/login");
      return;
    }
    let active = true;
    sessionToken.current = token;
    void loadTeacherData(token).then(data => {
      if (!active) return;
      setContext(data.context);
      setMaterials(data.materials);
      setAssignments(data.assignments);
      setQuizzes(data.quizzes);
      setGrades(data.grades);
      setAuthorized(true);
    }).catch(error => {
      if (!active) return;
      if (error instanceof APIError && error.status === 401) {
        localStorage.removeItem("cittclass_session_v1");
        localStorage.removeItem("cittclass_demo_role");
        router.replace("/login");
        return;
      }
      setLoadError(error instanceof Error ? error.message : "Gagal memuat data guru.");
      setAuthorized(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [router]);

  const allItems = useMemo(() => {
    if (!context) return [];
    return [
      ...materials.map(item => toItem(item, "Materi", context)),
      ...assignments.map(item => toItem(item, item.kind, context)),
      ...quizzes.map(item => toItem(item, item.kind, context)),
    ].sort((a, b) => b.id - a.id);
  }, [materials, assignments, quizzes, context]);

  const visibleItems = useMemo(() => allItems.filter(item => {
    const matchesSection = section === "overview"
      || (section === "materials" && item.kind === "Materi")
      || (section === "assignments" && (item.kind === "Tugas" || item.kind === "Project"))
      || (section === "quizzes" && (item.kind === "Quiz" || item.kind === "Ujian") && (quizKindFilter === "Semua" || item.kind === quizKindFilter));
    const matchesQuery = `${item.title} ${item.subject} ${item.group}`.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === "Semua status" || item.status === statusFilter;
    return matchesSection && matchesQuery && matchesStatus;
  }), [allItems, query, section, statusFilter, quizKindFilter]);

  const setMessage = (message: string, isError = false) => {
    setNotice(message);
    setNoticeError(isError);
  };

  const signOut = () => {
    localStorage.removeItem("cittclass_demo_role");
    localStorage.removeItem("cittclass_demo_name");
    localStorage.removeItem("cittclass_session_v1");
    router.replace("/login");
  };

  const openNewItem = (kind: ItemKind) => {
    if (kind === "Quiz" || kind === "Ujian") {
      router.push(`/guru/quiz/buat?type=${kind.toLowerCase()}`);
      return;
    }
    setEditingItem(null);
    setQuizQuestions([]);
    setQuestionFile(null);
    setQuestionImportMessage("");
    setQuestionImportError(false);
    setSelectedFile(null);
    setModalKind(kind);
  };

  const closeModal = () => {
    if (!saving && !importingQuestions) {
      setModalKind(null);
      setEditingItem(null);
      setQuizQuestions([]);
      setQuestionFile(null);
      setQuestionImportMessage("");
      setQuestionImportError(false);
      setSelectedFile(null);
      setDraggingFile(false);
    }
  };

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!modalKind || !sessionToken.current || importingQuestions) return;
    const form = new FormData(event.currentTarget);
    const deadlineValue = String(form.get("deadline") || "");
    let contentUrl = String(form.get("content_url") || "").trim();
    const isMaterial = modalKind === "Materi";
    if (isMaterial && selectedFile) {
      const uploadForm = new FormData();
      uploadForm.set("file", selectedFile);
      try {
        const upload = await fetch(`${API_URL}/api/teacher/materials/upload`, {
          method: "POST",
          headers: { Authorization: `Bearer ${sessionToken.current}` },
          body: uploadForm,
        });
        const text = await upload.text();
        let result: ApiEnvelope<UploadedMaterial>;
        if (!text) {
          throw new APIError(`Backend mengirim respons upload kosong (HTTP ${upload.status}).`, upload.status);
        }
        try {
          result = JSON.parse(text) as ApiEnvelope<UploadedMaterial>;
        } catch {
          throw new APIError(`Backend mengirim respons upload bukan JSON (HTTP ${upload.status}).`, upload.status);
        }
        if (!upload.ok) throw new APIError(result.error || "Gagal mengunggah file materi.", upload.status);
        contentUrl = result.data.url;
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Gagal mengunggah file materi.", true);
        return;
      }
    }
    const common = {
      subject_id: Number(form.get("subject_id")),
      class_id: form.get("class_id") ? Number(form.get("class_id")) : null,
      title: String(form.get("title") || "").trim(),
      content_url: contentUrl,
      status: String(form.get("status") || "Draft"),
    };
    const kind = modalKind;
    const isQuiz = kind === "Quiz" || kind === "Ujian";
    const pointsV1 = isQuiz && (!editingItem || editingItem.scoringMode === "points_v1");
    if (pointsV1 && quizValidation.issues.length) {
      setMessage("Quiz belum dapat disimpan. Periksa validasi soal dan total PT.", true);
      return;
    }
    const body = isMaterial ? common : {
      ...common,
      kind,
      description: String(form.get("description") || "").trim(),
      deadline: deadlineValue ? new Date(deadlineValue).toISOString() : null,
      max_score: Number(form.get("max_score") || 100),
      ...(isQuiz ? { duration_minutes: Number(form.get("duration_minutes") || 30) } : {}),
      ...(isQuiz ? { questions: quizQuestions } : {}),
    };
    const endpoint = isMaterial ? "/teacher/materials" : (kind === "Quiz" || kind === "Ujian" ? "/teacher/quizzes" : "/teacher/assignments");
    const method = editingItem ? "PUT" : "POST";
    const url = `${endpoint}${editingItem ? `/${editingItem.id}` : ""}`;
    setSaving(true);
    try {
      const response = await apiRequest<Item>(url, sessionToken.current, { method, body: JSON.stringify(body) });
      setModalKind(null);
      setEditingItem(null);
      setQuizQuestions([]);
      setQuestionFile(null);
      setSelectedFile(null);
      setMessage(response.message || `${kind} berhasil disimpan.`);
      await refresh();
    } catch (error) {
      if (error instanceof APIError && error.status === 401) {
        signOut();
        return;
      }
      setMessage(error instanceof Error ? error.message : "Gagal menyimpan data.", true);
    } finally {
      setSaving(false);
    }
  };

  const downloadQuizTemplate = async () => {
    if (!sessionToken.current) return;
    try {
      const response = await fetch(`${API_URL}/api/teacher/quizzes/template`, {
        headers: { Authorization: `Bearer ${sessionToken.current}` },
      });
      if (!response.ok) {
        const text = await response.text();
        let message = `Gagal mengunduh template (HTTP ${response.status}).`;
        try {
          const result = JSON.parse(text) as { error?: string };
          message = result.error || message;
        } catch { /* respons bukan JSON */ }
        if (response.status === 401) {
          signOut();
          return;
        }
        throw new APIError(message, response.status);
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "template-soal-quiz-ujian.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Template Excel berhasil diunduh.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal mengunduh template Excel.", true);
    }
  };

  const importQuizQuestions = async (file = questionFile) => {
    if (!file || !sessionToken.current) {
      setQuestionImportError(true);
      setQuestionImportMessage("Pilih file PDF, Excel, atau Word terlebih dahulu.");
      return;
    }
    if (!/\.(xlsx|xls|pdf|docx)$/i.test(file.name)) {
      setQuestionImportError(true);
      setQuestionImportMessage("Format file harus PDF, XLSX/XLS, atau DOCX.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setQuestionImportError(true);
      setQuestionImportMessage("Ukuran file maksimal 10 MB.");
      return;
    }
    const form = new FormData();
    form.set("file", file);
    if (defaultScore.trim()) form.set("default_score", defaultScore.trim());
    setQuizQuestions([]);
    setImportingQuestions(true);
    setQuestionImportError(false);
    setQuestionImportMessage("Sedang membaca file Excel…");
    try {
      const response = await fetch(`${API_URL}/api/teacher/quizzes/import`, {
        method: "POST",
        headers: { Authorization: `Bearer ${sessionToken.current}` },
        body: form,
      });
      const text = await response.text();
      let result: ApiEnvelope<{ questions: QuizQuestion[]; validation?: { total_points: number; points_valid: boolean; message: string } }>;
      try {
        result = text ? JSON.parse(text) as typeof result : { data: { questions: [] } };
      } catch {
        throw new APIError(`Backend mengirim respons import bukan JSON (HTTP ${response.status}).`, response.status);
      }
      if (!response.ok) {
        if (response.status === 401) {
          signOut();
          return;
        }
        throw new APIError(result.error || `Gagal membaca file ${file.name}.`, response.status);
      }
      if (!Array.isArray(result.data?.questions) || result.data.questions.length === 0) {
        throw new APIError(`File ${file.name} tidak berisi soal yang dapat diimpor.`, response.status);
      }
      setQuizQuestions(normalizeQuizQuestions(result.data.questions));
      const message = `${result.data.questions.length} soal berhasil dibaca dari ${file.name}. Periksa pratinjau sebelum menyimpan.`;
      setQuestionImportMessage(message);
      setMessage(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : `Gagal membaca file ${file.name}.`;
      setQuestionImportError(true);
      setQuestionImportMessage(message);
      setMessage(message, true);
    } finally {
      setImportingQuestions(false);
    }
  };

  const editItem = (item: Item) => {
    if (item.kind === "Quiz" || item.kind === "Ujian") {
      router.push(`/guru/quiz/buat?type=${item.kind.toLowerCase()}&id=${item.id}`);
      return;
    }
    setEditingItem(item);
    setQuizQuestions(normalizeQuizQuestions(item.questions || []));
    setQuestionFile(null);
    setQuestionImportMessage("");
    setQuestionImportError(false);
    setSelectedFile(null);
    setModalKind(item.kind);
  };

  const duplicateItem = (item: Item) => {
    if (item.kind === "Quiz" || item.kind === "Ujian") {
      router.push(`/guru/quiz/buat?type=${item.kind.toLowerCase()}&duplicate=${item.id}`);
    }
  };

  const toggleQuizStatus = async (item: Item) => {
    if (!sessionToken.current || (item.kind !== "Quiz" && item.kind !== "Ujian")) return;
    const nextStatus: Status = item.status === "Aktif" ? "Draft" : "Aktif";
    setSaving(true);
    try {
      const body = {
        subject_id: item.subjectId,
        class_id: item.classId,
        title: item.title,
        description: item.description,
        content_url: item.contentUrl,
        kind: item.kind,
        status: nextStatus,
        deadline: item.deadline ? new Date(item.deadline).toISOString() : null,
        max_score: item.maxScore,
        duration_minutes: item.durationMinutes,
        questions: item.questions || [],
      };
      const response = await apiRequest<Item>(`/teacher/quizzes/${item.id}`, sessionToken.current, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      setMessage(response.message || `Status ${item.kind} diubah menjadi ${nextStatus}.`);
      await refresh();
    } catch (error) {
      if (error instanceof APIError && error.status === 401) {
        signOut();
        return;
      }
      setMessage(error instanceof Error ? error.message : "Gagal mengubah status.", true);
    } finally {
      setSaving(false);
    }
  };

  const selectMaterialFile = (file?: File) => {
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["pdf", "ppt", "pptx", "mp4", "webm", "mov"].includes(extension || "")) {
      setMessage("Format file harus PDF, PPT, PPTX, MP4, WEBM, atau MOV.", true);
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setMessage("Ukuran file maksimal 20 MB.", true);
      return;
    }
    setSelectedFile(file);
    setMessage("");
  };

  const handleMaterialDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDraggingFile(false);
    selectMaterialFile(event.dataTransfer.files[0]);
  };

  const deleteItem = async (item: Item) => {
    if (!window.confirm(`Hapus "${item.title}"? Tindakan ini tidak dapat dibatalkan.`)) return;
    if (!sessionToken.current) return;
    const endpoint = item.kind === "Materi" ? "/teacher/materials"
      : item.kind === "Quiz" || item.kind === "Ujian" ? "/teacher/quizzes" : "/teacher/assignments";
    try {
      const response = await apiRequest<null>(`${endpoint}/${item.id}`, sessionToken.current, { method: "DELETE" });
      setMessage(response.message || `${item.kind} berhasil dihapus.`);
      await refresh();
    } catch (error) {
      if (error instanceof APIError && error.status === 401) {
        signOut();
        return;
      }
      setMessage(error instanceof Error ? error.message : "Gagal menghapus data.", true);
    }
  };

  const saveGrade = async (grade: GradeRecord) => {
    if (!sessionToken.current) return;
    const draft = gradeDrafts[grade.id] || initialGradeDraft(grade);
    const score = Number(draft.score);
    const essayNumbers = new Set((grade.questions || []).filter(question => question.question_type === "essay").map(question => question.number));
    const essayScores = Object.fromEntries(Object.entries(draft.questionScores)
      .filter(([number, value]) => essayNumbers.has(Number(number)) && value.trim() !== "")
      .map(([number, value]) => [Number(number), Number(value)]));
    const hasEssayQuestions = grade.scoring_mode === "points_v1" && grade.questions?.some(question => question.question_type === "essay");
    if (hasEssayQuestions && Object.keys(essayScores).length === 0) {
      setMessage("Masukkan nilai untuk setidaknya satu jawaban essay.", true);
      return;
    }
    setSaving(true);
    try {
      const response = await apiRequest<null>(`/teacher/grades/${grade.id}`, sessionToken.current, {
        method: "PUT",
        body: JSON.stringify(hasEssayQuestions
          ? { question_scores: essayScores, feedback: draft.feedback }
          : { score, feedback: draft.feedback }),
      });
      setMessage(response.message || "Penilaian berhasil disimpan.");
      await refresh();
    } catch (error) {
      if (error instanceof APIError && error.status === 401) {
        signOut();
        return;
      }
      setMessage(error instanceof Error ? error.message : "Gagal menyimpan nilai.", true);
    } finally {
      setSaving(false);
    }
  };

  const downloadGrades = () => {
    const reportGrades = grades.filter(grade => grade.status !== "in_progress");
    if (!reportGrades.length) {
      setMessage("Belum ada pengumpulan tugas untuk diekspor.");
      return;
    }
    const escapeCSV = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = [
      ["Nama siswa", "Aktivitas", "Jenis", "Status nilai", "Nilai", "Nilai maksimal", "Umpan balik", "Tanggal pengumpulan"],
      ...reportGrades.map(grade => [grade.student, grade.assignment, grade.kind, grade.status === "awaiting_grading" ? "Menunggu penilaian essay" : grade.graded ? "Final" : "Menunggu penilaian", grade.status === "awaiting_grading" ? "" : grade.score, grade.max_score, grade.status === "awaiting_grading" ? "" : grade.feedback, formatDate(grade.submitted_at)]),
    ];
    const csv = `\uFEFF${rows.map(row => row.map(escapeCSV).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "laporan-penilaian.csv";
    link.click();
    URL.revokeObjectURL(url);
    setMessage("Laporan penilaian berhasil diunduh.");
  };

  if (!authorized || loading) {
    return <main className="teacher-loading"><span className="teacher-brand-mark">C</span><p>Menyiapkan ruang guru…</p></main>;
  }

  const teacher = context?.teacher;
  const teacherName = teacher?.name || "Guru";
  const activeAssignments = assignments.filter(item => item.status === "Aktif").length;
  const quickActions: [string, ItemKind | "grades", LucideIcon][] = [
    ["Tambah materi", "Materi", BookOpen], ["Buat tugas", "Tugas", ClipboardList],
    ["Buat project", "Project", GraduationCap], ["Buat quiz", "Quiz", CircleHelp],
    ["Buat ujian", "Ujian", CalendarDays], ["Lihat penilaian", "grades", Activity],
  ];

  return <div className="teacher-app">
    {mobileOpen && <button className="teacher-scrim" onClick={() => setMobileOpen(false)} aria-label="Tutup menu" />}
    <aside className={`teacher-sidebar${mobileOpen ? " mobile-open" : ""}`}>
      <Link href="/" className="teacher-brand"><span className="teacher-brand-mark">C</span><span>Citt<span>Class</span><small>RUANG GURU</small></span></Link>
      <span className="teacher-nav-label">MENU UTAMA</span>
      <nav className="teacher-nav">{NAVIGATION.map(({ id, title, icon: Icon }) =>
        <button key={id} className={section === id ? "active" : ""} onClick={() => { if (id === "grades") { router.push("/guru/penilaian"); setMobileOpen(false); return; } setSection(id); setMobileOpen(false); }}>
          <Icon size={18} /><span>{title}</span>{id === "assignments" && assignments.length > 0 && <i>{assignments.length}</i>}
        </button>)}</nav>
      <div className="teacher-side-bottom">
        <div className="teacher-help"><span><CircleHelp size={18} /></span><b>Butuh bantuan?</b><small>Hubungi admin sekolah untuk bantuan akun.</small></div>
        <button className="teacher-logout" onClick={signOut}><LogOut size={17} />Keluar dari akun</button>
      </div>
    </aside>

    <main className="teacher-main">
      <header className="teacher-topbar">
        <div className="teacher-top-left">
          <button className="teacher-menu-button" aria-label="Buka menu" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
          <div className="teacher-breadcrumb">Portal Guru <span>/</span> {SECTION_TITLE[section]}</div>
        </div>
        <div className="teacher-top-actions">
          <span className="teacher-school-pill"><span />Tahun Ajaran 2026/2027</span>
          <button className="teacher-icon-button" aria-label="Cari aktivitas" onClick={() => {
            if (section === "overview" || section === "students") {
              setSection("assignments");
              window.setTimeout(() => document.getElementById("teacher-search")?.focus(), 0);
            } else {
              document.getElementById("teacher-search")?.focus();
            }
          }}><Search size={18} /></button>
          <button className="teacher-icon-button notification-button" aria-label="Notifikasi" onClick={() => setMessage("Belum ada notifikasi baru.")}><Bell size={18} /></button>
          <div className="teacher-profile"><span className="teacher-avatar">{initials(teacherName)}</span><span><b>{teacherName}</b><small>Guru · {teacher?.specialty || "Mata pelajaran belum diatur"}</small></span></div>
        </div>
      </header>

      <div className="teacher-content">
        <div className="teacher-page-heading">
          <div>
            <span className="teacher-date"><CalendarDays size={14} />{today}</span>
            <h1>{section === "overview" ? <>Selamat datang, {teacherName.split(" ")[0]} <span>✦</span></> : SECTION_TITLE[section]}</h1>
            <p>{section === "overview" ? "Ringkasan materi dan aktivitas pembelajaran dari akunmu." : `Kelola ${SECTION_TITLE[section].toLowerCase()} yang kamu ampu.`}</p>
          </div>
          {section !== "overview" && section !== "students" && (
            section === "quizzes" ? (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="t-button t-outline" onClick={() => openNewItem("Ujian")}>
                  <Plus size={17} /> Buat ujian
                </button>
                <button className="t-button t-primary" onClick={() => openNewItem("Quiz")}>
                  <Plus size={17} /> Buat quiz
                </button>
              </div>
            ) : (
              <button className="t-button t-primary" onClick={() => {
                if (section === "grades") downloadGrades();
                else openNewItem(section === "materials" ? "Materi" : "Tugas");
              }}>
                {section === "grades" ? <FileText size={17} /> : <Plus size={17} />}
                {section === "grades" ? "Unduh laporan nilai" : section === "materials" ? "Tambah materi" : "Buat tugas"}
              </button>
            )
          )}
        </div>

        {loadError && <div className="teacher-toast teacher-toast-error" role="alert">{loadError}<button onClick={() => void refresh()} aria-label="Coba lagi">Coba lagi</button></div>}
        {notice && <div className={`teacher-toast${noticeError ? " teacher-toast-error" : ""}`} role={noticeError ? "alert" : "status"}>
          {!noticeError && <Check size={16} />}{notice}<button onClick={() => setNotice("")} aria-label="Tutup"><X size={15} /></button>
        </div>}

        {section === "overview" && <>
          <div className="teacher-stats">
            {[
              { label: "Total Materi", value: materials.length, sub: "Tersimpan di backend", icon: BookOpen, bg: "#25234A", fg: "#A7D8FF" },
              { label: "Tugas Aktif", value: activeAssignments, sub: `${assignments.length} tugas & project`, icon: ClipboardList, bg: "#25234A", fg: "#9FADEB" },
              { label: "Quiz & Ujian", value: quizzes.length, sub: "Dikelola oleh akunmu", icon: CircleHelp, bg: "#25234A", fg: "#A7D8FF" },
              { label: "Total Siswa", value: context?.students.length || 0, sub: `Di ${context?.classes.length || 0} kelas yang diampu`, icon: Users, bg: "#25234A", fg: "#A7D8FF" },
            ].map(({ label, value, sub, icon: Icon, bg, fg }) =>
              <article className="teacher-stat" key={label}><div className="stat-top"><span>{label}</span><i style={{ background: bg, color: fg }}><Icon size={18} /></i></div><div className="stat-value">{value}</div><p>{sub}</p></article>)}
          </div>
          <div className="teacher-dashboard-grid">
            <section className="teacher-panel work-panel">
              <div className="panel-heading"><div><h2>Aktivitas terbaru</h2><p>Materi, tugas, project, quiz, dan ujianmu</p></div><button className="panel-link" onClick={() => setSection("assignments")}>Lihat aktivitas <ArrowRight size={14} /></button></div>
              <ActivityTable items={visibleItems.slice(0, 6)} onEdit={editItem} onDelete={item => void deleteItem(item)} onDuplicate={duplicateItem} onView={setViewingQuiz} onToggleStatus={item => void toggleQuizStatus(item)} />
            </section>
            <section className="teacher-panel class-panel">
              <div className="panel-heading"><div><h2>Kelas yang diampu</h2><p>Siswa terdaftar per kelas</p></div></div>
              <div className="class-list">{(context?.classes || []).map((schoolClass, index) => {
                const count = context?.students.filter(student => student.class_id === schoolClass.id).length || 0;
                const colors = ["blue", "purple", "green", "orange"];
                return <div className="class-row" key={schoolClass.id}><span className={`class-icon ${colors[index % colors.length]}`}><GraduationCap size={17} /></span><div className="class-info"><div><b>{schoolClass.name}</b><small>{count} siswa</small></div><div className="class-progress"><i className={colors[index % colors.length]} style={{ width: count ? "100%" : "0%" }} /></div></div></div>;
              })}{!context?.classes.length && <p className="teacher-empty-note">Belum ada kelas yang dihubungkan dengan akunmu.</p>}</div>
              <button className="panel-link" onClick={() => setSection("students")}>Lihat data siswa <ArrowRight size={15} /></button>
            </section>
          </div>
          <section className="quick-section">
            <div className="quick-heading"><div><h2>Mulai sesuatu yang baru</h2><p>Akses cepat untuk menyiapkan kegiatan belajar.</p></div></div>
            <div className="quick-grid">{quickActions.map(([label, kind, Icon]) =>
              <button key={label} className="quick-action" onClick={() => kind === "grades" ? setSection("grades") : openNewItem(kind)}>
                <span><Icon size={18} /></span><b>{label}</b><ArrowRight size={15} />
              </button>)}</div>
          </section>
        </>}

        {section === "students" && <section className="teacher-panel work-panel">
          <div className="panel-heading"><div><h2>Daftar siswa</h2><p>Data siswa dari kelas yang benar-benar kamu ampu.</p></div>
            <select className="period-select" aria-label="Pilih kelas" value={selectedClass} onChange={event => setSelectedClass(event.target.value)}>
              <option value="all">Semua kelas</option>{context?.classes.map(item => <option key={item.id} value={String(item.id)}>{item.name}</option>)}
            </select>
          </div>
          <div className="student-grid">{(context?.students || []).filter(student => selectedClass === "all" || String(student.class_id) === selectedClass).map(student =>
            <article className="student-card" key={student.id}><span className="student-avatar">{initials(student.name)}</span><div><b>{student.name}</b><small>{student.class}{student.nis ? ` · NIS ${student.nis}` : ""}</small></div><span className="status-chip status-green">Aktif</span></article>)}
            {!context?.students.length && <p className="teacher-empty-note">Belum ada data siswa di kelas yang diampu.</p>}
          </div>
        </section>}

        {section === "grades" && <section className="teacher-panel work-panel">
          <div className="panel-heading"><div><h2>Pengumpulan dan penilaian</h2><p>Nilai hanya menampilkan pengumpulan pada aktivitas yang kamu buat.</p></div>
            <label className="teacher-search"><Search size={16} /><input id="teacher-search" placeholder="Cari siswa atau tugas..." value={query} onChange={event => setQuery(event.target.value)} /></label>
          </div>
          <div className="activity-table-wrap"><table className="activity-table"><thead><tr><th>SISWA</th><th>AKTIVITAS</th><th>DIKUMPULKAN</th><th>NILAI</th><th>UMPAN BALIK</th><th /></tr></thead>
            <tbody>{grades.filter(grade => grade.status !== "in_progress" && `${grade.student} ${grade.assignment}`.toLowerCase().includes(query.toLowerCase())).map(grade => {
              const draft = gradeDrafts[grade.id] || initialGradeDraft(grade);
              const essayQuestions = grade.scoring_mode === "points_v1" ? (grade.questions || []).filter(question => question.question_type === "essay") : [];
              const hasEssayQuestions = essayQuestions.length > 0;
              const hasEssayScoreDraft = essayQuestions.some(question => (draft.questionScores[question.number] || "").trim() !== "");
              return <tr key={grade.id}><td><b>{grade.student}</b></td><td><b>{grade.assignment}</b>
                {grade.response_text && <details><summary>Lihat jawaban</summary><p>{grade.response_text}</p></details>}
                {grade.status === "awaiting_grading" && <small className="grade-pending-label">Menunggu nilai essay</small>}
                {hasEssayQuestions && <details className="essay-grading-details"><summary>Lihat dan nilai jawaban essay</summary>{essayQuestions.map(question => <label key={question.number}>Soal {question.number} · maksimal {question.points} PT
                  <p className="essay-answer-text">{grade.answers?.[question.number]?.trim() || "Siswa tidak mengisi jawaban."}</p>
                  <input className="grade-input" aria-label={`Nilai essay soal ${question.number} untuk ${grade.student}`} type="number" min="0" max={question.points || 0} step="1" value={draft.questionScores[question.number] ?? ""} onChange={event => setGradeDrafts(current => ({ ...current, [grade.id]: { ...draft, questionScores: { ...draft.questionScores, [question.number]: event.target.value } } }))} /> / {question.points} PT
                </label>)}</details>}
                {grade.file_url && <a className="activity-resource" href={grade.file_url.startsWith("/") ? `${API_URL}${grade.file_url}` : grade.file_url} target="_blank" rel="noreferrer">Buka pengumpulan</a>}
              </td><td>{formatDate(grade.submitted_at)}</td>
                <td>{hasEssayQuestions ? <b>{grade.score}/{grade.max_score}{grade.status === "awaiting_grading" ? " (sementara)" : ""}</b> : <><input className="grade-input" aria-label={`Nilai ${grade.student}`} type="number" min="0" max={grade.max_score} value={draft.score} onChange={event => setGradeDrafts(current => ({ ...current, [grade.id]: { ...draft, score: event.target.value } }))} /> / {grade.max_score}</>}</td>
                <td><input className="grade-input grade-feedback" aria-label={`Umpan balik ${grade.student}`} value={draft.feedback} onChange={event => setGradeDrafts(current => ({ ...current, [grade.id]: { ...draft, feedback: event.target.value } }))} placeholder="Tulis umpan balik" /></td>
                <td><button className="t-button t-primary grade-save" disabled={saving || (hasEssayQuestions && !hasEssayScoreDraft)} onClick={() => void saveGrade(grade)} type="button"><Check size={14} />Simpan</button></td>
              </tr>;
            })}{!grades.some(grade => grade.status !== "in_progress") && <tr><td colSpan={6} className="table-empty"><span><FileText size={22} /></span><b>Belum ada pengumpulan untuk dinilai</b><small>Attempt yang masih dikerjakan tidak muncul di daftar penilaian.</small></td></tr>}</tbody>
          </table></div>
        </section>}

        {(section === "materials" || section === "assignments" || section === "quizzes") && <section className="teacher-panel work-panel">
          <div className="panel-heading"><div><h2>{SECTION_TITLE[section]}</h2><p>Kelola data yang tersimpan di backend.</p></div>
            <div className="table-tools">
              {section === "quizzes" && (
                <div style={{ display: "flex", gap: 6 }}>
                  {(["Semua", "Quiz", "Ujian"] as const).map(k => (
                    <button
                      key={k}
                      type="button"
                      className={`t-button ${quizKindFilter === k ? "t-primary" : "t-outline"}`}
                      style={{ height: 29, padding: "0 10px", fontSize: 11 }}
                      onClick={() => setQuizKindFilter(k)}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              )}
              <label className="teacher-search"><Search size={16} /><input id="teacher-search" placeholder="Cari aktivitas..." value={query} onChange={event => setQuery(event.target.value)} /></label>
              <select className="period-select" aria-label="Filter status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>Semua status</option><option>Aktif</option><option>Draft</option></select>
            </div>
          </div>
          <ActivityTable items={visibleItems} onEdit={editItem} onDelete={item => void deleteItem(item)} onDuplicate={duplicateItem} onView={setViewingQuiz} onToggleStatus={item => void toggleQuizStatus(item)} />
        </section>}

        {viewingQuiz && (
          <div className="teacher-modal-backdrop" role="presentation" onClick={() => setViewingQuiz(null)}>
            <div className="teacher-modal" style={{ width: 680, maxHeight: "85vh", padding: 24 }} onClick={e => e.stopPropagation()}>
              <div className="modal-head" style={{ marginBottom: 16 }}>
                <div>
                  <span className="eyebrow">{viewingQuiz.kind} · {viewingQuiz.subject}</span>
                  <h2>{viewingQuiz.title}</h2>
                </div>
                <button type="button" className="modal-close" onClick={() => setViewingQuiz(null)} aria-label="Tutup"><X size={19} /></button>
              </div>

              <div style={{ display: "grid", gap: 12, marginBottom: 16, fontSize: 11, color: "#9FADEB" }}>
                <div><b>Kelas:</b> {viewingQuiz.group}</div>
                <div><b>Durasi:</b> {viewingQuiz.durationMinutes} menit · <b>Status:</b> {viewingQuiz.status}</div>
                {viewingQuiz.description && <div><b>Deskripsi:</b> {viewingQuiz.description}</div>}
              </div>

              <div style={{ borderTop: "1px solid #25234A", paddingTop: 16 }}>
                <h3 style={{ fontSize: 12, fontWeight: 800, color: "#FFFFFF", marginBottom: 10 }}>Daftar Soal ({viewingQuiz.questions?.length || 0} Soal)</h3>
                <div style={{ display: "grid", gap: 10, maxHeight: 380, overflowY: "auto", paddingRight: 4 }}>
                  {(viewingQuiz.questions || []).map((q, qIdx) => (
                    <div key={q.number || qIdx} style={{ border: "1px solid #25234A", borderRadius: 8, padding: 12, background: "#0F0920", display: "grid", gap: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, color: "#FFFFFF", fontSize: 11 }}>
                        <span>Soal {qIdx + 1} ({q.question_type || "multiple_choice"})</span>
                        <span>{q.points || 10} PT</span>
                      </div>
                      <div style={{ fontSize: 12, color: "#FFFFFF" }}>{q.text}</div>
                      {q.question_type !== "essay" && q.options && (
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, marginTop: 4, fontSize: 11, color: "#9FADEB" }}>
                          {Object.entries(q.options).map(([optKey, optVal]) => (
                            <div key={optKey} style={q.answer === optKey ? { color: "#A7D8FF", fontWeight: 700 } : undefined}>
                              <b>{optKey}.</b> {optVal} {q.answer === optKey ? "(Kunci)" : ""}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {(!viewingQuiz.questions || viewingQuiz.questions.length === 0) && (
                    <p style={{ textAlign: "center", color: "#9FADEB", padding: 20 }}>Tidak ada soal pada quiz ini.</p>
                  )}
                </div>
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="button" className="t-button t-outline" onClick={() => setViewingQuiz(null)}>Tutup</button>
                <button type="button" className="t-button t-primary" onClick={() => {
                  const item = viewingQuiz;
                  setViewingQuiz(null);
                  router.push(`/guru/quiz/buat?type=${item.kind.toLowerCase()}&id=${item.id}`);
                }}>
                  Edit Soal & Metadata
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <footer className="teacher-footer"><span>© 2026 CittClass</span><span>Ruang belajar, tumbuh bersama.</span><a href="mailto:admin@cn.edu"><CircleHelp size={14} />Pusat bantuan</a></footer>
    </main>

    {modalKind && <div className={`teacher-modal-backdrop${modalKind === "Materi" || modalKind === "Tugas" || modalKind === "Project" ? " teacher-modal-form-backdrop" : ""}`} role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeModal(); }}>
      <form className={`teacher-modal${modalKind === "Materi" || modalKind === "Tugas" || modalKind === "Project" ? " teacher-modal-form" : ""}`} onSubmit={saveItem}>
        <div className="modal-head"><div><span className="eyebrow">KEGIATAN PEMBELAJARAN</span><h2>{editingItem ? "Edit" : "Buat"} {modalKind.toLowerCase()}</h2></div><button type="button" className="modal-close" onClick={closeModal} disabled={saving || importingQuestions} aria-label="Tutup"><X size={19} /></button></div>
        {modalKind === "Quiz" || modalKind === "Ujian" ? <label>Jenis aktivitas<select name="kind" value={modalKind} onChange={event => setModalKind(event.target.value as ItemKind)}><option>Quiz</option><option>Ujian</option></select></label> : null}
        <label>Judul<input name="title" defaultValue={editingItem?.title || ""} placeholder={`Contoh: ${modalKind} Pemrograman Web`} required autoFocus /></label>
        <label>Mata pelajaran<select name="subject_id" defaultValue={String(editingItem?.subjectId || context?.subjects[0]?.id || "")} required>
          {context?.subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select></label>
        <label>Kelas<select name="class_id" defaultValue={editingItem?.classId ? String(editingItem.classId) : ""}><option value="">Semua kelas</option>
          {context?.classes.map(schoolClass => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>)}
        </select></label>
        <label>Status<select name="status" defaultValue={editingItem?.status || (modalKind === "Quiz" || modalKind === "Ujian" ? "Aktif" : "Draft")}><option>Draft</option><option>Aktif</option></select></label>
        {(modalKind === "Quiz" || modalKind === "Ujian") && <p className="modal-hint"><CircleHelp size={13} /> Siswa hanya melihat Quiz/Ujian berstatus Aktif yang ditujukan untuk kelasnya.</p>}
        {modalKind !== "Materi" && <>
          <label>Deadline<input name="deadline" type="datetime-local" defaultValue={editingItem?.deadline ? toLocalDateTime(editingItem.deadline) : ""} /></label>
          <label>Nilai maksimal<input name="max_score" type="number" min="1" max="1000" defaultValue={editingItem?.maxScore || 100} /></label>
          {(modalKind === "Quiz" || modalKind === "Ujian") && <label>Durasi pengerjaan (menit)<input name="duration_minutes" type="number" min="1" max="360" defaultValue={editingItem?.durationMinutes || 30} required /></label>}
          <label>Deskripsi<textarea name="description" rows={3} defaultValue={editingItem?.description || ""} placeholder="Petunjuk atau deskripsi kegiatan" /></label>
        </>}
        {(modalKind === "Quiz" || modalKind === "Ujian") && <section className="quiz-import-panel">
          <div className="quiz-import-heading">
            <div><b>Smart Import soal</b><small>Pilih PDF, Excel .xlsx/.xls, atau Word .docx; hasil parsing dapat diperiksa sebelum disimpan.</small></div>
            <button type="button" className="t-button t-outline" onClick={() => void downloadQuizTemplate()} disabled={importingQuestions || saving}>
              <Download size={15} />Template
            </button>
          </div>
          <div className="quiz-import-controls">
            <label className="quiz-file-picker">
              <FileSpreadsheet size={17} />
              <span>{questionFile?.name || "Pilih PDF, Excel, atau Word (maks. 10 MB)"}</span>
              <input type="file" accept=".xlsx,.xls,.pdf,.docx" disabled={importingQuestions || saving} onChange={event => {
                const file = event.currentTarget.files?.[0] || null;
                setQuestionFile(file);
                setQuizQuestions([]);
                setQuestionImportError(false);
                setQuestionImportMessage(file ? "Sedang membaca file Excel…" : "");
                if (file) void importQuizQuestions(file);
              }} />
            </label>
            <button type="button" className="t-button t-primary" onClick={() => void importQuizQuestions()} disabled={importingQuestions || saving || !questionFile}>
              <UploadCloud size={15} />{importingQuestions ? "Membaca…" : "Impor soal"}
            </button>
          </div>
          <label>Default Score (PT untuk soal tanpa PT)<input type="number" min="1" max="100" step="1" value={defaultScore} onChange={event => setDefaultScore(event.target.value)} disabled={importingQuestions || saving} /><small>PT yang sudah ditentukan di dokumen tetap dipertahankan.</small></label>
          <label>Default Score (PT untuk soal tanpa PT)<input type="number" min="1" max="100" step="1" value={defaultScore} onChange={event => setDefaultScore(event.target.value)} disabled={importingQuestions || saving} /><small>PT yang sudah ditentukan di dokumen tetap dipertahankan.</small></label>
          {questionImportMessage && <p className={`quiz-import-message${questionImportError ? " is-error" : ""}`} role={questionImportError ? "alert" : "status"}>{questionImportMessage}</p>}
          {questionFile && <p className="quiz-import-message">File: {questionFile.name} · {questionFile.name.split(".").pop()?.toUpperCase()}</p>}
          {quizQuestions.length > 0 && <div className="quiz-question-preview">
            <div className="quiz-preview-heading"><b>Pratinjau dan edit soal</b>
              <button type="button" className="quiz-clear-button" onClick={() => {
                setQuizQuestions([]);
                setQuestionImportMessage("Soal dihapus dari pratinjau. Impor kembali sebelum menyimpan.");
              }}>Hapus semua</button>
            </div>
            <div className="quiz-validation-summary" role="status"><b>{quizQuestions.length} soal</b><span>{quizValidation.multipleChoiceCount} pilihan ganda · {quizValidation.essayCount} essay</span><span>Total PT: {quizValidation.total}/100</span><strong className={quizValidation.issues.length ? "is-invalid" : "is-valid"}>{requiresPointsValidation ? (quizValidation.issues.length ? "Perlu diperbaiki" : "Valid") : "Mode legacy"}</strong></div>
            {quizValidation.issues.length > 0 && requiresPointsValidation && <ul className="quiz-validation-issues">{quizValidation.issues.map((issue, index) => <li key={`${issue}-${index}`}>{issue}</li>)}</ul>}
            <ol className="quiz-edit-list">{quizQuestions.map((question, index) => <li key={question.number}><div className="quiz-editor-card">
              <div className="quiz-editor-title"><b>Soal {index + 1}</b><button type="button" className="quiz-clear-button" onClick={() => setQuizQuestions(current => normalizeQuizQuestions(current.filter((_, i) => i !== index)))}>Hapus soal</button></div>
              {requiresPointsValidation && <label>Tipe soal<select value={question.question_type === "essay" ? "essay" : "multiple_choice"} onChange={event => setQuizQuestions(current => current.map((item, i) => i === index ? { ...item, question_type: event.target.value as "multiple_choice" | "essay", options: event.target.value === "essay" ? {} : item.options, answer: event.target.value === "essay" ? "" : item.answer } : item))}><option value="multiple_choice">Pilihan ganda</option><option value="essay">Essay</option></select></label>}
              <label>Pertanyaan<textarea rows={3} value={question.text} onChange={event => setQuizQuestions(current => current.map((item, i) => i === index ? { ...item, text: event.target.value } : item))} /></label>
              {question.question_type !== "essay" && <><div className="quiz-option-grid">{QUIZ_OPTIONS.map(option => <label key={option}>Pilihan {option}<input value={question.options[option] || ""} onChange={event => setQuizQuestions(current => current.map((item, i) => i === index ? { ...item, options: { ...item.options, [option]: event.target.value } } : item))} /></label>)}</div>
                <label>Kunci jawaban<select value={question.answer} onChange={event => setQuizQuestions(current => current.map((item, i) => i === index ? { ...item, answer: event.target.value } : item))}><option value="">Pilih kunci</option>{QUIZ_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}</select></label></>}
              <div className="quiz-points-grid"><label>PT<input type="number" min="1" step="1" value={question.points ?? ""} onChange={event => setQuizQuestions(current => current.map((item, i) => i === index ? { ...item, points: event.target.value === "" ? 0 : Number(event.target.value) } : item))} /></label><label>PF<input type="number" min="0" step="1" value={question.penalty ?? 0} onChange={event => setQuizQuestions(current => current.map((item, i) => i === index ? { ...item, penalty: event.target.value === "" ? -1 : Number(event.target.value) } : item))} /></label></div>
            </div></li>)}</ol>
          </div>}
        </section>}
        <label>Tautan materi<input name="content_url" type="url" defaultValue={editingItem?.contentUrl || ""} placeholder="https://..." /></label>
        {modalKind === "Materi" && <div
          className={`upload-box${draggingFile ? " upload-box-active" : ""}`}
          onDragEnter={event => { event.preventDefault(); setDraggingFile(true); }}
          onDragOver={event => event.preventDefault()}
          onDragLeave={event => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingFile(false);
          }}
          onDrop={handleMaterialDrop}
        >
          <label className="upload-file-picker">
            <input
              type="file"
              accept=".pdf,.ppt,.pptx,.mp4,.webm,.mov"
              onChange={event => selectMaterialFile(event.currentTarget.files?.[0])}
            />
            <UploadCloud size={19} />
            <span>
              <b>{selectedFile ? selectedFile.name : "Pilih file atau seret ke sini"}</b>
              <small>PDF, PPT, PPTX, MP4, WEBM, MOV · Maksimal 20 MB</small>
            </span>
          </label>
          {selectedFile && <button
            type="button"
            className="upload-clear"
            onClick={() => setSelectedFile(null)}
          >Hapus file</button>}
        </div>}
        <div className="modal-actions"><button type="button" className="t-button t-outline" onClick={closeModal} disabled={saving || importingQuestions}>Batal</button><button type="submit" className="t-button t-primary" disabled={saving || importingQuestions || !context?.subjects.length || ((modalKind === "Quiz" || modalKind === "Ujian") && (quizQuestions.length === 0 || (requiresPointsValidation && quizValidation.issues.length > 0)))}><Check size={16} />{saving ? "Menyimpan…" : editingItem ? "Simpan perubahan" : "Simpan quiz"}</button></div>
        {!context?.subjects.length && <p className="modal-hint">Mata pelajaran belum tersedia. Hubungi admin untuk mengatur mata pelajaran.</p>}
      </form>
    </div>}
  </div>;
}

function ActivityTable({ items, onEdit, onDelete, onDuplicate, onView, onToggleStatus }: { items: Item[]; onEdit: (item: Item) => void; onDelete: (item: Item) => void; onDuplicate?: (item: Item) => void; onView?: (item: Item) => void; onToggleStatus?: (item: Item) => void }) {
  return <div className="activity-table-wrap"><table className="activity-table"><thead><tr><th>AKTIVITAS</th><th>MATA PELAJARAN</th><th>KELAS</th><th>TANGGAL / DEADLINE</th><th>STATUS</th><th>TINDAKAN</th></tr></thead>
    <tbody>{items.length ? items.map(item => <tr key={`${item.kind}-${item.id}`}>
      <td><span className={`activity-type type-${item.kind.toLowerCase()}`}>{item.kind === "Materi" ? <BookOpen size={16} /> : item.kind === "Tugas" || item.kind === "Project" ? <ClipboardList size={16} /> : <CircleHelp size={16} />}</span>
        <b>{item.title}</b>{item.contentUrl && <a className="activity-resource" href={item.contentUrl} target="_blank" rel="noreferrer">Buka tautan</a>}</td>
      <td>{item.subject}</td><td>{item.group}</td><td>{item.date}</td>
      <td>
        <span
          className={`status-chip ${item.status === "Aktif" ? "status-green" : "status-gray"}`}
          style={item.kind === "Quiz" || item.kind === "Ujian" ? { cursor: "pointer" } : undefined}
          title={item.kind === "Quiz" || item.kind === "Ujian" ? "Klik untuk ubah status" : undefined}
          onClick={() => { if ((item.kind === "Quiz" || item.kind === "Ujian") && onToggleStatus) onToggleStatus(item); }}
        >
          <i />{item.status}
        </span>
      </td>
      <td><div className="activity-actions">
        {(item.kind === "Quiz" || item.kind === "Ujian") && onView && (
          <button className="more-button" aria-label={`Lihat soal ${item.title}`} title="Lihat soal" onClick={() => onView(item)}>Soal</button>
        )}
        {(item.kind === "Quiz" || item.kind === "Ujian") && (
          <Link className="more-button" aria-label={`Lihat hasil ${item.title}`} title="Lihat hasil" href={`/guru/quiz/hasil/${item.id}`}>Lihat Hasil</Link>
        )}
        <button className="more-button" aria-label={`Edit ${item.title}`} title="Edit" onClick={() => onEdit(item)}>Edit</button>
        {(item.kind === "Quiz" || item.kind === "Ujian") && onDuplicate && (
          <button className="more-button" aria-label={`Duplikat ${item.title}`} title="Duplikat" onClick={() => onDuplicate(item)}>Duplikat</button>
        )}
        <button className="more-button action-delete" aria-label={`Hapus ${item.title}`} title="Hapus" onClick={() => onDelete(item)}>Hapus</button>
      </div></td>
    </tr>) : <tr><td colSpan={6} className="table-empty"><span><FileText size={22} /></span><b>Belum ada data</b><small>Data yang sesuai dengan pencarian belum tersedia.</small></td></tr>}</tbody>
  </table></div>;
}
