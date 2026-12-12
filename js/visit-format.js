import { addDays, minutesOf, timeLabel } from "./booking-service.js";

const dayFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });
const shortDayFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat("ru-RU", { weekday: "short", timeZone: "UTC" });

export function dateParts(value) {
  const date = new Date(value + "T00:00:00Z");
  return { day: dayFormat.format(date), weekday: weekdayFormat.format(date), year: date.getUTCFullYear() };
}

export function capitalize(value) {
  return value[0].toUpperCase() + value.slice(1);
}

export function fullDate(value) {
  const { day, weekday, year } = dateParts(value);
  return `${capitalize(weekday)}, ${day} ${year}`;
}

export function compactDate(value, referenceYear) {
  const date = new Date(value + "T00:00:00Z");
  if (date.getUTCFullYear() !== referenceYear) return value.split("-").reverse().join(".");
  return `${capitalize(weekdayFormat.format(date))}, ${shortDayFormat.format(date)}`;
}

export function guestCount(number) {
  if (number === 1) return "1 гость";
  return `${number} ${number <= 4 ? "гостя" : "гостей"}`;
}

export function seatCount(number) {
  return `${number} ${number < 5 ? "места" : "мест"}`;
}

export function visitTime(visit) {
  return visit.time ? `${visit.time}–${timeLabel(minutesOf(visit.time) + visit.duration * 60)}` : "Выберите время";
}

export function dateOptions(firstDate, lastDate) {
  const options = [];
  for (let value = firstDate; value <= lastDate; value = addDays(value, 1)) {
    options.push([value, fullDate(value)]);
  }
  return options;
}

export function addOptions(select, options, value) {
  select.replaceChildren(...options.map(([key, label]) => new Option(label, key)));
  select.value = String(value);
}

export function durationLabel(hours) {
  if (hours === 1) return "1 час";
  if (hours === 1.5) return "1 час 30 минут";
  if (hours === 2.5) return "2 часа 30 минут";
  return hours + " часа";
}
