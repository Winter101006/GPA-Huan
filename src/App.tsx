import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Network,
  BarChart3,
  Compass,
  Bot,
  GraduationCap,
  Sun,
  Moon,
  Upload,
  Download,
  RotateCcw,
  Sparkles,
  Clock,
  BookOpen,
  FileJson,
} from 'lucide-react';
import {
  AcademicDatabase,
  UserProgress,
  CourseUserState,
  TimetableSession,
  SemesterTaskItem,
  NLPResearchWorkspaceData,
} from './types/academic';
import { getMergedCourses, computeOverallMetrics, score10ToGrade } from './utils/academicMath';
import { SkillTreeGraph } from './components/SkillTreeGraph';
import { DegreeAuditDashboard } from './components/DegreeAuditDashboard';
import { CareerCompass } from './components/CareerCompass';
import { CPASimulatorPlanner } from './components/CPASimulatorPlanner';
import { AIAdvisorPanel } from './components/AIAdvisorPanel';
import { CurrentSemesterHub } from './components/CurrentSemesterHub';
import {
  DEFAULT_DATABASE,
  DEFAULT_PROGRESS,
  loadStoredProgress,
  saveStoredProgress,
  LOCAL_STORAGE_KEY,
} from './data/defaultData';

type ActiveModule =
  | 'skill_tree'
  | 'current_semester'
  | 'simulator'
  | 'dashboard'
  | 'career'
  | 'ai_advisor';

const THEME_STORAGE_KEY = 'hus_cis_theme';

const DEFAULT_NLP_RESEARCH: NLPResearchWorkspaceData = {
  topic_title:
    'Nghiên cứu Mô hình Ngôn ngữ Lớn (LLM) / RAG & Xử lý Ngôn ngữ Tự nhiên Tiếng Việt',
  advisor_name: 'Giảng viên hướng dẫn Khoa Toán - Cơ - Tin học (HUS)',
  research_goal:
    'Xây dựng mô hình NLP thực nghiệm kết hợp Học máy (MAT3533) và Trí tuệ nhân tạo (MAT1206E), hướng tới công bố bài báo Hội nghị SV NCKH và Khóa luận tốt nghiệp MAT4080 đạt A+.',
  datasets_and_models:
    'PhoBERT / ViT5 / Llama-3-Vi, PyTorch, HuggingFace, LangChain, VectorDB',
  paper_links: [
    'Attention Is All You Need (Vaswani et al.)',
    'PhoBERT: Pre-trained language models for Vietnamese',
  ],
  quick_notes:
    '• Tận dụng lợi thế Xác suất thống kê (8.8 A), CSDL (8.5 A) và Tiếng Anh chuyên ngành (8.0 B+).',
  milestones: [],
};

export function App() {
  const [db, setDb] = useState<AcademicDatabase>(DEFAULT_DATABASE);
  const [progress, setProgress] = useState<UserProgress>(loadStoredProgress);
  const progressRef = useRef<UserProgress>(progress);
  progressRef.current = progress;
  const [dataVersion, setDataVersion] = useState<number>(0);
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);
  const resetPopoverRef = useRef<HTMLDivElement | null>(null);
  const [aiConfig, setAiConfig] = useState<{
    default_base_url: string;
    default_model: string;
    default_gemini_key?: string;
  }>({
    default_base_url: import.meta.env.VITE_AI_BASE_URL || 'https://agentrouter.org/v1',
    default_model: import.meta.env.VITE_AI_MODEL || 'gemini-3.5-flash-lite',
    default_gemini_key: import.meta.env.VITE_GEMINI_API_KEY || '',
  });
  const [activeTab, setActiveTab] = useState<ActiveModule>('skill_tree');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  useEffect(() => {
    if (!confirmResetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmResetOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (resetPopoverRef.current && !resetPopoverRef.current.contains(e.target as Node)) {
        setConfirmResetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [confirmResetOpen]);

  // Keyboard shortcuts 1-6 to switch modules quickly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT'
      ) {
        return;
      }
      const tabOrder: Record<string, ActiveModule> = {
        '1': 'skill_tree',
        '2': 'current_semester',
        '3': 'simulator',
        '4': 'dashboard',
        '5': 'career',
        '6': 'ai_advisor',
      };
      const next = tabOrder[e.key];
      if (next) {
        setActiveTab(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const fetchAllData = async () => {
    try {
      const res = await fetch('/api/data');
      if (res.ok) {
        const data = await res.json();
        if (data.database) setDb(data.database);
        const hasLocal = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (!hasLocal && data.user_progress) {
          progressRef.current = data.user_progress;
          setProgress(data.user_progress);
          saveStoredProgress(data.user_progress);
          setDataVersion((v) => v + 1);
        }
        if (data.ai_config) {
          setAiConfig((prev) => ({
            ...prev,
            ...data.ai_config,
          }));
        }
      }
    } catch {
      // Standalone mode / offline: defaults and localStorage already active
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  const commitProgress = useCallback((updater: (prev: UserProgress) => UserProgress) => {
    const nextProgress = updater(progressRef.current);
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    saveStoredProgress(nextProgress);
    fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextProgress),
    }).catch(() => {
      // Standalone mode: localStorage is already saved
    });
  }, []);

  const mergedCourses = useMemo(() => {
    if (!db || !progress) return [];
    return getMergedCourses(db.courses, progress.courses_state);
  }, [db, progress]);

  const overallMetrics = useMemo(() => {
    return computeOverallMetrics(mergedCourses);
  }, [mergedCourses]);

  const handleToggleCourseCompleted = useCallback((
    code: string,
    completed: boolean,
    defaultScore10 = 8.7
  ) => {
    const baseCourse = db.courses.find((c) => c.code === code);
    commitProgress((current) => {
      const prev = current.courses_state[code] || {
        completed: false,
        in_progress: false,
        score10: null,
        letter: null,
        score4: null,
        semester: baseCourse?.recommended_semester || 5,
        planned_semester: baseCourse?.recommended_semester || 5,
      };

      const s10 = completed ? (prev.score10 ?? baseCourse?.score10 ?? defaultScore10) : prev.score10;
      const gradeInfo = s10 !== null ? score10ToGrade(s10) : { letter: 'A', score4: 3.7 };

      return {
        ...current,
        courses_state: {
          ...current.courses_state,
          [code]: {
            ...prev,
            completed,
            in_progress: completed ? false : prev.in_progress,
            score10: completed ? s10 : prev.score10,
            letter: completed ? gradeInfo.letter : prev.letter,
            score4: completed ? gradeInfo.score4 : prev.score4,
          },
        },
      };
    });
    showToast(
      completed
        ? `Đã lưu điểm hoàn thành môn ${code} (${baseCourse?.name_vi})`
        : `Đã chuyển trạng thái môn ${code}`
    );
  }, [db.courses, commitProgress, showToast]);

  const handleUpdateCourseScore = useCallback((code: string, score10: number) => {
    const { letter, score4 } = score10ToGrade(score10);
    commitProgress((current) => {
      const prev = current.courses_state[code];
      if (!prev) return current;
      return {
        ...current,
        courses_state: {
          ...current.courses_state,
          [code]: {
            ...prev,
            score10,
            letter,
            score4,
          },
        },
      };
    });
  }, [commitProgress]);

  const handleUpdateCourseFullState = useCallback((
    code: string,
    partialState: Partial<CourseUserState>,
    silent = false
  ) => {
    const baseCourse = db.courses.find((c) => c.code === code);
    commitProgress((current) => {
      const prev = current.courses_state[code] || {
        completed: false,
        in_progress: false,
        score10: null,
        letter: null,
        score4: null,
        semester: baseCourse?.recommended_semester || 5,
        planned_semester: baseCourse?.recommended_semester || 5,
      };

      const merged: CourseUserState = {
        ...prev,
        ...partialState,
      };

      if (merged.completed && merged.score10 !== null) {
        const g = score10ToGrade(merged.score10);
        merged.letter = g.letter;
        merged.score4 = g.score4;
      }

      return {
        ...current,
        courses_state: {
          ...current.courses_state,
          [code]: merged,
        },
      };
    });
    if (!silent) {
      showToast(`Đã lưu cập nhật học phần ${code}`);
    }
  }, [db.courses, commitProgress, showToast]);

  const handleToggleConditional = useCallback((code: string) => {
    commitProgress((current) => ({
      ...current,
      conditional_checklist: {
        ...current.conditional_checklist,
        [code]: !current.conditional_checklist[code],
      },
    }));
  }, [commitProgress]);

  const handleToggleInterest = useCallback((interestId: string) => {
    commitProgress((current) => {
      const exists = current.selected_interests.includes(interestId);
      const nextInterests = exists
        ? current.selected_interests.filter((id) => id !== interestId)
        : [...current.selected_interests, interestId];
      return {
        ...current,
        selected_interests: nextInterests,
      };
    });
  }, [commitProgress]);

  const handleChangeTargetCpa = useCallback((val: number) => {
    commitProgress((current) => ({
      ...current,
      target_cpa: val,
    }));
  }, [commitProgress]);

  const handleUpdateRetakePlan = useCallback((plan: Record<string, string>) => {
    commitProgress((current) => ({
      ...current,
      retake_plan: plan,
    }));
  }, [commitProgress]);

  const handleUpdatePlannedSemester = useCallback((code: string, sem: number) => {
    handleUpdateCourseFullState(code, { planned_semester: sem });
  }, [handleUpdateCourseFullState]);

  const handleUpdateTimetable = useCallback((nextTimetable: TimetableSession[]) => {
    commitProgress((current) => ({
      ...current,
      semester5_timetable: nextTimetable,
    }));
    showToast('Đã lưu Thời khóa biểu Kỳ 5');
  }, [commitProgress, showToast]);

  const handleUpdateSemester5Tasks = useCallback((nextTasks: SemesterTaskItem[]) => {
    commitProgress((current) => ({
      ...current,
      semester5_tasks: nextTasks,
    }));
  }, [commitProgress]);

  const handleUpdateNlpResearch = useCallback((patch: Partial<NLPResearchWorkspaceData>) => {
    commitProgress((current) => ({
      ...current,
      nlp_research: {
        ...(current.nlp_research || DEFAULT_NLP_RESEARCH),
        ...patch,
      },
    }));
  }, [commitProgress]);

  const handleAddCustomMemory = useCallback(async (topic: string, courseCode: string, content: string) => {
    const newMem = {
      id: `mem-${Date.now()}`,
      topic: topic.trim() || `Ghi chú học phần ${courseCode || 'CHUNG'}`,
      course_code: courseCode || 'CHUNG',
      content: content.trim(),
      created_at: new Date().toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    commitProgress((current) => ({
      ...current,
      custom_memories: [newMem, ...(current.custom_memories || [])],
    }));
    showToast('Đã nạp kiến thức mới vào Bộ nhớ Cố vấn AI');
  }, [commitProgress, showToast]);

  const handleDeleteCustomMemory = useCallback(async (id: string) => {
    commitProgress((current) => ({
      ...current,
      custom_memories: (current.custom_memories || []).filter((m) => m.id !== id),
    }));
    showToast('Đã xóa ghi chú khỏi bộ nhớ');
  }, [commitProgress, showToast]);

  const handleResetGroundTruth = async () => {
    setConfirmResetOpen(false);
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
      const freshProgress: UserProgress = JSON.parse(JSON.stringify(DEFAULT_PROGRESS));
      progressRef.current = freshProgress;
      setDb(DEFAULT_DATABASE);
      setProgress(freshProgress);
      setDataVersion((v) => v + 1);
      await fetch('/api/reset', { method: 'POST' });
    } catch {
      // offline / standalone
    }
    showToast('Đã khôi phục dữ liệu chuẩn 23 môn và lịch Kỳ 5');
  };

  const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/import-excel', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error('Import failed');
      const data = await res.json();
      progressRef.current = data.user_progress;
      setProgress(data.user_progress);
      saveStoredProgress(data.user_progress);
      setDataVersion((v) => v + 1);
      showToast(`Đã đồng bộ ${data.imported_courses_count} môn học từ file Excel`);
    } catch {
      showToast('Không thể đọc file Excel ở chế độ ngoại tuyến');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportJsonBackup = () => {
    if (!progress) return;
    const blob = new Blob([JSON.stringify(progress, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hus_cis_progress_backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã tải xuống bản sao lưu JSON');
  };

  const handleExportAcademicReport = () => {
    if (!db || !progress) return;
    const completedList = mergedCourses.filter((c) => c.completed && c.counts_gpa);
    const inProgressList = mergedCourses.filter((c) => c.in_progress && !c.completed);

    const lines = [
      'BÁO CÁO TIẾN ĐỘ ĐÀO TẠO & LỘ TRÌNH HỌC TẬP CÁ NHÂN',
      `Sinh viên: ${db.student_profile.full_name}`,
      `Ngành đào tạo: ${db.student_profile.major_name} (${db.student_profile.major_code})`,
      `Đơn vị: ${db.student_profile.university}`,
      `Chương trình chuẩn: ${db.student_profile.decision}`,
      `Tín chỉ đã tích lũy: ${overallMetrics.totalCompletedCredits} / 129 TC (${overallMetrics.completionPct}%)`,
      `Đang học tại Kỳ 5: ${overallMetrics.inProgressCredits} TC (${overallMetrics.inProgressCount} môn)`,
      `CPA Hệ 4: ${overallMetrics.cpa4.toFixed(2)} (Chính xác: ${overallMetrics.cpa4Exact.toFixed(4)}) - Xếp loại: ${overallMetrics.academicRank}`,
      `CPA Hệ 10: ${overallMetrics.cpa10.toFixed(2)} (Chính xác: ${overallMetrics.cpa10Exact.toFixed(4)})`,
      '',
      '1. DANH SÁCH HỌC PHẦN ĐÃ HOÀN THÀNH (KỲ 1 -> KỲ 4)',
      ...completedList.map(
        (c, idx) =>
          `${idx + 1}. ${c.code} - ${c.name_vi} (${c.credits} TC, Kỳ ${c.semester}): Điểm 10: ${c.score10} | Điểm chữ: ${c.letter} | Hệ 4: ${c.score4}`
      ),
      '',
      `2. DANH SÁCH HỌC PHẦN ĐANG HỌC TẠI KỲ 5 (${overallMetrics.inProgressCredits} TÍN CHỈ)`,
      ...inProgressList.map(
        (c, idx) =>
          `${idx + 1}. ${c.code} - ${c.name_vi} (${c.credits} TC) | Lịch: ${c.schedule_info || ''} | Ghi chú: ${c.note || ''}`
      ),
      '',
      'Phạm Ngọc Huân - VNU-HUS Computer & Information Science',
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bao_Cao_Hoc_Tap_Pham_Ngoc_Huan_HUS_CIS.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file Báo cáo lộ trình học tập');
  };

  if (!db || !progress) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F7FC] dark:bg-[#0B0F19]">
        <div className="text-center space-y-2.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-500 to-sky-400 text-white flex items-center justify-center mx-auto shadow-md shadow-indigo-500/20">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Đang tải dữ liệu học thuật VNU-HUS...
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: ActiveModule;
    shortcut: string;
    label: string;
    icon: React.ElementType;
    badge?: string;
  }> = [
    {
      id: 'skill_tree',
      shortcut: '1',
      label: 'Cây Môn Học',
      icon: Network,
      badge: `${db.courses.length} HP`,
    },
    {
      id: 'current_semester',
      shortcut: '2',
      label: 'Sổ Tay Kỳ 5 & NLP',
      icon: BookOpen,
      badge: `${overallMetrics.inProgressCredits} TC`,
    },
    {
      id: 'simulator',
      shortcut: '3',
      label: 'Lộ Trình K6–8 & CPA',
      icon: Clock,
      badge: '0–5★',
    },
    {
      id: 'dashboard',
      shortcut: '4',
      label: 'Dashboard & Điểm',
      icon: BarChart3,
      badge: `${overallMetrics.totalCompletedCredits}/129`,
    },
    {
      id: 'career',
      shortcut: '5',
      label: 'Định Hướng Nghề',
      icon: Compass,
    },
    {
      id: 'ai_advisor',
      shortcut: '6',
      label: 'Cố Vấn AI',
      icon: Bot,
      badge: 'Gemini',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-sky-50/70 via-white to-indigo-50/40 dark:from-[#0B0F19] dark:via-[#0E1424] dark:to-[#0B0F19] text-slate-800 dark:text-slate-100">
      {toast && (
        <div className="fixed bottom-12 right-6 z-50 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white text-xs font-bold shadow-xl flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-200 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* GEMINI-STYLED SYMMETRICAL ACADEMIC HEADER (Zero Black Blocks!) */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#0E1424]/90 backdrop-blur-xl border-b border-indigo-100/80 dark:border-indigo-500/20 shadow-sm">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6">
          {/* Row 1: Brand + Colorful Tabular Summary Strip + Actions */}
          <div className="py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 border-b border-indigo-100/60 dark:border-indigo-500/15">
            {/* Left: Brand Identity */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-500 to-sky-400 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/20">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold tracking-tight bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent dark:from-sky-400 dark:via-indigo-300 dark:to-purple-400 truncate">
                    HUS CIS NAVIGATOR
                  </span>
                  <span className="hidden sm:inline-block shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-400/25">
                    Phạm Ngọc Huân · K69
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium hidden md:block truncate">
                  Khoa học Máy tính &amp; Thông tin (QĐ 3568)
                  <span className="hidden 2xl:inline"> · Trường ĐH Khoa học Tự nhiên</span>
                </div>
              </div>
            </div>

            {/* Center: Symmetrical 4-Pill Gemini Metric Bar */}
            <div className="hidden xl:flex items-center gap-1.5 2xl:gap-2 text-xs shrink-0">
              <div className="px-2.5 2xl:px-3 py-1 rounded-xl bg-blue-50/80 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-400/20 flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400 font-medium">CPA 4:</span>
                <span className="font-mono font-extrabold tabular-nums text-blue-700 dark:text-blue-300">
                  {overallMetrics.cpa4.toFixed(2)}
                </span>
              </div>
              <div className="px-2.5 2xl:px-3 py-1 rounded-xl bg-purple-50/80 dark:bg-purple-500/10 border border-purple-200/70 dark:border-purple-400/20 flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400 font-medium">CPA 10:</span>
                <span className="font-mono font-extrabold tabular-nums text-purple-700 dark:text-purple-300">
                  {overallMetrics.cpa10.toFixed(2)}
                </span>
              </div>
              <div className="px-2.5 2xl:px-3 py-1 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-400/20 flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Tích lũy:</span>
                <span className="font-mono font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {overallMetrics.totalCompletedCredits}/129 TC
                </span>
              </div>
              <div className="px-2.5 2xl:px-3 py-1 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-400/20 flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Kỳ 5:</span>
                <span className="font-mono font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                  {overallMetrics.inProgressCredits} TC
                  <span className="hidden 2xl:inline"> ({overallMetrics.inProgressCount} môn)</span>
                </span>
              </div>
            </div>

            {/* Right: Smooth Rounded Action Bar */}
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xlsm"
                onChange={handleExcelFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-2.5 rounded-xl text-xs font-bold bg-sky-50 dark:bg-slate-800 hover:bg-sky-100 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-slate-700 flex items-center gap-1.5 transition"
                title="Nhập file Excel bảng điểm"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Excel</span>
              </button>

              <button
                type="button"
                onClick={handleExportJsonBackup}
                className="h-8 px-2.5 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-slate-800 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-slate-700 flex items-center gap-1.5 transition"
                title="Sao lưu dữ liệu tiến độ (JSON)"
              >
                <FileJson className="w-3.5 h-3.5" />
                <span className="hidden md:inline">JSON</span>
              </button>

              <button
                type="button"
                onClick={handleExportAcademicReport}
                className="h-8 px-3 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500 hover:brightness-105 text-white shadow-sm shadow-indigo-500/20 flex items-center gap-1.5 transition"
                title="Xuất báo cáo tiến độ học tập"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Báo cáo</span>
              </button>

              <div className="relative" ref={resetPopoverRef}>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen((open) => !open)}
                  aria-expanded={confirmResetOpen}
                  aria-label="Khôi phục dữ liệu gốc"
                  className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition"
                  title="Khôi phục dữ liệu gốc"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                {confirmResetOpen && (
                  <div
                    role="alertdialog"
                    aria-label="Xác nhận khôi phục dữ liệu gốc"
                    className="absolute right-0 top-10 z-50 w-72 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-slate-900 p-3.5 shadow-xl space-y-2.5"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Khôi phục dữ liệu chuẩn?
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      Mọi ghi chú, link tài liệu, việc cần làm và điểm chỉnh sửa trên trình duyệt này sẽ được đặt lại về dữ liệu chuẩn ban đầu.
                    </p>
                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setConfirmResetOpen(false)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={handleResetGroundTruth}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition"
                      >
                        Khôi phục
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label="Chuyển giao diện Sáng / Tối"
                className="h-8 w-8 rounded-xl bg-indigo-50 dark:bg-slate-800 text-indigo-600 dark:text-amber-300 border border-indigo-200/80 dark:border-slate-700 flex items-center justify-center transition"
                title="Chuyển giao diện Sáng / Tối"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Row 2: Symmetrical 6-Module Navigation Bar (Gemini Gradient Active Pill!) */}
          <nav className="py-1.5 flex items-center gap-1.5 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`h-9 px-3 2xl:px-3.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500 text-white shadow-md shadow-indigo-500/20'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-indigo-50/80 dark:hover:bg-slate-800/80 hover:text-indigo-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold tabular-nums ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-indigo-50 dark:bg-slate-800 text-indigo-600 dark:text-indigo-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1480px] w-full mx-auto px-4 sm:px-6 py-4">
        {activeTab === 'skill_tree' && (
          <SkillTreeGraph
            courses={mergedCourses}
            knowledgeLinks={db.knowledge_links}
            onToggleCourseCompleted={handleToggleCourseCompleted}
            onUpdateCourseScore={handleUpdateCourseScore}
            onUpdateCourseFullState={handleUpdateCourseFullState}
          />
        )}

        {activeTab === 'current_semester' && (
          <CurrentSemesterHub
            courses={mergedCourses}
            coursesState={progress.courses_state}
            onUpdateCourseFullState={handleUpdateCourseFullState}
            timetable={progress.semester5_timetable || []}
            tasks={progress.semester5_tasks || []}
            onUpdateTasks={handleUpdateSemester5Tasks}
            nlpResearch={progress.nlp_research || DEFAULT_NLP_RESEARCH}
            onUpdateNlpResearch={handleUpdateNlpResearch}
            dataVersion={dataVersion}
          />
        )}

        {activeTab === 'dashboard' && (
          <DegreeAuditDashboard
            courses={mergedCourses}
            metrics={overallMetrics}
            conditionalChecklist={progress.conditional_checklist}
            onToggleConditional={handleToggleConditional}
            onUpdateCourseScore={handleUpdateCourseScore}
            onUpdateCourseFullState={handleUpdateCourseFullState}
          />
        )}

        {activeTab === 'career' && (
          <CareerCompass
            courses={mergedCourses}
            radarCompetencies={overallMetrics.radarCompetencies}
            selectedInterests={progress.selected_interests}
            onToggleInterest={handleToggleInterest}
            ploDefinitions={db.plo_definitions}
            onToggleCourseCompleted={handleToggleCourseCompleted}
          />
        )}

        {activeTab === 'simulator' && (
          <CPASimulatorPlanner
            courses={mergedCourses}
            coursesState={progress.courses_state}
            targetCpa={progress.target_cpa}
            onChangeTargetCpa={handleChangeTargetCpa}
            retakePlan={progress.retake_plan}
            onUpdateRetakePlan={handleUpdateRetakePlan}
            onUpdatePlannedSemester={handleUpdatePlannedSemester}
            onUpdateCourseFullState={handleUpdateCourseFullState}
            timetable={progress.semester5_timetable || []}
            onUpdateTimetable={handleUpdateTimetable}
          />
        )}

        {activeTab === 'ai_advisor' && (
          <AIAdvisorPanel
            coursesState={progress.courses_state}
            customMemories={progress.custom_memories || []}
            onAddCustomMemory={handleAddCustomMemory}
            onDeleteCustomMemory={handleDeleteCustomMemory}
            defaultBaseUrl={aiConfig.default_base_url}
            defaultModel={aiConfig.default_model}
            defaultGeminiKey={aiConfig.default_gemini_key}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="mt-auto bg-white/90 dark:bg-[#0E1424]/90 backdrop-blur-md border-t border-indigo-100/80 dark:border-indigo-500/15 py-3 px-4 sm:px-6">
        <div className="max-w-[1480px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-indigo-600 dark:text-indigo-300">
            <GraduationCap className="w-4 h-4" />
            <span>Phạm Ngọc Huân · VNU-HUS Computer &amp; Information Science (K69)</span>
          </div>
          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            Chương trình chuẩn QĐ 3568/QĐ-ĐHKHTN · Phím 1–6 chuyển nhanh phân hệ
          </div>
        </div>
      </footer>
    </div>
  );
}
export default App;
