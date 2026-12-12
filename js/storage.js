import { restaurant, seedBookings, statuses, tables } from "../data/demo-data.js";

export const storageKey = "stolik.bookings.v1";
export const sessionKey = "stolik.admin.session";
export const draftKey = "stolik.visitor.draft";

const unavailable = "Хранилище браузера недоступно. Проверьте настройки хранения и повторите попытку.";
const damaged = "Данные бронирований повреждены. Восстановите примеры командой stolikResetDemo() по инструкции в README.";
const cannotSave = "Сохранить изменения не удалось. Освободите место в хранилище браузера или проверьте его настройки.";

function validRecords(records) {
  if (!Array.isArray(records)) return false;
  for (const field of ["id", "token", "number"]) {
    if (new Set(records.map(record => record?.[field])).size !== records.length) return false;
  }
  return records.every(record =>
    record && ["id", "token", "number", "guest", "phone", "createdAt"].every(key =>
      typeof record[key] === "string" && record[key].length > 0) &&
    /^BR-\d+$/.test(record.number) && Number.isFinite(Date.parse(record.createdAt)) &&
    /^\d{4}-\d{2}-\d{2}$/.test(record.date) &&
    new Date(record.date + "T00:00:00Z").toJSON()?.slice(0, 10) === record.date &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(record.time) &&
    restaurant.durations.includes(record.duration) && tables.some(table =>
      table.id === record.table && Number.isInteger(record.guests) && record.guests >= 1 && record.guests <= table.seats) &&
    Object.hasOwn(statuses, record.status) && typeof record.comment === "string" &&
    (record.owner === null || record.owner === "visitor"));
}

export function createStorage(backend = () => window.localStorage) {
  const examples = () => seedBookings.map(record => ({ ...record }));

  function write(records, storage = null) {
    try {
      (storage ?? backend()).setItem(storageKey, JSON.stringify(records));
    } catch {
      throw new Error(cannotSave);
    }
  }

  function read() {
    let storage;
    let raw;
    try {
      storage = backend();
      raw = storage.getItem(storageKey);
    } catch {
      throw new Error(unavailable);
    }
    if (raw === null) {
      const records = examples();
      write(records, storage);
      return records;
    }
    let records;
    try { records = JSON.parse(raw); } catch { throw new Error(damaged); }
    if (!validRecords(records)) throw new Error(damaged);
    return records;
  }

  function snapshot() {
    try {
      return { records: read(), error: "" };
    } catch (error) {
      return { records: [], error: error.message };
    }
  }

  return { read, write, snapshot };
}

export function readSession(key) {
  try { return window.sessionStorage.getItem(key); } catch { return null; }
}

export function writeSession(key, value) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function watchBookings(refresh) {
  window.addEventListener("storage", event => {
    if (event.key === storageKey || event.key === null) refresh();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) refresh();
  });
}

if (typeof window !== "undefined") {
  window.stolikResetDemo = () => {
    window.localStorage.removeItem(storageKey);
    writeSession(sessionKey, null);
    writeSession(draftKey, null);
    window.location.reload();
  };
}
