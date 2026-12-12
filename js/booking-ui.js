import { restaurant, tables, previewNow, previewTimes, previewDurations, seedBookings } from "../data/demo-data.js";
import { addDays, bookingWindow, findTable, startTimes, validDate } from "./booking-service.js";
import { dateOptions, dateParts, fullDate } from "./visit-format.js";

export const params = new URLSearchParams(location.search);
export const demo = params.get("demo");
export const states = ["before", "current", "arrived", "completed", "cancelled", "no-show"];
export const preview = ["layout", "list", "unavailable", "empty", "phone-error", "cancel", "menu", "capacity-error", "capacity-fixed"].includes(demo) ||
  states.includes(params.get("state"));
export const now = preview ? () => previewNow : Date.now;
export const durations = preview ? previewDurations : restaurant.durations;
export const visitKeys = ["date", "time", "duration", "guests", "table"];
export const previewMessage = "Это демонстрационный пример. Изменения можно сохранить в обычном режиме.";
export const maxGuests = Math.max(...tables.map(table => table.seats));

export function datesForBooking(extra = []) {
  const [first, last] = bookingWindow(now());
  const options = new Map(dateOptions(first, last));
  for (const date of extra) {
    if (validDate(date) && !options.has(date)) options.set(date, fullDate(date));
  }
  return [...options].sort(([a], [b]) => a.localeCompare(b));
}

export function defaultVisit(duration = 2) {
  let [date] = bookingWindow(now());
  if (!startTimes(date, duration, now()).length) date = addDays(date, 1);
  return { date, time: startTimes(date, duration, now())[0], duration, guests: 2, table: null };
}

export function timesForVisit(visit, future = true) {
  return preview ? previewTimes : startTimes(visit.date, visit.duration, future ? now() : -Infinity);
}

export function readVisit(base, dates = datesForBooking()) {
  const visit = Object.fromEntries(visitKeys.map(key => [key, base[key]]));
  if (dates.some(([date]) => date === params.get("date"))) visit.date = params.get("date");
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(params.get("time"))) visit.time = params.get("time");
  if (durations.includes(Number(params.get("duration")))) visit.duration = Number(params.get("duration"));
  const guests = Number(params.get("guests"));
  if (Number.isInteger(guests) && guests >= 1 && guests <= maxGuests) visit.guests = guests;
  if (findTable(params.get("table"))) visit.table = Number(params.get("table"));
  return visit;
}

export function setDateRange(node, dates) {
  if (!node || !dates.length || preview) return;
  const { day: first } = dateParts(dates[0][0]);
  const { day: last } = dateParts(dates.at(-1)[0]);
  node.textContent = first + " – " + last;
}

export function recordsFor(service) {
  if (preview) return seedBookings;
  const { records, error } = service.snapshot();
  const main = document.querySelector("main");
  let message = main.querySelector("[data-storage-error]");
  if (error && !message) {
    message = document.createElement("p");
    message.className = "stolik-field-error";
    message.dataset.storageError = "";
    message.setAttribute("role", "alert");
    main.prepend(message);
  }
  if (message) {
    message.textContent = error;
    message.hidden = !error;
  }
  return records;
}

export function showUnavailable(text, href, label) {
  const main = document.querySelector("main");
  const section = document.createElement("section");
  section.className = "stolik-card p-4";
  const heading = document.createElement("h1");
  heading.className = "stolik-heading";
  heading.textContent = text;
  const link = document.createElement("a");
  link.className = "stolik-button mt-3";
  link.href = href;
  link.textContent = label;
  section.append(heading, link);
  const error = main.querySelector("[data-storage-error]");
  main.replaceChildren(...(error ? [error, section] : [section]));
}
