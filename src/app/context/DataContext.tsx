import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import {
  authService,
  studentService,
  attendanceService,
  classService,
  getMaintenanceMessage,
} from "../services/api";
import { toast } from "sonner";
import { format } from "date-fns";

export type UserRole = "student" | "admin" | "teacher";
export type Program = "GBK" | "GBKIDS" | "GBKJUVENIL" | "GB1" | "GB2" | "GB3";
export type BeltColor =
  | "White"
  | "GreyWhite"
  | "Grey"
  | "GreyBlack"
  | "YellowWhite"
  | "Yellow"
  | "YellowBlack"
  | "OrangeWhite"
  | "Orange"
  | "OrangeBlack"
  | "GreenWhite"
  | "Green"
  | "GreenBlack"
  | "Blue"
  | "Purple"
  | "Brown"
  | "Black";

export interface SpecialDate {
  id?: string;
  _id?: string;
  date: string;
  type: "graduation" | "grade";
  notes?: string;
}

export interface Student {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  program: Program;
  belt: BeltColor;
  degrees: number;
  active?: boolean;
  lastGraduationDate: string;
  nextDegreeDate: string;
  birthDate: string;
  adminProfilePhoto?: string;
  studentProfilePhoto?: string;
  specialDates: SpecialDate[];
}

export interface Attendance {
  id?: string;
  _id?: string;
  studentId: string;
  date: string;
  classId: string;
  className: string;
  classTime: string;
  confirmed: boolean;
}

export interface JJClass {
  id?: string;
  _id?: string;
  name: string;
  time: string;
  instructor: string;
  daysOfWeek: number[];
  ageGroup?: string;
  program?: string;
  programs?: string[]; // Programas permitidos (GB1, GB2, GB3, GBKIDS, GBKJUVENIL). Vazio = todos.
  closedDates?: string[]; // Datas em que a aula não acontece (YYYY-MM-DD)
}

export type Class = JJClass;

export interface UserAccount {
  id: string;
  email: string;
  role: UserRole;
  name: string;
  studentId?: string;
  token?: string;
  availableProfiles?: {
    id: string;
    email: string;
    role: UserRole;
    name: string;
    studentId?: string;
    token: string;
  }[];
}

interface DataContextType {
  currentUser: UserAccount | null;
  authInitialized: boolean;
  students: Student[];
  attendance: Attendance[];
  classes: JJClass[];
  loading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  switchProfile: (profileId: string) => Promise<void>;
  checkIn: (
    studentId: string,
    classId: string,
    className: string,
    classTime: string,
    autoConfirm?: boolean,
    dateOverride?: string,
  ) => Promise<void>;
  confirmAttendance: (attendanceId: string) => Promise<void>;
  rejectAttendance: (attendanceId: string) => Promise<void>;
  updateStudent: (student: Student) => Promise<void>;
  addStudent: (
    student: Omit<Student, "id">,
    email: string,
    password: string,
  ) => Promise<void>;
  addSpecialDate: (
    studentId: string,
    date: string,
    type: "graduation" | "grade",
    notes?: string,
  ) => Promise<void>;
  removeSpecialDate: (
    studentId: string,
    specialDateId: string,
  ) => Promise<void>;
  updateSpecialDates: (
    studentId: string,
    specialDates: SpecialDate[],
  ) => Promise<void>;
  updateClass: (cls: JJClass) => Promise<void>;
  addClass: (cls: Omit<JJClass, "id">) => Promise<void>;
  deleteClass: (classId: string) => Promise<void>;
  confirmDegree: (
    studentId: string,
    notes: string,
    hasConfirmedAttendanceToday: boolean,
  ) => Promise<void>;
  refreshData: () => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [classes, setClasses] = useState<JJClass[]>([]);
  const [loading, setLoading] = useState(false);

  const estimateDataUrlBytes = (dataUrl?: string) => {
    if (!dataUrl || typeof dataUrl !== "string") return 0;
    const base64 = dataUrl.split(",")[1] || "";
    return Math.ceil((base64.length * 3) / 4);
  };

  const compressDataUrlImage = async (
    dataUrl?: string,
    maxBytes = 900_000,
  ): Promise<string> => {
    if (!dataUrl || typeof dataUrl !== "string") return "";
    if (!dataUrl.startsWith("data:image")) return dataUrl;
    if (estimateDataUrlBytes(dataUrl) <= maxBytes) return dataUrl;

    const loadImage = (): Promise<HTMLImageElement> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Falha ao abrir imagem"));
        img.src = dataUrl;
      });

    const render = (img: HTMLImageElement, maxDim: number, quality: number) => {
      const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Falha ao preparar compressao");

      ctx.drawImage(img, 0, 0, width, height);
      return canvas.toDataURL("image/jpeg", quality);
    };

    const img = await loadImage();
    const attempts: Array<[number, number]> = [
      [420, 0.78],
      [360, 0.72],
      [320, 0.66],
      [280, 0.6],
      [240, 0.52],
    ];

    let best = dataUrl;
    for (const [maxDim, quality] of attempts) {
      const compressed = render(img, maxDim, quality);
      best = compressed;
      if (estimateDataUrlBytes(compressed) <= maxBytes) {
        return compressed;
      }
    }

    return best;
  };

  const normalizeStudentProgress = useCallback((student: any) => {
    const relevantSpecialDates = (student.specialDates || [])
      .filter((sd: any) => sd?.type === "grade" || sd?.type === "graduation")
      .map((sd: any) => sd?.date)
      .filter(
        (date: any): date is string => typeof date === "string" && !!date,
      );

    const normalizedRelevantDates = relevantSpecialDates
      .map((date: string) => {
        const parsed = new Date(date);
        if (Number.isNaN(parsed.getTime())) return null;
        return parsed.toISOString().split("T")[0];
      })
      .filter((date: string | null): date is string => typeof date === "string")
      .sort();

    const derivedLastGraduationDate =
      normalizedRelevantDates[normalizedRelevantDates.length - 1] ||
      student.lastGraduationDate ||
      "";

    return {
      ...student,
      active: student.active ?? true,
      id: student._id || student.id,
      lastGraduationDate: derivedLastGraduationDate,
      adminProfilePhoto: student.adminProfilePhoto || "",
      studentProfilePhoto: student.studentProfilePhoto || "",
    };
  }, []);

  // Carregar dados quando autenticado
  const loadData = async () => {
    const token = localStorage.getItem("gb_auth_token");
    if (!token) return;

    try {
      setLoading(true);
      const [studentsData, attendanceData, classesData] = await Promise.all([
        studentService.getAll(),
        attendanceService.getAll(),
        classService.getAll(),
      ]);

      // Normalizar IDs e corrigir registros legados com lastGraduationDate inconsistente
      setStudents(studentsData.map((s: any) => normalizeStudentProgress(s)));
      setAttendance(
        attendanceData.map((a: any) => ({ ...a, id: a._id || a.id })),
      );
      setClasses(classesData.map((c: any) => ({ ...c, id: c._id || c.id })));
    } catch (error: any) {
      console.error("Erro ao carregar dados:", error);
      if (error.response?.status === 401) {
        toast.error("Sessão expirada. Faça login novamente.");
        logout();
      }
    } finally {
      setLoading(false);
    }
  };

  // Restaurar usuário ao carregar página
  useEffect(() => {
    const restoreSession = async () => {
      const savedUser = localStorage.getItem("gb_current_user");
      const token = localStorage.getItem("gb_auth_token");

      if (savedUser && token) {
        try {
          const user = JSON.parse(savedUser);
          setCurrentUser(user);
          // Liberar a interface já com "Carregando..." em vez de tela branca;
          // os dados chegam em segundo plano.
          setLoading(true);
          setAuthInitialized(true);
          await loadData();
          return;
        } catch (error) {
          console.error("Erro ao restaurar usuário:", error);
          localStorage.removeItem("gb_current_user");
          localStorage.removeItem("gb_auth_token");
          setCurrentUser(null);
        }
      }

      setAuthInitialized(true);
    };

    restoreSession();
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      setLoading(true);
      const loginTimeout = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("Timeout ao fazer login")), 15000);
      });

      const response = (await Promise.race([
        authService.login(email, password),
        loginTimeout,
      ])) as any;

      if (!response.user)
        throw new Error("Usuário inválido gerado pelo servidor");

      const profiles = response.profiles || [];
      const activeProfile =
        profiles.find((profile: any) => profile.id === response.user.id) ||
        response.user;

      const userWithProfiles = {
        ...activeProfile,
        availableProfiles: profiles,
      };

      localStorage.setItem(
        "gb_auth_token",
        activeProfile.token || response.token,
      );
      localStorage.setItem("gb_current_user", JSON.stringify(userWithProfiles));
      setCurrentUser(userWithProfiles);

      // Nao bloqueia o login pela carga inicial; evita travar na tela "Entrando..."
      loadData().catch((error) => {
        console.error("Erro ao carregar dados apos login:", error);
      });
      toast.success(`Bem-vindo, ${response.user.name}!`);
      return true;
    } catch (error: any) {
      // Manutenção não é erro de senha: a tela de login mostra o aviso.
      if (getMaintenanceMessage(error) !== null) throw error;
      console.error("Erro no login:", error);
      toast.error(
        error.response?.data?.error || error.message || "Erro ao fazer login",
      );
      return false;
    } finally {
      setLoading(false);
    }
  };

  const switchProfile = async (profileId: string): Promise<void> => {
    if (!currentUser || !currentUser.availableProfiles) return;
    const profile = currentUser.availableProfiles.find(
      (p: any) => p.id === profileId,
    );

    if (profile) {
      const switchedUser = {
        ...profile,
        availableProfiles: currentUser.availableProfiles,
      };
      localStorage.setItem("gb_auth_token", profile.token);
      localStorage.setItem("gb_current_user", JSON.stringify(switchedUser));
      setCurrentUser(switchedUser);
      toast.success(`Alternado para o perfil de ${profile.name}`);
      await loadData();
    }
  };

  const logout = () => {
    localStorage.removeItem("gb_auth_token");
    localStorage.removeItem("gb_current_user");
    setCurrentUser(null);
    setStudents([]);
    setAttendance([]);
    setClasses([]);
  };

  const checkIn = async (
    studentId: string,
    classId: string,
    className: string,
    classTime: string,
    autoConfirm: boolean = false,
    dateOverride?: string,
  ) => {
    try {
      const newAttendance = await attendanceService.create({
        studentId,
        classId,
        className,
        classTime,
        date: dateOverride ? dateOverride : new Date().toISOString(),
        confirmed: autoConfirm,
      });

      setAttendance([
        ...attendance,
        { ...newAttendance, id: newAttendance._id || newAttendance.id },
      ]);

      if (autoConfirm) {
        toast.success("Presença confirmada com sucesso!");
      } else {
        toast.success("Check-in realizado! Aguarde confirmação do professor.");
      }
    } catch (error: any) {
      console.error("Erro no check-in:", error);
      toast.error(error.response?.data?.error || "Erro ao fazer check-in");
      throw error;
    }
  };

  const confirmAttendance = async (attendanceId: string) => {
    try {
      await attendanceService.update(attendanceId, { confirmed: true });
      setAttendance(
        attendance.map((a) =>
          a.id === attendanceId || a._id === attendanceId
            ? { ...a, confirmed: true }
            : a,
        ),
      );
      toast.success("Presença confirmada!");
    } catch (error: any) {
      console.error("Erro ao confirmar presença:", error);
      toast.error(error.response?.data?.error || "Erro ao confirmar presença");
    }
  };

  const rejectAttendance = async (attendanceId: string) => {
    try {
      await attendanceService.delete(attendanceId);
      setAttendance(
        attendance.filter(
          (a) => a.id !== attendanceId && a._id !== attendanceId,
        ),
      );
      toast.info("Presença removida.");
    } catch (error: any) {
      console.error("Erro ao rejeitar presença:", error);
      toast.error("Erro ao remover check-in");
    }
  };

  // Confirma o grau e, se necessário, registra a presença do dia sem recarregar toda a base
  const confirmDegree = async (
    studentId: string,
    notes: string,
    hasConfirmedAttendanceToday: boolean,
  ) => {
    const now = new Date();

    if (!hasConfirmedAttendanceToday) {
      const created = await attendanceService.create({
        studentId,
        classId: "manual-degree-confirm",
        className: "Presença via confirmação de grau",
        classTime: `${String(now.getHours()).padStart(2, "0")}:${String(
          now.getMinutes(),
        ).padStart(2, "0")}`,
        date: now.toISOString(),
        confirmed: true,
      });
      setAttendance((prev) => [
        ...prev,
        { ...created, id: created._id || created.id },
      ]);
    }

    // Dia local (não UTC), para bater com o dia em que a ficha mostra a presença
    const dateOnly = format(now, "yyyy-MM-dd");
    const { student: updatedStudent } = await studentService.confirmDegree(
      studentId,
      { notes, date: dateOnly },
    );

    setStudents((prev) =>
      prev.map((s) =>
        (s.id || s._id) === studentId
          ? normalizeStudentProgress(updatedStudent)
          : s,
      ),
    );
  };

  const updateStudent = async (student: Student) => {
    try {
      const studentId = student.id || student._id;
      if (!studentId) throw new Error("ID do aluno não encontrado");

      const adminProfilePhoto = await compressDataUrlImage(
        student.adminProfilePhoto,
      );
      const studentProfilePhoto = await compressDataUrlImage(
        student.studentProfilePhoto,
      );

      const normalizedPayload = {
        ...student,
        adminProfilePhoto,
        studentProfilePhoto,
      };

      const updated = await studentService.update(studentId, normalizedPayload);
      setStudents(
        students.map((s) =>
          s.id === studentId || s._id === studentId
            ? normalizeStudentProgress(updated)
            : s,
        ),
      );
      toast.success("Aluno atualizado com sucesso!");
    } catch (error: any) {
      console.error("Erro ao atualizar aluno:", error);
      toast.error(error.response?.data?.error || "Erro ao atualizar aluno");
    }
  };

  const addStudent = async (
    student: Omit<Student, "id">,
    email: string,
    password: string,
  ) => {
    try {
      const newStudent = await studentService.create({
        ...student,
        password,
      });
      setStudents([...students, normalizeStudentProgress(newStudent)]);
      toast.success("Aluno adicionado com sucesso!");
    } catch (error: any) {
      console.error("Erro ao adicionar aluno:", error);
      toast.error(error.response?.data?.error || "Erro ao adicionar aluno");
    }
  };

  const addSpecialDate = async (
    studentId: string,
    date: string,
    type: "graduation" | "grade",
    notes?: string,
  ) => {
    try {
      const student = students.find(
        (s) => s.id === studentId || s._id === studentId,
      );
      if (!student) throw new Error("Aluno não encontrado");

      const newSpecialDate: SpecialDate = {
        id: `sd-${Date.now()}`,
        date,
        type,
        notes,
      };

      const updatedStudent = {
        ...student,
        specialDates: [...student.specialDates, newSpecialDate],
      };

      await updateStudent(updatedStudent);
    } catch (error: any) {
      console.error("Erro ao adicionar data especial:", error);
      toast.error("Erro ao adicionar data especial");
    }
  };

  const removeSpecialDate = async (
    studentId: string,
    specialDateId: string,
  ) => {
    try {
      const student = students.find(
        (s) => s.id === studentId || s._id === studentId,
      );
      if (!student) throw new Error("Aluno não encontrado");

      const specialDateToRemove = student.specialDates.find(
        (sd) => sd.id === specialDateId || sd._id === specialDateId,
      );

      const gradeSnapshotMatch = specialDateToRemove?.notes?.match(
        /TRACK:DEG=(\d+);GRAD=([^|]*)/,
      );
      const snapshotDegrees = gradeSnapshotMatch
        ? Number.parseInt(gradeSnapshotMatch[1], 10)
        : null;
      const snapshotGraduationDate = gradeSnapshotMatch?.[2] || undefined;

      const remainingSpecialDates = student.specialDates.filter(
        (sd) => sd.id !== specialDateId && sd._id !== specialDateId,
      );

      const remainingRelevantDates = remainingSpecialDates
        .filter((sd) => sd.type === "grade" || sd.type === "graduation")
        .map((sd) => sd.date)
        .filter((date): date is string => typeof date === "string" && !!date)
        .sort((a, b) => {
          const aTime = new Date(a).getTime();
          const bTime = new Date(b).getTime();
          const aValid = !Number.isNaN(aTime);
          const bValid = !Number.isNaN(bTime);

          if (aValid && bValid) return aTime - bTime;
          if (aValid) return -1;
          if (bValid) return 1;

          return a.localeCompare(b);
        });

      const fallbackLastGraduationDate =
        remainingRelevantDates[remainingRelevantDates.length - 1] || "";

      const updatedStudent = {
        ...student,
        specialDates: remainingSpecialDates,
        degrees:
          specialDateToRemove?.type === "grade"
            ? (snapshotDegrees ?? Math.max(0, student.degrees - 1))
            : student.degrees,
        lastGraduationDate:
          specialDateToRemove?.type === "grade" && snapshotGraduationDate
            ? snapshotGraduationDate
            : fallbackLastGraduationDate,
      };

      await updateStudent(updatedStudent);
    } catch (error: any) {
      console.error("Erro ao remover data especial:", error);
      toast.error("Erro ao remover data especial");
    }
  };

  const updateSpecialDates = async (
    studentId: string,
    specialDates: SpecialDate[],
  ) => {
    try {
      const student = students.find(
        (s) => s.id === studentId || s._id === studentId,
      );
      if (!student) throw new Error("Aluno não encontrado");

      const updatedStudent = {
        ...student,
        specialDates,
      };

      await updateStudent(updatedStudent);
    } catch (error: any) {
      console.error("Erro ao atualizar datas especiais:", error);
      toast.error("Erro ao atualizar datas especiais");
    }
  };

  const refreshData = async () => {
    await loadData();
  };

  const updateClass = async (cls: JJClass) => {
    try {
      const classId = (cls.id || cls._id) as string;
      const updated = await classService.update(classId, cls);
      setClasses(
        classes.map((c) =>
          (c.id || c._id) === classId
            ? { ...updated, id: updated._id || updated.id }
            : c,
        ),
      );
      toast.success("Aula atualizada com sucesso!");
    } catch (error: any) {
      console.error("Erro ao atualizar aula:", error);
      toast.error("Erro ao atualizar aula");
      throw error;
    }
  };

  const addClass = async (cls: Omit<JJClass, "id">) => {
    try {
      const created = await classService.create(cls);
      setClasses([...classes, { ...created, id: created._id || created.id }]);
      toast.success("Aula adicionada com sucesso!");
    } catch (error: any) {
      console.error("Erro ao adicionar aula:", error);
      toast.error("Erro ao adicionar aula");
      throw error;
    }
  };

  const deleteClass = async (classId: string) => {
    try {
      await classService.delete(classId);
      setClasses(classes.filter((c) => (c.id || c._id) !== classId));
      toast.success("Aula excluída com sucesso!");
    } catch (error: any) {
      console.error("Erro ao excluir aula:", error);
      toast.error("Erro ao excluir aula");
      throw error;
    }
  };

  return (
    <DataContext.Provider
      value={{
        currentUser,
        authInitialized,
        students,
        attendance,
        classes,
        loading,
        login,
        logout,
        switchProfile,
        checkIn,
        confirmAttendance,
        rejectAttendance,
        updateStudent,
        addStudent,
        addSpecialDate,
        removeSpecialDate,
        updateSpecialDates,
        updateClass,
        addClass,
        deleteClass,
        confirmDegree,
        refreshData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error("useData must be used within DataProvider");
  }
  return context;
}
