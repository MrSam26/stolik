import { restaurant, tables } from "../data/demo-data.js";
import { createStorage } from "./storage.js";

const minute = 60_000;
const day = 24 * 60 * minute;
const occupies = new Set(["confirmed", "arrived", "completed"]);
const dateInMoscow = new Intl.DateTimeFormat("sv-SE", {
  timeZone: restaurant.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
});

export const findTable = id => tables.find(table => table.id === Number(id));
export const restaurantDate = time => dateInMoscow.format(time);
export const addDays = (date, days) => new Date(Date.parse(date + "T00:00:00Z") + days * day).toISOString().slice(0, 10);
export const validDate = date => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  new Date(date + "T00:00:00Z").toJSON()?.slice(0, 10) === date;
export const minutesOf = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const timeLabel = minutes => String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");

export function bookingWindow(now) {
  const first = restaurantDate(now);
  return [first, addDays(first, restaurant.horizonDays - 1)];
}

export function visitInterval(visit) {
  const start = Date.parse(visit.date + "T" + visit.time + ":00" + restaurant.offset);
  const end = start + visit.duration * 60 * minute;
  return { start, end, blockedUntil: end + restaurant.preparationMinutes * minute };
}

export function overlaps(first, second) {
  return first.start < second.blockedUntil && second.start < first.blockedUntil;
}

export function blockingBookings(records, visit, excludedId) {
  const interval = visitInterval(visit);
  return records.filter(record => record.id !== excludedId && occupies.has(record.status) &&
    record.date === visit.date && overlaps(interval, visitInterval(record)));
}

export function startTimes(date, duration, now = -Infinity) {
  const slots = [];
  const latest = minutesOf(restaurant.closes) - duration * 60 - restaurant.preparationMinutes;
  for (let minutes = minutesOf(restaurant.opens); minutes <= latest; minutes += restaurant.stepMinutes) {
    const time = timeLabel(minutes);
    if (visitInterval({ date, time, duration }).start > now) slots.push(time);
  }
  return slots;
}

export function visitError(visit, now) {
  const [first, last] = bookingWindow(now);
  if (!validDate(visit.date) || visit.date < first || visit.date > last) return "Выберите дату в доступном диапазоне.";
  if (!restaurant.durations.includes(visit.duration)) return "Выберите длительность от 1 до 3 часов.";
  if (!Number.isInteger(visit.guests) || visit.guests < 1) return "Укажите количество гостей.";
  if (!startTimes(visit.date, visit.duration).includes(visit.time)) return "Выберите время с шагом в 30 минут в пределах часов работы с учётом подготовки столика.";
  if (visitInterval(visit).start <= now) return "Выберите время позже текущего.";
  return "";
}

export function validPhone(value) {
  return typeof value === "string" && /^\+?[78][\d\s()-]*$/.test(value.trim()) && value.replace(/\D/g, "").length === 11;
}

export function bookingActions(booking, role, now) {
  const { start } = visitInterval(booking);
  const confirmed = booking.status === "confirmed";
  return {
    edit: confirmed && now < start,
    cancel: confirmed && (role === "admin" || now < start),
    arrived: role === "admin" && confirmed && now >= start,
    "no-show": role === "admin" && confirmed && now >= start + restaurant.lateMinutes * minute,
    completed: role === "admin" && booking.status === "arrived",
  };
}

function uniqueId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, "0")).join("");
}

export function createBookingService(store = createStorage(), now = Date.now) {
  function current(records, id) {
    const record = records.find(booking => booking.id === id);
    if (!record) throw new Error("Бронирование не найдено.");
    return record;
  }

  function save(input, { role, id, token } = {}) {
    const time = now();
    const { date, duration, guests, table, time: start } = input;
    const visit = { date, duration, guests, table, time: start };
    const error = visitError(visit, time);
    if (error) throw new Error(error);
    const option = findTable(table);
    if (!option) throw new Error("Сначала выберите столик.");
    if (option.seats < guests) throw new Error("У столика недостаточно мест.");
    const guest = input.guest?.trim();
    const phone = input.phone?.trim();
    const comment = input.comment?.trim() ?? "";
    if (!guest) throw new Error("Введите имя гостя.");
    if (!validPhone(phone)) throw new Error("Введите корректный номер телефона.");
    if (comment.length > 200) throw new Error("Комментарий должен содержать не более 200 символов.");

    const records = store.read();
    const original = id ? current(records, id) : null;
    if (original && ((role !== "admin" && original.token !== token) || !bookingActions(original, role, time).edit)) {
      throw new Error("Эту бронь больше нельзя изменить.");
    }
    if (blockingBookings(records, visit, id).some(record => record.table === table)) {
      const conflict = new Error("Столик уже занят на это время. Выберите другой столик или интервал.");
      conflict.code = "conflict";
      throw conflict;
    }
    const serial = records.reduce((highest, record) => Math.max(highest, Number(record.number.slice(3))), 431) + 1;
    const record = {
      ...(original ?? {
        id: uniqueId(), token: uniqueId(), number: "BR-" + String(serial).padStart(5, "0"),
        owner: role === "admin" ? null : "visitor", createdAt: new Date(time).toISOString(), status: "confirmed",
      }),
      ...visit, guest, phone, comment,
    };
    store.write(original ? records.map(item => item.id === id ? record : item) : [...records, record]);
    return record;
  }

  function changeStatus(id, status, { role, token } = {}) {
    const records = store.read();
    const booking = current(records, id);
    if (role !== "admin" && booking.token !== token) throw new Error("Бронирование не найдено.");
    if (booking.status === "cancelled" && status === "cancelled") return booking;
    const action = status === "cancelled" ? "cancel" : status;
    if (!["cancelled", "arrived", "completed", "no-show"].includes(status) || !bookingActions(booking, role, now())[action]) {
      throw new Error("Это действие сейчас недоступно.");
    }
    const updated = { ...booking, status };
    store.write(records.map(record => record.id === id ? updated : record));
    return updated;
  }

  return { snapshot: store.snapshot, save, changeStatus };
}
