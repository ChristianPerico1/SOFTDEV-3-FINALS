import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./lib/supabase";
import {
  Activity, Bell, BookOpen, CalendarDays, Check, CheckCheck, ChevronDown,
  ChevronLeft, ChevronRight, ClipboardCheck, Download, FileBarChart, GraduationCap, LayoutDashboard,
  Eye, EyeOff, LogOut, Menu, Plus, Search, Settings, ShieldCheck,
  SlidersHorizontal, Sun, Moon, UserRound, Users, X, AlertTriangle
} from "lucide-react";

const initialStudents = [
  { id: "2026-001", name: "Juan Dela Cruz", section: "CPE 3A", email: "juan.delacruz@school.edu" },
  { id: "2026-002", name: "Maria Santos", section: "CPE 3A", email: "maria.santos@school.edu" },
  { id: "2026-003", name: "Mark Reyes", section: "CPE 3B", email: "mark.reyes@school.edu" },
  { id: "2026-004", name: "Angela Cruz", section: "CPE 3A", email: "angela.cruz@school.edu" },
  { id: "2026-005", name: "Paolo Garcia", section: "CPE 3A", email: "paolo.garcia@school.edu" },
  { id: "2026-006", name: "Sofia Mendoza", section: "CPE 3B", email: "sofia.mendoza@school.edu" },
  { id: "2026-007", name: "Daniel Flores", section: "CPE 3B", email: "daniel.flores@school.edu" },
  { id: "2026-008", name: "Isabella Ramos", section: "CPE 3A", email: "isabella.ramos@school.edu" }
];

const today = new Date().toISOString().slice(0, 10);
function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function getWeekdaysForDate(dateString) {
  const selectedDate = new Date(`${dateString}T00:00:00`);
  const monday = new Date(selectedDate);
  monday.setDate(selectedDate.getDate() - ((selectedDate.getDay() + 6) % 7));
  return ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return { label, date: getLocalDateString(date) };
  });
}
const initialStatus = ["Present", "Absent", "Late", "Present", "Present", "Present", "Late", "Present"];
const seedAttendance = Object.fromEntries(initialStudents.map((s, i) => [s.id, initialStatus[i]]));

const navItems = [
  ["Dashboard", LayoutDashboard], ["Take Attendance", ClipboardCheck],
  ["Students", Users], ["Classes", BookOpen], ["Reports", FileBarChart], ["Settings", Settings]
];

function readStore(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
async function loadAllPages(queryFactory) {
  const pageSize = 1000;
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await queryFactory().range(offset, offset + pageSize - 1);
    if (error) throw error;
    const pageRows = data || [];
    rows.push(...pageRows);
    if (pageRows.length < pageSize) return rows;
  }
}
function chunkValues(values, size = 200) {
  const chunks = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
}
function getHistoryClassLabel(classItem) {
  if (!classItem) return "Class offering details unavailable";
  return [
    classItem.program_name?.trim(),
    classItem.section?.trim(),
    classItem.subject_name?.trim() || classItem.class_name?.trim(),
    classItem.school_year?.trim()
  ].filter(Boolean).join(" · ") || "Class offering";
}
function useDialogAccessibility(dialogRef, onClose) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    document.body.style.overflow = "hidden";

    const initialFocus = dialog.querySelector("[data-dialog-initial-focus]") || dialog.querySelector(focusableSelector);
    (initialFocus || dialog).focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = [...dialog.querySelectorAll(focusableSelector)];
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [dialogRef]);
}
function Status({ value }) {
  return <span className={`status status-${value.toLowerCase()}`}>{value}</span>;
}
function StudentNameLink({ student, onViewHistory, children }) {
  if (!student?.id) {
    return <strong title="Attendance history is unavailable because this record has no student ID">{children}</strong>;
  }
  if (typeof onViewHistory !== "function") return <strong>{children}</strong>;
  return <button type="button" className="student-name-link" onClick={() => onViewHistory(student)}>
    {children}
  </button>;
}
function StatCard({ label, value, note, icon: Icon, tone }) {
  return <div className="stat-card">
    <div className={`stat-icon ${tone}`}><Icon size={18} /></div>
    <div className="stat-label">{label}</div>
    <div className={`stat-value ${tone}`}>{value}</div>
    <div className="stat-note">{note}</div>
  </div>;
}
function App() {
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [announcementReadIds, setAnnouncementReadIds] = useState([]);
  const [announcementDataUserId, setAnnouncementDataUserId] = useState("");
  const [announcementsLoading, setAnnouncementsLoading] = useState(false);
  const [announcementsError, setAnnouncementsError] = useState("");
  const [announcementRefreshKey, setAnnouncementRefreshKey] = useState(0);
  const [page, setPage] = useState("Dashboard");
  const [dashboardDate, setDashboardDate] = useState(() => getLocalDateString());
  const [dashboardData, setDashboardData] = useState({ studentCount: 0, counts: {}, rows: [] });
  const [dashboardDataUserId, setDashboardDataUserId] = useState("");
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [weeklyAttendance, setWeeklyAttendance] = useState([]);
  const [weeklyAttendanceLoading, setWeeklyAttendanceLoading] = useState(false);
  const [weeklyAttendanceError, setWeeklyAttendanceError] = useState("");
  const [students, setStudents] = useState(() => readStore("sa_students", initialStudents));
  const [databaseStudents, setDatabaseStudents] = useState([]);
  const [databaseStudentsLoading, setDatabaseStudentsLoading] = useState(false);
  const [databaseStudentsError, setDatabaseStudentsError] = useState("");
  const [studentSaving, setStudentSaving] = useState(false);
  const [studentDeletingId, setStudentDeletingId] = useState(null);
  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [classesError, setClassesError] = useState("");
  const [classModal, setClassModal] = useState(false);
  const [classEditing, setClassEditing] = useState(null);
  const [classSaving, setClassSaving] = useState(false);
  const [classDeletingId, setClassDeletingId] = useState(null);
  const [records, setRecords] = useState(() => readStore("sa_records", { [today]: seedAttendance }));
  const [selectedDate, setSelectedDate] = useState(today);
  const [attendanceClassId, setAttendanceClassId] = useState("");
  const [attendanceStudents, setAttendanceStudents] = useState([]);
  const [attendanceStudentsLoading, setAttendanceStudentsLoading] = useState(false);
  const [attendanceSessionId, setAttendanceSessionId] = useState("");
  const [attendanceSessionLoading, setAttendanceSessionLoading] = useState(false);
  const [attendanceRecordsLoading, setAttendanceRecordsLoading] = useState(false);
  const [attendanceStatuses, setAttendanceStatuses] = useState({});
  const [attendanceUnmarkedIds, setAttendanceUnmarkedIds] = useState(() => new Set());
  const [attendanceError, setAttendanceError] = useState("");
  const [attendanceSaveError, setAttendanceSaveError] = useState("");
  const [attendanceSaveMessage, setAttendanceSaveMessage] = useState("");
  const [attendanceSaving, setAttendanceSaving] = useState(false);
  const [reportClassId, setReportClassId] = useState("");
  const [reportDate, setReportDate] = useState(today);
  const [reportRows, setReportRows] = useState([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const [historyStudent, setHistoryStudent] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyWarning, setHistoryWarning] = useState("");
  const [historyClassId, setHistoryClassId] = useState("");
  const [historyMonth, setHistoryMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [historySelectedDate, setHistorySelectedDate] = useState("");
  const [section, setSection] = useState("All sections");
  const [search, setSearch] = useState("");
  const [studentClassId, setStudentClassId] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [studentModal, setStudentModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [mobileNav, setMobileNav] = useState(false);
  const mobileMenuButtonRef = useRef(null);
  const sidebarCloseButtonRef = useRef(null);
  const sidebarRef = useRef(null);
  const mobileNavWasOpen = useRef(false);
  const [customDisplayName, setCustomDisplayName] = useState(() => {
    const savedName = readStore("sa_teacher", "");
    return typeof savedName === "string" ? savedName.trim() : "";
  });
  const [darkModeEnabled, setDarkModeEnabled] = useState(false);
  const teacherName = customDisplayName.trim() ||
    (typeof profile?.full_name === "string" ? profile.full_name.trim() : "") ||
    authUser?.email ||
    "Teacher";
  const attendanceClassAvailable = classes.some(classItem => classItem.id === attendanceClassId);

  function requestConfirmation(details) {
    setConfirmation(details);
  }

  function confirmPendingAction() {
    const action = confirmation?.onConfirm;
    setConfirmation(null);
    if (action) void action();
  }

  useEffect(() => {
    if (!mobileNav) {
      if (mobileNavWasOpen.current && window.matchMedia("(max-width: 820px)").matches) {
        mobileMenuButtonRef.current?.focus();
      }
      mobileNavWasOpen.current = false;
      return undefined;
    }

    mobileNavWasOpen.current = true;
    sidebarCloseButtonRef.current?.focus();
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleNavigationKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileNav(false);
        return;
      }

      if (event.key !== "Tab") return;
      const focusableElements = sidebarRef.current?.querySelectorAll(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusableElements?.length) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleNavigationKeyDown);
    return () => {
      document.removeEventListener("keydown", handleNavigationKeyDown);
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [mobileNav]);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 821px)");
    function closeDrawerOnDesktop(event) {
      if (event.matches) setMobileNav(false);
    }
    desktopQuery.addEventListener("change", closeDrawerOnDesktop);
    return () => desktopQuery.removeEventListener("change", closeDrawerOnDesktop);
  }, []);

  useEffect(() => {
    let active = true;
    let classRequest = 0;

    async function loadClasses(userId, role) {
      const requestId = ++classRequest;
      setClassesLoading(true);
      setClassesError("");

      try {
        let query = supabase
          .from("classes")
          .select("id, program_name, section, subject_name, class_name, instructor_id, school_year, created_at")
          .order("created_at", { ascending: false });

        if (role === "instructor") {
          query = query.eq("instructor_id", userId);
        }

        const { data, error } = await query;
        if (!active || requestId !== classRequest) return;

        if (error) {
          console.error("Class loading failed:", error.message);
          setClasses([]);
          setClassesError("Unable to load classes. Please try again.");
        } else {
          setClasses(data || []);
        }
      } catch (error) {
        if (!active || requestId !== classRequest) return;
        console.error("Class loading failed:", error);
        setClasses([]);
        setClassesError("Unable to load classes. Please try again.");
      } finally {
        if (active && requestId === classRequest) setClassesLoading(false);
      }
    }

    async function loadUserProfile(session) {
      if (active) {
        classRequest += 1;
        setNotificationPanelOpen(false);
        setClasses([]);
        setClassesLoading(false);
        setClassesError("");
        setAuthLoading(true);
        setAuthError("");
      }

      if (!session) {
        if (active) {
          setAuthUser(null);
          setProfile(null);
          setClasses([]);
          setClassesError("");
          setAuthLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("full_name, role")
          .eq("id", session.user.id)
          .single();

        if (!active) return;

        const role = typeof data?.role === "string" ? data.role.trim().toLowerCase() : "";
        if (error || !data || !["admin", "instructor"].includes(role)) {
          if (error) {
            console.error("Profile loading failed:", error.message);
          } else {
            console.error("Profile loading failed: missing profile or invalid role.");
          }
          setAuthError(error
            ? "Unable to load your account profile."
            : "Your account profile is missing or has an invalid role.");
          setAuthUser(null);
          setProfile(null);
        } else {
          const validProfile = { ...data, role };
          setAuthUser(session.user);
          setProfile(validProfile);
          setAuthError("");
          void loadClasses(session.user.id, validProfile.role);
        }
      } catch (error) {
        if (!active) return;
        console.error("Profile loading failed:", error);
        setAuthError("Unable to load your account profile.");
        setAuthUser(null);
        setProfile(null);
        setClasses([]);
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("Session loading failed:", error.message);
        if (active) {
          setAuthError("Unable to check your sign-in session.");
          setAuthLoading(false);
        }
        return;
      }

      loadUserProfile(data.session);
    }).catch(error => {
      console.error("Session loading failed:", error);
      if (active) {
        setAuthError("Unable to check your sign-in session.");
        setAuthLoading(false);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        loadUserProfile(session);
      }, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    setAnnouncementDataUserId(authUser?.id || "");
    setAnnouncements([]);
    setAnnouncementReadIds([]);
    setAnnouncementsError("");

    if (!authUser || !profile) {
      setAnnouncementsLoading(false);
      return () => {
        active = false;
      };
    }

    async function loadAnnouncements() {
      setAnnouncementsLoading(true);
      try {
        let announcementsQuery = supabase
          .from("announcements")
          .select("id, title, body, created_by, created_at, updated_at, published_at, is_published")
          .order("created_at", { ascending: false });

        if (profile.role !== "admin") {
          announcementsQuery = announcementsQuery.eq("is_published", true);
        }

        const [announcementsResult, readsResult] = await Promise.all([
          announcementsQuery,
          supabase
            .from("announcement_reads")
            .select("announcement_id")
            .eq("user_id", authUser.id)
        ]);

        if (announcementsResult.error) throw announcementsResult.error;
        if (readsResult.error) throw readsResult.error;
        if (!active) return;

        setAnnouncements(announcementsResult.data || []);
        setAnnouncementReadIds((readsResult.data || []).map(row => row.announcement_id));
        setAnnouncementsError("");
      } catch (error) {
        if (!active) return;
        console.error("Announcement loading failed:", error.message || error);
        setAnnouncements([]);
        setAnnouncementReadIds([]);
        setAnnouncementsError("Unable to load notifications. Please check your access and try again.");
      } finally {
        if (active) setAnnouncementsLoading(false);
      }
    }

    void loadAnnouncements();
    return () => {
      active = false;
    };
  }, [authUser?.id, profile?.role, announcementRefreshKey]);

  useEffect(() => {
    if (!authUser || !profile) return undefined;
    let active = true;

    async function loadStudents() {
      setDatabaseStudentsLoading(true);
      setDatabaseStudentsError("");

      try {
        const { data, error } = await supabase
          .from("students")
          .select("id, student_number, first_name, last_name, email")
          .order("student_number", { ascending: true });

        if (error) throw error;

        const studentIds = (data || []).map(student => student.id);
        let enrollments = [];
        if (studentIds.length) {
          const { data: enrollmentData, error: enrollmentError } = await supabase
            .from("class_students")
            .select("student_id, class_id")
            .in("student_id", studentIds);

          if (enrollmentError) throw enrollmentError;
          enrollments = enrollmentData || [];
        }

        if (!active) return;

        const classIdsByStudent = new Map();
        enrollments.forEach(({ student_id, class_id }) => {
          const studentClassIds = classIdsByStudent.get(student_id) || [];
          studentClassIds.push(class_id);
          classIdsByStudent.set(student_id, studentClassIds);
        });

        setDatabaseStudents((data || []).map(student => ({
          ...student,
          classIds: classIdsByStudent.get(student.id) || []
        })));
      } catch (error) {
        if (!active) return;
        console.error("Student loading failed:", error.message || error);
        setDatabaseStudents([]);
        setDatabaseStudentsError("Unable to load students. Please check your access and try again.");
      } finally {
        if (active) setDatabaseStudentsLoading(false);
      }
    }

    void loadStudents();
    return () => {
      active = false;
    };
  }, [authUser?.id, profile?.role]);

  useEffect(() => {
    let active = true;
    setDashboardDataUserId(authUser?.id || "");
    setDashboardData({ studentCount: 0, counts: {}, rows: [] });
    setDashboardError("");

    if (!authUser || !profile) {
      setDashboardLoading(false);
      return () => {
        active = false;
      };
    }

    if (classesLoading) {
      setDashboardLoading(true);
      return () => {
        active = false;
      };
    }

    if (classesError) {
      setDashboardLoading(false);
      setDashboardError("Unable to load Dashboard data because classes could not be loaded.");
      return () => {
        active = false;
      };
    }

    if (!classes.length) {
      setDashboardLoading(false);
      return () => {
        active = false;
      };
    }

    async function loadDashboardData() {
      setDashboardLoading(true);
      try {
        const classIds = [...new Set(classes.map(classItem => classItem.id))];
        const { data: enrollmentRows, error: enrollmentError } = await supabase
          .from("class_students")
          .select("class_id, student_id")
          .in("class_id", classIds);

        if (enrollmentError) throw enrollmentError;
        if (!active) return;

        const uniqueStudentIds = [...new Set((enrollmentRows || []).map(row => row.student_id))];
        const classIdsByStudent = new Map();
        (enrollmentRows || []).forEach(({ class_id, student_id }) => {
          const studentClassIds = classIdsByStudent.get(student_id) || new Set();
          studentClassIds.add(class_id);
          classIdsByStudent.set(student_id, studentClassIds);
        });

        let studentRows = [];
        if (uniqueStudentIds.length) {
          const { data, error } = await supabase
            .from("students")
            .select("id, student_number, first_name, last_name, email")
            .in("id", uniqueStudentIds);

          if (error) throw error;
          studentRows = data || [];
        }
        if (!active) return;

        const { data: sessions, error: sessionsError } = await supabase
          .from("attendance_sessions")
          .select("id, class_id, attendance_date")
          .in("class_id", classIds)
          .eq("attendance_date", dashboardDate);

        if (sessionsError) throw sessionsError;
        if (!active) return;

        const sessionRows = sessions || [];
        const sessionIds = sessionRows.map(session => session.id);
        let attendanceRows = [];
        if (sessionIds.length) {
          const { data, error } = await supabase
            .from("attendance_records")
            .select("session_id, student_id, status")
            .in("session_id", sessionIds);

          if (error) throw error;
          attendanceRows = data || [];
        }
        if (!active) return;

        const classById = new Map(classes.map(classItem => [classItem.id, classItem]));
        const sessionById = new Map(sessionRows.map(session => [session.id, session]));
        const studentById = new Map(studentRows.map(student => [student.id, student]));
        const counts = {};
        const rows = attendanceRows.flatMap(record => {
          const session = sessionById.get(record.session_id);
          const student = studentById.get(record.student_id);
          if (!session || !student || !classIdsByStudent.get(record.student_id)?.has(session.class_id)) {
            return [];
          }

          counts[record.status] = (counts[record.status] || 0) + 1;
          const classItem = classById.get(session.class_id);
          return [{
            id: record.session_id + ":" + record.student_id,
            student: {
              id: student.id,
              student_number: student.student_number,
              first_name: student.first_name,
              last_name: student.last_name,
              email: student.email
            },
            studentNumber: student.student_number,
            studentName: `${student.first_name} ${student.last_name}`.trim(),
            className: classItem?.class_name || "",
            section: classItem?.section || "",
            date: session.attendance_date,
            status: record.status
          }];
        }).sort((left, right) =>
          left.studentName.localeCompare(right.studentName) ||
          left.className.localeCompare(right.className)
        );

        setDashboardData({
          studentCount: uniqueStudentIds.length,
          counts,
          rows
        });
      } catch (error) {
        if (!active) return;
        console.error("Dashboard data loading failed:", error.message || error);
        setDashboardData({ studentCount: 0, counts: {}, rows: [] });
        setDashboardError("Unable to load Dashboard data. Please check your access and try again.");
      } finally {
        if (active) setDashboardLoading(false);
      }
    }

    void loadDashboardData();
    return () => {
      active = false;
    };
  }, [authUser?.id, profile?.role, classes, classesLoading, classesError, dashboardDate]);

  useEffect(() => {
    let active = true;
    const weekdays = getWeekdaysForDate(dashboardDate);
    setWeeklyAttendance([]);
    setWeeklyAttendanceError("");

    if (!authUser || !profile) {
      setWeeklyAttendanceLoading(false);
      return () => {
        active = false;
      };
    }

    if (classesLoading) {
      setWeeklyAttendanceLoading(true);
      return () => {
        active = false;
      };
    }

    if (classesError) {
      setWeeklyAttendanceLoading(false);
      setWeeklyAttendanceError("Unable to load weekly attendance because classes could not be loaded.");
      return () => {
        active = false;
      };
    }

    if (!classes.length) {
      setWeeklyAttendance(weekdays.map(day => ({ ...day, rate: null })));
      setWeeklyAttendanceLoading(false);
      return () => {
        active = false;
      };
    }

    async function loadWeeklyAttendance() {
      setWeeklyAttendanceLoading(true);
      try {
        const classIds = [...new Set(classes.map(classItem => classItem.id))];
        const { data: sessions, error: sessionsError } = await supabase
          .from("attendance_sessions")
          .select("id, attendance_date")
          .in("class_id", classIds)
          .gte("attendance_date", weekdays[0].date)
          .lte("attendance_date", weekdays[weekdays.length - 1].date);

        if (sessionsError) throw sessionsError;
        if (!active) return;

        const sessionRows = sessions || [];
        const sessionIds = sessionRows.map(session => session.id);
        let attendanceRows = [];
        if (sessionIds.length) {
          const { data, error } = await supabase
            .from("attendance_records")
            .select("session_id, status")
            .in("session_id", sessionIds);

          if (error) throw error;
          attendanceRows = data || [];
        }
        if (!active) return;

        const sessionById = new Map(sessionRows.map(session => [session.id, session]));
        const countsByDate = new Map();
        attendanceRows.forEach(record => {
          if (!["Present", "Absent", "Late"].includes(record.status)) return;
          const session = sessionById.get(record.session_id);
          if (!session) return;
          const counts = countsByDate.get(session.attendance_date) || {
            Present: 0,
            Absent: 0,
            Late: 0
          };
          counts[record.status] += 1;
          countsByDate.set(session.attendance_date, counts);
        });

        setWeeklyAttendance(weekdays.map(day => {
          const counts = countsByDate.get(day.date);
          if (!counts) return { ...day, rate: null };
          const denominator = counts.Present + counts.Absent + counts.Late;
          return {
            ...day,
            rate: denominator
              ? Math.round((counts.Present + counts.Late) / denominator * 1000) / 10
              : null
          };
        }));
      } catch (error) {
        if (!active) return;
        console.error("Weekly attendance loading failed:", error.message || error);
        setWeeklyAttendance([]);
        setWeeklyAttendanceError("Unable to load weekly attendance. Please check your access and try again.");
      } finally {
        if (active) setWeeklyAttendanceLoading(false);
      }
    }

    void loadWeeklyAttendance();
    return () => {
      active = false;
    };
  }, [authUser?.id, profile?.role, classes, classesLoading, classesError, dashboardDate]);

  useEffect(() => {
    let active = true;
    setReportRows([]);
    setReportError("");

    if (!reportClassId || !reportDate || classesLoading) {
      setReportLoading(false);
      return () => {
        active = false;
      };
    }

    if (classesError) {
      setReportError("Classes could not be loaded. Please try again.");
      setReportLoading(false);
      return () => {
        active = false;
      };
    }

    if (!classes.some(classItem => classItem.id === reportClassId)) {
      setReportError("The selected class is not available to your account.");
      setReportLoading(false);
      return () => {
        active = false;
      };
    }

    async function loadReport() {
      setReportLoading(true);
      try {
        const { data: enrollmentRows, error: enrollmentError } = await supabase
          .from("class_students")
          .select("student_id")
          .eq("class_id", reportClassId);

        if (enrollmentError) throw enrollmentError;
        if (!active) return;

        const studentIds = [...new Set((enrollmentRows || []).map(row => row.student_id))];
        if (!studentIds.length) {
          setReportRows([]);
          return;
        }

        const [{ data: studentRows, error: studentsError }, { data: session, error: sessionError }] = await Promise.all([
          supabase
            .from("students")
            .select("id, student_number, first_name, last_name, email")
            .in("id", studentIds)
            .order("student_number", { ascending: true }),
          supabase
            .from("attendance_sessions")
            .select("id")
            .eq("class_id", reportClassId)
            .eq("attendance_date", reportDate)
            .maybeSingle()
        ]);

        if (studentsError) throw studentsError;
        if (sessionError) throw sessionError;
        if (!active) return;

        let attendanceRows = [];
        if (session) {
          const { data, error } = await supabase
            .from("attendance_records")
            .select("student_id, status")
            .eq("session_id", session.id);

          if (error) throw error;
          attendanceRows = data || [];
        }

        if (!active) return;
        const statusesByStudent = new Map(
          attendanceRows.map(record => [record.student_id, record.status])
        );
        setReportRows((studentRows || []).map(student => ({
          ...student,
          name: `${student.first_name} ${student.last_name}`.trim(),
          status: statusesByStudent.get(student.id) || "Unmarked"
        })));
      } catch (error) {
        if (!active) return;
        console.error("Report loading failed:", error.message || error);
        setReportRows([]);
        setReportError("Unable to load the report. Please check your access and try again.");
      } finally {
        if (active) setReportLoading(false);
      }
    }

    void loadReport();
    return () => {
      active = false;
    };
  }, [reportClassId, reportDate, authUser?.id, classes, classesLoading, classesError]);

  useEffect(() => {
    let active = true;
    setHistoryRows([]);
    setHistoryError("");
    setHistoryWarning("");

    if (page !== "Student Attendance History" || !historyStudent?.id || !authUser) {
      setHistoryLoading(false);
      return () => {
        active = false;
      };
    }

    async function loadStudentHistory() {
      setHistoryLoading(true);
      try {
        const attendanceRows = await loadAllPages(() => supabase
          .from("attendance_records")
          .select("session_id, status")
          .eq("student_id", historyStudent.id)
          .order("session_id", { ascending: true }));
        if (!active) return;

        const sessionIds = [...new Set(attendanceRows.map(row => row.session_id).filter(Boolean))];
        const sessionRows = [];
        for (const ids of chunkValues(sessionIds)) {
          const { data, error } = await supabase
            .from("attendance_sessions")
            .select("id, class_id, attendance_date")
            .in("id", ids);
          if (error) throw error;
          sessionRows.push(...(data || []));
          if (!active) return;
        }

        const classIds = [...new Set(sessionRows.map(session => session.class_id).filter(Boolean))];
        const classRows = [];
        for (const ids of chunkValues(classIds)) {
          const { data, error } = await supabase
            .from("classes")
            .select("id, program_name, section, subject_name, class_name, school_year")
            .in("id", ids);
          if (error) throw error;
          classRows.push(...(data || []));
          if (!active) return;
        }

        const sessionById = new Map(sessionRows.map(session => [session.id, session]));
        const classById = new Map(classRows.map(classItem => [classItem.id, classItem]));
        const unmatchedRecords = attendanceRows.filter(record => !sessionById.has(record.session_id)).length;
        const rows = attendanceRows.flatMap(record => {
          const session = sessionById.get(record.session_id);
          if (!session) return [];
          const classItem = classById.get(session.class_id) || null;
          return [{
            id: record.session_id,
            date: session.attendance_date,
            classId: session.class_id,
            classItem,
            status: record.status
          }];
        }).sort((left, right) =>
          left.date.localeCompare(right.date) ||
          getHistoryClassLabel(left.classItem).localeCompare(getHistoryClassLabel(right.classItem))
        );

        setHistoryRows(rows);
        if (unmatchedRecords) {
          setHistoryWarning("Some recorded entries could not be displayed because their attendance session details are unavailable.");
        }
      } catch (error) {
        if (!active) return;
        console.error("Student attendance history loading failed:", error.message || error);
        setHistoryRows([]);
        setHistoryError("Unable to load attendance history. Please check your access and try again.");
      } finally {
        if (active) setHistoryLoading(false);
      }
    }

    void loadStudentHistory();
    return () => {
      active = false;
    };
  }, [page, historyStudent?.id, authUser?.id]);

  useEffect(() => {
    let active = true;
    const resetAttendance = () => {
      setAttendanceStudents([]);
      setAttendanceSessionId("");
      setAttendanceStatuses({});
      setAttendanceUnmarkedIds(new Set());
      setAttendanceError("");
      setAttendanceSaveError("");
      setAttendanceSaveMessage("");
      setAttendanceStudentsLoading(false);
      setAttendanceSessionLoading(false);
      setAttendanceRecordsLoading(false);
    };

    resetAttendance();
    if (!attendanceClassId || !selectedDate || classesLoading || !authUser) {
      return () => {
        active = false;
      };
    }

    if (classesError) {
      setAttendanceError("Classes could not be loaded. Please try again.");
      return () => {
        active = false;
      };
    }

    if (!attendanceClassAvailable) {
      setAttendanceError("The selected class is not available to your account.");
      return () => {
        active = false;
      };
    }

    async function loadAttendance() {
      let stage = "roster";
      setAttendanceStudentsLoading(true);
      try {
        const { data: enrollmentRows, error: enrollmentError } = await supabase
          .from("class_students")
          .select("student_id")
          .eq("class_id", attendanceClassId);

        if (enrollmentError) throw enrollmentError;
        if (!active) return;

        const studentIds = [...new Set((enrollmentRows || []).map(row => row.student_id))];
        let studentRows = [];
        if (studentIds.length) {
          const { data, error: studentsError } = await supabase
            .from("students")
            .select("id, student_number, first_name, last_name, email")
            .in("id", studentIds)
            .order("student_number", { ascending: true });

          if (studentsError) throw studentsError;
          studentRows = data || [];
        }

        if (!active) return;
        setAttendanceStudents(studentRows);
        setAttendanceStudentsLoading(false);
        if (!studentRows.length) return;

        stage = "session";
        setAttendanceSessionLoading(true);
        let { data: session, error: sessionError } = await supabase
          .from("attendance_sessions")
          .select("id")
          .eq("class_id", attendanceClassId)
          .eq("attendance_date", selectedDate)
          .maybeSingle();

        if (sessionError) throw sessionError;
        if (!active) return;

        if (!session) {
          const { data: createdSession, error: createError } = await supabase
            .from("attendance_sessions")
            .insert({
              class_id: attendanceClassId,
              attendance_date: selectedDate,
              created_by: authUser.id
            })
            .select("id")
            .single();

          if (createError?.code === "23505") {
            const existing = await supabase
              .from("attendance_sessions")
              .select("id")
              .eq("class_id", attendanceClassId)
              .eq("attendance_date", selectedDate)
              .maybeSingle();

            if (existing.error) throw existing.error;
            if (!existing.data) throw createError;
            session = existing.data;
          } else if (createError) {
            throw createError;
          } else {
            session = createdSession;
          }
        }

        if (!active) return;
        setAttendanceSessionId(session.id);
        setAttendanceSessionLoading(false);

        stage = "records";
        setAttendanceRecordsLoading(true);
        const { data: attendanceRows, error: attendanceError } = await supabase
          .from("attendance_records")
          .select("student_id, status")
          .eq("session_id", session.id);

        if (attendanceError) throw attendanceError;
        if (!active) return;
        setAttendanceStatuses(Object.fromEntries(
          (attendanceRows || []).map(row => [row.student_id, row.status])
        ));
      } catch (error) {
        if (!active) return;
        console.error(`Attendance ${stage} loading failed:`, error.message || error);
        setAttendanceError(stage === "roster"
          ? "Unable to load enrolled students for this class."
          : stage === "session"
            ? "Unable to load or create the attendance session."
            : "Unable to load saved attendance records.");
      } finally {
        if (active) {
          setAttendanceStudentsLoading(false);
          setAttendanceSessionLoading(false);
          setAttendanceRecordsLoading(false);
        }
      }
    }

    void loadAttendance();
    return () => {
      active = false;
    };
  }, [attendanceClassId, selectedDate, authUser?.id, attendanceClassAvailable, classesLoading, classesError]);

  useEffect(() => localStorage.setItem("sa_students", JSON.stringify(students)), [students]);
  useEffect(() => localStorage.setItem("sa_records", JSON.stringify(records)), [records]);
  useEffect(() => {
    const displayName = customDisplayName.trim();
    if (displayName) {
      localStorage.setItem("sa_teacher", JSON.stringify(displayName));
    } else {
      localStorage.removeItem("sa_teacher");
    }
  }, [customDisplayName]);

  const sections = useMemo(() => ["All sections", ...new Set(students.map(s => s.section))], [students]);
  const todays = records[selectedDate] || {};
  const filteredStudents = students.filter(s =>
    (section === "All sections" || s.section === section) &&
    `${s.name} ${s.id} ${s.section}`.toLowerCase().includes(search.toLowerCase())
  );
  const filteredAttendanceStudents = attendanceStudents.filter(student =>
    `${student.student_number} ${student.first_name} ${student.last_name} ${student.email || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );
  const classesById = useMemo(() => new Map(classes.map(classItem => [classItem.id, classItem])), [classes]);
  const filteredDatabaseStudents = databaseStudents.map(student => {
    const enrolledClasses = [...new Set(student.classIds)]
      .map(classId => classesById.get(classId))
      .filter(Boolean);
    const programs = [...new Set(enrolledClasses.map(classItem => classItem.program_name?.trim()).filter(Boolean))];
    const sections = [...new Set(enrolledClasses.map(classItem => classItem.section?.trim()).filter(Boolean))];
    const fullName = `${student.first_name} ${student.last_name}`.trim();
    const searchText = [
      fullName,
      student.student_number,
      student.email || "",
      ...programs,
      ...sections,
      ...enrolledClasses.map(classItem => classItem.subject_name || classItem.class_name || "")
    ].join(" ").toLowerCase();

    return {
      ...student,
      programs,
      sections,
      matchesFilters:
        (!studentClassId || student.classIds.includes(studentClassId)) &&
        searchText.includes(studentSearch.toLowerCase())
    };
  }).filter(student => student.matchesFilters);
  const counts = students.reduce((a, s) => {
    const status = todays[s.id] || "Unmarked";
    a[status] = (a[status] || 0) + 1;
    return a;
  }, {});
  const marked = (counts.Present || 0) + (counts.Absent || 0) + (counts.Late || 0);
  const attendanceRate = marked ? Math.round(((counts.Present || 0) + (counts.Late || 0)) / marked * 1000) / 10 : 0;
  const attendanceCounts = attendanceStudents.reduce((result, student) => {
    const status = attendanceStatuses[student.id] || "Unmarked";
    result[status] = (result[status] || 0) + 1;
    return result;
  }, {});
  const reportCounts = reportRows.reduce((result, student) => {
    result[student.status] = (result[student.status] || 0) + 1;
    return result;
  }, {});
  const reportMarked = (reportCounts.Present || 0) + (reportCounts.Absent || 0) + (reportCounts.Late || 0);
  const reportAttendanceRate = reportMarked
    ? Math.round(((reportCounts.Present || 0) + (reportCounts.Late || 0)) / reportMarked * 1000) / 10
    : 0;
  const historyRowsForFilter = historyRows.filter(row => !historyClassId || row.classId === historyClassId);
  const historyCounts = historyRowsForFilter.reduce((result, row) => {
    result[row.status] = (result[row.status] || 0) + 1;
    return result;
  }, {});
  const historyMarked = (historyCounts.Present || 0) + (historyCounts.Absent || 0) +
    (historyCounts.Late || 0);
  const historyAttendanceRate = historyMarked
    ? Math.round(((historyCounts.Present || 0) + (historyCounts.Late || 0)) / historyMarked * 1000) / 10
    : 0;
  const historyClassOptions = [...new Map(historyRows.map(row => [
    row.classId,
    { id: row.classId, classItem: row.classItem }
  ])).values()];
  const historyRowsByDate = historyRowsForFilter.reduce((result, row) => {
    const dateRows = result.get(row.date) || [];
    dateRows.push(row);
    result.set(row.date, dateRows);
    return result;
  }, new Map());
  const historyMonthYear = historyMonth.getFullYear();
  const historyMonthIndex = historyMonth.getMonth();
  const historyMonthLabel = historyMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const historyCalendarCells = (() => {
    const firstWeekday = new Date(historyMonthYear, historyMonthIndex, 1).getDay();
    const daysInMonth = new Date(historyMonthYear, historyMonthIndex + 1, 0).getDate();
    const cells = Array(firstWeekday).fill(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        day,
        date: `${historyMonthYear}-${String(historyMonthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      });
    }
    while (cells.length % 7) cells.push(null);
    return cells;
  })();
  const selectedHistoryDateRows = historySelectedDate
    ? historyRowsForFilter.filter(row => row.date === historySelectedDate)
    : [];
  const visibleDashboardData = dashboardDataUserId === authUser?.id
    ? dashboardData
    : { studentCount: 0, counts: {}, rows: [] };
  const visibleDashboardCounts = visibleDashboardData.counts;
  const visibleDashboardLoading = dashboardLoading || dashboardDataUserId !== authUser?.id;
  const visibleDashboardError = dashboardDataUserId === authUser?.id ? dashboardError : "";
  const dashboardMarked = (visibleDashboardCounts.Present || 0) + (visibleDashboardCounts.Absent || 0) + (visibleDashboardCounts.Late || 0);
  const dashboardAttendanceRate = dashboardMarked
    ? Math.round(((visibleDashboardCounts.Present || 0) + (visibleDashboardCounts.Late || 0)) / dashboardMarked * 1000) / 10
    : 0;
  const selectedReportClass = classes.find(classItem => classItem.id === reportClassId);
  const attendanceLoading = attendanceStudentsLoading || attendanceSessionLoading || attendanceRecordsLoading;
  const selectedAttendanceClass = classes.find(classItem => classItem.id === attendanceClassId);
  const roleLabel = profile?.role === "admin"
    ? "Administrator"
    : profile?.role === "instructor"
      ? "Instructor"
      : null;
  const visibleAnnouncements = announcementDataUserId === authUser?.id ? announcements : [];
  const visibleAnnouncementReadIds = announcementDataUserId === authUser?.id ? announcementReadIds : [];
  const unreadAnnouncementCount = visibleAnnouncements.filter(announcement =>
    announcement.is_published && !visibleAnnouncementReadIds.includes(announcement.id)
  ).length;

  async function markAnnouncementRead(announcementId) {
    if (!authUser?.id || visibleAnnouncementReadIds.includes(announcementId)) return;
    try {
      const { error } = await supabase.from("announcement_reads").insert({
        announcement_id: announcementId,
        user_id: authUser.id
      });
      if (error) throw error;
      setAnnouncementRefreshKey(key => key + 1);
    } catch (error) {
      console.error("Marking announcement as read failed:", error.message || error);
      setAnnouncementsError("Unable to mark this announcement as read. Please try again.");
    }
  }

  async function markAllAnnouncementsRead() {
    if (!authUser?.id) return;
    const unreadIds = visibleAnnouncements
      .filter(announcement => announcement.is_published && !visibleAnnouncementReadIds.includes(announcement.id))
      .map(announcement => announcement.id);
    if (!unreadIds.length) return;
    try {
      const { error } = await supabase.from("announcement_reads").insert(
        unreadIds.map(announcement_id => ({ announcement_id, user_id: authUser.id }))
      );
      if (error) throw error;
      setAnnouncementRefreshKey(key => key + 1);
    } catch (error) {
      console.error("Marking all announcements as read failed:", error.message || error);
      setAnnouncementsError("Unable to mark all notifications as read. Please try again.");
    }
  }

  function updateStatus(id, status) {
    setAttendanceStatuses(previous => ({ ...previous, [id]: status }));
    setAttendanceUnmarkedIds(previous => {
      const next = new Set(previous);
      if (status === "Unmarked") next.add(id);
      else next.delete(id);
      return next;
    });
    setAttendanceSaveError("");
    setAttendanceSaveMessage("");
  }

  async function saveAttendance() {
    if (attendanceLoading || classesLoading || classesError || attendanceError || !attendanceSessionId || !attendanceStudents.length) return;

    setAttendanceSaving(true);
    setAttendanceSaveError("");
    setAttendanceSaveMessage("");
    let upsertCompleted = false;
    try {
      const recordsToSave = attendanceStudents
        .map(student => ({
          session_id: attendanceSessionId,
          student_id: student.id,
          status: attendanceStatuses[student.id] || "Unmarked"
        }))
        .filter(record => record.status !== "Unmarked");

      if (recordsToSave.length) {
        const { error } = await supabase
          .from("attendance_records")
          .upsert(recordsToSave, { onConflict: "session_id,student_id" });
        if (error) {
          console.error("Attendance save failed:", error.message);
          setAttendanceSaveError("Attendance could not be saved. Your selected statuses are kept; please retry.");
          return;
        }
      }
      upsertCompleted = true;

      const explicitlyUnmarkedIds = attendanceStudents
        .filter(student => attendanceUnmarkedIds.has(student.id))
        .map(student => student.id);
      if (explicitlyUnmarkedIds.length) {
        const { error } = await supabase
          .from("attendance_records")
          .delete()
          .eq("session_id", attendanceSessionId)
          .in("student_id", explicitlyUnmarkedIds);

        if (error) {
          console.error("Explicit Unmarked status save failed:", error.message);
          setAttendanceSaveError("Some statuses were saved, but selected Unmarked records could not be cleared. Your selections are kept; retry Save Attendance.");
          return;
        }
      }

      setAttendanceUnmarkedIds(new Set());
      setAttendanceSaveMessage("Attendance saved successfully.");
    } catch (error) {
      console.error("Attendance save failed:", error);
      setAttendanceSaveError(upsertCompleted
        ? "Some statuses may have been saved, but the remaining attendance changes failed. Your selections are kept; retry Save Attendance."
        : "Attendance could not be saved. Your selected statuses are kept; please retry.");
    } finally {
      setAttendanceSaving(false);
    }
  }
  function openStudentHistory(student) {
    const now = new Date();
    setHistoryStudent(student);
    setHistoryRows([]);
    setHistoryError("");
    setHistoryWarning("");
    setHistoryClassId("");
    setHistoryMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setHistorySelectedDate("");
    setPage("Student Attendance History");
  }
  async function saveStudent(studentDetails) {
    const accessibleClasses = profile.role === "instructor"
      ? classes.filter(classItem => classItem.instructor_id === authUser.id)
      : classes;
    const selectedClassIds = [...new Set(studentDetails.classIds)];
    if (!editing && !selectedClassIds.length) {
      return "Select at least one class to enroll this student.";
    }
    if (selectedClassIds.some(classId => !accessibleClasses.some(classItem => classItem.id === classId))) {
      return "You can only enroll students in classes available to your account.";
    }

    setStudentSaving(true);
    try {
      const studentValues = {
        student_number: studentDetails.student_number,
        first_name: studentDetails.first_name,
        last_name: studentDetails.last_name,
        email: studentDetails.email || null
      };

      if (editing) {
        const existingClassIds = [...new Set(editing.classIds)];
        const newClassIds = selectedClassIds.filter(classId => !existingClassIds.includes(classId));
        const removedClassIds = existingClassIds.filter(classId => !selectedClassIds.includes(classId));
        let persistedClassIds = [...existingClassIds];

        function updateEnrollmentState(classIds) {
          setEditing(previous => previous?.id === editing.id
            ? { ...previous, classIds }
            : previous);
          setDatabaseStudents(previous => previous.map(student => student.id === editing.id
            ? { ...student, classIds }
            : student));
        }

        if (newClassIds.length) {
          const { error: enrollmentError } = await supabase
            .from("class_students")
            .insert(newClassIds.map(class_id => ({
              class_id,
              student_id: editing.id
            })));

          if (enrollmentError) {
            console.error("Student enrollment failed:", enrollmentError.message);
            return "Unable to enroll the student in the selected class. Student details were not changed.";
          }
          persistedClassIds = [...persistedClassIds, ...newClassIds];
          updateEnrollmentState(persistedClassIds);
        }

        if (removedClassIds.length) {
          const { data: removedEnrollments, error: removalError } = await supabase
            .from("class_students")
            .delete()
            .eq("student_id", editing.id)
            .in("class_id", removedClassIds)
            .select("class_id");

          if (removalError) {
            console.error("Student enrollment removal failed:", removalError.message);
            return newClassIds.length
              ? "New enrollments were saved, but selected enrollments could not be removed. Student details were not changed."
              : "Unable to remove the selected enrollment. Student details were not changed.";
          }

          const removedIds = new Set((removedEnrollments || []).map(enrollment => enrollment.class_id));
          persistedClassIds = persistedClassIds.filter(classId => !removedIds.has(classId));
          updateEnrollmentState(persistedClassIds);

          if (removedClassIds.some(classId => !removedIds.has(classId))) {
            return "Some enrollments could not be removed. Completed enrollment changes were saved; student details were not changed. Please retry.";
          }
        }

        const { data, error } = await supabase
          .from("students")
          .update(studentValues)
          .eq("id", editing.id)
          .select("id, student_number, first_name, last_name, email")
          .single();

        if (error) {
          console.error("Student update failed:", error.message);
          return newClassIds.length || removedClassIds.length
            ? "Class enrollments were saved, but student details could not be updated. Please retry the edit."
            : "Unable to update the student. Please check your access and try again.";
        }

        setDatabaseStudents(previous => previous.map(student => student.id === data.id
          ? { ...data, classIds: persistedClassIds }
          : student));
      } else {
        const studentId = crypto.randomUUID();
        const { error: insertError } = await supabase
          .from("students")
          .insert({ id: studentId, ...studentValues });

        if (insertError) {
          console.error("Student creation failed:", insertError.message);
          return insertError.code === "23505"
            ? "That student number is already in use."
            : "Unable to create the student. Please check your access and try again.";
        }

        const { error: enrollmentError } = await supabase
          .from("class_students")
          .insert(selectedClassIds.map(class_id => ({
            class_id,
            student_id: studentId
          })));

        if (enrollmentError) {
          console.error("Student enrollment failed:", enrollmentError.message);
          const { error: cleanupError } = await supabase
            .from("students")
            .delete()
            .eq("id", studentId);

          if (cleanupError) {
            console.error("Unenrolled student cleanup failed:", cleanupError.message);
            return "The student record was created, but enrollment failed and automatic cleanup was denied. Contact an administrator to remove the un-enrolled record.";
          }
          return "Student enrollment failed. The newly created student record was rolled back; please check your class access and try again.";
        }

        setDatabaseStudents(previous => [...previous, {
          ...studentValues,
          id: studentId,
          classIds: selectedClassIds
        }]);
      }

      setStudentModal(false);
      setEditing(null);
      return "";
    } catch (error) {
      console.error("Student save failed:", error);
      return "Unable to save the student. Please try again.";
    } finally {
      setStudentSaving(false);
    }
  }

  async function deleteStudent(student) {
    requestConfirmation({
      title: "Delete student?",
      message: `Delete ${student.first_name} ${student.last_name}? Existing class enrollments will not be removed.`,
      confirmLabel: "Delete student",
      onConfirm: () => performStudentDeletion(student)
    });
  }

  async function performStudentDeletion(student) {
    setStudentDeletingId(student.id);
    setDatabaseStudentsError("");
    try {
      if (student.classIds.length) {
        setDatabaseStudentsError("This student has class enrollments. Remove or reassign those enrollments before deleting the student.");
        return;
      }

      const { data: enrollments, error: enrollmentError } = await supabase
        .from("class_students")
        .select("id")
        .eq("student_id", student.id);

      if (enrollmentError) {
        console.error("Student enrollment check failed:", enrollmentError.message);
        setDatabaseStudentsError("Unable to verify the student's enrollments. The student was not deleted.");
        return;
      }
      if (enrollments?.length) {
        setDatabaseStudentsError("This student has class enrollments. Remove or reassign those enrollments before deleting the student.");
        return;
      }

      const { data, error } = await supabase
        .from("students")
        .delete()
        .eq("id", student.id)
        .select("id")
        .single();

      if (error) {
        console.error("Student deletion failed:", error.message);
        setDatabaseStudentsError(error.code === "23503"
          ? "The student could not be deleted because related records still exist."
          : "Unable to delete the student. Please check your access and try again.");
        return;
      }

      setDatabaseStudents(previous => previous.filter(item => item.id !== data.id));
    } catch (error) {
      console.error("Student deletion failed:", error);
      setDatabaseStudentsError("Unable to delete the student. Please try again.");
    } finally {
      setStudentDeletingId(null);
    }
  }

  async function saveClass(classDetails) {
    setClassSaving(true);
    try {
      let query;
      if (classEditing) {
        query = supabase
          .from("classes")
          .update({
            program_name: classDetails.program_name || null,
            section: classDetails.section,
            subject_name: classDetails.subject_name || null,
            class_name: classDetails.subject_name || classEditing.class_name || classDetails.program_name,
            school_year: classDetails.school_year
          })
          .eq("id", classEditing.id);

        if (profile.role === "instructor") {
          query = query.eq("instructor_id", authUser.id);
        }
      } else {
        query = supabase
          .from("classes")
          .insert({
            program_name: classDetails.program_name,
            section: classDetails.section,
            subject_name: classDetails.subject_name || null,
            class_name: classDetails.subject_name || classDetails.program_name,
            school_year: classDetails.school_year,
            instructor_id: authUser.id
          });
      }

      const { data, error } = await query
        .select("id, program_name, section, subject_name, class_name, instructor_id, school_year, created_at")
        .single();

      if (error) {
        console.error("Class save failed:", error.message);
        return "Unable to save the class. Please check your access and try again.";
      }

      setClasses(previous => classEditing
        ? previous.map(item => item.id === data.id ? data : item)
        : [data, ...previous]);
      setClassModal(false);
      setClassEditing(null);
      return "";
    } catch (error) {
      console.error("Class save failed:", error);
      return "Unable to save the class. Please try again.";
    } finally {
      setClassSaving(false);
    }
  }

  async function deleteClass(classItem) {
    requestConfirmation({
      title: "Delete class?",
      message: `Delete ${classItem.class_name}?`,
      confirmLabel: "Delete class",
      onConfirm: () => performClassDeletion(classItem)
    });
  }

  async function performClassDeletion(classItem) {
    setClassDeletingId(classItem.id);
    setClassesError("");
    try {
      let query = supabase
        .from("classes")
        .delete()
        .eq("id", classItem.id);

      if (profile.role === "instructor") {
        query = query.eq("instructor_id", authUser.id);
      }

      const { data, error } = await query.select("id").single();
      if (error) {
        console.error("Class deletion failed:", error.message);
        setClassesError(error.code === "23503"
          ? "This class has student enrollments. Remove or reassign them before deleting the class."
          : "Unable to delete the class. Please check your access and try again.");
        return;
      }

      setClasses(previous => previous.filter(item => item.id !== data.id));
    } catch (error) {
      console.error("Class deletion failed:", error);
      setClassesError("Unable to delete the class. Please try again.");
    } finally {
      setClassDeletingId(null);
    }
  }

  function exportCSV() {
    if (!selectedReportClass || reportLoading || reportError) return;
    const rows = [["Student Number", "Student Name", "Class", "Section", "Date", "Attendance Status"],
      ...reportRows.map(student => [
        student.student_number,
        student.name,
        selectedReportClass.class_name,
        selectedReportClass.section,
        reportDate,
        student.status
      ])];
    const csv = rows.map(row => row.map(v => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${selectedReportClass.section}-${reportDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleLogout() {
    requestConfirmation({
      title: "Log out?",
      message: "Are you sure you want to log out?",
      confirmLabel: "Log out",
      tone: "neutral",
      onConfirm: performLogout
    });
  }

  async function performLogout() {
    setAuthError("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error("Sign-out failed:", error.message);
        setAuthError("Unable to log out. Please try again.");
        return;
      }

      setPage("Dashboard");
      setMobileNav(false);
      setSearch("");
      setSection("All sections");
    } catch (error) {
      console.error("Sign-out failed:", error);
      setAuthError("Unable to log out. Please try again.");
    }
  }

  if (authLoading) {
    return <div className="login-screen"><div className="login-form-side"><div className="login-card login-loading" role="status">Checking your session...</div></div></div>;
  }
  if (!authUser || !roleLabel) {
    return <Login authError={authError || "Your account profile is missing or has an invalid role."} />;
  }

  return <div className="app-shell" data-theme={darkModeEnabled ? "dark" : "light"}>
    <aside id="primary-sidebar" ref={sidebarRef} className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}
      aria-label="Primary navigation">
      <div className="brand"><div className="brand-mark"><Check size={17} strokeWidth={3} /></div><span>StudentAttend</span>
        <button ref={sidebarCloseButtonRef} type="button" className="icon-button sidebar-close" aria-label="Close navigation"
          onClick={() => setMobileNav(false)}><X size={19}/></button>
      </div>
      <div className="nav-caption">MAIN MENU</div>
      <nav>{navItems.map(([label, Icon]) => <button key={label} aria-current={page === label ? "page" : undefined}
        className={`nav-link ${page === label ? "active" : ""}`}
        onClick={() => { setPage(label); setMobileNav(false); }}>
        <Icon size={17} /><span>{label}</span>
      </button>)}</nav>
      <div className="sidebar-bottom"><div className="help-dot"><ShieldCheck size={16} /></div>
        <div><strong>Classroom tools</strong><small>Simple. Clear. Organized.</small></div>
      </div>
    </aside>
    {mobileNav&&<button type="button" className="sidebar-backdrop" aria-label="Close navigation" onClick={()=>setMobileNav(false)}/>}

    <main className="main-area">
      <header className="topbar">
        <button ref={mobileMenuButtonRef} type="button" className="icon-button mobile-menu" aria-label={mobileNav?"Close navigation":"Open navigation"}
          aria-controls="primary-sidebar" aria-expanded={mobileNav} onClick={() => setMobileNav(open=>!open)}><Menu size={20}/></button>
        <div className="topbar-title">Student Attendance Management System</div>
        <div className="topbar-actions"><span className="role-label">{roleLabel}</span>
          <div className="notification-anchor">
            <button className="icon-button notification-trigger" aria-label="Notifications" aria-expanded={notificationPanelOpen}
              onClick={() => setNotificationPanelOpen(open => !open)}>
              <Bell size={18}/>{unreadAnnouncementCount > 0 && <span className="notification-badge">{unreadAnnouncementCount > 99 ? "99+" : unreadAnnouncementCount}</span>}
            </button>
            {notificationPanelOpen && <AnnouncementPanel
              announcements={visibleAnnouncements}
              readIds={visibleAnnouncementReadIds}
              loading={announcementsLoading || announcementDataUserId !== authUser?.id}
              error={announcementsError}
              isAdmin={profile?.role === "admin"}
              userId={authUser.id}
              onMarkRead={markAnnouncementRead}
              onMarkAllRead={markAllAnnouncementsRead}
              onRefresh={() => setAnnouncementRefreshKey(key => key + 1)}
              requestConfirmation={requestConfirmation}
              onClose={() => setNotificationPanelOpen(false)}
            />}
          </div>
          <div className="avatar">{teacherName.slice(0, 1).toUpperCase()}</div>
          <button className="profile-name" onClick={() => setPage("Settings")}>{teacherName}<ChevronDown size={14}/></button>
          <button className="icon-button" aria-label="Logout" onClick={handleLogout} title="Logout"><LogOut size={18}/></button>
        </div>
      </header>

      <div className="page-content">
        {authError&&<p className="form-error" role="alert">{authError}</p>}
        {page === "Dashboard" && <Dashboard studentCount={visibleDashboardData.studentCount} counts={visibleDashboardCounts}
          attendanceRate={dashboardAttendanceRate} rows={visibleDashboardData.rows} loading={visibleDashboardLoading}
          error={visibleDashboardError} onTake={() => setPage("Take Attendance")}
          onViewHistory={openStudentHistory}
          totalClassCount={classes.length} classesLoading={classesLoading} classesError={classesError}
          weeklyAttendance={weeklyAttendance} weeklyLoading={weeklyAttendanceLoading} weeklyError={weeklyAttendanceError}
          dashboardDate={dashboardDate} setDashboardDate={setDashboardDate}
          userName={customDisplayName.trim() || (typeof profile?.full_name === "string" ? profile.full_name.trim() : "")} />}
        {page === "Take Attendance" && <section>
          <PageHeading title="Take Attendance" subtitle="Mark each student's attendance and save the class record." />
          <div className="notice"><CalendarDays size={17}/><span>Select a class and date, update each status, then save the attendance record.</span></div>
          <div className="toolbar attendance-toolbar">
            <div className="field-inline"><label>Date</label><input type="date" value={selectedDate} disabled={attendanceSaving} onChange={e => setSelectedDate(e.target.value)}/></div>
            <div className="field-inline"><label>Class</label><select value={attendanceClassId} disabled={classesLoading||!!classesError||attendanceSaving} onChange={e => setAttendanceClassId(e.target.value)}>
              <option value="">{classesLoading?"Loading classes...":classesError?"Classes unavailable":classes.length?"Select a class":"No classes available"}</option>
              {classes.map(classItem => <option key={classItem.id} value={classItem.id}>{classItem.class_name} · {classItem.section} · {classItem.school_year}</option>)}
            </select></div>
            <div className="search-box"><Search size={16}/><input placeholder="Search student name or ID" value={search} onChange={e => setSearch(e.target.value)}/></div>
          </div>
          {classesError&&<p className="form-error" role="alert">{classesError}</p>}
          {attendanceError&&<p className="form-error" role="alert">{attendanceError}</p>}
          {attendanceSaveError&&<p className="form-error" role="alert">{attendanceSaveError}</p>}
          {attendanceSaveMessage&&<p role="status">{attendanceSaveMessage}</p>}
          <div className="panel table-panel">
            <div className="panel-heading"><div><h3>Class attendance</h3><p>{attendanceStudentsLoading
              ? "Loading enrolled students..."
              : selectedAttendanceClass
                ? `${filteredAttendanceStudents.length} of ${attendanceStudents.length} enrolled students${attendanceSessionLoading?" · loading session":attendanceRecordsLoading?" · loading records":""}`
                : "Select a class to load its enrolled students"}</p></div>
              <button className="button button-light" disabled={attendanceLoading||attendanceSaving||!filteredAttendanceStudents.length||!!attendanceError}
                onClick={() => filteredAttendanceStudents.forEach(student => updateStatus(student.id, "Present"))}>
                <CheckCheck size={16}/> Mark all present
              </button></div>
            <div className="table-wrap"><table><thead><tr><th>STUDENT ID</th><th>STUDENT NAME</th><th>SECTION</th><th>ATTENDANCE STATUS</th></tr></thead>
              <tbody>{attendanceLoading
                ? <tr><td colSpan="4">{attendanceStudentsLoading?"Loading enrolled students...":attendanceSessionLoading?"Loading attendance session...":"Loading saved attendance records..."}</td></tr>
                : classesLoading
                  ? <tr><td colSpan="4">Loading classes...</td></tr>
                : attendanceError
                  ? <tr><td colSpan="4">Attendance data could not be loaded.</td></tr>
                  : !attendanceClassId
                    ? <tr><td colSpan="4">Select a class to view attendance.</td></tr>
                    : attendanceStudents.length === 0
                      ? <tr><td colSpan="4">No students are enrolled in this class.</td></tr>
                      : filteredAttendanceStudents.length === 0
                        ? <tr><td colSpan="4">No enrolled students match your search.</td></tr>
                        : filteredAttendanceStudents.map(student => {
                          const status = attendanceStatuses[student.id] || "Unmarked";
                          return <tr key={student.id}>
                            <td className="muted-cell">{student.student_number}</td>
                            <td><StudentNameLink student={student} onViewHistory={openStudentHistory}>
                              {`${student.first_name} ${student.last_name}`.trim()}
                            </StudentNameLink><small className="cell-sub">{student.email}</small></td>
                            <td>{selectedAttendanceClass?.section || ""}</td>
                            <td><select className={`status-select ${status.toLowerCase()}`} value={status}
                              disabled={attendanceLoading||attendanceSaving}
                              onChange={event => updateStatus(student.id, event.target.value)}>
                              <option>Unmarked</option><option>Present</option><option>Absent</option><option>Late</option><option>Excused</option>
                            </select></td>
                          </tr>;
                        })}</tbody></table></div>
            <div className="table-footer"><span>{attendanceCounts.Present||0} Present · {attendanceCounts.Absent||0} Absent · {attendanceCounts.Late||0} Late · {attendanceCounts.Excused||0} Excused · {attendanceCounts.Unmarked||0} Unmarked</span>
              <button className="button button-primary" onClick={saveAttendance}
                disabled={attendanceSaving||attendanceLoading||!!attendanceError||!attendanceClassId||!attendanceSessionId||!attendanceStudents.length}>
                <Check size={16}/>{attendanceSaving?"Saving...":"Save attendance"}
              </button></div>
          </div>
        </section>}

        {page === "Classes" && <section>
          <PageHeading title="Classes" subtitle="Manage your classes and school-year sections."
            action={<button className="button button-primary" onClick={() => {setClassEditing(null);setClassModal(true);}}><Plus size={16}/> Add class</button>}/>
          {classesError&&<p className="form-error" role="alert">{classesError}</p>}
          <div className="panel table-panel">
            <div className="panel-heading"><div><h3>Class directory</h3><p>{classesLoading ? "Loading classes..." : `${classes.length} classes`}</p></div></div>
            <div className="table-wrap"><table className="classes-table"><colgroup>
              <col className="classes-program-column"/><col className="classes-section-column"/>
              <col className="classes-subject-column"/><col className="classes-year-column"/>
              <col className="classes-actions-column"/>
            </colgroup><thead><tr><th scope="col">PROGRAM</th><th scope="col">SECTION</th><th scope="col">SUBJECT NAME</th><th scope="col">SCHOOL YEAR</th><th scope="col">ACTIONS</th></tr></thead>
              <tbody>
                {classesLoading
                  ? <tr><td colSpan="5" className="classes-table-state">Loading classes...</td></tr>
                  : classesError
                    ? <tr><td colSpan="5" className="classes-table-state">Classes could not be loaded.</td></tr>
                  : classes.length
                    ? classes.map(classItem => <tr key={classItem.id}>
                      <td>{classItem.program_name?.trim() || "Not assigned"}</td>
                      <td>{classItem.section?.trim() || "Not assigned"}</td>
                      <td><strong>{classItem.subject_name?.trim() || "Not assigned"}</strong></td>
                      <td>{classItem.school_year?.trim() || "Not assigned"}</td>
                      <td><div className="class-directory-actions">
                        <button type="button" className="text-button" onClick={() => {setClassEditing(classItem);setClassModal(true);}}>Edit</button>
                        <button type="button" className="text-button danger-text" onClick={() => deleteClass(classItem)} disabled={classDeletingId === classItem.id}>
                          {classDeletingId === classItem.id ? "Deleting..." : "Delete"}
                        </button>
                      </div></td>
                    </tr>)
                    : <tr><td colSpan="5" className="classes-table-state">No classes found. Add a class to get started.</td></tr>}
              </tbody>
            </table></div>
          </div>
        </section>}

        {page === "Students" && <section>
          <PageHeading title="Students" subtitle="Manage your class list and student information." action={<button className="button button-primary" disabled={databaseStudentsLoading||classesLoading||!!classesError||!classes.length} onClick={() => {setEditing(null);setStudentModal(true);}}><Plus size={16}/> Add student</button>}/>
          {databaseStudentsError&&<p className="form-error" role="alert">{databaseStudentsError}</p>}
          <div className="toolbar students-toolbar">
            <div className="search-box"><Search size={16}/><input aria-label="Search students" placeholder="Search name, ID, email, program, section, or subject" value={studentSearch} onChange={e => setStudentSearch(e.target.value)}/></div>
            <div className="field-inline"><label htmlFor="student-class-filter">Filter by Class</label><select id="student-class-filter" value={studentClassId} onChange={e => setStudentClassId(e.target.value)}>
              <option value="">All Classes</option>
              {classes.map(classItem => <option key={classItem.id} value={classItem.id}>
                {`${classItem.program_name?.trim() || "Not assigned"} – ${classItem.section?.trim() || "Not assigned"} – ${classItem.subject_name?.trim() || "Not assigned"}`}
              </option>)}
            </select></div>
          </div>
          <div className="panel table-panel"><div className="panel-heading"><div><h3>Student directory</h3><p>{databaseStudentsLoading ? "Loading students..." : `${filteredDatabaseStudents.length} of ${databaseStudents.length} students`}</p></div></div>
            <div className="table-wrap"><table className="students-table"><thead><tr><th>STUDENT ID</th><th>NAME</th><th>EMAIL</th><th>PROGRAM</th><th>SECTION</th><th>ACTION</th></tr></thead>
              <tbody>{databaseStudentsLoading
                ? <tr><td colSpan="6">Loading students...</td></tr>
                : databaseStudentsError
                  ? <tr><td colSpan="6">Students could not be loaded.</td></tr>
                  : filteredDatabaseStudents.length
                    ? filteredDatabaseStudents.map(student => (
                      <tr key={student.id}>
                        <td>{student.student_number}</td>
                        <td><StudentNameLink student={student} onViewHistory={openStudentHistory}>
                          {`${student.first_name} ${student.last_name}`.trim()}
                        </StudentNameLink></td>
                        <td>{student.email || ""}</td>
                        <td>{student.programs.length ? student.programs.join(", ") : "Not assigned"}</td>
                        <td>{student.sections.length ? student.sections.join(", ") : "Not assigned"}</td>
                        <td>
                          <button className="text-button" onClick={() => {setEditing(student);setStudentModal(true);}}>Edit</button>
                          <button className="text-button danger-text" onClick={() => deleteStudent(student)} disabled={studentDeletingId === student.id}>
                            {studentDeletingId === student.id ? "Deleting..." : "Remove"}
                          </button>
                        </td>
                      </tr>
                    ))
                    : <tr><td colSpan="6">No students found. Add a student to get started.</td></tr>}
              </tbody></table></div>
          </div>
        </section>}

        {page === "Student Attendance History" && <section className="student-history-page">
          <PageHeading title="Student Attendance History" subtitle="Review recorded attendance by class and date."
            action={<button type="button" className="button button-light" onClick={() => setPage("Students")}>
              <ChevronLeft size={16}/> Back to Students
            </button>}/>
          {historyStudent && <div className="panel history-student-card">
            <div className="history-student-avatar"><UserRound size={22}/></div>
            <div className="history-student-copy">
              <span className="history-eyebrow">STUDENT</span>
              <h2>{`${historyStudent.first_name} ${historyStudent.last_name}`.trim()}</h2>
              <div className="history-student-details">
                <span><strong>Student number:</strong> {historyStudent.student_number}</span>
                {historyStudent.email && <span><strong>Email:</strong> {historyStudent.email}</span>}
                {historyStudent.programs?.length > 0 && <span><strong>Programs:</strong> {historyStudent.programs.join(", ")}</span>}
                {historyStudent.sections?.length > 0 && <span><strong>Sections:</strong> {historyStudent.sections.join(", ")}</span>}
              </div>
            </div>
          </div>}
          {historyError && <p className="form-error" role="alert">{historyError}</p>}
          {historyWarning && <p className="history-warning" role="status">{historyWarning}</p>}
          {historyLoading && <p className="history-loading" role="status">Loading recorded attendance history...</p>}
          <div className="stats-grid history-stats-grid">
            <StatCard label="Present" value={historyCounts.Present || 0} note="Recorded attendance entries" icon={CheckCheck} tone="green"/>
            <StatCard label="Absent" value={historyCounts.Absent || 0} note="Recorded attendance entries" icon={X} tone="red"/>
            <StatCard label="Late" value={historyCounts.Late || 0} note="Recorded attendance entries" icon={CalendarDays} tone="orange"/>
            <StatCard label="Excused" value={historyCounts.Excused || 0} note="Excluded from attendance rate" icon={ShieldCheck} tone="blue"/>
            <StatCard label="Attendance rate" value={`${historyAttendanceRate.toFixed(1)}%`}
              note="Present and late / Present, absent, and late" icon={Activity} tone="blue"/>
          </div>
          <div className="toolbar history-toolbar">
            <div className="field-inline">
              <label htmlFor="history-class-filter">Class</label>
              <select id="history-class-filter" value={historyClassId} disabled={historyLoading}
                onChange={event => setHistoryClassId(event.target.value)}>
                <option value="">All Classes</option>
                {historyClassOptions.map(option => <option key={option.id} value={option.id}>
                  {getHistoryClassLabel(option.classItem)}
                </option>)}
              </select>
            </div>
          </div>
          <div className="history-main-grid">
            <div className="panel history-calendar-panel">
              <div className="history-calendar-heading">
                <div>
                  <h3>Monthly attendance</h3>
                  <p>{historyMonthLabel}</p>
                </div>
                <div className="history-month-controls">
                  <button type="button" className="icon-button" aria-label="Previous month"
                    onClick={() => {
                      setHistorySelectedDate("");
                      setHistoryMonth(month => new Date(month.getFullYear(), month.getMonth() - 1, 1));
                    }}>
                    <ChevronLeft size={18}/>
                  </button>
                  <button type="button" className="icon-button" aria-label="Next month"
                    onClick={() => {
                      setHistorySelectedDate("");
                      setHistoryMonth(month => new Date(month.getFullYear(), month.getMonth() + 1, 1));
                    }}>
                    <ChevronRight size={18}/>
                  </button>
                </div>
              </div>
              <div className="history-calendar-grid" role="group" aria-label={`Attendance calendar for ${historyMonthLabel}`}>
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day =>
                  <div className="history-weekday" key={day}>{day}</div>
                )}
                {historyCalendarCells.map((cell, index) => {
                  if (!cell) return <div className="history-calendar-empty" aria-hidden="true" key={`empty-${index}`}/>;
                  const dateRows = historyRowsByDate.get(cell.date) || [];
                  const dateStatuses = [...new Set(dateRows.map(row => row.status))];
                  const calendarStatusClass = dateStatuses.length === 1
                    ? `status-${dateStatuses[0].toLowerCase()}`
                    : dateStatuses.length > 1
                      ? "is-mixed"
                      : "";
                  const dateLabel = new Date(`${cell.date}T00:00:00`).toLocaleDateString(undefined, {
                    month: "long", day: "numeric", year: "numeric"
                  });
                  const recordDescription = dateRows.map(row =>
                    `${row.status}: ${getHistoryClassLabel(row.classItem)}`
                  ).join("; ");
                  return <button type="button" aria-pressed={historySelectedDate === cell.date}
                    aria-label={`${dateLabel}${dateRows.length ? `, ${dateRows.length} attendance record${dateRows.length === 1 ? "" : "s"}: ${recordDescription}` : ", no recorded attendance"}`}
                    className={`history-calendar-day${calendarStatusClass ? ` has-attendance ${calendarStatusClass}` : ""}${historySelectedDate === cell.date ? " is-selected" : ""}`}
                    key={cell.date} onClick={() => setHistorySelectedDate(cell.date)}>
                    <span className="history-day-number">{cell.day}</span>
                    {dateStatuses.length > 1 && <span className="history-day-indicators" aria-hidden="true">
                      {dateStatuses.map(status => {
                        const count = dateRows.filter(row => row.status === status).length;
                        return <span className={`history-attendance-indicator status-${status.toLowerCase()}`}
                          title={`${status}${count > 1 ? ` · ${count} records` : ""}`}
                          key={status}/>;
                      })}
                    </span>}
                  </button>;
                })}
              </div>
              <div className="history-legend" aria-label="Attendance status legend">
                {[
                  ["Present", "present"],
                  ["Absent", "absent"],
                  ["Late", "late"],
                  ["Excused", "excused"]
                ].map(([label, status]) => <span className="history-legend-item" key={status}>
                  <span className={`history-legend-dot status-${status}`}/>{label}
                </span>)}
              </div>
              {!historyLoading && !historyError && historyRowsForFilter.length === 0 &&
                <p className="history-empty">No recorded attendance for this student{historyClassId ? " in this class" : ""}.</p>}
            </div>
            <div className="panel history-details-panel">
              <div className="history-details-heading">
                <h3>Selected date details</h3>
                <p>{historySelectedDate
                  ? new Date(`${historySelectedDate}T00:00:00`).toLocaleDateString(undefined, {
                    weekday: "long", month: "long", day: "numeric", year: "numeric"
                  })
                  : "Select a date on the calendar"}</p>
              </div>
              {!historySelectedDate
                ? <p className="history-details-empty">Choose a calendar date to view its attendance records.</p>
                : selectedHistoryDateRows.length
                  ? <div className="history-record-list">
                    {selectedHistoryDateRows.map((row, index) => <article className="history-record" key={`${row.id}-${index}`}>
                      <div className="history-record-copy">
                        <strong>{row.classItem?.subject_name?.trim() || row.classItem?.class_name?.trim() || "Class details unavailable"}</strong>
                        <span>{[
                          row.classItem?.program_name?.trim(),
                          row.classItem?.section?.trim(),
                          row.classItem?.school_year?.trim()
                        ].filter(Boolean).join(" · ") || "Program, section, or school year unavailable"}</span>
                        <small>Attendance date: {new Date(`${row.date}T00:00:00`).toLocaleDateString(undefined, {
                          month: "long", day: "numeric", year: "numeric"
                        })}</small>
                      </div>
                      <Status value={row.status}/>
                    </article>)}
                  </div>
                  : <p className="history-details-empty">No attendance records for this date{historyClassId ? " in the selected class" : ""}.</p>}
            </div>
          </div>
        </section>}

        {page === "Reports" && <section>
          <PageHeading title="Attendance Reports" subtitle="Review attendance records by class and date." action={<button className="button button-primary" onClick={exportCSV} disabled={!selectedReportClass||reportLoading||!!reportError}><Download size={16}/> Export CSV</button>}/>
          <div className="toolbar report-toolbar"><div className="field-inline"><label>Report date</label><input type="date" value={reportDate} onChange={e=>setReportDate(e.target.value)} disabled={reportLoading}/></div>
            <div className="field-inline"><label>Class</label><select value={reportClassId} onChange={e=>setReportClassId(e.target.value)} disabled={classesLoading||!!classesError||reportLoading}>
              <option value="">{classesLoading?"Loading classes...":classesError?"Classes unavailable":classes.length?"Select a class":"No classes available"}</option>
              {classes.map(classItem=><option key={classItem.id} value={classItem.id}>{classItem.class_name} · {classItem.section} · {classItem.school_year}</option>)}
            </select></div>
            <span className="report-hint"><SlidersHorizontal size={15}/> Filters update the report automatically</span></div>
          {classesError&&<p className="form-error" role="alert">{classesError}</p>}
          {reportError&&<p className="form-error" role="alert">{reportError}</p>}
          <div className="stats-grid report-stats">
            <StatCard label="Attendance rate" value={`${reportAttendanceRate}%`} note="Present and late / Present, absent, late" icon={Activity} tone="blue"/>
            <StatCard label="Present records" value={reportCounts.Present||0} note="Selected class and date" icon={CheckCheck} tone="green"/>
            <StatCard label="Absences" value={reportCounts.Absent||0} note="Selected class and date" icon={X} tone="red"/>
            <StatCard label="Late arrivals" value={reportCounts.Late||0} note="Selected class and date" icon={CalendarDays} tone="orange"/>
            <StatCard label="Excused" value={reportCounts.Excused||0} note="Excluded from attendance rate" icon={ShieldCheck} tone="blue"/>
          </div>
          <div className="panel report-table"><div className="panel-heading"><div><h3>Attendance details</h3><p>{reportLoading?"Loading report...":selectedReportClass?`${selectedReportClass.class_name} · ${selectedReportClass.section} · ${reportDate}`:"Select a class and date"}</p></div><span className="small-pill">{selectedReportClass?.section || "No class selected"}</span></div>
            <div className="table-wrap"><table><thead><tr><th>STUDENT NUMBER</th><th>STUDENT NAME</th><th>SECTION</th><th>STATUS</th></tr></thead>
              <tbody>{reportLoading
                ? <tr><td colSpan="4">Loading report...</td></tr>
                : reportError
                  ? <tr><td colSpan="4">Report data could not be loaded.</td></tr>
                  : !reportClassId
                    ? <tr><td colSpan="4">Select a class to view its report.</td></tr>
                    : reportRows.length
                      ? reportRows.map(student=><tr key={student.id}>
                        <td>{student.student_number}</td><td><StudentNameLink student={student} onViewHistory={openStudentHistory}>
                          {student.name}
                        </StudentNameLink></td>
                        <td>{selectedReportClass?.section || ""}</td><td><Status value={student.status}/></td>
                      </tr>)
                      : <tr><td colSpan="4">No students are enrolled in this class.</td></tr>}
              </tbody></table></div></div>
        </section>}

        {page === "Settings" && <section><PageHeading title="Settings" subtitle="Manage your teacher profile and local application preferences."/>
          <div className="panel settings-panel"><div className="settings-icon"><UserRound size={22}/></div>
            <div className="settings-section"><h3>Appearance</h3>
              <div className="settings-field appearance-setting">
                <div className="appearance-setting-copy">
                  <strong>Dark Mode</strong>
                  <p>Switch between light and dark appearance.</p>
                </div>
                <button
                  type="button"
                  className={`appearance-toggle${darkModeEnabled ? " is-enabled" : ""}`}
                  role="switch"
                  aria-checked={darkModeEnabled}
                  aria-label="Dark Mode"
                  onClick={()=>setDarkModeEnabled(enabled=>!enabled)}
                >
                  <span className="appearance-toggle-icon">{darkModeEnabled?<Moon size={14}/>:<Sun size={14}/>}</span>
                  <span className="appearance-toggle-thumb"/>
                </button>
              </div>
            </div>
            <div className="settings-divider"/>
            <div className="settings-section"><h3>Teacher profile</h3><p>Update the name displayed in the navigation bar.</p>
              <div className="settings-field"><label className="form-label" htmlFor="settings-display-name">Display name</label>
                <input id="settings-display-name" className="settings-value-input" value={customDisplayName} onChange={e=>setCustomDisplayName(e.target.value)} onBlur={()=>setCustomDisplayName(name=>name.trim())} placeholder={teacherName}/>
              </div>
            </div>
            <div className="settings-divider"/>
            <div className="settings-section"><h3>Account information</h3><div className="settings-fields">
              <div className="settings-field"><span className="form-label">Email</span><div className="settings-field-value settings-email">{authUser?.email || ""}</div></div>
              <div className="settings-field"><span className="form-label">Role</span><div className="settings-field-value">{roleLabel || ""}</div></div>
            </div></div>
            <div className="settings-divider"/>
            <div className="settings-section"><h3>Data storage</h3>
              <div className="settings-field"><p>Reset affects only legacy sample students and attendance records stored in this browser. It does not delete or modify Supabase classes, students, attendance sessions, or attendance records.</p>
                <button className="button button-danger-outline" onClick={()=>requestConfirmation({
                  title:"Reset sample data?",
                  message:"Reset all student and attendance data to the sample data?",
                  confirmLabel:"Reset sample data",
                  onConfirm:()=>{setStudents(initialStudents);setRecords({[today]:seedAttendance});setSelectedDate(today);}
                })}>Reset sample data</button>
              </div>
            </div>
          </div></section>}
      </div>
    </main>
    {studentModal && <StudentModal student={editing} classes={classes} classesLoading={classesLoading}
      classesError={classesError} saving={studentSaving} onClose={()=>{setStudentModal(false);setEditing(null);}} onSave={saveStudent}/>}
    {classModal && <ClassModal classItem={classEditing} saving={classSaving} onClose={()=>{setClassModal(false);setClassEditing(null);}}
      onSave={saveClass}/>}
    {confirmation&&<ConfirmationDialog confirmation={confirmation} onCancel={()=>setConfirmation(null)} onConfirm={confirmPendingAction}/>}
  </div>;
}

function PageHeading({title,subtitle,action}) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>;
}
function AnnouncementPanel({announcements,readIds,loading,error,isAdmin,userId,onMarkRead,onMarkAllRead,onRefresh,requestConfirmation,onClose}) {
  const [editingId,setEditingId]=useState(null);
  const [title,setTitle]=useState("");
  const [body,setBody]=useState("");
  const [saving,setSaving]=useState(false);
  const [actionError,setActionError]=useState("");
  const [actionMessage,setActionMessage]=useState("");
  const onCloseRef=useRef(onClose);
  onCloseRef.current=onClose;
  const publishedAnnouncements=announcements
    .filter(announcement=>announcement.is_published)
    .sort((left,right)=>new Date(right.published_at)-new Date(left.published_at));
  const unreadCount=publishedAnnouncements.filter(announcement=>!readIds.includes(announcement.id)).length;

  useEffect(()=>{
    function handleKeyDown(event) {
      if(event.key==="Escape"&&!document.querySelector('[role="alertdialog"]')) onCloseRef.current();
    }
    document.addEventListener("keydown",handleKeyDown);
    return ()=>document.removeEventListener("keydown",handleKeyDown);
  },[]);

  function resetEditor() {
    setEditingId(null);
    setTitle("");
    setBody("");
    setActionError("");
    setActionMessage("");
  }

  function editAnnouncement(announcement) {
    setEditingId(announcement.id);
    setTitle(announcement.title || "");
    setBody(announcement.body || "");
    setActionError("");
    setActionMessage("");
  }

  async function saveAnnouncement(publish) {
    const cleanTitle=title.trim();
    const cleanBody=body.trim();
    if (!cleanTitle || !cleanBody) {
      setActionError("Enter both a title and a message.");
      return;
    }

    setSaving(true);
    setActionError("");
    setActionMessage("");
    try {
      if (editingId && editingId !== "new") {
        const announcement=announcements.find(item=>item.id===editingId);
        const changes={title:cleanTitle,body:cleanBody};
        if (publish && !announcement?.is_published) {
          changes.is_published=true;
          changes.published_at=new Date().toISOString();
        }
        const {error:saveError}=await supabase.from("announcements").update(changes).eq("id",editingId);
        if (saveError) throw saveError;
      } else {
        const publishedAt=publish?new Date().toISOString():null;
        const {error:insertError}=await supabase.from("announcements").insert({
          title:cleanTitle,
          body:cleanBody,
          created_by:userId,
          is_published:publish,
          published_at:publishedAt
        });
        if (insertError) throw insertError;
      }

      resetEditor();
      const wasPublished=editingId&&editingId!=="new"&&announcements.find(item=>item.id===editingId)?.is_published;
      setActionMessage(publish?"Announcement published.":wasPublished?"Announcement updated.":"Announcement saved as a draft.");
      onRefresh();
    } catch (saveError) {
      console.error("Announcement save failed:",saveError.message||saveError);
      setActionError("Unable to save the announcement. Please check your access and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAnnouncement(announcement) {
    requestConfirmation({
      title:"Delete announcement?",
      message:`Delete "${announcement.title}"? This cannot be undone.`,
      confirmLabel:"Delete announcement",
      onConfirm:()=>performAnnouncementDeletion(announcement)
    });
  }

  async function performAnnouncementDeletion(announcement) {
    setSaving(true);
    setActionError("");
    setActionMessage("");
    try {
      const {error:deleteError}=await supabase.from("announcements").delete().eq("id",announcement.id);
      if (deleteError) throw deleteError;
      if (editingId===announcement.id) resetEditor();
      setActionMessage("Announcement deleted.");
      onRefresh();
    } catch (deleteError) {
      console.error("Announcement deletion failed:",deleteError.message||deleteError);
      setActionError("Unable to delete the announcement. Please check your access and try again.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="notification-panel" role="dialog" aria-labelledby="notification-panel-title" aria-modal="false">
    <div className="notification-heading">
      <div><h3 id="notification-panel-title">Notifications</h3><p>{unreadCount ? `${unreadCount} unread` : "Announcement history"}</p></div>
      <div className="notification-heading-actions">
        {unreadCount>0&&<button type="button" className="text-button" onClick={onMarkAllRead}>Mark all read</button>}
        <button type="button" className="icon-button" aria-label="Close notifications" onClick={onClose}><X size={17}/></button>
      </div>
    </div>
    {loading
      ? <p className="notification-state notification-loading" role="status">Loading notifications...</p>
      : error
        ? <p className="form-error notification-state" role="alert">{error}</p>
        : publishedAnnouncements.length
          ? <div className="notification-list">{publishedAnnouncements.map(announcement=>{
              const isRead=readIds.includes(announcement.id);
              return <article className={`notification-item ${isRead?"notification-read":"notification-unread"}`} key={announcement.id}>
                <div className="notification-item-heading"><strong>{announcement.title}</strong><time>{new Date(announcement.published_at).toLocaleString()}</time></div>
                <p>{announcement.body}</p>
                {!isRead&&<button type="button" className="text-button" onClick={()=>onMarkRead(announcement.id)}>Mark as read</button>}
                {isRead&&<span className="notification-read-label"><Check size={13}/> Read</span>}
              </article>;
            })}</div>
          : <p className="notification-state notification-empty" role="status">No announcements yet.</p>}

    {isAdmin&&<div className="announcement-management">
      <div className="notification-section-heading"><h4>Manage announcements</h4>
        {!editingId&&<button type="button" className="text-button" onClick={()=>{setActionMessage("");setActionError("");setTitle("");setBody("");setEditingId("new");}}>Create</button>}
      </div>
      {editingId&&<form className="announcement-form" onSubmit={event=>event.preventDefault()}>
        <label className="form-label" htmlFor="announcement-title">Title</label>
        <input id="announcement-title" className="form-input" value={title} onChange={event=>setTitle(event.target.value)} maxLength={200} required/>
        <label className="form-label" htmlFor="announcement-message">Message</label>
        <textarea id="announcement-body" className="form-input" value={body} onChange={event=>setBody(event.target.value)} rows="4" required/>
        {actionError&&<p className="form-error" role="alert">{actionError}</p>}
        <div className="announcement-form-actions">
          <button type="button" className="button button-light" onClick={resetEditor} disabled={saving}>Cancel</button>
          <button type="button" className="button button-light" onClick={()=>saveAnnouncement(false)} disabled={saving}>
            {saving?"Saving...":editingId==="new"||!announcements.find(item=>item.id===editingId)?.is_published?"Save draft":"Save changes"}
          </button>
          <button type="button" className="button button-primary" onClick={()=>saveAnnouncement(true)} disabled={saving}>{saving?"Saving...":"Publish"}</button>
        </div>
      </form>}
      {!editingId&&announcements.length>0&&<div className="announcement-admin-list">{announcements.map(announcement=><div className="announcement-admin-row" key={announcement.id}>
        <div><strong>{announcement.title}</strong><span>{announcement.is_published?"Published":"Draft"}</span></div>
        <div><button type="button" className="text-button" onClick={()=>editAnnouncement(announcement)}>Edit</button>
          <button type="button" className="text-button danger-text" onClick={()=>deleteAnnouncement(announcement)} disabled={saving}>Delete</button></div>
      </div>)}</div>}
      {actionError&&!editingId&&<p className="form-error" role="alert">{actionError}</p>}
      {actionMessage&&!editingId&&<p className="notification-success" role="status">{actionMessage}</p>}
      {!announcements.length&&!editingId&&!loading&&!error&&<p className="notification-state notification-empty" role="status">No announcements to manage.</p>}
    </div>}
  </div>;
}

function ConfirmationDialog({confirmation,onCancel,onConfirm}) {
  const dialogRef=useRef(null);
  useDialogAccessibility(dialogRef,onCancel);
  const titleId="confirmation-dialog-title";
  const messageId="confirmation-dialog-message";

  return <div className="modal-backdrop confirmation-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onCancel();}}>
    <div ref={dialogRef} className={`modal-card confirmation-card ${confirmation.tone==="neutral"?"confirmation-neutral":""}`}
      role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={messageId} tabIndex={-1}>
      <div className="confirmation-icon"><AlertTriangle size={21}/></div>
      <div className="confirmation-content">
        <h2 id={titleId}>{confirmation.title}</h2>
        <p id={messageId}>{confirmation.message}</p>
      </div>
      <div className="modal-actions confirmation-actions">
        <button type="button" className="button button-light" onClick={onCancel} data-dialog-initial-focus>Cancel</button>
        <button type="button" className={`button ${confirmation.tone==="neutral"?"button-primary":"button-danger-outline confirmation-danger"}`}
          onClick={onConfirm}>{confirmation.confirmLabel || "Confirm"}</button>
      </div>
    </div>
  </div>;
}

function Dashboard({studentCount,counts,attendanceRate,rows,loading,error,onTake,onViewHistory,totalClassCount,classesLoading,classesError,weeklyAttendance,weeklyLoading,weeklyError,dashboardDate,setDashboardDate,userName}) {
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());
  const present=counts.Present||0, absent=counts.Absent||0, late=counts.Late||0, excused=counts.Excused||0;
  const hasWeeklyAttendance=weeklyAttendance.some(day=>day.rate!==null);
  const greeting = currentHour < 12 ? "Good morning" : currentHour < 17 ? "Good afternoon" : "Good evening";
  const greetingName = typeof userName === "string" ? userName.trim().split(/\s+/)[0] : "";

  useEffect(() => {
    const intervalId = window.setInterval(() => setCurrentHour(new Date().getHours()), 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  return <section className="dashboard-page">
    <div className="welcome-row"><div><h1>{greeting}{greetingName ? `, ${greetingName}` : ""}!</h1><p>Here's your class attendance snapshot.</p></div>
      <button className="button button-primary" onClick={onTake}><Plus size={16}/> Take attendance</button></div>
    <div className="dashboard-section-heading">
      <h2>Attendance overview</h2>
      <div className="dashboard-date"><CalendarDays size={16}/><input aria-label="Dashboard date" type="date" value={dashboardDate} onChange={e=>setDashboardDate(e.target.value)}/></div>
    </div>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {classesError&&<p className="form-error" role="alert">{classesError}</p>}
    <div className="stats-grid dashboard-stats"><StatCard label="Total students" value={loading?"...":studentCount} note="Distinct students in your classes" icon={Users} tone="blue"/>
      <StatCard label="Total Classes" value={classesLoading?"...":classesError?"—":totalClassCount} note="Classes available to you" icon={BookOpen} tone="blue"/>
      <StatCard label="Present today" value={loading?"...":present} note="Marked present" icon={CheckCheck} tone="green"/>
      <StatCard label="Absent today" value={loading?"...":absent} note="Marked absent" icon={X} tone="red"/>
      <StatCard label="Late today" value={loading?"...":late} note="Arrived late" icon={CalendarDays} tone="orange"/>
      <StatCard label="Excused today" value={loading?"...":excused} note="Marked excused" icon={ShieldCheck} tone="blue"/></div>
    <div className="dashboard-grid">
      <div className="panel recent-panel"><div className="panel-heading"><div><h3>Recent attendance</h3><p>Records for {dashboardDate}</p></div><span className="small-pill">{loading?"...":`${attendanceRate}% attendance`}</span></div>
        <div className="table-wrap"><table className="dashboard-attendance-table"><thead><tr><th scope="col">STUDENT</th><th scope="col">CLASS / SECTION</th><th scope="col">DATE</th><th scope="col">STATUS</th></tr></thead><tbody>{loading
          ? <tr><td colSpan="4">Loading Dashboard data...</td></tr>
          : error
            ? <tr><td colSpan="4">Dashboard data could not be loaded.</td></tr>
            : rows.length
              ? rows.slice(0,6).map(row=><tr key={row.id}>
                <td><StudentNameLink student={row.student} onViewHistory={onViewHistory}>
                  {row.studentName}
                </StudentNameLink><small className="cell-sub">{row.studentNumber}</small></td>
                <td>{row.className}<small className="cell-sub">{row.section}</small></td>
                <td>{row.date}</td><td><Status value={row.status}/></td>
              </tr>)
              : <tr><td colSpan="4">No attendance records for this date.</td></tr>}
          </tbody></table></div>
      </div>
      <div className="panel chart-panel"><div className="panel-heading"><div><h3>Attendance this week</h3><p>Daily attendance rate</p></div></div>
        {weeklyLoading
          ? <p>Loading weekly attendance...</p>
          : weeklyError
            ? <p className="form-error" role="alert">{weeklyError}</p>
            : !hasWeeklyAttendance
              ? <p>No attendance data for this week.</p>
              : null}
        <div className="bar-chart">{weeklyAttendance.map((day,i)=><div className="bar-column" key={day.date}>
          <div className="bar-track"><div className={`bar ${i===3?"bar-strong":""}`} style={{height:`${day.rate ?? 0}%`}} title={day.rate===null?"No attendance data":`${day.rate}%`}/></div>
          <span>{day.label}</span><small>{day.rate===null?"—":`${day.rate}%`}</small>
        </div>)}</div>
        <div className="chart-foot"><span><i/> Weekly attendance rate</span></div>
      </div>
    </div>
  </section>;
}
function Login({authError}) {
  const [email,setEmail]=useState(""),[password,setPassword]=useState("");
  const [error,setError]=useState(authError || "");
  const [submitting,setSubmitting]=useState(false);
  const [passwordVisible,setPasswordVisible]=useState(false);

  useEffect(() => {
    setError(authError || "");
  }, [authError]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        console.error("Sign-in failed:", signInError.message);
        setError(signInError.message);
      }
    } catch (error) {
      console.error("Sign-in failed:", error);
      setError("Unable to sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="login-screen"><div className="login-brand-panel"><div className="brand brand-light"><div className="brand-mark"><Check size={17}/></div><span>StudentAttend</span></div>
    <div className="login-brand-content">
      <svg className="login-illustration" viewBox="0 0 600 360" role="img" aria-labelledby="login-illustration-title login-illustration-desc" xmlns="http://www.w3.org/2000/svg">
        <title id="login-illustration-title">Students using technology to track attendance</title>
        <desc id="login-illustration-desc">Two students study at a laptop beside books and a digital attendance checklist.</desc>
        <path d="M56 310c57-23 111-26 161-11 56 16 111 15 167-1 48-14 102-12 160 4v30H56z" fill="#1d4ed8"/>
        <circle cx="298" cy="158" r="127" fill="#60a5fa" opacity=".34"/>
        <path d="M92 235V116a9 9 0 0 1 9-9h102a9 9 0 0 1 9 9v119" fill="#dbeafe" stroke="#102a56" strokeWidth="5"/>
        <path d="M104 120h96v100h-96z" fill="#bfdbfe"/>
        <path d="M116 139h24m-24 15h18m35-15h20m-20 15h20" stroke="#fff" strokeWidth="7" strokeLinecap="round"/>
        <path d="M105 235h104" stroke="#102a56" strokeWidth="6" strokeLinecap="round"/>
        <path d="M399 245V114a9 9 0 0 1 9-9h100a9 9 0 0 1 9 9v131" fill="#fff" stroke="#102a56" strokeWidth="5"/>
        <path d="M414 130h88v101h-88z" fill="#eff6ff"/>
        <path d="m427 151 5 5 9-11m-14 30 5 5 9-11m-14 30 5 5 9-11" fill="none" stroke="#2563eb" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M450 152h39m-39 30h39m-39 30h30" stroke="#93c5fd" strokeWidth="5" strokeLinecap="round"/>
        <path d="M412 245h92" stroke="#102a56" strokeWidth="6" strokeLinecap="round"/>
        <path d="M161 291c1-33 10-57 29-72l29-15 33 8 24 31 16 48z" fill="#bfdbfe" stroke="#102a56" strokeWidth="5" strokeLinejoin="round"/>
        <path d="m214 206 13 20 24-13 18 18-21 26-35-7-18-31z" fill="#fff" stroke="#102a56" strokeWidth="4" strokeLinejoin="round"/>
        <circle cx="226" cy="163" r="32" fill="#fff" stroke="#102a56" strokeWidth="5"/>
        <path d="M194 158c2-27 21-40 42-32 13 5 20 16 20 29-14-1-24-9-30-18-7 12-18 20-32 21z" fill="#1e3a8a"/>
        <path d="M206 169h2m34 0h2" stroke="#102a56" strokeWidth="5" strokeLinecap="round"/>
        <path d="M218 183c5 4 11 4 16 0" fill="none" stroke="#2563eb" strokeWidth="4" strokeLinecap="round"/>
        <path d="M283 291c2-33 12-56 31-71l28-15 33 8 25 31 16 47z" fill="#fff" stroke="#102a56" strokeWidth="5" strokeLinejoin="round"/>
        <path d="m333 207 13 19 24-13 18 18-21 26-35-7-18-31z" fill="#93c5fd" stroke="#102a56" strokeWidth="4" strokeLinejoin="round"/>
        <circle cx="346" cy="164" r="32" fill="#bfdbfe" stroke="#102a56" strokeWidth="5"/>
        <path d="M314 157c1-22 16-37 35-36 19 1 30 15 30 34-13-3-24-11-31-21-9 13-20 20-34 23z" fill="#102a56"/>
        <path d="M327 170h2m34 0h2" stroke="#102a56" strokeWidth="5" strokeLinecap="round"/>
        <path d="M339 184c5 4 11 4 16 0" fill="none" stroke="#2563eb" strokeWidth="4" strokeLinecap="round"/>
        <path d="M214 259h173l20 48H192z" fill="#dbeafe" stroke="#102a56" strokeWidth="5" strokeLinejoin="round"/>
        <path d="M229 270h142l11 25H218z" fill="#fff"/>
        <circle cx="301" cy="282" r="4" fill="#93c5fd"/>
        <path d="M159 302h283" stroke="#102a56" strokeWidth="7" strokeLinecap="round"/>
        <path d="M111 272h46v29h-46z" fill="#93c5fd" stroke="#102a56" strokeWidth="4"/>
        <path d="M118 264h46v29h-46z" fill="#fff" stroke="#102a56" strokeWidth="4"/>
        <path d="M124 256h46v29h-46z" fill="#bfdbfe" stroke="#102a56" strokeWidth="4"/>
        <path d="M125 264h28m-28 8h20" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round"/>
        <path d="M468 274h29v28h-29z" fill="#fff" stroke="#102a56" strokeWidth="4"/>
        <path d="m476 287 5 5 10-12" fill="none" stroke="#2563eb" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <div className="login-copy"><span className="eyebrow">STUDENT ATTENDANCE</span><h1>Every class.<br/>Every student.<br/>Accounted for.</h1><p>A simple way to record attendance,<br/>track absences, and review class records.</p></div>
    </div>
    <span className="login-footer">CLASSROOM MANAGEMENT</span></div>
    <div className="login-form-side"><form className="login-card" onSubmit={handleSubmit} aria-busy={submitting}>
      <span className="eyebrow blue-text">WELCOME BACK</span><h2 id="login-title">Sign in to your account</h2><p className="login-sub">Enter your school account details to continue.</p>
      <label className="form-label" htmlFor="login-email">Email address</label>
      <input id="login-email" className="form-input" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/>
      <label className="form-label" htmlFor="login-password">Password</label>
      <div className="login-password-field"><input id="login-password" className="form-input" type={passwordVisible?"text":"password"} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/>
        <button type="button" className="login-password-toggle" aria-label={passwordVisible?"Hide password":"Show password"} aria-pressed={passwordVisible}
          onClick={()=>setPasswordVisible(visible=>!visible)}>{passwordVisible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
      <div className="login-options"><label><input type="checkbox"/> Remember me</label></div>
      {error&&<p id="login-error" className="form-error login-error" role="alert" aria-live="assertive">{error}</p>}
      <button className="button button-primary login-submit" type="submit" disabled={submitting} aria-busy={submitting}>{submitting?"Signing in...":"Sign in"}</button>
    </form></div></div>;
}
function StudentModal({student,classes,classesLoading,classesError,saving,onClose,onSave}) {
  const [form,setForm]=useState(student
    ? {
      student_number: student.student_number || "",
      first_name: student.first_name || "",
      last_name: student.last_name || "",
      email: student.email || "",
      classIds: student.classIds || []
    }
    : {student_number:"",first_name:"",last_name:"",email:"",classIds:[]});
  const [error,setError]=useState("");
  const [classSearch,setClassSearch]=useState("");
  const [classOptionsOpen,setClassOptionsOpen]=useState(false);
  const modalRef=useRef(null);
  const classPickerRef=useRef(null);
  useDialogAccessibility(modalRef,()=>{if(!saving)onClose();});
  useEffect(()=>{
    if (!classOptionsOpen) return undefined;
    function closeOnOutsideClick(event) {
      if (!classPickerRef.current?.contains(event.target)) setClassOptionsOpen(false);
    }
    document.addEventListener("mousedown",closeOnOutsideClick);
    return ()=>document.removeEventListener("mousedown",closeOnOutsideClick);
  },[classOptionsOpen]);
  function submit(event) {
    event.preventDefault();
    const studentDetails = {
      student_number: form.student_number.trim(),
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim(),
      classIds: form.classIds
    };
    if (!studentDetails.student_number || !studentDetails.first_name || !studentDetails.last_name) {
      setError("Please complete the student number, first name, and last name.");
      return;
    }
    if (!student && !studentDetails.classIds.length) {
      setError("Select at least one class to enroll this student.");
      return;
    }

    setError("");
    void onSave(studentDetails).then(saveError => {
      if (saveError) setError(saveError);
    });
  }

  function change(key,value) {
    setForm(previous => ({...previous,[key]:value}));
  }

  function toggleClass(classId,checked) {
    setForm(previous => ({
      ...previous,
      classIds: checked
        ? [...new Set([...previous.classIds,classId])]
        : previous.classIds.filter(id=>id!==classId)
    }));
  }

  function selectClassOffering(classId) {
    toggleClass(classId,true);
    setClassSearch("");
    setClassOptionsOpen(false);
  }

  const selectedClasses = [...new Set(form.classIds)]
    .map(classId => classes.find(classItem => classItem.id === classId))
    .filter(Boolean);
  const matchingClasses = classes.filter(classItem => {
    if (form.classIds.includes(classItem.id)) return false;
    const searchableText = [
      classItem.program_name,
      classItem.section,
      classItem.subject_name,
      classItem.school_year
    ].join(" ").toLowerCase();
    return searchableText.includes(classSearch.trim().toLowerCase());
  });

  function classOfferingLabel(classItem) {
    return [
      classItem.program_name?.trim() || "Not assigned",
      classItem.section?.trim() || "Not assigned",
      classItem.subject_name?.trim() || "Not assigned",
      classItem.school_year?.trim() || "Not assigned"
    ].join(" – ");
  }

  return <div className="modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget&&!saving)onClose();}}>
    <form ref={modalRef} className="modal-card student-modal-card" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="student-modal-title" tabIndex={-1}>
      <div className="modal-heading"><div><h2 id="student-modal-title">{student?"Edit student":"Add student"}</h2><p>Enter the student's basic information.</p></div>
        <button type="button" className="icon-button" aria-label="Close student form" onClick={onClose} disabled={saving}><X size={19}/></button></div>
      <label className="form-label">Student number</label>
      <input className="form-input" data-dialog-initial-focus value={form.student_number} onChange={event=>change("student_number",event.target.value)} required placeholder="e.g. 2026-009"/>
      <label className="form-label">First name</label>
      <input className="form-input" value={form.first_name} onChange={event=>change("first_name",event.target.value)} required placeholder="First name"/>
      <label className="form-label">Last name</label>
      <input className="form-input" value={form.last_name} onChange={event=>change("last_name",event.target.value)} required placeholder="Last name"/>
      <label className="form-label">Email address</label>
      <input className="form-input" type="email" value={form.email} onChange={event=>change("email",event.target.value)} placeholder="student@school.edu"/>
      <label className="form-label">Class enrollment</label>
      {classesLoading
        ? <p>Loading available classes...</p>
        : classesError
          ? <p className="form-error" role="alert">Available classes could not be loaded. Please try again later.</p>
          : classes.length
            ? <div className="student-class-selection">
              <div className="student-class-picker" ref={classPickerRef}>
                <input
                  className="form-input"
                  type="search"
                  role="combobox"
                  aria-label="Search class offerings"
                  aria-autocomplete="list"
                  aria-controls="student-class-options"
                  aria-expanded={classOptionsOpen}
                  value={classSearch}
                  onClick={()=>setClassOptionsOpen(true)}
                  onFocus={()=>setClassOptionsOpen(true)}
                  onChange={event=>setClassSearch(event.target.value)}
                  disabled={saving}
                  placeholder="Search program, section, subject, or school year"
                />
                {classOptionsOpen&&!saving&&<div className="student-class-options" id="student-class-options" role="listbox" aria-label="Available class offerings">
                  {matchingClasses.length
                    ? matchingClasses.map(classItem => <button
                      type="button"
                      className="student-class-option"
                      key={classItem.id}
                      role="option"
                      aria-selected="false"
                      onClick={()=>selectClassOffering(classItem.id)}
                    >{classOfferingLabel(classItem)}</button>)
                    : <p className="student-class-options-empty">No matching classes found</p>}
                </div>}
              </div>
              <div className="student-selected-classes" aria-label="Selected class offerings">
                {selectedClasses.length
                  ? selectedClasses.map(classItem => {
                    const existingEnrollment = student?.classIds.includes(classItem.id);
                    return <div className="student-selected-class" key={classItem.id}>
                      <span>
                        <strong>{classItem.program_name?.trim() || "Not assigned"}</strong>
                        <span>{classItem.section?.trim() || "Not assigned"} · {classItem.subject_name?.trim() || "Not assigned"} · {classItem.school_year?.trim() || "Not assigned"}</span>
                      </span>
                      <button
                        type="button"
                        className="enrollment-remove-button"
                        aria-label={`Remove ${classItem.subject_name?.trim() || classItem.class_name || "class"} enrollment`}
                        title={existingEnrollment ? "Remove saved enrollment" : "Remove selected class"}
                        onClick={()=>toggleClass(classItem.id,false)}
                        disabled={saving}
                      ><X size={15}/></button>
                    </div>;
                  })
                  : <p className="student-selection-empty">No class offerings selected.</p>}
              </div>
            </div>
            : <p>No classes are available for enrollment. Create or get access to a class first.</p>}
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button button-light" onClick={onClose} disabled={saving}>Cancel</button>
        <button className="button button-primary" type="submit" disabled={saving||classesLoading||!!classesError||!classes.length}>
          {saving?"Saving...":student?"Save changes":"Add student"}
        </button>
      </div>
    </form>
  </div>;
}

function ClassModal({classItem,onClose,onSave,saving}) {
  const [form,setForm]=useState(classItem
    ? {
      program_name: classItem.program_name ?? "",
      section: classItem.section ?? "",
      subject_name: classItem.subject_name ?? "",
      school_year: classItem.school_year ?? ""
    }
    : {program_name:"",section:"",subject_name:"",school_year:""});
  const [error,setError]=useState("");
  const modalRef=useRef(null);
  useDialogAccessibility(modalRef,()=>{if(!saving)onClose();});

  async function submit(event) {
    event.preventDefault();
    const classDetails = {
      program_name: form.program_name.trim(),
      section: form.section.trim(),
      subject_name: form.subject_name.trim(),
      school_year: form.school_year.trim()
    };

    if (((!classItem || classItem.program_name) && !classDetails.program_name) ||
        !classDetails.section || !classDetails.school_year) {
      setError("Please complete the program name, section, and school year.");
      return;
    }

    setError("");
    const saveError = await onSave(classDetails);
    if (saveError) setError(saveError);
  }

  const change=(key,value)=>setForm(previous=>({...previous,[key]:value}));

  return <div className="modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget&&!saving)onClose();}}>
    <form ref={modalRef} className="modal-card" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="class-modal-title" tabIndex={-1}>
      <div className="modal-heading"><div><h2 id="class-modal-title">{classItem?"Edit class":"Add class"}</h2><p>Enter the program, section, subject, and school-year information.</p></div>
        <button type="button" className="icon-button" aria-label="Close class form" onClick={onClose} disabled={saving}><X size={19}/></button></div>
      <label className="form-label" htmlFor="class-program-name">Program Name</label>
      <input id="class-program-name" className="form-input" data-dialog-initial-focus value={form.program_name} onChange={event=>change("program_name",event.target.value)} required={!classItem || !!classItem.program_name} placeholder="e.g. Computer Engineering"/>
      <label className="form-label" htmlFor="class-section">Section</label>
      <input id="class-section" className="form-input" value={form.section} onChange={event=>change("section",event.target.value)} required placeholder="e.g. 4A"/>
      <label className="form-label" htmlFor="class-subject-name">Subject Name</label>
      <input id="class-subject-name" className="form-input" value={form.subject_name} onChange={event=>change("subject_name",event.target.value)} placeholder="e.g. Computer Networks"/>
      <label className="form-label" htmlFor="class-school-year">School Year</label>
      <input id="class-school-year" className="form-input" value={form.school_year} onChange={event=>change("school_year",event.target.value)} required placeholder="e.g. 2026-2027"/>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button button-light" onClick={onClose} disabled={saving}>Cancel</button>
        <button className="button button-primary" type="submit" disabled={saving}>{saving?"Saving...":classItem?"Save changes":"Add class"}</button>
      </div>
    </form>
  </div>;
}

export default App;
