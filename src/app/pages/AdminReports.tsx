import React, { useMemo, useState } from "react";
import { Link } from "react-router";
import { useTheme } from "next-themes";
import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Lightbulb,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  UserX,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  useData,
  type Attendance,
  type BeltColor,
  type Program,
  type Student,
} from "../context/DataContext";
import { calculateProgram } from "../components/BeltDisplay";
import { getAttendanceDayKey } from "../utils/degreeCalculator";

// ---------------------------------------------------------------------------
// Constantes e helpers
// ---------------------------------------------------------------------------

const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEKDAYS_LONG = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];

const PROGRAM_LABELS: Record<string, string> = {
  GBKIDS: "GBK Kids",
  GBKJUVENIL: "GBK Juvenil",
  GBK: "GBK",
  GB1: "GB1",
  GB2: "GB2",
  GB3: "GB3",
};
const PROGRAM_ORDER = ["GBKIDS", "GBKJUVENIL", "GBK", "GB1", "GB2", "GB3"];

/** Faixas agrupadas por cor (Cinza = Cinza e Branca + Cinza + Cinza e Preta...). */
type BeltFamily =
  | "White"
  | "Grey"
  | "Yellow"
  | "Orange"
  | "Green"
  | "Blue"
  | "Purple"
  | "Brown"
  | "Black";

const BELT_FAMILIES: { id: BeltFamily; label: string; hex: string }[] = [
  { id: "White", label: "Branca", hex: "#FFFFFF" },
  { id: "Grey", label: "Cinza", hex: "#9CA3AF" },
  { id: "Yellow", label: "Amarela", hex: "#EAB308" },
  { id: "Orange", label: "Laranja", hex: "#F97316" },
  { id: "Green", label: "Verde", hex: "#22C55E" },
  { id: "Blue", label: "Azul", hex: "#2563EB" },
  { id: "Purple", label: "Roxa", hex: "#9333EA" },
  { id: "Brown", label: "Marrom", hex: "#92400E" },
  { id: "Black", label: "Preta", hex: "#111827" },
];

const getBeltFamily = (belt?: BeltColor): BeltFamily | null => {
  if (!belt) return null;
  const family = BELT_FAMILIES.find((f) => belt.startsWith(f.id));
  return family ? family.id : null;
};

const MANUAL_CLASS_ID = "manual-degree-confirm";

type PeriodPreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "thisMonth"
  | "lastMonth"
  | "90d"
  | "all"
  | "custom";

const PERIOD_OPTIONS: { value: PeriodPreset; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "yesterday", label: "Ontem" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "thisMonth", label: "Este mês" },
  { value: "lastMonth", label: "Mês passado" },
  { value: "90d", label: "Últimos 90 dias" },
  { value: "all", label: "Todo o histórico" },
  { value: "custom", label: "Personalizado" },
];

type StatusFilter = "confirmed" | "pending" | "all";

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

const getStudentId = (value: Attendance["studentId"]): string => {
  const raw = value as any;
  return String(raw?._id || raw?.id || raw || "");
};

/** Hora da aula: usa o horário salvo ("19:30") e, sem ele, a hora do check-in. */
const getHour = (attendance: Attendance): number | null => {
  const match = /^(\d{1,2}):/.exec(String(attendance.classTime || ""));
  if (match) {
    const hour = Number(match[1]);
    if (hour >= 0 && hour <= 23) return hour;
  }
  const parsed = parseISO(attendance.date);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getHours();
};

const formatNumber = (value: number, digits = 0) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

const formatDayLabel = (key: string) =>
  format(parseISO(key), "dd/MM (EEE)", { locale: ptBR });

interface EnrichedAttendance {
  id: string;
  studentId: string;
  student: Student | null;
  studentName: string;
  day: string;
  weekday: number;
  hour: number | null;
  program: string;
  beltFamily: BeltFamily | null;
  classKey: string;
  classLabel: string;
  confirmed: boolean;
}

interface CountRow {
  key: string;
  label: string;
  sublabel?: string;
  value: number;
  swatch?: string;
}

// ---------------------------------------------------------------------------
// Componentes de apresentação
// ---------------------------------------------------------------------------

const Card: React.FC<{
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, action, className = "", children }) => (
  <section
    className={`bg-surface rounded-xl border border-gray-200 shadow-sm p-5 ${className}`}
  >
    {(title || action) && (
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          {title && (
            <h2 className="font-black text-gray-900 flex items-center gap-2">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
    )}
    {children}
  </section>
);

const StatTile: React.FC<{
  label: string;
  value: string;
  hint?: React.ReactNode;
  accent?: "blue" | "red" | "amber" | "gray";
}> = ({ label, value, hint, accent = "gray" }) => {
  const accentClass = {
    blue: "border-l-[#003087]",
    red: "border-l-[#D10A11]",
    amber: "border-l-amber-500",
    gray: "border-l-gray-300",
  }[accent];
  return (
    <div
      className={`bg-surface rounded-xl border border-gray-200 border-l-4 ${accentClass} shadow-sm px-4 py-3`}
    >
      <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
        {label}
      </div>
      <div className="text-3xl font-black text-gray-900 mt-1 tabular-nums">
        {value}
      </div>
      {hint && <div className="text-xs text-gray-500 mt-1">{hint}</div>}
    </div>
  );
};

const DeltaBadge: React.FC<{ current: number; previous: number }> = ({
  current,
  previous,
}) => {
  if (previous === 0) {
    return current > 0 ? (
      <span className="text-gray-500">sem dados no período anterior</span>
    ) : null;
  }
  const delta = ((current - previous) / previous) * 100;
  const rounded = Math.round(delta);
  if (rounded === 0) {
    return <span className="text-gray-500">igual ao período anterior</span>;
  }
  const up = rounded > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 font-semibold ${
        up ? "text-green-700" : "text-red-700"
      }`}
    >
      {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {up ? "+" : ""}
      {rounded}% vs. período anterior ({formatNumber(previous)})
    </span>
  );
};

/** Barras horizontais com rótulo e valor escritos (lê bem no celular). */
const HorizontalBars: React.FC<{
  rows: CountRow[];
  barColor: string;
  emptyText: string;
  valueSuffix?: (row: CountRow) => string;
  maxRows?: number;
}> = ({ rows, barColor, emptyText, valueSuffix, maxRows }) => {
  const [expanded, setExpanded] = useState(false);
  if (rows.length === 0) {
    return (
      <div className="text-sm text-gray-500 py-6 text-center border border-dashed border-gray-200 rounded-xl">
        {emptyText}
      </div>
    );
  }
  const max = Math.max(...rows.map((r) => r.value), 1);
  const visible =
    maxRows && !expanded ? rows.slice(0, maxRows) : rows;

  return (
    <div>
      <ul className="space-y-2.5">
        {visible.map((row) => (
          <li
            key={row.key}
            title={`${row.label}${row.sublabel ? ` · ${row.sublabel}` : ""}: ${formatNumber(row.value)}`}
          >
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 min-w-0">
                {row.swatch && (
                  <span
                    className="inline-block w-3 h-3 rounded-sm border border-gray-400 shrink-0"
                    style={{ backgroundColor: row.swatch }}
                  />
                )}
                <span className="font-semibold text-gray-800 truncate">
                  {row.label}
                </span>
                {row.sublabel && (
                  <span className="text-xs text-gray-500 whitespace-nowrap">
                    {row.sublabel}
                  </span>
                )}
              </span>
              <span className="text-gray-900 font-bold tabular-nums whitespace-nowrap">
                {formatNumber(row.value)}
                {valueSuffix && (
                  <span className="text-xs font-medium text-gray-500 ml-1">
                    {valueSuffix(row)}
                  </span>
                )}
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max((row.value / max) * 100, 2)}%`,
                  backgroundColor: barColor,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      {maxRows && rows.length > maxRows && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 text-xs font-bold text-[#003087] hover:underline flex items-center gap-1"
        >
          {expanded ? (
            <>
              <ChevronUp size={14} /> Mostrar menos
            </>
          ) : (
            <>
              <ChevronDown size={14} /> Ver todos ({rows.length})
            </>
          )}
        </button>
      )}
    </div>
  );
};

const selectClass =
  "w-full p-2 border border-gray-300 rounded-lg bg-surface text-sm text-gray-900 focus:ring-2 focus:ring-[#003087] focus:outline-none";

const FilterField: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <label className="block min-w-0">
    <span className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
      {label}
    </span>
    {children}
  </label>
);

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

export const AdminReports: React.FC = () => {
  const { students, attendance, classes, loading, refreshData } = useData();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  // Cores dos gráficos (uma série = um tom de azul, mais claro no escuro)
  const chart = {
    bar: isDark ? "#5598e7" : "#1c5cab",
    barToday: isDark ? "#86b6ef" : "#003087",
    grid: isDark ? "#2a3547" : "#e5e7eb",
    tick: isDark ? "#96a1b4" : "#6b7280",
    heatRgb: isDark ? "85,152,231" : "28,92,171",
  };

  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(() => new Date());

  // Filtros
  const [period, setPeriod] = useState<PeriodPreset>("30d");
  const [customStart, setCustomStart] = useState(() =>
    dayKey(addDays(new Date(), -30)),
  );
  const [customEnd, setCustomEnd] = useState(() => dayKey(new Date()));
  const [programFilter, setProgramFilter] = useState("all");
  const [beltFilter, setBeltFilter] = useState<"all" | BeltFamily>("all");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("confirmed");
  const [weekdayFilter, setWeekdayFilter] = useState<number[]>([]);
  const [expandedTodayClass, setExpandedTodayClass] = useState<string | null>(
    null,
  );

  const now = new Date();
  const todayKey = dayKey(now);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshData();
      setLastRefresh(new Date());
    } finally {
      setRefreshing(false);
    }
  };

  // -------------------------------------------------------------------------
  // Base enriquecida: cada presença com aluno, programa, faixa, aula e horário
  // -------------------------------------------------------------------------

  const studentsById = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(String(s.id || s._id), s));
    return map;
  }, [students]);

  const classesById = useMemo(() => {
    const map = new Map<string, (typeof classes)[number]>();
    classes.forEach((c) => map.set(String(c.id || c._id), c));
    return map;
  }, [classes]);

  const getStudentProgram = (student: Student | null): string => {
    if (!student) return "?";
    return calculateProgram(
      student.program as Program,
      student.belt,
      student.degrees || 0,
      student.birthDate,
    );
  };

  const enriched = useMemo<EnrichedAttendance[]>(() => {
    return attendance
      .map((a) => {
        const studentId = getStudentId(a.studentId);
        const student = studentsById.get(studentId) || null;
        const day = getAttendanceDayKey(a.date || "");
        const parsedDay = parseISO(day);
        if (Number.isNaN(parsedDay.getTime())) return null;

        const cls = a.classId ? classesById.get(String(a.classId)) : undefined;
        const isManual = a.classId === MANUAL_CLASS_ID;
        const classKey = isManual
          ? MANUAL_CLASS_ID
          : String(a.classId || `${a.className}|${a.classTime}`);
        const name = cls?.name || a.className || "Aula sem nome";
        const time = cls?.time || a.classTime || "";
        const classLabel = isManual
          ? "Confirmação de grau"
          : `${name}${time ? ` · ${time}` : ""}`;

        return {
          id: String(a.id || a._id),
          studentId,
          student,
          studentName: student?.name?.trim() || "Aluno removido",
          day,
          weekday: parsedDay.getDay(),
          hour: getHour(a),
          program: getStudentProgram(student),
          beltFamily: getBeltFamily(student?.belt),
          classKey,
          classLabel,
          confirmed: !!a.confirmed,
        } satisfies EnrichedAttendance;
      })
      .filter((a): a is EnrichedAttendance => a !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendance, studentsById, classesById]);

  // -------------------------------------------------------------------------
  // HOJE (independe dos filtros)
  // -------------------------------------------------------------------------

  const todayRecords = useMemo(
    () => enriched.filter((a) => a.day === todayKey),
    [enriched, todayKey],
  );

  const todayStats = useMemo(() => {
    const unique = new Set(todayRecords.map((a) => a.studentId));
    const pending = todayRecords.filter((a) => !a.confirmed).length;
    const weekday = now.getDay();

    const scheduled = classes
      .filter(
        (c) =>
          (c.daysOfWeek || []).includes(weekday) &&
          !(c.closedDates || []).includes(todayKey),
      )
      .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

    const byClass = new Map<string, EnrichedAttendance[]>();
    todayRecords.forEach((a) => {
      const list = byClass.get(a.classKey) || [];
      list.push(a);
      byClass.set(a.classKey, list);
    });

    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const rows = scheduled.map((c) => {
      const key = String(c.id || c._id);
      const [h, m] = String(c.time || "0:0").split(":").map(Number);
      const startMinutes = (h || 0) * 60 + (m || 0);
      return {
        key,
        label: c.name,
        time: c.time,
        records: byClass.get(key) || [],
        status:
          currentMinutes < startMinutes
            ? ("upcoming" as const)
            : currentMinutes < startMinutes + 90
              ? ("now" as const)
              : ("done" as const),
      };
    });

    // Check-ins de hoje em aulas que não estão na grade de hoje
    const scheduledKeys = new Set(rows.map((r) => r.key));
    byClass.forEach((records, key) => {
      if (scheduledKeys.has(key)) return;
      rows.push({
        key,
        label: records[0].classLabel,
        time: "",
        records,
        status: "done",
      });
    });

    const programCounts = new Map<string, Set<string>>();
    todayRecords.forEach((a) => {
      const set = programCounts.get(a.program) || new Set<string>();
      set.add(a.studentId);
      programCounts.set(a.program, set);
    });

    return {
      uniqueStudents: unique.size,
      checkIns: todayRecords.length,
      pending,
      scheduledCount: scheduled.length,
      rows,
      programs: PROGRAM_ORDER.filter((p) => programCounts.has(p)).map((p) => ({
        program: p,
        count: programCounts.get(p)!.size,
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayRecords, classes, todayKey]);

  // -------------------------------------------------------------------------
  // Período filtrado
  // -------------------------------------------------------------------------

  const range = useMemo(() => {
    const today = new Date();
    let start: Date;
    let end: Date = today;
    switch (period) {
      case "today":
        start = today;
        break;
      case "yesterday":
        start = addDays(today, -1);
        end = start;
        break;
      case "7d":
        start = addDays(today, -6);
        break;
      case "30d":
        start = addDays(today, -29);
        break;
      case "90d":
        start = addDays(today, -89);
        break;
      case "thisMonth":
        start = startOfMonth(today);
        break;
      case "lastMonth":
        start = startOfMonth(subMonths(today, 1));
        end = endOfMonth(start);
        break;
      case "all": {
        const first = enriched.reduce<string | null>(
          (min, a) => (min === null || a.day < min ? a.day : min),
          null,
        );
        start = first ? parseISO(first) : today;
        break;
      }
      case "custom":
      default: {
        const s = parseISO(customStart);
        const e = parseISO(customEnd);
        start = Number.isNaN(s.getTime()) ? today : s;
        end = Number.isNaN(e.getTime()) ? today : e;
        if (start > end) [start, end] = [end, start];
      }
    }
    const days = differenceInCalendarDays(end, start) + 1;
    const prevEnd = addDays(start, -1);
    const prevStart = addDays(prevEnd, -(days - 1));
    return {
      start: dayKey(start),
      end: dayKey(end),
      days,
      prevStart: dayKey(prevStart),
      prevEnd: dayKey(prevEnd),
    };
  }, [period, customStart, customEnd, enriched]);

  const matchesNonDateFilters = (a: EnrichedAttendance) => {
    if (statusFilter === "confirmed" && !a.confirmed) return false;
    if (statusFilter === "pending" && a.confirmed) return false;
    if (programFilter !== "all" && a.program !== programFilter) return false;
    if (beltFilter !== "all" && a.beltFamily !== beltFilter) return false;
    if (classFilter !== "all" && a.classKey !== classFilter) return false;
    if (weekdayFilter.length > 0 && !weekdayFilter.includes(a.weekday))
      return false;
    return true;
  };

  const filtered = useMemo(
    () =>
      enriched.filter(
        (a) =>
          a.day >= range.start && a.day <= range.end && matchesNonDateFilters(a),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      enriched,
      range,
      statusFilter,
      programFilter,
      beltFilter,
      classFilter,
      weekdayFilter,
    ],
  );

  const previous = useMemo(() => {
    if (period === "all") return null;
    const records = enriched.filter(
      (a) =>
        a.day >= range.prevStart &&
        a.day <= range.prevEnd &&
        matchesNonDateFilters(a),
    );
    return {
      total: records.length,
      unique: new Set(records.map((a) => a.studentId)).size,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    enriched,
    range,
    period,
    statusFilter,
    programFilter,
    beltFilter,
    classFilter,
    weekdayFilter,
  ]);

  // Opções dos selects
  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    classes
      .slice()
      .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
      .forEach((c) =>
        map.set(String(c.id || c._id), `${c.name}${c.time ? ` · ${c.time}` : ""}`),
      );
    enriched.forEach((a) => {
      if (!map.has(a.classKey)) map.set(a.classKey, a.classLabel);
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [classes, enriched]);

  const programOptions = useMemo(() => {
    const present = new Set(students.map((s) => getStudentProgram(s)));
    return PROGRAM_ORDER.filter(
      (p) => p !== "GBK" || present.has("GBK"),
    ).map((p) => ({ value: p, label: PROGRAM_LABELS[p] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students]);

  // -------------------------------------------------------------------------
  // Métricas do período
  // -------------------------------------------------------------------------

  const metrics = useMemo(() => {
    const uniqueStudents = new Set(filtered.map((a) => a.studentId));
    const activeDays = new Set(filtered.map((a) => a.day));
    const sessions = new Set(filtered.map((a) => `${a.day}|${a.classKey}`));

    // Por aula: total, nº de aulas dadas (dias com presença) e média
    const classMap = new Map<
      string,
      { label: string; total: number; days: Set<string> }
    >();
    filtered.forEach((a) => {
      const entry = classMap.get(a.classKey) || {
        label: a.classLabel,
        total: 0,
        days: new Set<string>(),
      };
      entry.total += 1;
      entry.days.add(a.day);
      classMap.set(a.classKey, entry);
    });
    const byClass = Array.from(classMap.entries())
      .map(([key, v]) => ({
        key,
        label: v.label,
        value: v.total,
        sessions: v.days.size,
        average: v.total / v.days.size,
      }))
      .sort((a, b) => b.value - a.value);

    // Por programa: presenças e alunos únicos
    const programMap = new Map<string, { total: number; ids: Set<string> }>();
    filtered.forEach((a) => {
      const entry = programMap.get(a.program) || {
        total: 0,
        ids: new Set<string>(),
      };
      entry.total += 1;
      entry.ids.add(a.studentId);
      programMap.set(a.program, entry);
    });
    const byProgram: (CountRow & { unique: number })[] = [
      ...PROGRAM_ORDER,
      "?",
    ]
      .filter((p) => programMap.has(p))
      .map((p) => ({
        key: p,
        label: PROGRAM_LABELS[p] || "Sem cadastro",
        value: programMap.get(p)!.total,
        unique: programMap.get(p)!.ids.size,
      }));

    // Por faixa
    const beltMap = new Map<string, { total: number; ids: Set<string> }>();
    filtered.forEach((a) => {
      const key = a.beltFamily || "?";
      const entry = beltMap.get(key) || { total: 0, ids: new Set<string>() };
      entry.total += 1;
      entry.ids.add(a.studentId);
      beltMap.set(key, entry);
    });
    const byBelt: (CountRow & { unique: number })[] = BELT_FAMILIES.filter(
      (f) => beltMap.has(f.id),
    ).map((f) => ({
      key: f.id,
      label: f.label,
      swatch: f.hex,
      value: beltMap.get(f.id)!.total,
      unique: beltMap.get(f.id)!.ids.size,
    }));

    // Dia da semana × hora (mapa de calor)
    const heat = new Map<string, number>();
    const hours = new Set<number>();
    const weekdayTotals = new Array(7).fill(0);
    const weekdayDays = Array.from({ length: 7 }, () => new Set<string>());
    filtered.forEach((a) => {
      weekdayTotals[a.weekday] += 1;
      weekdayDays[a.weekday].add(a.day);
      if (a.hour === null) return;
      hours.add(a.hour);
      const key = `${a.weekday}|${a.hour}`;
      heat.set(key, (heat.get(key) || 0) + 1);
    });
    const hourList = Array.from(hours).sort((a, b) => a - b);
    const heatMax = Math.max(0, ...heat.values());

    // Alunos mais frequentes
    const studentMap = new Map<
      string,
      { name: string; program: string; total: number; days: Set<string> }
    >();
    filtered.forEach((a) => {
      const entry = studentMap.get(a.studentId) || {
        name: a.studentName,
        program: a.program,
        total: 0,
        days: new Set<string>(),
      };
      entry.total += 1;
      entry.days.add(a.day);
      studentMap.set(a.studentId, entry);
    });
    const topStudents = Array.from(studentMap.entries())
      .map(([id, v]) => ({ id, ...v, dayCount: v.days.size }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "pt-BR"));

    return {
      total: filtered.length,
      uniqueStudents: uniqueStudents.size,
      uniqueIds: uniqueStudents,
      activeDays: activeDays.size,
      sessions: sessions.size,
      byClass,
      byProgram,
      byBelt,
      heat,
      heatMax,
      hourList,
      weekdayTotals,
      weekdayDays,
      topStudents,
    };
  }, [filtered]);

  // Alunos ativos (dentro do filtro de programa/faixa) que não vieram no período
  const absentStudents = useMemo(() => {
    const lastSeen = new Map<string, string>();
    enriched.forEach((a) => {
      if (!a.confirmed) return;
      const prev = lastSeen.get(a.studentId);
      if (!prev || a.day > prev) lastSeen.set(a.studentId, a.day);
    });

    return students
      .filter((s) => s.active !== false)
      .filter((s) => {
        if (programFilter !== "all" && getStudentProgram(s) !== programFilter)
          return false;
        if (beltFilter !== "all" && getBeltFamily(s.belt) !== beltFilter)
          return false;
        return !metrics.uniqueIds.has(String(s.id || s._id));
      })
      .map((s) => ({
        id: String(s.id || s._id),
        name: s.name,
        program: getStudentProgram(s),
        lastSeen: lastSeen.get(String(s.id || s._id)) || null,
      }))
      .sort((a, b) => {
        if (a.lastSeen === b.lastSeen) return a.name.localeCompare(b.name, "pt-BR");
        if (!a.lastSeen) return 1;
        if (!b.lastSeen) return -1;
        return b.lastSeen.localeCompare(a.lastSeen);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, enriched, metrics.uniqueIds, programFilter, beltFilter]);

  // Série temporal: por hora (1 dia), por dia (até ~2 meses) ou por semana
  const timeline = useMemo(() => {
    if (range.days === 1) {
      const counts = new Map<number, number>();
      filtered.forEach((a) => {
        if (a.hour === null) return;
        counts.set(a.hour, (counts.get(a.hour) || 0) + 1);
      });
      const hours = Array.from(counts.keys()).sort((a, b) => a - b);
      if (hours.length === 0) return { mode: "hour" as const, data: [] };
      const data = [];
      for (let h = hours[0]; h <= hours[hours.length - 1]; h++) {
        data.push({
          key: String(h),
          label: `${String(h).padStart(2, "0")}h`,
          tooltip: `${String(h).padStart(2, "0")}:00 – ${String(h).padStart(2, "0")}:59`,
          value: counts.get(h) || 0,
          isToday: false,
        });
      }
      return { mode: "hour" as const, data };
    }

    const counts = new Map<string, number>();
    if (range.days <= 62) {
      filtered.forEach((a) => counts.set(a.day, (counts.get(a.day) || 0) + 1));
      const data = [];
      for (
        let d = parseISO(range.start);
        dayKey(d) <= range.end;
        d = addDays(d, 1)
      ) {
        const key = dayKey(d);
        data.push({
          key,
          label: format(d, "dd/MM"),
          tooltip: format(d, "EEEE, dd/MM/yyyy", { locale: ptBR }),
          value: counts.get(key) || 0,
          isToday: key === todayKey,
        });
      }
      return { mode: "day" as const, data };
    }

    const weekKey = (key: string) =>
      dayKey(startOfWeek(parseISO(key), { weekStartsOn: 1 }));
    filtered.forEach((a) => {
      const k = weekKey(a.day);
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    const data = [];
    for (
      let d = parseISO(weekKey(range.start));
      dayKey(d) <= range.end;
      d = addDays(d, 7)
    ) {
      const key = dayKey(d);
      data.push({
        key,
        label: format(d, "dd/MM"),
        tooltip: `Semana de ${format(d, "dd/MM")} a ${format(addDays(d, 6), "dd/MM/yyyy")}`,
        value: counts.get(key) || 0,
        isToday: key === weekKey(todayKey),
      });
    }
    return { mode: "week" as const, data };
  }, [filtered, range, todayKey]);

  // Insights automáticos
  const insights = useMemo(() => {
    const list: string[] = [];
    if (metrics.total === 0) return list;

    const bestClass = metrics.byClass
      .filter((c) => c.key !== MANUAL_CLASS_ID && c.sessions >= 1)
      .sort((a, b) => b.average - a.average)[0];
    if (bestClass) {
      list.push(
        `Aula mais cheia: ${bestClass.label}, com média de ${formatNumber(bestClass.average, 1)} alunos por aula (${bestClass.sessions} aula${bestClass.sessions > 1 ? "s" : ""} no período).`,
      );
    }

    const weekdayAverages = metrics.weekdayTotals.map((total, i) => ({
      i,
      avg: metrics.weekdayDays[i].size ? total / metrics.weekdayDays[i].size : 0,
    }));
    const bestDay = weekdayAverages.sort((a, b) => b.avg - a.avg)[0];
    if (bestDay && bestDay.avg > 0) {
      list.push(
        `Dia mais movimentado: ${WEEKDAYS_LONG[bestDay.i]}, com média de ${formatNumber(bestDay.avg, 1)} presenças.`,
      );
    }

    let peak: { key: string; value: number } | null = null;
    metrics.heat.forEach((value, key) => {
      if (!peak || value > peak.value) peak = { key, value };
    });
    if (peak) {
      const [wd, h] = (peak as { key: string }).key.split("|").map(Number);
      list.push(
        `Horário de pico: ${WEEKDAYS_LONG[wd]} às ${String(h).padStart(2, "0")}h (${formatNumber((peak as { value: number }).value)} presenças no período).`,
      );
    }

    if (metrics.uniqueStudents > 0) {
      list.push(
        `Cada aluno veio em média ${formatNumber(metrics.total / metrics.uniqueStudents, 1)} vezes no período.`,
      );
    }

    const topProgram = metrics.byProgram
      .slice()
      .sort((a, b) => b.value - a.value)[0];
    if (topProgram && metrics.byProgram.length > 1) {
      list.push(
        `${topProgram.label} concentra ${Math.round((topProgram.value / metrics.total) * 100)}% das presenças.`,
      );
    }

    if (absentStudents.length > 0) {
      list.push(
        `${absentStudents.length} aluno${absentStudents.length > 1 ? "s" : ""} ativo${absentStudents.length > 1 ? "s" : ""} não ${absentStudents.length > 1 ? "vieram" : "veio"} nenhuma vez no período.`,
      );
    }
    return list;
  }, [metrics, absentStudents]);

  // -------------------------------------------------------------------------
  // Exportar CSV (abre direto no Excel)
  // -------------------------------------------------------------------------

  const exportCsv = () => {
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const header = [
      "Data",
      "Dia",
      "Aula",
      "Aluno",
      "Programa",
      "Faixa",
      "Status",
    ];
    const lines = filtered
      .slice()
      .sort((a, b) => a.day.localeCompare(b.day) || a.classLabel.localeCompare(b.classLabel))
      .map((a) =>
        [
          format(parseISO(a.day), "dd/MM/yyyy"),
          WEEKDAYS_SHORT[a.weekday],
          a.classLabel,
          a.studentName,
          PROGRAM_LABELS[a.program] || a.program,
          BELT_FAMILIES.find((f) => f.id === a.beltFamily)?.label || "",
          a.confirmed ? "Confirmada" : "Pendente",
        ]
          .map(escape)
          .join(";"),
      );
    const csv = "﻿" + [header.join(";"), ...lines].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `presencas_${range.start}_a_${range.end}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    programFilter !== "all" ||
    beltFilter !== "all" ||
    classFilter !== "all" ||
    statusFilter !== "confirmed" ||
    weekdayFilter.length > 0;

  const clearFilters = () => {
    setProgramFilter("all");
    setBeltFilter("all");
    setClassFilter("all");
    setStatusFilter("confirmed");
    setWeekdayFilter([]);
  };

  const rangeLabel =
    range.start === range.end
      ? format(parseISO(range.start), "dd/MM/yyyy")
      : `${format(parseISO(range.start), "dd/MM/yyyy")} a ${format(parseISO(range.end), "dd/MM/yyyy")}`;

  const isInitialLoading = loading && attendance.length === 0;

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin"
            className="text-gray-500 hover:text-[#D10A11] transition-colors"
            title="Voltar ao painel"
          >
            <ArrowLeft size={20} />
          </Link>
          <div className="w-12 h-12 rounded-full bg-[#003087] text-white flex items-center justify-center shrink-0">
            <BarChart3 size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-black text-gray-900">Relatórios</h1>
            <p className="text-sm text-gray-500 capitalize">
              {format(now, "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })}
            </p>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-surface text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          title={`Última atualização: ${format(lastRefresh, "HH:mm")}`}
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          Atualizar
          <span className="text-xs font-normal text-gray-500">
            {format(lastRefresh, "HH:mm")}
          </span>
        </button>
      </div>

      {isInitialLoading ? (
        <div className="p-12 text-center text-gray-500">
          Carregando dados...
        </div>
      ) : (
        <>
          {/* ============================ HOJE ============================ */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatTile
                label="Alunos hoje"
                value={formatNumber(todayStats.uniqueStudents)}
                hint="passaram pela academia"
                accent="red"
              />
              <StatTile
                label="Check-ins hoje"
                value={formatNumber(todayStats.checkIns)}
                hint={
                  todayStats.checkIns > todayStats.uniqueStudents
                    ? "inclui quem fez mais de uma aula"
                    : "uma presença por aula"
                }
                accent="blue"
              />
              <StatTile
                label="Pendentes"
                value={formatNumber(todayStats.pending)}
                hint="aguardando confirmação"
                accent="amber"
              />
              <StatTile
                label="Aulas hoje"
                value={formatNumber(todayStats.scheduledCount)}
                hint={`na grade de ${WEEKDAYS_LONG[now.getDay()]}`}
              />
            </div>

            <Card
              title={
                <>
                  <CalendarDays size={18} className="text-[#D10A11]" />
                  Aulas de hoje
                </>
              }
              subtitle={
                todayStats.programs.length > 0
                  ? todayStats.programs
                      .map(
                        (p) =>
                          `${PROGRAM_LABELS[p.program]}: ${p.count} aluno${p.count > 1 ? "s" : ""}`,
                      )
                      .join(" · ")
                  : "Toque em uma aula para ver quem veio."
              }
            >
              {todayStats.rows.length === 0 ? (
                <div className="text-sm text-gray-500 py-6 text-center border border-dashed border-gray-200 rounded-xl">
                  Nenhuma aula na grade de hoje.
                </div>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {todayStats.rows.map((row) => {
                    const isOpen = expandedTodayClass === row.key;
                    const confirmed = row.records.filter((r) => r.confirmed).length;
                    return (
                      <li key={row.key}>
                        <button
                          onClick={() =>
                            setExpandedTodayClass(isOpen ? null : row.key)
                          }
                          disabled={row.records.length === 0}
                          className="w-full flex items-center justify-between gap-3 py-3 text-left disabled:cursor-default"
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span className="text-sm font-bold text-gray-500 tabular-nums w-12 shrink-0">
                              {row.time || "—"}
                            </span>
                            <span className="font-semibold text-gray-900 truncate">
                              {row.label}
                            </span>
                            {row.status === "now" && (
                              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#D10A11] text-white shrink-0">
                                Agora
                              </span>
                            )}
                            {row.status === "upcoming" && (
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 shrink-0">
                                Em breve
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="text-right">
                              <span className="block text-lg font-black text-gray-900 tabular-nums leading-none">
                                {row.records.length}
                              </span>
                              {row.records.length > confirmed && (
                                <span className="block text-[10px] text-amber-700 font-semibold">
                                  {row.records.length - confirmed} pendente
                                  {row.records.length - confirmed > 1 ? "s" : ""}
                                </span>
                              )}
                            </span>
                            {row.records.length > 0 &&
                              (isOpen ? (
                                <ChevronUp size={16} className="text-gray-400" />
                              ) : (
                                <ChevronDown size={16} className="text-gray-400" />
                              ))}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="pb-3 pl-15 flex flex-wrap gap-1.5">
                            {row.records
                              .slice()
                              .sort((a, b) =>
                                a.studentName.localeCompare(b.studentName, "pt-BR"),
                              )
                              .map((r) => (
                                <Link
                                  key={r.id}
                                  to={`/admin/students/${r.studentId}/card`}
                                  className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                    r.confirmed
                                      ? "bg-gray-50 border-gray-200 text-gray-800 hover:bg-gray-100"
                                      : "bg-amber-50 border-amber-200 text-amber-800"
                                  }`}
                                  title={
                                    r.confirmed
                                      ? `${PROGRAM_LABELS[r.program] || ""}`
                                      : "Check-in pendente"
                                  }
                                >
                                  {r.studentName}
                                </Link>
                              ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          {/* =========================== FILTROS =========================== */}
          <section className="bg-surface rounded-xl border border-gray-200 shadow-sm p-4 space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              <FilterField label="Período">
                <select
                  className={selectClass}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as PeriodPreset)}
                >
                  {PERIOD_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FilterField>
              <FilterField label="Programa">
                <select
                  className={selectClass}
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value)}
                >
                  <option value="all">Todos</option>
                  {programOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FilterField>
              <FilterField label="Faixa">
                <select
                  className={selectClass}
                  value={beltFilter}
                  onChange={(e) =>
                    setBeltFilter(e.target.value as "all" | BeltFamily)
                  }
                >
                  <option value="all">Todas</option>
                  {BELT_FAMILIES.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </FilterField>
              <FilterField label="Aula">
                <select
                  className={selectClass}
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                >
                  <option value="all">Todas</option>
                  {classOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FilterField>
              <FilterField label="Presenças">
                <select
                  className={selectClass}
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as StatusFilter)
                  }
                >
                  <option value="confirmed">Confirmadas</option>
                  <option value="pending">Pendentes</option>
                  <option value="all">Todas</option>
                </select>
              </FilterField>
            </div>

            {period === "custom" && (
              <div className="grid grid-cols-2 gap-3 max-w-md">
                <FilterField label="De">
                  <input
                    type="date"
                    className={selectClass}
                    value={customStart}
                    max={todayKey}
                    onChange={(e) => setCustomStart(e.target.value)}
                  />
                </FilterField>
                <FilterField label="Até">
                  <input
                    type="date"
                    className={selectClass}
                    value={customEnd}
                    max={todayKey}
                    onChange={(e) => setCustomEnd(e.target.value)}
                  />
                </FilterField>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mr-1">
                  Dias
                </span>
                {WEEKDAYS_SHORT.map((label, i) => {
                  const active = weekdayFilter.includes(i);
                  return (
                    <button
                      key={label}
                      onClick={() =>
                        setWeekdayFilter((prev) =>
                          active ? prev.filter((d) => d !== i) : [...prev, i],
                        )
                      }
                      aria-pressed={active}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors ${
                        active
                          ? "bg-[#003087] text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-3">
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="text-xs font-bold text-gray-500 hover:text-[#D10A11]"
                  >
                    Limpar filtros
                  </button>
                )}
                <button
                  onClick={exportCsv}
                  disabled={filtered.length === 0}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#003087] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
                >
                  <Download size={14} />
                  Exportar CSV
                </button>
              </div>
            </div>
            <div className="text-xs text-gray-500">
              Mostrando {rangeLabel} ({range.days} dia{range.days > 1 ? "s" : ""})
            </div>
          </section>

          {/* ========================= INDICADORES ========================= */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile
              label="Presenças"
              value={formatNumber(metrics.total)}
              hint={
                previous && (
                  <DeltaBadge current={metrics.total} previous={previous.total} />
                )
              }
              accent="blue"
            />
            <StatTile
              label="Alunos únicos"
              value={formatNumber(metrics.uniqueStudents)}
              hint={
                previous && (
                  <DeltaBadge
                    current={metrics.uniqueStudents}
                    previous={previous.unique}
                  />
                )
              }
              accent="red"
            />
            <StatTile
              label="Média por dia"
              value={formatNumber(
                metrics.activeDays ? metrics.total / metrics.activeDays : 0,
                1,
              )}
              hint={`em ${metrics.activeDays} dia${metrics.activeDays !== 1 ? "s" : ""} com treino`}
            />
            <StatTile
              label="Média por aula"
              value={formatNumber(
                metrics.sessions ? metrics.total / metrics.sessions : 0,
                1,
              )}
              hint={`${metrics.sessions} aula${metrics.sessions !== 1 ? "s" : ""} com presença`}
            />
          </div>

          {/* Insights */}
          {insights.length > 0 && (
            <Card
              title={
                <>
                  <Lightbulb size={18} className="text-amber-500" />
                  Insights do período
                </>
              }
            >
              <ul className="space-y-2">
                {insights.map((text) => (
                  <li
                    key={text}
                    className="flex gap-2 text-sm text-gray-700 leading-relaxed"
                  >
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#003087] shrink-0" />
                    {text}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Evolução */}
          <Card
            title={
              <>
                <TrendingUp size={18} className="text-[#003087]" />
                {timeline.mode === "hour"
                  ? "Presenças por horário"
                  : timeline.mode === "day"
                    ? "Presenças por dia"
                    : "Presenças por semana"}
              </>
            }
            subtitle={rangeLabel}
          >
            {timeline.data.every((d) => d.value === 0) ? (
              <div className="text-sm text-gray-500 py-10 text-center border border-dashed border-gray-200 rounded-xl">
                Nenhuma presença encontrada com esses filtros.
              </div>
            ) : (
              <div className="h-64 -ml-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={timeline.data}
                    margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke={chart.grid}
                      strokeDasharray="0"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: chart.tick, fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: chart.grid }}
                      interval="preserveStartEnd"
                      minTickGap={16}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: chart.tick, fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={40}
                    />
                    <Tooltip
                      cursor={{ fill: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const p = payload[0].payload as (typeof timeline.data)[number];
                        return (
                          <div className="bg-surface border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-xs">
                            <div className="font-semibold text-gray-700 capitalize">
                              {p.tooltip}
                            </div>
                            <div className="text-gray-900 font-black text-base tabular-nums">
                              {formatNumber(p.value)}{" "}
                              <span className="text-xs font-medium text-gray-500">
                                presença{p.value !== 1 ? "s" : ""}
                              </span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="value"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                      fill={chart.bar}
                      shape={(props: any) => {
                        const { x, y, width, height, payload } = props;
                        if (!height || height <= 0) return <g />;
                        const r = Math.min(4, width / 2, height);
                        return (
                          <path
                            d={`M${x},${y + height} V${y + r} Q${x},${y} ${x + r},${y} H${x + width - r} Q${x + width},${y} ${x + width},${y + r} V${y + height} Z`}
                            fill={payload.isToday ? chart.barToday : chart.bar}
                          />
                        );
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* Por aula + por programa */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card
              title={
                <>
                  <Clock size={18} className="text-[#003087]" />
                  Presenças por aula
                </>
              }
              subtitle="Total no período e média de alunos por aula dada"
            >
              <HorizontalBars
                rows={metrics.byClass.map((c) => ({
                  key: c.key,
                  label: c.label,
                  value: c.value,
                  sublabel: `${c.sessions} aula${c.sessions > 1 ? "s" : ""}`,
                }))}
                barColor={chart.bar}
                emptyText="Nenhuma presença no período."
                valueSuffix={(row) => {
                  const c = metrics.byClass.find((x) => x.key === row.key);
                  return c ? `· média ${formatNumber(c.average, 1)}` : "";
                }}
                maxRows={8}
              />
            </Card>

            <Card
              title={
                <>
                  <Users size={18} className="text-[#003087]" />
                  Por programa
                </>
              }
              subtitle="Presenças e quantos alunos diferentes vieram"
            >
              <HorizontalBars
                rows={metrics.byProgram}
                barColor={chart.bar}
                emptyText="Nenhuma presença no período."
                valueSuffix={(row) => {
                  const p = metrics.byProgram.find((x) => x.key === row.key);
                  return p ? `· ${p.unique} aluno${p.unique > 1 ? "s" : ""}` : "";
                }}
              />
            </Card>
          </div>

          {/* Por faixa + mapa de calor */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card
              title={
                <>
                  <Users size={18} className="text-[#003087]" />
                  Por faixa
                </>
              }
              subtitle="Faixa atual de cada aluno"
            >
              <HorizontalBars
                rows={metrics.byBelt}
                barColor={chart.bar}
                emptyText="Nenhuma presença no período."
                valueSuffix={(row) => {
                  const b = metrics.byBelt.find((x) => x.key === row.key);
                  return b ? `· ${b.unique} aluno${b.unique > 1 ? "s" : ""}` : "";
                }}
              />
            </Card>

            <Card
              title={
                <>
                  <CalendarDays size={18} className="text-[#003087]" />
                  Dia da semana × horário
                </>
              }
              subtitle="Quanto mais forte a cor, mais presenças"
            >
              {metrics.hourList.length === 0 ? (
                <div className="text-sm text-gray-500 py-6 text-center border border-dashed border-gray-200 rounded-xl">
                  Nenhuma presença no período.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-0.5 text-xs">
                    <thead>
                      <tr>
                        <th className="w-10" />
                        {WEEKDAYS_SHORT.map((d) => (
                          <th
                            key={d}
                            className="font-bold text-gray-500 pb-1 text-center"
                          >
                            {d}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {metrics.hourList.map((h) => (
                        <tr key={h}>
                          <td className="font-bold text-gray-500 pr-1 text-right tabular-nums">
                            {String(h).padStart(2, "0")}h
                          </td>
                          {WEEKDAYS_SHORT.map((d, wd) => {
                            const value = metrics.heat.get(`${wd}|${h}`) || 0;
                            const intensity = metrics.heatMax
                              ? value / metrics.heatMax
                              : 0;
                            return (
                              <td
                                key={d}
                                title={`${WEEKDAYS_LONG[wd]} às ${String(h).padStart(2, "0")}h: ${value} presença${value !== 1 ? "s" : ""}`}
                                className={`h-8 min-w-[2.25rem] rounded text-center tabular-nums font-semibold ${
                                  value === 0 ? "bg-gray-50 text-gray-300" : ""
                                }`}
                                style={
                                  value > 0
                                    ? {
                                        backgroundColor: `rgba(${chart.heatRgb}, ${0.15 + intensity * 0.85})`,
                                        color:
                                          intensity > 0.5
                                            ? "#ffffff"
                                            : isDark
                                              ? "#e5e7eb"
                                              : "#111827",
                                      }
                                    : undefined
                                }
                              >
                                {value || "·"}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          {/* Alunos mais frequentes + ausentes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card
              title={
                <>
                  <TrendingUp size={18} className="text-green-600" />
                  Alunos mais frequentes
                </>
              }
              subtitle={`${metrics.topStudents.length} aluno${metrics.topStudents.length !== 1 ? "s" : ""} vieram no período`}
            >
              {metrics.topStudents.length === 0 ? (
                <div className="text-sm text-gray-500 py-6 text-center border border-dashed border-gray-200 rounded-xl">
                  Nenhuma presença no período.
                </div>
              ) : (
                <StudentList
                  items={metrics.topStudents.map((s, index) => ({
                    id: s.id,
                    name: s.name,
                    left: `${index + 1}º`,
                    meta: PROGRAM_LABELS[s.program] || "",
                    right: `${s.total}×`,
                    rightHint:
                      s.dayCount !== s.total ? `${s.dayCount} dias` : undefined,
                  }))}
                />
              )}
            </Card>

            <Card
              title={
                <>
                  <UserX size={18} className="text-[#D10A11]" />
                  Não vieram no período
                </>
              }
              subtitle="Alunos ativos (respeita os filtros de programa e faixa)"
            >
              {absentStudents.length === 0 ? (
                <div className="text-sm text-gray-500 py-6 text-center border border-dashed border-gray-200 rounded-xl">
                  Todos os alunos ativos vieram pelo menos uma vez.
                </div>
              ) : (
                <StudentList
                  items={absentStudents.map((s) => ({
                    id: s.id,
                    name: s.name,
                    meta: PROGRAM_LABELS[s.program] || "",
                    right: s.lastSeen
                      ? format(parseISO(s.lastSeen), "dd/MM/yy")
                      : "nunca",
                    rightHint: s.lastSeen
                      ? `há ${differenceInCalendarDays(now, parseISO(s.lastSeen))} dias`
                      : "sem presença",
                  }))}
                />
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

/** Lista de alunos com rolagem e "ver mais". */
const StudentList: React.FC<{
  items: {
    id: string;
    name: string;
    left?: string;
    meta?: string;
    right: string;
    rightHint?: string;
  }[];
}> = ({ items }) => {
  const [limit, setLimit] = useState(10);
  const visible = items.slice(0, limit);
  return (
    <div>
      <ul className="divide-y divide-gray-100">
        {visible.map((item) => (
          <li key={item.id}>
            <Link
              to={`/admin/students/${item.id}/card`}
              className="flex items-center justify-between gap-3 py-2 hover:bg-gray-50 rounded-md px-1"
            >
              <span className="flex items-center gap-2 min-w-0">
                {item.left && (
                  <span className="text-xs font-black text-gray-400 w-7 shrink-0 tabular-nums">
                    {item.left}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block font-semibold text-gray-900 truncate text-sm">
                    {item.name}
                  </span>
                  {item.meta && (
                    <span className="block text-xs text-gray-500">
                      {item.meta}
                    </span>
                  )}
                </span>
              </span>
              <span className="text-right shrink-0">
                <span className="block text-sm font-black text-gray-900 tabular-nums">
                  {item.right}
                </span>
                {item.rightHint && (
                  <span className="block text-[11px] text-gray-500">
                    {item.rightHint}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > limit && (
        <button
          onClick={() => setLimit((l) => l + 20)}
          className="mt-3 text-xs font-bold text-[#003087] hover:underline flex items-center gap-1"
        >
          <ChevronDown size={14} /> Ver mais ({items.length - limit} restantes)
        </button>
      )}
    </div>
  );
};
