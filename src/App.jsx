import React, { useEffect, useMemo, useRef, useState } from "react";
import step1InstructionImg from "./12.png";

/**
 * Plan‑Montage MVP (Radiators) — Pure React (no TypeScript)
 * Projects → Rooms → Radiators → Tasks (logistics, marking, mount, connect, pressure)
 */

// ---------------- Constants ----------------
const PHASES = ["logistics", "marking", "mount", "connect", "pressure"];
const PHASE_TITLES = {
  logistics: "Логистика",
  marking: "Разметка",
  mount: "Навес",
  connect: "Подключение",
  pressure: "Опрессовка",
};

let RATE_RUB_PER_NH = 800; // ₽/ч для монтажника (может быть переопределён)
let RATE_RUB_PER_NH_CUSTOMER = 1500; // ₽/ч для заказчика (может быть переопределён)

// Panel radiators catalog (brands and typical sizes)
const PANEL_CATALOG = {
  kermi: {
    title: 'Kermi',
    heights: [300, 400, 500, 600],
    widths: [400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000],
  },
  purmo: {
    title: 'Purmo',
    heights: [300, 450, 500, 600],
    widths: [400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000],
  },
};

// UI titles (RU)
const UI_TITLES = {
  type: { panel: 'Панельный' },
  wall: { brick: 'Кирпич', aerated_concrete: 'Газобетон', concrete: 'Бетон', gkl: 'ГКЛ' },
  brand: { kermi: 'Kermi', purmo: 'Purmo' },
  bottomConn: { straight: 'прямое', angled: 'угловое' },
};

const ROUTE_TITLES = { floor: 'по полу', chase: 'в штробе', ceiling: 'по потолку', wall: 'по стене' };
const ROUTE_OPTIONS = ['floor', 'chase', 'ceiling', 'wall'];
// Нормативы по трассе (на 1 метр, в нормо‑часах) и доп. операции
let ROUTE_PER_M_H = { floor: 0.05, wall: 0.06, ceiling: 0.08, chase: 0.10 };
let ANGLED_EXTRA_H = 0.10; // доп. время на угловое подключение (может быть переопределён)
let CHASE_POCKET_H = 0.20; // штроба/карман под изгиб (может быть переопределён)

// ---------------- Rules / Checklists / Norms ----------------
const RULES = {
  norms: {
    base_hours: { logistics: 0.15, marking: 0.25, mount: 0.5, connect: 0.7, pressure: 0.3 },
    coeffs: {
      wall: { concrete: 1.2, aerated_concrete: 1.15, gkl: 1.1, brick: 1.0 },
      plaster_over_20mm: 1.1,
      long_radiator: 1.15,
      floor_no_elevator_add_per_floor: 0.05,
    },
  },
  instructions: {
    tools: {
      logistics: ["Тележка/ремни", "Мягкие подкладки", "Маркировка/наклейки"],
      marking: ["Лазерный уровень", "Рулетка", "Карандаш/маркер", "Шаблон кронштейнов", "Детектор проводки"],
      mount: ["Перфоратор/дрель", "Сверла/коронки", "Дюбеля/анкера", "Уровень", "Пылеудаление"],
      connect: ["Ключи/моментный", "Лён/фум/герметик", "Арматура/американки"],
      pressure: ["Насос/котёл", "Манометр", "Ключи", "Ветошь"],
    },
    dynamic(phase, r) {
      const out = [];
      if (phase === "marking") {
        out.push("Базовые отступы: низ–пол 100–120 мм, верх–подоконник 80–100 мм, до стены 30–50 мм.");
        if (r.type === "panel") out.push("Панельный: заводские точки подвеса (скобы), мин. 2 кронштейна.");
        else out.push("Секционный/трубчатый: 3 кроншт. до 10 секций, 4 — до 15 секций.");
        if (r.wall === "aerated_concrete") out.push("Газобетон: дюбель Ø14–16 L≥90 мм или химический анкер. Сверление без удара.");
        if (r.wall === "concrete") out.push("Бетон: рамный/клиновой анкер 8–10 мм.");
        if (r.wall === "brick") out.push("Кирпич: дюбель 10×60/80, шуруп 7–8 мм.");
        if (r.wall === "gkl") out.push("ГКЛ: нужны закладные; без них монтаж запрещён.");
        if (r.plaster_mm > 20) out.push("Штукатурка >20 мм: проставки/увеличенные кронштейны.");
        if (r.connection === "bottom") out.push("Нижнее подключение: центры подводок по паспорту (часто 50 мм).");
        if (r.connection === "diagonal") out.push("Диагональ: лучше для L>1400 мм или >12 секций.");
      }
      if (phase === "mount") {
        out.push("Проверить уровень, кол-во кронштейнов по длине/секциям.");
        if (r.wall === "gkl") out.push("ГКЛ: крепить только к закладным.");
      }
      if (phase === "connect") {
        out.push("Установить Маевского сверху; момент затяжки по паспорту.");
        if (r.connection === "diagonal") out.push("Диагональ улучшает равномерность длинных радиаторов.");
      }
      if (phase === "pressure") {
        out.push("Заполнение, развоздушивание, испытательное давление ≥ рабочее×1.5 (если не ограничено паспортом).");
      }
      if (phase === "logistics") {
        out.push("Сверить маркировку/комнаты, осмотр упаковки, перенос на подкладках.");
      }
      return out;
    },
    warnings(phase, r) {
      const w = [];
      if (r.wall === "gkl" && (phase === "mount" || phase === "marking")) w.push("ГКЛ без закладных — монтаж запрещён.");
      return w;
    },
  },
  checklists: {
    logistics: () => [
      { key: "photo_pack", title: "Фото упаковки/шильдика", required: true, type: "photo" },
      { key: "damage_note", title: "Повреждения (описание, если есть)", required: false, type: "text" },
    ],
    marking: () => [
      { key: "gap_floor", title: "Низ–пол ≥100 мм (ввести факт, мм)", required: true, type: "number" },
      { key: "gap_top", title: "Верх–подоконник ≥80 мм (мм)", required: true, type: "number" },
      { key: "gap_wall", title: "До стены 30–50 мм (мм)", required: true, type: "number" },
      { key: "scanned", title: "Проверены скрытые коммуникации (детектор)", required: true, type: "bool" },
      { key: "photo_laser", title: "Фото с лазером и метками", required: true, type: "photo" },
    ],
    mount: () => [
      { key: "brackets", title: "Кол-во кронштейнов соответствует", required: true, type: "number" },
      { key: "level_ok", title: "Плоскость/уровень проверены", required: true, type: "bool" },
      { key: "photo_mount", title: "Фото узлов крепления (крупно)", required: true, type: "photo" },
    ],
    connect: () => [
      { key: "mayevsky", title: "Кран Маевского установлен", required: true, type: "bool" },
      { key: "torque", title: "Момент затяжки (Н·м)", required: false, type: "number" },
      { key: "photo_node", title: "Фото узла подключения", required: true, type: "photo" },
    ],
    pressure: () => [
      { key: "p_work", title: "Рабочее давление (бар)", required: true, type: "number" },
      { key: "p_test", title: "Испытательное давление (бар)", required: true, type: "number" },
      { key: "hold_min", title: "Выдержка (мин)", required: true, type: "number" },
      { key: "photo_gauge_before", title: "Фото манометра ДО", required: true, type: "photo" },
      { key: "photo_gauge_after", title: "Фото манометра ПОСЛЕ", required: true, type: "photo" },
    ],
  },
};

// ---------------- Utils ----------------
const uid = () => Math.random().toString(36).slice(2);
const nowISO = () => new Date().toISOString();
const msToH = (ms) => ms / 1000 / 3600;
const hToHhMm = (h) => {
  const totalMin = Math.round(h * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${hh}ч ${mm}м`;
};
const download = (filename, text) => {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const downloadText = (filename, mimeType, content) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

// ---------------- Remote config (Google Sheets) ----------------
const SHEET_ID = '1tIe22dcLZXxTzT8dGmWs9A6DTx-eONxwscpyHhZPfpQ';
const SHEET_NAME = 'config'; // ожидается лист с колонками: key, value

async function fetchGoogleSheetKeyValues(sheetId, sheetName) {
  try {
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
    const res = await fetch(url, { mode: 'cors' });
    const text = await res.text();
    const start = text.indexOf('setResponse(');
    const end = text.lastIndexOf(')');
    if (start === -1 || end === -1) throw new Error('GViz JSON not found');
    const json = JSON.parse(text.slice(start + 'setResponse('.length, end));
    const rows = json.table?.rows || [];
    const out = {};
    for (const r of rows) {
      const k = r.c?.[0]?.v;
      const v = r.c?.[1]?.v;
      if (!k) continue;
      out[String(k).trim()] = v;
    }
    return out;
  } catch (e) {
    return null;
  }
}

async function fetchGoogleSheetRows(sheetId, sheetName) {
  try {
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
    const res = await fetch(url, { mode: 'cors' });
    const text = await res.text();
    const start = text.indexOf('setResponse(');
    const end = text.lastIndexOf(')');
    if (start === -1 || end === -1) throw new Error('GViz JSON not found');
    const json = JSON.parse(text.slice(start + 'setResponse('.length, end));
    const rows = json.table?.rows || [];
    return rows.map(r => (r.c || []).map(c => (c ? c.v : null)));
  } catch {
    return null;
  }
}

function toNumberMaybe(v) {
  if (v === null || v === undefined) return undefined;
  const num = Number(v);
  return Number.isFinite(num) ? num : undefined;
}

async function applyRemoteConfig() {
  const kv = await fetchGoogleSheetKeyValues(SHEET_ID, SHEET_NAME);
  if (!kv) return;
  // Тариф
  if (toNumberMaybe(kv['rate_rub_per_nh']) !== undefined) RATE_RUB_PER_NH = Number(kv['rate_rub_per_nh']);
  // Базовые часы
  for (const key of ['logistics','marking','mount','connect','pressure']) {
    const v = toNumberMaybe(kv[`base_hours.${key}`]);
    if (v !== undefined) RULES.norms.base_hours[key] = v;
  }
  // Коэффициенты стен
  for (const wall of ['concrete','aerated_concrete','gkl','brick']) {
    const v = toNumberMaybe(kv[`coeff.wall.${wall}`]);
    if (v !== undefined) RULES.norms.coeffs.wall[wall] = v;
  }
  // Прочие коэффициенты/надбавки
  const long = toNumberMaybe(kv['coeff.long_radiator']);
  if (long !== undefined) RULES.norms.coeffs.long_radiator = long;
  const noLift = toNumberMaybe(kv['coeff.floor_no_elevator_add_per_floor']);
  if (noLift !== undefined) RULES.norms.coeffs.floor_no_elevator_add_per_floor = noLift;
  // Трасса на метр
  for (const route of ['floor','wall','ceiling','chase']) {
    const v = toNumberMaybe(kv[`route_per_m_h.${route}`]);
    if (v !== undefined) ROUTE_PER_M_H[route] = v;
  }
  // Доп. операции
  const angled = toNumberMaybe(kv['angled_extra_h']);
  if (angled !== undefined) ANGLED_EXTRA_H = angled;
  const chase = toNumberMaybe(kv['chase_pocket_h']);
  if (chase !== undefined) CHASE_POCKET_H = chase;

  // Попытаться получить ставки из листа normy_radiatory
  const rows = await fetchGoogleSheetRows(SHEET_ID, 'normy_radiatory');
  if (Array.isArray(rows)) {
    for (const r of rows) {
      const name = String(r[0] ?? '').toLowerCase();
      const raw = String(r[1] ?? '');
      const match = raw.replace(/\s+/g, ' ').match(/([0-9]+(?:[\.,][0-9]+)?)/);
      if (!match) continue;
      const value = Number(match[1].replace(',', '.'));
      if (name.includes('стоимость часа') && name.includes('монтаж')) {
        if (Number.isFinite(value)) RATE_RUB_PER_NH = value;
      }
      if (name.includes('стоимость часа') && name.includes('заказ')) {
        if (Number.isFinite(value)) RATE_RUB_PER_NH_CUSTOMER = value;
      }
    }
  }
}

// ---------------- Storage ----------------
const STORAGE_KEY = "plan-montage-project";
const saveProject = (p) => localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
const loadProject = () => {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

function normalizeProject(p) {
  const defaultProgress = { distribute: {}, preassemble: {}, marking: {}, mount: {}, piping: {}, hookup: {}, verify: {} };
  const defaultWorkflow = { started: false, step: 0, progress: defaultProgress };
  const rooms = Array.isArray(p.rooms) ? p.rooms.map((rm) => ({ ...rm, radiators: Array.isArray(rm.radiators) ? rm.radiators : [] })) : [];
  const incoming = p.workflow || {};
  const progress = { ...defaultProgress, ...(incoming.progress || {}) };
  return { ...p, rooms, workflow: { started: incoming.started ?? false, step: incoming.step ?? 0, progress } };
}

// ---------------- Calculations ----------------
function computePlannedHours(r, project) {
  const base = RULES.norms.base_hours;
  const c = RULES.norms.coeffs;
  const referenceWidth = r.size_width || r.length_mm || 0;
  const long = referenceWidth > 1400 || (r.sections || 0) > 12;
  const wallCoeff = (c.wall[r.wall] || 1.0);
  const plasterCoeff = r.plaster_mm > 20 ? c.plaster_over_20mm : 1.0;

  const markingBase = base.marking * wallCoeff * plasterCoeff * (long ? c.long_radiator : 1.0);
  const mount = base.mount * (r.wall === "gkl" ? c.wall.gkl : wallCoeff) * (long ? c.long_radiator : 1.0);

  // Трасса и подключение
  const route = r.route || 'floor';
  const perMeter = ROUTE_PER_M_H[route] ?? 0.05;
  const routeLen = Math.max(0, Number(r.route_length_m || 0));
  const angledExtra = r.bottom_connection === 'angled' ? ANGLED_EXTRA_H : 0;
  const chasePocket = route === 'chase' && r.bottom_connection === 'angled' ? CHASE_POCKET_H : 0;

  const piping = routeLen * perMeter; // прокладка трассы
  const hookup = base.connect + angledExtra; // подключение радиатора
  const connect = piping + hookup; // суммарно для обратной совместимости
  const marking = markingBase + chasePocket; // добавляем время на разметку/штробу кармана
  const pressure = base.pressure;

  const addLog = !project.has_elevator ? (r.floor || 0) * c.floor_no_elevator_add_per_floor : 0;
  const logistics = base.logistics + addLog;

  return { logistics, marking, mount, piping, hookup, connect, pressure };
}

function suggestChase(rad) {
  const width = 80; // мм
  const height = 80; // мм
  const left = Math.max(0, Math.round(((rad.size_width || 600) / 2) - width / 2));
  const fromFloor = 60; // мм от чистого пола
  return { required: true, width_mm: width, height_mm: height, left_offset_mm: left, floor_offset_mm: fromFloor };
}

// Рекомендуемые расстояния точек крепления от центра (мм), симметрично
function computeBracketOffsets(rad) {
  const width = Number(rad?.size_width || 0);
  if (!width || width <= 0) return [];
  const half = width / 2;
  const edgeMargin = 100; // мм от края

  let count;
  if (width <= 1000) count = 2;
  else if (width <= 1400) count = 3;
  else count = 4;

  const offsets = [];
  if (count === 2) {
    const a = Math.round(Math.max(width * 0.25, edgeMargin));
    offsets.push(-a, a);
  } else if (count === 3) {
    const a = Math.round(Math.max(width * 0.33, edgeMargin));
    offsets.push(-a, 0, a);
  } else {
    const a = Math.round(Math.max(width * 0.25, edgeMargin));
    let b = Math.round(Math.max(width * 0.40, a + 60));
    b = Math.min(b, Math.round(half - edgeMargin));
    if (b <= a) b = a + 60;
    b = Math.min(b, Math.round(half - edgeMargin));
    offsets.push(-b, -a, a, b);
  }
  return offsets;
}

// ---------------- App ----------------
export default function App() {
  // force UI tick each second for timers
  const [, forceTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const [project, setProject] = useState(() =>
    normalizeProject(loadProject() || {
      id: uid(),
      name: "Объект A",
      address: "",
      floors: 2,
      has_elevator: false,
      created_at: nowISO(),
      rooms: [{ id: uid(), name: "Помещение", floor: 1, radiators: [] }],
      workflow: {
        started: false,
        step: 0,
        progress: { distribute: {}, preassemble: {}, marking: {}, final_report: false },
      },
    }),
  );

  const [activeRoomId, setActiveRoomId] = useState(null);
  const [activeRadId, setActiveRadId] = useState(null);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomDraft, setRoomDraft] = useState({ name: "", floor: 1 });
  const [roomError, setRoomError] = useState("");
  const [radModalOpen, setRadModalOpen] = useState(false);
  const [radMode, setRadMode] = useState("create"); // create | edit
  const [radRoomId, setRadRoomId] = useState(null);
  const [radEditId, setRadEditId] = useState(null);
  const [radError, setRadError] = useState("");
  const [radDraft, setRadDraft] = useState({
    label: "",
    type: "panel",
    brand: "kermi",
    bottom_connection: "straight", // straight | angled
    size_height: 500,
    size_width: 1000,
    wall: "aerated_concrete",
    route: 'floor',
    route_length_m: 0,
    plaster_enabled: false,
    plaster_mm: 0,
    connection: "side",
    sections: 0,
    length_mm: 1000,
    count: 1,
  });

  const [costsExpanded, setCostsExpanded] = useState(false);
  const [step1InstructionOpen, setStep1InstructionOpen] = useState(false);
  const [planDownloadOpen, setPlanDownloadOpen] = useState(false);

  useEffect(() => saveProject(project), [project]);
  useEffect(() => { applyRemoteConfig(); }, []);

  const activeRoom = useMemo(() => project.rooms.find((r) => r.id === activeRoomId) || null, [project, activeRoomId]);
  const activeRad = useMemo(() => (activeRoom ? activeRoom.radiators.find((r) => r.id === activeRadId) || null : null), [activeRoom, activeRadId]);
  const allRadiators = useMemo(() => project.rooms.flatMap((rm) => rm.radiators), [project.rooms]);
  const workflow = project.workflow;

  const totalRads = useMemo(() => allRadiators.length, [allRadiators]);

  // -------- Handlers --------
  function addRoom() {}
  function submitRoom() {}

  function addRadiator(roomId) {
    const room = project.rooms[0];
    if (!room) return;
    const label = `R${room.radiators.length + 1}`;
    setRadMode("create");
    setRadRoomId(room.id);
    setRadEditId(null);
    setRadError("");
    setRadDraft({ label, type: "panel", brand: "kermi", bottom_connection: "straight", size_height: 500, size_width: 1000, wall: "aerated_concrete", plaster_enabled: false, plaster_mm: 0, connection: "bottom", sections: 0, length_mm: 1000, count: 1 });
    setRadModalOpen(true);
  }

  function openEditRadiator(radiator) {
    setRadMode("edit");
    setRadRoomId(null);
    setRadEditId(radiator.id);
    setRadError("");
    setRadDraft({
      label: radiator.label,
      brand: radiator.brand || 'kermi',
      bottom_connection: radiator.bottom_connection || 'straight',
      size_height: radiator.size_height || 500,
      size_width: radiator.size_width || 1000,
      type: radiator.type,
      wall: radiator.wall,
      plaster_enabled: (radiator.plaster_mm ?? 0) > 0,
      plaster_mm: radiator.plaster_mm ?? 0,
      connection: 'bottom',
      sections: radiator.sections ?? 0,
      length_mm: radiator.length_mm ?? 0,
    });
    setRadModalOpen(true);
  }

  function submitRadiator() {
    const draft = radDraft;
    const normalized = {
      ...draft,
      plaster_mm: draft.plaster_enabled ? (Number(draft.plaster_mm) || 0) : 0,
      sections: Number(draft.sections) || 0,
      length_mm: Number(draft.length_mm) || 0,
      count: Math.max(1, Number(draft.count) || 1),
    };
    if (!draft.label.trim()) { setRadError("Укажите метку радиатора"); return; }
    const validTypes = ["panel", "aluminum", "bimetal", "castiron", "tubular"];
    if (!validTypes.includes(draft.type)) { setRadError("Некорректный тип"); return; }
    const validWalls = ["brick", "aerated_concrete", "concrete", "gkl"];
    if (!validWalls.includes(draft.wall)) { setRadError("Некорректный тип стены"); return; }
    // limit connection to bottom only in this mode
    if (draft.connection !== 'bottom') { setRadError("Сейчас доступно только нижнее подключение"); return; }

    if (radMode === "create") {
      const room = project.rooms.find((r) => r.id === radRoomId);
      if (!room) { setRadError("Комната не найдена"); return; }
    const makeRad = (indexOffset) => {
        const tasks = [];
        const nextIndex = room.radiators.length + indexOffset + 1;
        const labelValue = draft.label.trim() || `R${nextIndex}`;
        const r = {
          id: uid(),
          label: normalized.count > 1 ? `${labelValue}` : labelValue,
          type: draft.type,
          brand: draft.brand,
          bottom_connection: draft.bottom_connection,
          size_height: draft.size_height,
          size_width: draft.size_width,
          wall: draft.wall,
          route: draft.route,
          route_length_m: Number(draft.route_length_m) || 0,
          plaster_mm: normalized.plaster_mm,
          connection: draft.connection,
          sections: normalized.sections || null,
          length_mm: normalized.length_mm || null,
          floor: room.floor,
          tasks,
        };
        return r;
      };
      const newRads = Array.from({ length: normalized.count }, (_, i) => makeRad(i));
      setProject((p) => ({
        ...p,
        rooms: p.rooms.map((rm) => (rm.id === room.id ? { ...rm, radiators: [...rm.radiators, ...newRads] } : rm)),
      }));
      setActiveRoomId(room.id);
      setActiveRadId(newRads[newRads.length - 1].id);
      setRadModalOpen(false);
    } else {
      const update = (p) => ({
        ...p,
        rooms: p.rooms.map((rm) => ({
          ...rm,
          radiators: rm.radiators.map((rad) => {
            if (rad.id !== radEditId) return rad;
            const updated = {
              ...rad,
              label: draft.label.trim(),
              type: draft.type,
              brand: draft.brand,
              bottom_connection: draft.bottom_connection,
              size_height: draft.size_height,
              size_width: draft.size_width,
              wall: draft.wall,
              route: draft.route,
              route_length_m: Number(draft.route_length_m) || 0,
              plaster_mm: normalized.plaster_mm,
              connection: draft.connection,
              sections: normalized.sections || null,
              length_mm: normalized.length_mm || null,
            };
            // no per-radiator tasks in new workflow
            return updated;
          }),
        })),
      });
      setProject(update);
      setRadModalOpen(false);
    }
  }

  function setTaskField(radId, taskId, patch) {
    setProject((p) => ({
      ...p,
      rooms: p.rooms.map((rm) => ({
        ...rm,
        radiators: rm.radiators.map((r) => {
          if (r.id !== radId) return r;
          return { ...r, tasks: r.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) };
        }),
      })),
    }));
  }

  function toggleTimer(rad, task) {
    if (task.timer_running) {
      const add = Date.now() - (task.timer_started_at || Date.now());
      setTaskField(rad.id, task.id, { timer_running: false, actual_ms: task.actual_ms + add, timer_started_at: undefined });
    } else {
      setTaskField(rad.id, task.id, { timer_running: true, timer_started_at: Date.now(), status: "in_progress" });
    }
  }

  function closeTask(rad, task) {
    for (const item of task.checklist) {
      const v = item.value;
      if (item.required) {
        if (item.type === "photo") {
          const ok = task.photos.some((p) => p.tag === item.key);
          if (!ok) return alert(`Требуется фото: ${item.title}`);
        } else if (v === undefined || v === null || v === "" || (item.type === "bool" && v !== true)) {
          return alert(`Заполните обязательный пункт: ${item.title}`);
        }
      }
    }
    if (task.timer_running) toggleTimer(rad, task);
    setTaskField(rad.id, task.id, { status: "done_ok" });

    const idx = PHASES.indexOf(task.phase);
    const nextPhase = PHASES[idx + 1];
    if (!nextPhase) return;
    const next = rad.tasks.find((t) => t.phase === nextPhase);
    if (next) setTaskField(rad.id, next.id, { status: next.status === "new" ? "in_progress" : next.status });
  }

  function setChecklistValue(radId, taskId, key, value) {
    setProject((p) => ({
      ...p,
      rooms: p.rooms.map((rm) => ({
        ...rm,
        radiators: rm.radiators.map((r) => {
          if (r.id !== radId) return r;
          return {
            ...r,
            tasks: r.tasks.map((t) => {
              if (t.id !== taskId) return t;
              return { ...t, checklist: t.checklist.map((c) => (c.key === key ? { ...c, value } : c)) };
            }),
          };
        }),
      })),
    }));
  }

  async function addPhoto(radId, taskId, tag, file) {
    const dataUrl = await fileToDataUrl(file);
    setProject((p) => ({
      ...p,
      rooms: p.rooms.map((rm) => ({
        ...rm,
        radiators: rm.radiators.map((r) => {
          if (r.id !== radId) return r;
          return { ...r, tasks: r.tasks.map((t) => (t.id === taskId ? { ...t, photos: [...t.photos, { id: uid(), dataUrl, tag }] } : t)) };
        }),
      })),
    }));
  }

  function resetAll() {
    if (!confirm("Сбросить все данные? Это удалит все радиаторы и прогресс.")) return;
    const fresh = normalizeProject({
      id: uid(),
      name: "Объект A",
      address: "",
      floors: 2,
      has_elevator: false,
      created_at: nowISO(),
      rooms: [{ id: uid(), name: "Помещение", floor: 1, radiators: [] }],
      workflow: { started: false, step: 0, progress: { distribute: {}, preassemble: {}, marking: {}, final_report: false } },
    });
    saveProject(fresh);
    setProject(fresh);
    setActiveRoomId(null);
    setActiveRadId(null);
  }

  async function downloadCustomerExcel() {
    try {
      const xlsx = await import('xlsx');
      const header = ['Радиатор', 'Логистика', 'Разметка', 'Навес', 'Трасса', 'Подключение', 'Итого, ч', 'Сумма, ₽'];
      const body = allRadiators.map((rad) => {
        const h = computePlannedHours(rad, project);
        const sum = h.logistics + h.marking + h.mount + h.piping + h.hookup;
        const cost = Math.round(sum * RATE_RUB_PER_NH_CUSTOMER);
        return [rad.label, h.logistics, h.marking, h.mount, h.piping, h.hookup, sum, cost];
      });
      const totals = allRadiators.reduce((acc, rad) => {
        const h = computePlannedHours(rad, project);
        acc.logistics += h.logistics; acc.marking += h.marking; acc.mount += h.mount; acc.piping += h.piping; acc.hookup += h.hookup; return acc;
      }, { logistics: 0, marking: 0, mount: 0, piping: 0, hookup: 0 });
      const sum = totals.logistics + totals.marking + totals.mount + totals.piping + totals.hookup;
      const cost = Math.round(sum * RATE_RUB_PER_NH_CUSTOMER);
      const footer = ['Итого', totals.logistics, totals.marking, totals.mount, totals.piping, totals.hookup, sum, cost];

      const aoa = [header, ...body.map(r => [r[0], ...r.slice(1, 7).map(v => Number(v.toFixed ? v.toFixed(2) : v)), r[7]]), footer.map(v => (typeof v === 'number' ? Number(v.toFixed ? v.toFixed(2) : v) : v))];
      const wb = xlsx.utils.book_new();
      const ws = xlsx.utils.aoa_to_sheet(aoa);
      xlsx.utils.book_append_sheet(wb, ws, 'Расчёт');
      const filename = `${project.name || 'project'}_customer.xlsx`;
      xlsx.writeFile(wb, filename);
    } catch (e) {
      alert('Не удалось сформировать Excel.');
    }
  }

  async function downloadInstallerExcel() {
    try {
      const xlsx = await import('xlsx');
      const rate = RATE_RUB_PER_NH;
      const wb = xlsx.utils.book_new();
      // Заголовки и описание (RU)
      const title = `План работ — ${project.name || ''}`.trim();
      const subtitle = `Ставка (монтажник): ${rate.toLocaleString('ru-RU')} ₽/ч • Дата: ${new Date().toLocaleString('ru-RU')}`;
      const info = `Адрес: ${project.address || '—'} • Этажность: ${project.floors} • Лифт: ${project.has_elevator ? 'есть' : 'нет'}`;

      // Радиаторы + стоимость в одной вкладке (детально)
      const header = [
        'Метка', 'Тип', 'Бренд', 'Размер (В×Ш, мм)', 'Стена', 'Штукатурка, мм',
        'Маршрут', 'Длина, м', 'Нижнее подключение', 'Подключение', 'Секции', 'Длина, мм',
        'Логистика, ч', 'Разметка, ч', 'Навес, ч', 'Трасса, ч', 'Подключение, ч', 'Итого, ч', 'Сумма, ₽'
      ];
      const body = allRadiators.map((rad) => {
        const h = computePlannedHours(rad, project);
        const sum = h.logistics + h.marking + h.mount + h.piping + h.hookup;
        const cost = Math.round(sum * rate);
        const sizeText = rad.size_height && rad.size_width ? `${rad.size_height}×${rad.size_width}` : '';
        const typeRu = UI_TITLES.type[rad.type] || rad.type;
        const wallRu = UI_TITLES.wall[rad.wall] || rad.wall;
        const routeRu = ROUTE_TITLES[rad.route] || rad.route;
        const bottomRu = UI_TITLES.bottomConn[rad.bottom_connection] || (rad.bottom_connection || '');
        const connRu = rad.connection === 'bottom' ? 'нижнее' : (rad.connection || '');
        return [
          rad.label,
          typeRu,
          (UI_TITLES.brand || {})[rad.brand] || (rad.brand || ''),
          sizeText,
          wallRu,
          Number(rad.plaster_mm || 0),
          routeRu,
          Number(rad.route_length_m || 0),
          bottomRu,
          connRu,
          Number(rad.sections || 0),
          Number(rad.length_mm || 0),
          Number(h.logistics.toFixed(2)),
          Number(h.marking.toFixed(2)),
          Number(h.mount.toFixed(2)),
          Number(h.piping.toFixed(2)),
          Number(h.hookup.toFixed(2)),
          Number(sum.toFixed(2)),
          cost,
        ];
      });
      const totals = allRadiators.reduce((acc, rad) => {
        const h = computePlannedHours(rad, project);
        acc.logistics += h.logistics; acc.marking += h.marking; acc.mount += h.mount; acc.piping += h.piping; acc.hookup += h.hookup; return acc;
      }, { logistics: 0, marking: 0, mount: 0, piping: 0, hookup: 0 });
      const sum = totals.logistics + totals.marking + totals.mount + totals.piping + totals.hookup;
      const cost = Math.round(sum * rate);
      const footer = ['Итого', '', '', '', '', '', '', '', '', '', '', '', Number(totals.logistics.toFixed(2)), Number(totals.marking.toFixed(2)), Number(totals.mount.toFixed(2)), Number(totals.piping.toFixed(2)), Number(totals.hookup.toFixed(2)), Number(sum.toFixed(2)), cost];
      // Собираем лист: заголовки + пустая строка + таблица
      const aoa = [[title], [subtitle], [info], [], header, ...body, footer];
      const ws = xlsx.utils.aoa_to_sheet(aoa);
      // Мержи для заголовков на всю ширину таблицы
      const lastCol = header.length - 1;
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: lastCol } },
      ];
      // Ширины колонок
      ws['!cols'] = [
        { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 12 },
        { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 12 }, { wch: 8 }, { wch: 10 },
        { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 12 }
      ];
      // Автофильтр по заголовкам
      ws['!autofilter'] = { ref: xlsx.utils.encode_range({ s: { r: 4, c: 0 }, e: { r: 4, c: header.length - 1 } }) };
      xlsx.utils.book_append_sheet(wb, ws, 'Радиаторы');

      const filename = `${project.name || 'project'}_installer.xlsx`;
      xlsx.writeFile(wb, filename);
    } catch (e) {
      alert('Не удалось сформировать Excel.');
    }
  }

  async function downloadPlanExcel(mode) {
    try {
      const xlsx = await import('xlsx');
      const rate = mode === 'customer' ? RATE_RUB_PER_NH_CUSTOMER : RATE_RUB_PER_NH;
      const wb = xlsx.utils.book_new();

      // Лист: Объект
      const projectAoa = [
        ['Объект', project.name],
        ['Адрес', project.address || ''],
        ['Этажность', project.floors],
        ['Лифт', project.has_elevator ? 'есть' : 'нет'],
        ['Ставка, ₽/ч', rate],
        ['Дата', new Date().toLocaleString('ru-RU')],
      ];
      xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(projectAoa), 'Объект');

      // Лист: Радиаторы (детально по времени)
      const header = ['Радиатор', 'Тип', 'Стена', 'Штукатурка, мм', 'Маршрут', 'Длина, м', 'Логистика', 'Разметка', 'Навес', 'Трасса', 'Подключение', 'Итого, ч', 'Сумма, ₽'];
      const body = allRadiators.map((rad) => {
        const h = computePlannedHours(rad, project);
        const sum = h.logistics + h.marking + h.mount + h.piping + h.hookup;
        const cost = Math.round(sum * rate);
        return [
          rad.label,
          rad.type,
          rad.wall,
          rad.plaster_mm || 0,
          ROUTE_TITLES[rad.route] || rad.route,
          Number(rad.route_length_m || 0),
          Number(h.logistics.toFixed(2)),
          Number(h.marking.toFixed(2)),
          Number(h.mount.toFixed(2)),
          Number(h.piping.toFixed(2)),
          Number(h.hookup.toFixed(2)),
          Number(sum.toFixed(2)),
          cost,
        ];
      });
      const totals = allRadiators.reduce((acc, rad) => {
        const h = computePlannedHours(rad, project);
        acc.logistics += h.logistics; acc.marking += h.marking; acc.mount += h.mount; acc.piping += h.piping; acc.hookup += h.hookup; return acc;
      }, { logistics: 0, marking: 0, mount: 0, piping: 0, hookup: 0 });
      const sum = totals.logistics + totals.marking + totals.mount + totals.piping + totals.hookup;
      const cost = Math.round(sum * rate);
      const footer = ['Итого', '', '', '', '', '', Number(totals.logistics.toFixed(2)), Number(totals.marking.toFixed(2)), Number(totals.mount.toFixed(2)), Number(totals.piping.toFixed(2)), Number(totals.hookup.toFixed(2)), Number(sum.toFixed(2)), cost];
      const aoa = [header, ...body, footer];
      xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(aoa), 'Радиаторы');

      xlsx.writeFile(wb, `${project.name || 'project'}_${mode}.xlsx`);
    } catch (e) {
      alert('Не удалось сформировать Excel.');
    }
  }

  async function generatePDF(room) {
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const margin = 40;
      let y = margin;
      const push = (text, bold = false) => {
        doc.setFont(undefined, bold ? "bold" : "normal");
        const lines = doc.splitTextToSize(String(text), 515);
        doc.text(lines, margin, y);
        y += lines.length * 16 + 4;
      };
      push(`Отчёт: ${project.name}`, true);
      push(`Адрес: ${project.address || "—"}`);
      push(`Дата: ${new Date().toLocaleString()}`);
      const rooms = room ? [room] : project.rooms;
      rooms.forEach((rm, rIdx) => {
        if (rIdx > 0) doc.addPage();
        y = margin;
        push(`Комната: ${rm.name} (этаж ${rm.floor})`, true);
        rm.radiators.forEach((rad) => {
          push(`Радиатор ${rad.label}: ${rad.type}, стена ${rad.wall}, штукатурка ${rad.plaster_mm} мм, подключение ${rad.connection}`);
          const plan = computePlannedHours(rad, project);
          push(`План (ч): Логистика ${plan.logistics.toFixed(2)}, Разметка ${plan.marking.toFixed(2)}, Навес ${plan.mount.toFixed(2)}, Подключение ${plan.connect.toFixed(2)}, Опрессовка ${plan.pressure.toFixed(2)}`);
          const factH = msToH(rad.tasks.reduce((a, t) => a + t.actual_ms, 0));
          push(`Факт (ч): ${factH.toFixed(2)}`);
          rad.tasks.forEach((t) => {
            push(`— ${PHASE_TITLES[t.phase]}: статус ${t.status}, план ${t.planned_hours.toFixed(2)} ч, факт ${msToH(t.actual_ms).toFixed(2)} ч`);
            const p = t.photos[0];
            if (p) {
              try { doc.addImage(p.dataUrl, "JPEG", margin, y, 200, 120); y += 128; } catch {}
            }
          });
        });
      });
      doc.save(`${project.name || "project"}_report.pdf`);
    } catch (e) {
      alert("Не удалось сформировать PDF. Проверьте доступность jsPDF.");
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="sticky top-0 z-10 bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="font-bold text-xl">Plan‑Montage • Радиаторы (MVP)</div>
          <div className="ml-auto flex items-center gap-2">
            <button className="px-3 py-1.5 rounded-xl bg-red-600 text-white" onClick={resetAll}>Обновить все</button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-4">
        <Section
          title="Проект"
          right={
            <div className="flex gap-2">
              <button
                className="px-3 py-1 rounded-xl bg-gray-900 text-white"
                onClick={() => {
                  const name = prompt("Название проекта", project.name) || project.name;
                  const address = prompt("Адрес", project.address || "") || project.address || "";
                  const floors = Number(prompt("Этажность", String(project.floors)) || project.floors);
                  const hasElevator = (prompt("Лифт? (y/n)", project.has_elevator ? "y" : "n") || "n").toLowerCase() === "y";
                  setProject((p) => ({ ...p, name, address, floors, has_elevator: hasElevator }));
                }}
              >Редактировать</button>
            </div>
          }
        >
          <div className="flex flex-wrap gap-2 items-center text-sm">
            <Chip>Название: {project.name}</Chip>
            <Chip>Адрес: {project.address || "—"}</Chip>
            <Chip>Этажность: {project.floors}</Chip>
            <Chip>Лифт: {project.has_elevator ? "есть" : "нет"}</Chip>
            <Chip>Комнат: {project.rooms.length}</Chip>
            <Chip>Радиаторов: {totalRads}</Chip>
          </div>
        </Section>

        <Section title="Радиаторы"
          right={<button className="px-3 py-1 rounded-xl bg-gray-900 text-white" onClick={() => addRadiator()}>+ Радиатор</button>}>
            <div className="mb-4 border rounded-2xl p-3 bg-amber-50">
            <div className="font-semibold mb-2">Предварительный план (нормо‑часы и стоимость)</div>
            {allRadiators.length === 0 ? (
              <div className="text-sm text-gray-600">Радиаторы отсутствуют</div>
            ) : (
              <div className="space-y-1 text-sm">
                {allRadiators.map((rad) => {
                  const h = computePlannedHours(rad, project);
                  const sum = h.logistics + h.marking + h.mount + h.piping + h.hookup; // без опрессовки
                  const costInstaller = Math.round(sum * RATE_RUB_PER_NH);
                  const costCustomer = Math.round(sum * RATE_RUB_PER_NH_CUSTOMER);
                  return (
                    <div key={rad.id} className="flex flex-wrap items-center gap-2">
                      <Chip>{rad.label}</Chip>
                      <Chip>итого: {sum.toFixed(2)} ч</Chip>
                      <Chip>логистика {h.logistics.toFixed(2)}</Chip>
                      <Chip>разметка {h.marking.toFixed(2)}</Chip>
                      <Chip>навес {h.mount.toFixed(2)}</Chip>
                        <Chip>трасса {h.piping.toFixed(2)}</Chip>
                        <Chip>подключение {h.hookup.toFixed(2)}</Chip>
                      <Chip className="bg-emerald-100 text-emerald-700">монтажник ~ {costInstaller.toLocaleString('ru-RU')} ₽</Chip>
                      <Chip className="bg-blue-100 text-blue-700">заказчик ~ {costCustomer.toLocaleString('ru-RU')} ₽</Chip>
                    </div>
                  );
                })}
                <div className="mt-2 font-medium">
                  {(() => {
                    const totals = allRadiators.reduce((acc, rad) => {
                      const h = computePlannedHours(rad, project);
                      acc.h += h.logistics + h.marking + h.mount + h.piping + h.hookup; // без опрессовки
                      return acc;
                    }, { h: 0 });
                    const costInstaller = Math.round(totals.h * RATE_RUB_PER_NH);
                    const costCustomer = Math.round(totals.h * RATE_RUB_PER_NH_CUSTOMER);
                    return `Сумма по объекту: ${totals.h.toFixed(2)} ч • монтажник ~ ${costInstaller.toLocaleString('ru-RU')} ₽ • заказчик ~ ${costCustomer.toLocaleString('ru-RU')} ₽`;
                  })()}
                </div>
                <div className="mt-3">
                  <button className="text-sm text-blue-600 hover:underline" onClick={() => setCostsExpanded(v => !v)}>
                    {costsExpanded ? 'Скрыть таблицы стоимости' : 'Показать таблицы стоимости'}
                  </button>
                  {costsExpanded && (
                    <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                      <div className="border rounded-lg p-2 bg-white overflow-auto">
                        <div className="font-medium mb-1">Стоимость для монтажника (₽/ч: {RATE_RUB_PER_NH.toLocaleString('ru-RU')})</div>
                        <div className="mb-2">
                          <button className="px-2 py-1 rounded-lg bg-gray-900 text-white text-xs" onClick={downloadInstallerExcel}>Скачать Excel</button>
                        </div>
                        <table className="w-full text-left text-xs min-w-[720px]">
                          <thead>
                            <tr className="text-gray-600">
                              <th className="py-1 pr-2">Радиатор</th>
                              <th className="py-1 pr-2">Логистика</th>
                              <th className="py-1 pr-2">Разметка</th>
                              <th className="py-1 pr-2">Навес</th>
                              <th className="py-1 pr-2">Трасса</th>
                              <th className="py-1 pr-2">Подключение</th>
                              <th className="py-1 pr-2">Итого, ч</th>
                              <th className="py-1">Сумма, ₽</th>
                            </tr>
                          </thead>
                          <tbody>
                            {allRadiators.map((rad) => {
                              const h = computePlannedHours(rad, project);
                              const sum = h.logistics + h.marking + h.mount + h.piping + h.hookup;
                              const cost = Math.round(sum * RATE_RUB_PER_NH);
                              return (
                                <tr key={rad.id}>
                                  <td className="py-0.5 pr-2">{rad.label}</td>
                                  <td className="py-0.5 pr-2">{h.logistics.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{h.marking.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{h.mount.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{h.piping.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{h.hookup.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{sum.toFixed(2)}</td>
                                  <td className="py-0.5">{cost.toLocaleString('ru-RU')}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            {(() => {
                              const totals = allRadiators.reduce((acc, rad) => {
                                const h = computePlannedHours(rad, project);
                                acc.logistics += h.logistics; acc.marking += h.marking; acc.mount += h.mount; acc.piping += h.piping; acc.hookup += h.hookup; return acc;
                              }, { logistics: 0, marking: 0, mount: 0, piping: 0, hookup: 0 });
                              const sum = totals.logistics + totals.marking + totals.mount + totals.piping + totals.hookup;
                              const cost = Math.round(sum * RATE_RUB_PER_NH);
                              return (
                                <tr className="font-medium border-t">
                                  <td className="py-1 pr-2">Итого</td>
                                  <td className="py-1 pr-2">{totals.logistics.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{totals.marking.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{totals.mount.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{totals.piping.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{totals.hookup.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{sum.toFixed(2)}</td>
                                  <td className="py-1">{cost.toLocaleString('ru-RU')}</td>
                                </tr>
                              );
                            })()}
                          </tfoot>
                        </table>
                      </div>
                      <div className="border rounded-lg p-2 bg-white overflow-auto">
                        <div className="font-medium mb-1">Стоимость для заказчика (₽/ч: {RATE_RUB_PER_NH_CUSTOMER.toLocaleString('ru-RU')})</div>
                        <div className="mb-2">
                          <button className="px-2 py-1 rounded-lg bg-blue-600 text-white text-xs" onClick={downloadCustomerExcel}>Скачать Excel</button>
                        </div>
                        <table className="w-full text-left text-xs min-w-[720px]">
                          <thead>
                            <tr className="text-gray-600">
                              <th className="py-1 pr-2">Радиатор</th>
                              <th className="py-1 pr-2">Логистика</th>
                              <th className="py-1 pr-2">Разметка</th>
                              <th className="py-1 pr-2">Навес</th>
                              <th className="py-1 pr-2">Трасса</th>
                              <th className="py-1 pr-2">Подключение</th>
                              <th className="py-1 pr-2">Итого, ч</th>
                              <th className="py-1">Сумма, ₽</th>
                            </tr>
                          </thead>
                          <tbody>
                            {allRadiators.map((rad) => {
                              const h = computePlannedHours(rad, project);
                              const sum = h.logistics + h.marking + h.mount + h.piping + h.hookup;
                              const cost = Math.round(sum * RATE_RUB_PER_NH_CUSTOMER);
                              return (
                                <tr key={rad.id}>
                                  <td className="py-0.5 pr-2">{rad.label}</td>
                                  <td className="py-0.5 pr-2">{h.logistics.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{h.marking.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{h.mount.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{h.piping.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{h.hookup.toFixed(2)}</td>
                                  <td className="py-0.5 pr-2">{sum.toFixed(2)}</td>
                                  <td className="py-0.5">{cost.toLocaleString('ru-RU')}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            {(() => {
                              const totals = allRadiators.reduce((acc, rad) => {
                                const h = computePlannedHours(rad, project);
                                acc.logistics += h.logistics; acc.marking += h.marking; acc.mount += h.mount; acc.piping += h.piping; acc.hookup += h.hookup; return acc;
                              }, { logistics: 0, marking: 0, mount: 0, piping: 0, hookup: 0 });
                              const sum = totals.logistics + totals.marking + totals.mount + totals.piping + totals.hookup;
                              const cost = Math.round(sum * RATE_RUB_PER_NH_CUSTOMER);
                              return (
                                <tr className="font-medium border-t">
                                  <td className="py-1 pr-2">Итого</td>
                                  <td className="py-1 pr-2">{totals.logistics.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{totals.marking.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{totals.mount.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{totals.piping.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{totals.hookup.toFixed(2)}</td>
                                  <td className="py-1 pr-2">{sum.toFixed(2)}</td>
                                  <td className="py-1">{cost.toLocaleString('ru-RU')}</td>
                                </tr>
                              );
                            })()}
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          {totalRads === 0 ? (
            <div className="text-sm text-gray-500">Пока нет радиаторов.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {allRadiators.map((rad) => (
                <RadiatorCard
                  key={rad.id}
                  project={project}
                  room={{ name: 'Помещение' }}
                  radiator={rad}
                  onUpdate={(r) => {
                    setProject((p) => ({
                      ...p,
                      rooms: p.rooms.map((rm) => ({
                        ...rm,
                        radiators: r.__delete__
                          ? rm.radiators.filter((x) => x.id !== r.id)
                          : rm.radiators.map((x) => (x.id === r.id ? r : x)),
                      })),
                    }));
                    if (r.__delete__) {
                      if (activeRadId === r.id) setActiveRadId(null);
                    }
                  }}
                  onEditRadiator={openEditRadiator}
                />
              ))}
            </div>
          )}
        </Section>

        <Section
          title="Процесс монтажа"
          right={!workflow.started ? (
            <button
              className="px-3 py-1 rounded-xl bg-emerald-600 text-white"
              onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, started: true, step: 1 } }))}
            >Запустить</button>
          ) : null}
        >
          {!workflow.started ? (
            <div className="text-sm text-gray-600">Добавьте все комнаты и радиаторы, затем нажмите «Запустить».</div>
          ) : (
            <div className="space-y-3">
              {/* Предварительный план удалён здесь, оставлен только в секции Радиаторы */}
              <WorkflowStep
                index={1}
                active={workflow.step === 1}
                title="Разнести все радиаторы по местам"
                description="Подтвердите, что все радиаторы перенесены на свои позиции на объекте."
                done={Object.keys(workflow.progress.distribute).length === totalRads && totalRads > 0}
              >
                <div className="mb-2 text-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <button className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setStep1InstructionOpen(true)}>📄 Инструкция</button>
                  </div>
                  <div className="mt-2 font-medium">Действия:</div>
                  <ol className="list-decimal ml-5 space-y-1">
                    <li>Откройте спецификацию/план и сверьте маркировку на упаковке радиатора с назначенной комнатой.</li>
                    <li>Убедитесь, что упаковка целая: без вмятин, порезов и следов влаги.</li>
                    <li>Подготовьте место размещения: уложите мягкие подкладки, чтобы исключить контакт с грязным или влажным полом.</li>
                    <li>Перенесите радиатор с помощью тележки или ремней (для тяжёлых моделей).</li>
                    <li>Поставьте радиатор на позицию, указанную в плане, без вскрытия упаковки.</li>
                  </ol>
                  <div className="mt-3 font-medium">Контроль качества:</div>
                  <ul className="list-disc ml-5 space-y-1">
                    <li>Маркировка совпадает с планом</li>
                    <li>Упаковка без повреждений</li>
                    <li>Радиатор стоит на подкладках, не соприкасается с грязным/влажным полом</li>
                  </ul>
                  <div className="mt-2 text-xs text-red-600">Норма времени: {RULES.norms.base_hours.logistics.toFixed(2)} ч/шт • Инструменты: {RULES.instructions.tools.logistics.join(', ')}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allRadiators.map((rad) => (
                    <button
                      key={rad.id}
                      className={`px-2 py-1 rounded-lg text-xs ${workflow.progress.distribute[rad.id] ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100'}`}
                      onClick={() => setProject((p) => ({
                        ...p,
                        workflow: {
                          ...p.workflow,
                          progress: {
                            ...p.workflow.progress,
                            distribute: { ...p.workflow.progress.distribute, [rad.id]: !p.workflow.progress.distribute[rad.id] }
                          }
                        }
                      }))}
                    >{rad.label}</button>
                  ))}
                </div>
                <div className="flex justify-end">
                  <button
                    className="px-3 py-1.5 rounded-xl bg-blue-600 text-white disabled:opacity-50"
                    disabled={!(Object.keys(workflow.progress.distribute).length === totalRads && totalRads > 0)}
                    onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, step: 2 } }))}
                  >Далее</button>
                </div>
              </WorkflowStep>

              <WorkflowStep
                index={2}
                active={workflow.step === 2}
                title="Подготовка радиатора к установке"
                done={Object.keys(workflow.progress.preassemble).length === totalRads && totalRads > 0}
              >
                <div className="mb-2 text-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <button className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setStep1InstructionOpen(true)}>📄 Инструкция</button>
                  </div>
                  <div className="mb-2">Цель: для каждого радиатора подготовить и накрутить арматуру/комплектующие согласно спецификации.</div>
                  <div className="font-medium">Действия:</div>
                  <ol className="list-decimal ml-5 space-y-1">
                    <li>Вскройте упаковку только в местах установки арматуры и креплений, не снимая защиту с основной поверхности радиатора.</li>
                    <li>Установите воздухоотводчик (кран Маевского) в верхней точке, соблюдая ориентацию по паспорту.</li>
                    <li>Накрутите арматуру (узел нижнего подключения, заглушки) с применением уплотнительных EPDM-колец или комплектных уплотнителей.</li>
                    <li>Используйте момент затяжки согласно паспорту изделия, избегая повреждения резьбовых соединений.</li>
                    <li>Извлеките крепления радиатора из упаковки и подготовьте их к монтажу.</li>
                  </ol>
                  <div className="mt-2 text-xs text-gray-700">Примечание: при радиаторах с нижним подключением крепления обычно находятся внутри упаковки — проверьте комплектность до начала монтажа.</div>
                  <div className="mt-3 font-medium">Контроль качества:</div>
                  <ul className="list-disc ml-5 space-y-1">
                    <li>Все элементы соответствуют спецификации</li>
                    <li>Установлен кран Маевского в верхней точке</li>
                    <li>Момент затяжки соответствует паспортным требованиям</li>
                    <li>Крепления извлечены и проверены на комплектность</li>
                  </ul>
                  <div className="mt-2 text-xs text-red-600">Норма времени: 0.20 ч/шт • Инструменты: {RULES.instructions.tools.connect.join(', ')}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allRadiators.map((rad) => (
                    <button
                      key={rad.id}
                      className={`px-2 py-1 rounded-lg text-xs ${workflow.progress.preassemble[rad.id] ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100'}`}
                      onClick={() => setProject((p) => ({
                        ...p,
                        workflow: {
                          ...p.workflow,
                          progress: {
                            ...p.workflow.progress,
                            preassemble: { ...p.workflow.progress.preassemble, [rad.id]: !p.workflow.progress.preassemble[rad.id] }
                          }
                        }
                      }))}
                    >{rad.label}</button>
                  ))}
                </div>
                <div className="flex justify-end">
                  <button
                    className="px-3 py-1.5 rounded-xl bg-blue-600 text-white disabled:opacity-50"
                    disabled={!(Object.keys(workflow.progress.preassemble).length === totalRads && totalRads > 0)}
                    onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, step: 3 } }))}
                  >Далее</button>
                </div>
              </WorkflowStep>

              <WorkflowStep
                index={3}
                active={workflow.step === 3}
                title="Разметить и установить крепления для всех радиаторов"
                description="Пройдите по всем радиаторам и выполните разметку мест крепления. И установите крепления."
                done={Object.keys(workflow.progress.marking).length === totalRads && totalRads > 0}
              >
                <div className="mb-2 text-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <button className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setStep1InstructionOpen(true)}>📄 Инструкция</button>
                  </div>
                  <div className="font-medium mb-1">Инструкция</div>
                  {allRadiators.length === 0 ? (
                    <div className="text-gray-500">Нет радиаторов</div>
                  ) : (
                    <div className="space-y-2">
                      {allRadiators.map((rad) => (
                        <div key={rad.id} className="border rounded-lg p-2">
                          <div className="text-sm font-medium mb-1">{rad.label}</div>
                          <ul className="list-disc ml-5 text-sm">
                            {RULES.instructions.dynamic('marking', rad).map((t, i) => (<li key={i}>{t}</li>))}
                          </ul>
                          {(() => {
                            const offsets = computeBracketOffsets(rad);
                            if (offsets.length === 0) return null;
                            return (
                              <div className="mt-2 bg-blue-50 rounded p-2 text-xs text-blue-800">
                                Рекомендуемые точки крепления от центра: {offsets.map((o)=>`${o} мм`).join(' / ')}
                              </div>
                            );
                          })()}
                          {rad.plaster_mm > 0 && (
                            <div className="mt-2 bg-amber-50 rounded p-2 text-sm">
                              {(() => {
                                const spacerMm = Math.max(0, (rad.plaster_mm || 0) - 10);
                                return `Установить крепления с отступом от стены при помощи проставок ≈ ${spacerMm} мм (на 10 мм меньше, чем штукатурка ${rad.plaster_mm} мм).`;
                              })()}
                            </div>
                          )}
                          {rad.bottom_connection === 'angled' && (
                            <div className="mt-2 bg-amber-50 rounded p-2 text-sm">
                              <div className="font-medium">Штроба под изгиб подводящих труб</div>
                              {(() => {
                                const s = suggestChase(rad);
                                return (
                                  <div className="text-xs text-gray-700">
                                    Рекомендуемые размеры: ширина {s.width_mm} мм, высота {s.height_mm} мм. Расположение: по центру радиатора (смещение от левого края ≈ {s.left_offset_mm} мм), нижний край на {s.floor_offset_mm} мм от чистого пола.
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                          {RULES.instructions.warnings('marking', rad).length > 0 && (
                            <div className="mt-1 text-xs text-red-600">
                              {RULES.instructions.warnings('marking', rad).map((w, i) => (<div key={i}>⚠ {w}</div>))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 text-xs text-red-600">Норма времени: {RULES.norms.base_hours.marking.toFixed(2)} ч/шт • Инструменты: {RULES.instructions.tools.marking.join(', ')}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allRadiators.map((rad) => (
                    <button
                      key={rad.id}
                      className={`px-2 py-1 rounded-lg text-xs ${workflow.progress.marking[rad.id] ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100'}`}
                      onClick={() => setProject((p) => ({
                        ...p,
                        workflow: {
                          ...p.workflow,
                          progress: {
                            ...p.workflow.progress,
                            marking: { ...p.workflow.progress.marking, [rad.id]: !p.workflow.progress.marking[rad.id] }
                          }
                        }
                      }))}
                    >{rad.label}</button>
                  ))}
                </div>
                <div className="flex justify-end">
                  <button
                    className="px-3 py-1.5 rounded-xl bg-blue-600 text-white disabled:opacity-50"
                    disabled={!(Object.keys(workflow.progress.marking).length === totalRads && totalRads > 0)}
                    onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, step: 4 } }))}
                  >Далее</button>
                </div>
              </WorkflowStep>

              <WorkflowStep
                index={4}
                active={workflow.step === 4}
                title="Навес радиаторов на кронштейны"
                description="Установите радиаторы на кронштейны согласно разметке, проверьте фиксацию."
                done={Object.keys(workflow.progress.mount || {}).length === totalRads && totalRads > 0}
              >
                <div className="mb-2 text-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <button className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setStep1InstructionOpen(true)}>📄 Инструкция</button>
                  </div>
                  <div className="mt-2 text-xs text-red-600">Норма времени: {RULES.norms.base_hours.mount.toFixed(2)} ч/шт • Инструменты: {RULES.instructions.tools.mount.join(', ')}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allRadiators.map((rad) => (
                    <button key={rad.id}
                      className={`px-2 py-1 rounded-lg text-xs ${(workflow.progress.mount||{})[rad.id] ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100'}`}
                      onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, progress: { ...p.workflow.progress, mount: { ...(p.workflow.progress.mount||{}), [rad.id]: !((p.workflow.progress.mount||{})[rad.id]) } } } }))}
                    >{rad.label}</button>
                  ))}
                </div>
                <div className="flex justify-end mt-2">
                  <button className="px-3 py-1.5 rounded-xl bg-blue-600 text-white disabled:opacity-50"
                    disabled={!(Object.keys(workflow.progress.mount || {}).length === totalRads && totalRads > 0)}
                    onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, step: 5 } }))}
                  >Далее</button>
                </div>
              </WorkflowStep>

              <WorkflowStep
                index={5}
                active={workflow.step === 5}
                title="Прокладка трубопроводов в теплоизоляции с креплением"
                description="Проложите подводящие трубопроводы в изоляции с креплением по выбранному маршруту."
                done={Object.keys(workflow.progress.piping || {}).length === totalRads && totalRads > 0}
              >
                <div className="mb-2 text-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <button className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setStep1InstructionOpen(true)}>📄 Инструкция</button>
                  </div>
                  <div className="font-medium mb-1">Инструкция (общие правила)</div>
                  <ol className="list-decimal ml-5 space-y-1">
                    <li>Нарежьте трубу длиной, указанной в проекте: для каждого радиатора ниже показано «2 шт × L м» (в карточке указана общая длина).</li>
                    <li>Концы труб перед натяжкой теплоизоляции защитить клейкой лентой или колпачками. Оденьте на трубы теплоизоляцию по всей длине: красную — для подачи, синюю — для обратки. Трубки теплоизоляции должны быть без натяжки, чтобы материал не сжимал трубу и не терял теплоизоляционные свойства. Стыки теплоизоляции должны быть плотными и проклеенными ПВХ-лентой по периметру.</li>
                    <li>Прокладку магистралей необходимо производить по полу и потолку параллельно архитектурным линиям, по стенам — строго горизонтально и вертикально.</li>
                    <li>
                      <div className="font-medium">Правила монтажа:</div>
                      <div className="mt-1 font-medium">Выбор крепежа</div>
                      <ul className="list-disc ml-5 space-y-1">
                        <li>Оцинкованная перфолента шириной 15–20 мм, толщиной 0,8–1 мм — универсальный вариант для фиксации труб в изоляции.</li>
                        <li>Газовый монтажный пистолет с подходящими гвоздями и шайбами — для быстрого крепления к бетону, стяжке или металлу.</li>
                        <li>Перфоратор с дюбель-гвоздями или анкерами — для крепления в бетон, кирпич или газобетон при отсутствии газового пистолета.</li>
                      </ul>
                      <div className="mt-1 font-medium">Подготовка и защита теплоизоляции</div>
                      <ul className="list-disc ml-5 space-y-1">
                        <li>В местах прижима трубы крепежом обернуть изоляцию тканевой или ПВХ-лентой, шире зоны контакта на 30–50 мм.</li>
                        <li>Это предотвращает повреждение изоляции от вибраций и температурных расширений.</li>
                      </ul>
                      <div className="mt-1 font-medium">Варианты крепления к полу</div>
                      <ul className="list-disc ml-5 space-y-1">
                        <li>С перфолентой и перфоратором: концы перфоленты закрепить к полу через дюбель и саморез с шайбой 6×40/60 мм (бетон/стяжка).</li>
                        <li>С перфолентой и газовым пистолетом: использовать специальные гвозди с шайбой, крепить напрямую в твёрдое основание без предварительного сверления.</li>
                        <li>При креплении в мягкие основания (газобетон) — применять дюбели для ячеистых бетонов.</li>
                      </ul>
                      <div className="mt-1 font-medium">Фиксация трубы</div>
                      <ul className="list-disc ml-5 space-y-1">
                        <li>Изогнуть перфоленту в дугу по диаметру трубы с изоляцией.</li>
                        <li>Установить поверх защитной ленты, закрепить с двух сторон.</li>
                        <li>Не затягивать до упора — оставить зазор 1–2 мм для теплового удлинения.</li>
                      </ul>
                      <div className="mt-1 font-medium">Шаг крепления</div>
                      <ul className="list-disc ml-5 space-y-1">
                        <li>Прямые участки: не реже чем через 1,0 м.</li>
                        <li>Изгибы: не далее 150 мм от начала и конца поворота.</li>
                        <li>Возле арматуры и проходов через стены — обязательное дополнительное крепление.</li>
                      </ul>
                      <div className="mt-1 font-medium">Согласование с нормами</div>
                      <ul className="list-disc ml-5 space-y-1">
                        <li>Подбирать шаг и тип крепежа согласно проекту, действующим нормам и паспортам материалов.</li>
                      </ul>
                      <div className="mt-1 font-medium">Контроль качества</div>
                      <ul className="list-disc ml-5 space-y-1">
                        <li>Крепёж установлен ровно, без перекосов и люфта.</li>
                        <li>Перфолента оцинкованная, без заусенцев.</li>
                        <li>Между крепежом и изоляцией — защитная лента.</li>
                        <li>Изоляция не повреждена, нет сжатия или заломов.</li>
                        <li>Шаг и тип крепления соответствуют проекту и нормам.</li>
                      </ul>
                    </li>
                  </ol>

                  <div className="font-medium mt-2 mb-1">Индивидуально по радиатору (с учётом маршрута)</div>
                  {allRadiators.length === 0 ? (
                    <div className="text-gray-500">Нет радиаторов</div>
                  ) : (
                    <div className="space-y-2">
                      {allRadiators.map((rad) => (
                        <div key={rad.id} className="border rounded-lg p-2">
                          <div className="text-sm font-medium mb-1">{rad.label} — маршрут: {ROUTE_TITLES[rad.route] || rad.route}</div>
                          {(() => {
                            const totalM = Number(rad.route_length_m || 0);
                            if (!Number.isFinite(totalM) || totalM <= 0) return null;
                            const perPiece = Math.round((totalM / 2) * 100) / 100;
                            return (
                              <div className="mb-1 text-xs text-gray-700">Заготовки: 2 шт × {perPiece} м (общая {totalM} м)</div>
                            );
                          })()}
                          <ul className="list-disc ml-5 text-sm space-y-1">
                            {rad.route === 'floor' && (
                              <>
                                <li>Крепление к основанию через клипсы/хомуты с шагом 1.0–1.2 м.</li>
                                <li>Повороты и выходы к радиатору фиксировать дополнительно.</li>
                              </>
                            )}
                            {rad.route === 'wall' && (
                              <>
                                <li>Клипсы/скобы по стене с шагом 0.8–1.0 м, проверять плоскость и вертикаль.</li>
                                <li>Изоляцию не прорезать крепежом, применять промежуточные прокладки.</li>
                              </>
                            )}
                            {rad.route === 'ceiling' && (
                              <>
                                <li>Подвесы/анкера с шагом 1.0–1.5 м, учесть провис и температурные деформации.</li>
                                <li>Участки над проходами защитить от механических повреждений.</li>
                              </>
                            )}
                            {rad.route === 'chase' && (
                              <>
                                <li>Штроба по разметке: ширина/глубина под изоляцию, края не скалывать.</li>
                                <li>Уложить трубу в изоляции, проверить укладку, после испытаний заделать.</li>
                              </>
                            )}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 text-xs text-red-600">Норма времени: {computePlannedHours({ route: 'floor', bottom_connection: 'straight' }, project).piping.toFixed(2)} ч/шт (зависит от маршрута и длины) • Инструменты: {RULES.instructions.tools.connect.join(', ')}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allRadiators.map((rad) => (
                    <button key={rad.id}
                      className={`px-2 py-1 rounded-lg text-xs ${(workflow.progress.piping||{})[rad.id] ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100'}`}
                      onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, progress: { ...p.workflow.progress, piping: { ...(p.workflow.progress.piping||{}), [rad.id]: !((p.workflow.progress.piping||{})[rad.id]) } } } }))}
                    >{rad.label}</button>
                  ))}
                </div>
                <div className="flex justify-end mt-2">
                  <button className="px-3 py-1.5 rounded-xl bg-blue-600 text-white disabled:opacity-50"
                    disabled={!(Object.keys(workflow.progress.piping || {}).length === totalRads && totalRads > 0)}
                    onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, step: 6 } }))}
                  >Далее</button>
                </div>
              </WorkflowStep>

              <WorkflowStep
                index={6}
                active={workflow.step === 6}
                title="Подключение трубопроводов к радиатору"
                description="Подключите трубопроводы к нижним патрубкам (прямое/угловое), установите прокладки, затяжку по моменту."
                done={Object.keys(workflow.progress.hookup || {}).length === totalRads && totalRads > 0}
              >
                <div className="mb-2 text-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <button className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setStep1InstructionOpen(true)}>📄 Инструкция</button>
                  </div>
                  <div className="mt-2 text-xs text-red-600">Норма времени: {RULES.norms.base_hours.connect.toFixed(2)} ч/шт • Инструменты: {RULES.instructions.tools.connect.join(', ')}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allRadiators.map((rad) => (
                    <button key={rad.id}
                      className={`px-2 py-1 rounded-lg text-xs ${(workflow.progress.hookup||{})[rad.id] ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100'}`}
                      onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, progress: { ...p.workflow.progress, hookup: { ...(p.workflow.progress.hookup||{}), [rad.id]: !((p.workflow.progress.hookup||{})[rad.id]) } } } }))}
                    >{rad.label}</button>
                  ))}
                </div>
                <div className="flex justify-end mt-2">
                  <button className="px-3 py-1.5 rounded-xl bg-blue-600 text-white disabled:opacity-50"
                    disabled={!(Object.keys(workflow.progress.hookup || {}).length === totalRads && totalRads > 0)}
                    onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, step: 7 } }))}
                  >Далее</button>
                </div>
              </WorkflowStep>

              <WorkflowStep
                index={7}
                active={workflow.step === 7}
                title="Сверка установки радиатора"
                description="Проверьте: положение по оси окна, высоту от чистого пола, горизонт, визуально трубопроводы. Испытания и запуск — в другом плане."
                done={Object.keys(workflow.progress.verify || {}).length === totalRads && totalRads > 0}
              >
                <div className="mb-2 text-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <button className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setStep1InstructionOpen(true)}>📄 Инструкция</button>
                  </div>
                  <div>Для фиксации можно добавить фото радиатора крупно и уровня.</div>
                  <div className="mt-2 text-xs text-red-600">Норма времени: {RULES.norms.base_hours.pressure.toFixed(2)} ч/шт • Инструменты: {RULES.instructions.tools.pressure.join(', ')}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allRadiators.map((rad) => (
                    <button key={rad.id}
                      className={`px-2 py-1 rounded-lg text-xs ${(workflow.progress.verify||{})[rad.id] ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100'}`}
                      onClick={() => setProject((p) => ({ ...p, workflow: { ...p.workflow, progress: { ...p.workflow.progress, verify: { ...(p.workflow.progress.verify||{}), [rad.id]: !((p.workflow.progress.verify||{})[rad.id]) } } } }))}
                    >{rad.label}</button>
                  ))}
                </div>
              </WorkflowStep>
            </div>
          )}
        </Section>
      </main>
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setRoomModalOpen(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-5">
            <div className="text-lg font-semibold mb-3">Новая комната</div>
            <form onSubmit={(e) => { e.preventDefault(); submitRoom(); }} className="space-y-3">
              <div>
                <label className="block text-sm text-gray-600 mb-1">Название</label>
                <input
                  autoFocus
                  type="text"
                  className="w-full border rounded-xl px-3 py-2"
                  value={roomDraft.name}
                  onChange={(e) => setRoomDraft((d) => ({ ...d, name: e.target.value }))}
                  placeholder="Например: Гостиная"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">Этаж</label>
                <input
                  type="number"
                  className="w-full border rounded-xl px-3 py-2"
                  value={roomDraft.floor}
                  onChange={(e) => setRoomDraft((d) => ({ ...d, floor: Number(e.target.value) }))}
                  placeholder="1"
                />
              </div>
              {roomError && <div className="text-sm text-red-600">{roomError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="px-3 py-1.5 rounded-xl bg-gray-200" onClick={() => setRoomModalOpen(false)}>Отмена</button>
                <button type="submit" className="px-3 py-1.5 rounded-xl bg-gray-900 text-white">Добавить</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {planDownloadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setPlanDownloadOpen(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4 p-4">
            <div className="text-lg font-semibold mb-3">Скачать план</div>
            <div className="space-y-2">
              <button className="w-full px-3 py-2 rounded-lg bg-gray-900 text-white" onClick={() => { setPlanDownloadOpen(false); downloadPlanExcel('installer'); }}>Для монтажника</button>
              <button className="w-full px-3 py-2 rounded-lg bg-blue-600 text-white" onClick={() => { setPlanDownloadOpen(false); downloadPlanExcel('customer'); }}>Для заказчика</button>
              <button className="w-full px-3 py-2 rounded-lg bg-gray-200" onClick={() => setPlanDownloadOpen(false)}>Отмена</button>
            </div>
          </div>
        </div>
      )}
      {step1InstructionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setStep1InstructionOpen(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-3xl mx-4 p-3">
            <div className="flex items-center mb-2">
              <div className="font-semibold">Инструкция — Шаг 1</div>
              <button className="ml-auto px-2 py-1 rounded-lg bg-gray-200" onClick={() => setStep1InstructionOpen(false)}>Закрыть</button>
            </div>
            <div className="max-h-[70vh] overflow-auto">
              <img src={step1InstructionImg} alt="Инструкция — Шаг 1" className="w-full h-auto rounded" />
            </div>
          </div>
        </div>
      )}
      {radModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setRadModalOpen(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-xl mx-4 p-5">
            <div className="text-lg font-semibold mb-3">{radMode === "create" ? "Новый радиатор" : "Редактирование радиатора"}</div>
            <form onSubmit={(e) => { e.preventDefault(); submitRadiator(); }} className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block text-sm text-gray-600 mb-1">Метка</label>
                <input type="text" className="w-full border rounded-xl px-3 py-2" value={radDraft.label} onChange={(e) => setRadDraft((d) => ({ ...d, label: e.target.value }))} />
              </div>
              {null}
              <div>
                <label className="block text-sm text-gray-600 mb-1">Тип</label>
                <select className="w-full border rounded-xl px-3 py-2" value={radDraft.type} onChange={(e) => setRadDraft((d) => ({ ...d, type: e.target.value }))}>
                  <option value="panel">Панельный</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">Стена</label>
                <select className="w-full border rounded-xl px-3 py-2" value={radDraft.wall} onChange={(e) => setRadDraft((d) => ({ ...d, wall: e.target.value }))}>
                  <option value="brick">Кирпич</option>
                  <option value="aerated_concrete">Газобетон</option>
                  <option value="concrete">Бетон</option>
                  <option value="gkl">ГКЛ (с закладными)</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm text-gray-600 mb-1">Штукатурка</label>
                <div className="flex items-center gap-3">
                  <Toggle checked={!!radDraft.plaster_enabled} onChange={(v) => setRadDraft((d) => ({ ...d, plaster_enabled: v }))} />
                  <input
                    type="number"
                    className="border rounded-xl px-3 py-2 w-32 disabled:opacity-50"
                    value={radDraft.plaster_mm}
                    onChange={(e) => setRadDraft((d) => ({ ...d, plaster_mm: Number(e.target.value) }))}
                    disabled={!radDraft.plaster_enabled}
                    placeholder="мм"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">Подключение</label>
                <select className="w-full border rounded-xl px-3 py-2" value={radDraft.bottom_connection} onChange={(e) => setRadDraft((d) => ({ ...d, bottom_connection: e.target.value, connection: 'bottom' }))}>
                  <option value="straight">Нижнее прямое</option>
                  <option value="angled">Нижнее угловое</option>
                </select>
              </div>
              {radDraft.type === 'panel' && (
                <>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Бренд</label>
                    <select className="w-full border rounded-xl px-3 py-2" value={radDraft.brand} onChange={(e) => {
                      const brand = e.target.value;
                      const cat = PANEL_CATALOG[brand];
                      setRadDraft((d) => ({ ...d, brand, size_height: cat.heights[0], size_width: cat.widths[2] }))
                    }}>
                      <option value="kermi">Kermi</option>
                      <option value="purmo">Purmo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Высота (мм)</label>
                    <select className="w-full border rounded-xl px-3 py-2" value={radDraft.size_height} onChange={(e) => setRadDraft((d) => ({ ...d, size_height: Number(e.target.value) }))}>
                      {PANEL_CATALOG[radDraft.brand].heights.map((h) => (<option key={h} value={h}>{h}</option>))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Ширина (мм)</label>
                    <select className="w-full border rounded-xl px-3 py-2" value={radDraft.size_width} onChange={(e) => setRadDraft((d) => ({ ...d, size_width: Number(e.target.value) }))}>
                      {PANEL_CATALOG[radDraft.brand].widths.map((w) => (<option key={w} value={w}>{w}</option>))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Подводящие</label>
                    <select className="w-full border rounded-xl px-3 py-2" value={radDraft.route} onChange={(e) => setRadDraft((d) => ({ ...d, route: e.target.value }))}>
                      {ROUTE_OPTIONS.map((r) => (<option key={r} value={r}>{ROUTE_TITLES[r]}</option>))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Длина подводящих (м)</label>
                    <input type="number" min="0" step="0.1" className="w-full border rounded-xl px-3 py-2" value={radDraft.route_length_m} onChange={(e) => setRadDraft((d) => ({ ...d, route_length_m: Number(e.target.value) }))} />
                  </div>
                </>
              )}
              {radError && <div className="md:col-span-2 text-sm text-red-600">{radError}</div>}
              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" className="px-3 py-1.5 rounded-xl bg-gray-200" onClick={() => setRadModalOpen(false)}>Отмена</button>
                <button type="submit" className="px-3 py-1.5 rounded-xl bg-gray-900 text-white">{radMode === "create" ? "Добавить" : "Сохранить"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setRoomModalOpen(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-5">
            <div className="text-lg font-semibold mb-3">Новая комната</div>
            <form onSubmit={(e) => { e.preventDefault(); submitRoom(); }} className="space-y-3">
              <div>
                <label className="block text-sm text-gray-600 mb-1">Название</label>
                <input
                  autoFocus
                  type="text"
                  className="w-full border rounded-xl px-3 py-2"
                  value={roomDraft.name}
                  onChange={(e) => setRoomDraft((d) => ({ ...d, name: e.target.value }))}
                  placeholder="Например: Гостиная"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">Этаж</label>
                <input
                  type="number"
                  className="w-full border rounded-xl px-3 py-2"
                  value={roomDraft.floor}
                  onChange={(e) => setRoomDraft((d) => ({ ...d, floor: Number(e.target.value) }))}
                  placeholder="1"
                />
              </div>
              {roomError && <div className="text-sm text-red-600">{roomError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="px-3 py-1.5 rounded-xl bg-gray-200" onClick={() => setRoomModalOpen(false)}>Отмена</button>
                <button type="submit" className="px-3 py-1.5 rounded-xl bg-gray-900 text-white">Добавить</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Reusable UI ----------------
function Section({ title, right, children }) {
  return (
    <div className="bg-white rounded-2xl shadow p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </div>
  );
}

function Chip({ children, className = "" }) {
  return <span className={`px-2 py-0.5 rounded-full text-xs bg-gray-100 ${className}`}>{children}</span>;
}

function AttrBadge({ label, value }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white/80 backdrop-blur px-2.5 py-1.5 shadow-sm">
      <span className="text-[11px] leading-none text-gray-500">{label}</span>
      <span className="text-xs leading-none font-medium text-gray-900">{value}</span>
    </div>
  );
}

function WorkflowStep({ index, active, title, description, done, children }) {
  const [expanded, setExpanded] = useState(!!active);
  useEffect(() => { if (active) setExpanded(true); }, [active]);
  return (
    <div className={`border rounded-2xl p-3 ${active ? 'ring-2 ring-gray-900' : ''}`}>
      <div className="flex items-center gap-2 mb-1">
        <div className="font-semibold">Шаг {index}. {title}</div>
        {done && <Chip className="bg-emerald-100 text-emerald-700">готово</Chip>}
        {!active && !done && <Chip className="bg-gray-100">ожидание</Chip>}
        {active && !done && <Chip className="bg-blue-100 text-blue-700">в работе</Chip>}
        {!active && (
          <button
            className="ml-auto text-xs text-blue-600 hover:underline"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Скрыть' : 'Показать'}
          </button>
        )}
      </div>
      {(active || expanded) && (
        <>
          {description && <div className="text-sm text-gray-600 mb-2">{description}</div>}
          {children}
        </>
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  const map = { new: "bg-gray-200", in_progress: "bg-blue-200", done_ok: "bg-emerald-200", done_warn: "bg-amber-200", blocked: "bg-red-200" };
  const title = { new: "Не начат", in_progress: "В работе", done_ok: "ОК", done_warn: "ОК с зам.", blocked: "Блокировано" };
  return <Chip className={map[status]}>{title[status]}</Chip>;
}

function ChecklistControl({ item, photos, onChange, onPhoto }) {
  const inputRef = useRef(null);
  if (item.type === "bool") {
    return (
      <label className="inline-flex items-center gap-2">
        <input type="checkbox" checked={!!item.value} onChange={(e) => onChange(e.target.checked)} />
        <span>Да</span>
      </label>
    );
  }
  if (item.type === "number") {
    return <input type="number" className="w-full border rounded-lg px-2 py-1" value={item.value ?? ""} onChange={(e) => onChange(Number(e.target.value))} />;
  }
  if (item.type === "text") {
    return <input type="text" className="w-full border rounded-lg px-2 py-1" value={item.value ?? ""} onChange={(e) => onChange(e.target.value)} />;
  }
  if (item.type === "photo") {
    const have = photos.some((p) => p.tag === item.key);
    return (
      <div className="flex items-center gap-2">
        <button className="px-2 py-1 rounded-lg bg-gray-200" onClick={() => inputRef.current?.click()}>{have ? "Заменить фото" : "Загрузить фото"}</button>
        {have && <span className="text-xs text-emerald-700">Фото добавлено</span>}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPhoto(f); }} />
      </div>
    );
  }
  return null;
}

function RadiatorCard({ project, room, radiator, onUpdate, onEditRadiator }) {
  return (
    <div className="rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <div className="font-semibold text-sm">{radiator.label}</div>
        <div className="ml-auto flex gap-2 shrink-0">
          <button className="px-2 py-1 rounded-lg bg-gray-200" onClick={() => onEditRadiator(radiator)}>Редактировать</button>
          <button
            className="px-2 py-1 rounded-lg bg-red-100 text-red-700"
            onClick={() => {
              if (!confirm(`Удалить радиатор ${radiator.label}?`)) return;
              onUpdate({ ...radiator, __delete__: true });
            }}
          >Удалить</button>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <AttrBadge label="Тип" value={UI_TITLES.type[radiator.type] || radiator.type} />
        <AttrBadge label="Стена" value={UI_TITLES.wall[radiator.wall] || radiator.wall} />
        <AttrBadge label="Штукатурка" value={radiator.plaster_mm > 0 ? `${radiator.plaster_mm} мм` : 'нет'} />
        {radiator.type === 'panel' ? (
          <>
            <AttrBadge label="Бренд" value={UI_TITLES.brand[radiator.brand] || radiator.brand} />
            <AttrBadge label="Размер" value={`${radiator.size_height}×${radiator.size_width}`} />
            <AttrBadge label="Подводящие" value={`${ROUTE_TITLES[radiator.route] || '—'}${(radiator.route_length_m||0)>0 ? `, ${radiator.route_length_m} м` : ''}`} />
            <AttrBadge label="Нижнее" value={UI_TITLES.bottomConn[radiator.bottom_connection]} />
          </>
        ) : (radiator.length_mm ? <AttrBadge label="Длина" value={`${radiator.length_mm} мм`} /> : null)}
        <AttrBadge label="Подключение" value="нижнее" />
      </div>
    </div>
  );
}

// ---------------- Helpers ----------------
function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-gray-300'}`}
      aria-pressed={checked}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : 'translate-x-1'}`} />
    </button>
  );
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}


