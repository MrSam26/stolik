import { restaurant, tables, emptyDate, seedBookings, statuses, tableStatuses } from "../data/demo-data.js";
import { bookingActions, blockingBookings, createBookingService, findTable, validPhone, visitInterval } from "./booking-service.js";
import { draftKey, readSession, watchBookings, writeSession } from "./storage.js";
import { dateParts, capitalize, fullDate, guestCount, seatCount, visitTime, addOptions, durationLabel } from "./visit-format.js";
import { mountFloorPlan, updateFloorTable } from "./floor-plan.js";
import {
  datesForBooking, defaultVisit, demo, durations, maxGuests, now, params, preview, previewMessage,
  readVisit, recordsFor, setDateRange, showUnavailable, timesForVisit, visitKeys,
} from "./booking-ui.js";

const page = document.body.dataset.page;
const token = params.get("booking");
const exampleBooking = seedBookings[0];
const mobile = matchMedia("(width < 992px)");
const iconPath = "../assets/icons/";
const service = createBookingService();

function getBooking() {
  const records = recordsFor(service);
  if (!token) return preview ? exampleBooking : undefined;
  return records.find(record => record.token === token || (preview && record.number === token));
}

function route(target, visit, bookingToken = token, previewMode = preview ? "layout" : "") {
  const query = new URLSearchParams();
  if (bookingToken) query.set("booking", bookingToken);
  if (previewMode) query.set("demo", previewMode);
  if (visit) for (const key of visitKeys) if (visit[key]) query.set(key, visit[key]);
  return query.size ? target + (target.includes("?") ? "&" : "?") + query : target;
}

function missingBooking() {
  showUnavailable("Бронирование не найдено", "bookings.html", "К моим бронированиям");
}

function getDraft() {
  try {
    const draft = JSON.parse(readSession(draftKey));
    if (draft && draft.booking === token) return draft;
  } catch {
    // Повреждённый черновик можно заполнить заново.
  }
  return null;
}

function renderVisit(visit) {
  const table = findTable(visit.table);
  const { day, weekday } = dateParts(visit.date);
  const values = {
    hall: restaurant.hall.name,
    table: table ? `№${table.number} · ${table.zone}` : "Выберите столик",
    guests: guestCount(visit.guests),
    date: fullDate(visit.date),
    time: visitTime(visit),
    duration: durationLabel(visit.duration),
    "selection-compact": capitalize(weekday) + ", " + day + " · " + visit.time + " · " + guestCount(visit.guests),
    "selection-action": table ? "Столик №" + table.id + " · " + visitTime(visit) + " · " + guestCount(visit.guests) : "Выберите свободный столик",
  };
  document.querySelectorAll("[data-visit]").forEach(node => {
    node.textContent = values[node.dataset.visit];
  });
}

function updateStatus(node, status) {
  const { label, modifier, icon } = (statuses[status] ?? tableStatuses[status]);
  const base = node.classList.contains("stolik-status--table") ? " stolik-status--table" : "";
  node.className = "stolik-status" + base + (modifier ? " stolik-status--" + modifier : "");
  node.querySelector("img").src = iconPath + icon + ".svg";
  node.querySelector("span").textContent = label;
}

function setupSelection() {
  const editing = token ? getBooking() : null;
  if (token && !editing) return missingBooking();
  if (editing && !preview && !bookingActions(editing, "visitor", now()).edit) {
    showUnavailable("Эту бронь больше нельзя изменить", route("booking.html"), "К бронированию");
    return;
  }
  const dates = datesForBooking();
  const visit = readVisit(editing ?? (preview ? exampleBooking : defaultVisit()), dates);
  const date = document.querySelector("#visit-date");
  const time = document.querySelector("#visit-time");
  const filters = document.querySelector(".visitor-visit-filters");
  const collapsedVisit = document.querySelector("#collapsed-visit");
  const expandVisit = document.querySelector("#expand-visit");
  const guests = document.querySelector("#visit-guests");
  const duration = document.querySelector("#visit-duration");
  const timeSlots = document.querySelector(".stolik-time-slots");
  const planButtons = mountFloorPlan(document.querySelector("#room-plan .stolik-plan"));
  const viewButtons = [...document.querySelectorAll("[data-view]")];
  const tableList = document.querySelector("#table-list");
  const tableRow = document.querySelector("#table-row-template");
  const showTables = document.querySelector("#show-tables");
  const conflict = document.querySelector("#table-conflict");
  const available = document.querySelector("#available-tables");
  const empty = document.querySelector("#empty-tables");
  const checkout = document.querySelector("#to-checkout");
  const caption = document.querySelector("#visit-summary-caption");
  let conflictTable = demo === "unavailable" ? 3 : Number(params.get("conflict")) || null;
  let view = demo === "list" || conflictTable ? "list" : "plan";
  let expanded = false;
  let editingFilters = false;
  let occupied = new Set();
  let previousTimes = null;
  let selectedTimeButton;
  const visibleTableCount = () => mobile.matches ? (conflictTable ? 3 : 4) : (conflictTable ? 5 : 6);

  if (demo === "empty" && !params.has("date")) {
    visit.date = emptyDate;
    visit.time = "20:00";
  }
  addOptions(date, dates, visit.date);
  setDateRange(document.querySelector("[data-date-range]"), dates);
  addOptions(guests, Array.from({ length: maxGuests }, (_, index) => [index + 1, guestCount(index + 1)]), visit.guests);
  addOptions(duration, durations.map(value => [value, durationLabel(value)]), visit.duration);
  if (!preview) {
    timeSlots.classList.add("stolik-time-slots--scroll");
    const timeResize = new ResizeObserver(() => revealTime(selectedTimeButton));
    timeResize.observe(timeSlots);
    timeSlots.addEventListener("focusin", event => revealTime(event.target));
    timeSlots.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const buttons = [...timeSlots.querySelectorAll("[data-time]")];
      const index = buttons.indexOf(event.target);
      if (index < 0) return;
      const next = {
        ArrowLeft: Math.max(0, index - 1),
        ArrowRight: Math.min(buttons.length - 1, index + 1),
        Home: 0,
        End: buttons.length - 1,
      };
      event.preventDefault();
      buttons[next[event.key]].focus({ preventScroll: true });
    });
  }

  function revealTime(button) {
    if (!button || !timeSlots.clientWidth) return;
    const row = timeSlots.getBoundingClientRect();
    const slot = button.getBoundingClientRect();
    const padding = parseFloat(getComputedStyle(timeSlots).paddingLeft);
    const left = slot.left - row.left - padding;
    const right = slot.right - row.left - timeSlots.clientWidth + padding;
    if (left < 0 || right > 0) {
      timeSlots.scrollBy({ left: left < 0 ? left : right, behavior: "instant" });
    }
  }

  function updateTimes() {
    const options = timesForVisit(visit);
    if (!options.includes(visit.time)) {
      visit.time = options[0] ?? "";
      visit.table = null;
    }
    if (options.join() !== previousTimes) {
      previousTimes = options.join();
      addOptions(time, options.length ? options.map(item => [item, item]) : [["", "Нет времени"]], visit.time);
      if (!preview) {
        const buttons = options.map(item => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "stolik-time-slot";
          button.dataset.time = item;
          button.textContent = item;
          return button;
        });
        timeSlots.replaceChildren(...buttons);
        if (!buttons.length) {
          const message = document.createElement("p");
          message.className = "stolik-caption stolik-time-slots__empty";
          message.textContent = "Нет доступного времени";
          timeSlots.append(message);
        }
      }
    }
    time.disabled = !options.length;
    time.value = visit.time;
    timeSlots.querySelectorAll("[data-time]").forEach(button => button.setAttribute("aria-pressed", button.dataset.time === visit.time));
    const active = timeSlots.querySelector('[aria-pressed="true"]');
    if (!preview && active !== selectedTimeButton) revealTime(active);
    selectedTimeButton = active;
  }

  function canSelect(table) {
    return Boolean(visit.time) && !occupied.has(table.id) && table.seats >= visit.guests;
  }

  function renderPlan() {
    planButtons.forEach((button, index) => {
      const table = tables[index];
      updateFloorTable(button, table, {
        selected: visit.table === table.id,
        occupied: occupied.has(table.id),
        disabled: !canSelect(table),
      });
    });
  }

  function renderTableList() {
    const visibleCount = visibleTableCount();
    if (visit.table > visibleCount) expanded = true;
    const visibleTables = expanded ? tables : tables.slice(0, visibleCount);
    tableList.replaceChildren(...visibleTables.map(table => {
      const row = tableRow.content.firstElementChild.cloneNode(true);
      const isSelected = table.id === visit.table;
      const booked = occupied.has(table.id);
      row.tabIndex = -1;
      row.dataset.rowTable = table.id;
      row.classList.toggle("visitor-table-list__selected", isSelected);
      row.querySelector(".visitor-table-list__name").textContent = `Столик №${table.id}`;
      row.querySelector(".visitor-table-list__details").textContent = `${capitalize(table.zone)} · ${seatCount(table.seats)}`;
      updateStatus(row.querySelector(".stolik-status"), isSelected ? "selected" : booked ? "occupied" : "available");
      const button = row.querySelector("button");
      button.dataset.table = table.id;
      button.setAttribute("aria-label", `Выбрать столик №${table.id}`);
      button.hidden = isSelected || booked;
      button.disabled = !canSelect(table);
      return row;
    }));
    showTables.hidden = expanded;
    showTables.setAttribute("aria-expanded", expanded);
    const count = tables.length - visibleCount;
    showTables.textContent = conflictTable ? "Показать все столики" :
      "Показать ещё " + count + (count === 5 ? " столиков" : " столика");
  }

  function render() {
    updateTimes();
    occupied = preview ? new Set(demo === "unavailable" ? [3, 4, 5] : [4, 5]) :
      new Set(blockingBookings(recordsFor(service), visit, editing?.id).map(record => record.table));
    if (!preview && conflictTable && !occupied.has(conflictTable)) conflictTable = null;
    const selected = findTable(visit.table);
    if (selected && !canSelect(selected)) {
      if (!preview && occupied.has(selected.id)) conflictTable = selected.number;
      visit.table = null;
    }
    const previewEmpty = preview && visit.date === emptyDate && visit.time === "20:00" && visit.duration === 2;
    const none = previewEmpty || !tables.some(canSelect);
    if (none) visit.table = null;
    if (!preview) {
      empty.querySelector("h2").textContent = visit.time ? "Нет свободных столиков" : "Нет доступного времени";
      empty.querySelector("p").textContent = visit.time ?
        "Нет свободных столиков нужной вместимости. Измените время, дату, количество гостей или длительность." :
        "На эту дату время для визита уже закончилось. Выберите другую дату или длительность.";
    }

    empty.hidden = !none;
    available.hidden = none;
    conflict.hidden = !conflictTable || none;
    if (conflictTable) conflict.querySelector("strong").textContent = `Столик №${conflictTable} уже занят`;
    const collapsed = Boolean(conflictTable && !none && !editingFilters);
    collapsedVisit.hidden = !collapsed;
    filters.classList.toggle("visitor-visit-filters--collapsed", collapsed);
    document.querySelector("#room-plan").hidden = view !== "plan";
    document.querySelector("#room-list").hidden = view !== "list";
    document.querySelector(".visitor-room").classList.toggle("visitor-room--conflict", Boolean(conflictTable));
    viewButtons.forEach(button => {
      const active = button.dataset.view === view;
      button.setAttribute("aria-pressed", active);
      const icon = button.dataset.view === "plan" ? (active ? "plan-selected" : "plan-inactive") : (active ? "list-selected" : "list");
      button.querySelector("img").src = iconPath + icon + ".svg";
    });
    renderPlan();
    renderTableList();
    renderVisit(visit);
    checkout.disabled = !visit.table;
    caption.textContent = visit.table ? "Проверьте параметры перед оформлением." : (view === "list" ? "Выберите свободный столик в списке." : "Выберите свободный столик на плане.");
  }

  function chooseTable(event) {
    const button = event.target.closest("button[data-table]");
    if (!button || button.disabled) return;
    const fromList = tableList.contains(button);
    visit.table = Number(button.dataset.table);
    conflictTable = null;
    render();
    if (fromList) tableList.querySelector(`[data-row-table="${visit.table}"]`)?.focus({ preventScroll: true });
  }

  for (const [select, key] of [[date, "date"], [time, "time"], [guests, "guests"], [duration, "duration"]]) {
    select.addEventListener("change", () => {
      visit[key] = key === "date" || key === "time" ? select.value : Number(select.value);
      if (!preview) visit.table = null;
      conflictTable = null;
      render();
    });
  }
  timeSlots.addEventListener("click", event => {
    const button = event.target.closest("[data-time]");
    if (!button || button.dataset.time === visit.time) return;
    visit.time = button.dataset.time;
    if (!preview) visit.table = null;
    conflictTable = null;
    render();
  });
  viewButtons.forEach(button => button.addEventListener("click", () => {
    view = button.dataset.view;
    render();
  }));
  showTables.addEventListener("click", () => {
    const firstNewTable = visibleTableCount() + 1;
    expanded = true;
    renderTableList();
    tableList.querySelector(`[data-row-table="${firstNewTable}"]`)?.focus({ preventScroll: true });
  });
  document.querySelector("#room-plan").addEventListener("click", chooseTable);
  tableList.addEventListener("click", chooseTable);
  expandVisit.addEventListener("click", () => {
    editingFilters = true;
    render();
    date.focus();
  });
  document.querySelector("#change-filters").addEventListener("click", () => date.focus());
  mobile.addEventListener("change", renderTableList);
  document.querySelector("#start-checkout").addEventListener("submit", event => {
    event.preventDefault();
    render();
    if (!checkout.disabled) location.href = route("checkout.html", visit);
  });

  render();
  if (!preview) watchBookings(render);
}

function setupCheckout() {
  if (!preview) recordsFor(service);
  const editing = token ? getBooking() : null;
  if (token && !editing) return missingBooking();
  const visit = readVisit(editing ?? (preview ? exampleBooking : defaultVisit()), datesForBooking([params.get("date")]));
  if (!visit.table) {
    showUnavailable("Сначала выберите столик", "index.html", "К выбору столика");
    return;
  }
  const form = document.querySelector("#checkout-form");
  const name = document.querySelector("#guest-name");
  const phone = document.querySelector("#guest-phone");
  const error = document.querySelector("#phone-error");
  const phoneIcon = phone.parentElement.querySelector("img");
  const comment = document.querySelector("#guest-comment");
  const counter = document.querySelector("#comment-count");
  const submit = form.querySelector("[type=submit]");
  const notice = document.querySelector("#checkout-error");
  const chooseAgain = document.querySelector("#checkout-choose-again");
  let submitting = false;

  function setPhoneError(invalid) {
    phone.setAttribute("aria-invalid", invalid);
    error.hidden = !invalid;
    phoneIcon.src = iconPath + (invalid ? "phone-error.svg" : "phone.svg");
  }

  function updateCount() {
    counter.textContent = `${comment.value.length} / ${comment.maxLength}`;
  }

  const fields = () => ({ guest: name.value, phone: phone.value, comment: comment.value });
  function rememberDraft() {
    if (!preview) writeSession(draftKey, JSON.stringify({ booking: token, ...fields() }));
  }

  if (!preview) {
    const contact = getDraft() ?? editing;
    name.value = contact?.guest ?? "";
    phone.value = contact?.phone ?? "";
    comment.value = contact?.comment ?? "";
  }
  updateCount();
  comment.addEventListener("input", updateCount);
  name.addEventListener("input", () => name.setCustomValidity(""));
  phone.addEventListener("input", () => {
    if (!error.hidden && validPhone(phone.value)) setPhoneError(false);
  });
  form.addEventListener("input", rememberDraft);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (submitting) return;
    if (!name.value.trim()) {
      name.setCustomValidity("Введите имя гостя.");
      name.reportValidity();
      return;
    }
    const invalid = !validPhone(phone.value);
    setPhoneError(invalid);
    if (invalid) {
      phone.focus();
      return;
    }
    if (preview) {
      notice.textContent = previewMessage;
      notice.hidden = false;
      return;
    }

    submitting = submit.disabled = true;
    chooseAgain.hidden = true;
    try {
      const saved = service.save({ ...visit, ...fields() }, { role: "visitor", id: editing?.id, token });
      writeSession(draftKey, null);
      location.href = route("confirmation.html", null, saved.token);
    } catch (problem) {
      notice.textContent = problem.message;
      notice.hidden = false;
      chooseAgain.href = route("index.html", { ...visit, table: null });
      if (problem.code === "conflict") chooseAgain.href += "&conflict=" + visit.table;
      chooseAgain.hidden = false;
      chooseAgain.scrollIntoView({ block: "center", behavior: "instant" });
      chooseAgain.focus({ preventScroll: true });
      submitting = submit.disabled = false;
    }
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) submitting = submit.disabled = false;
  });

  if (demo === "phone-error") {
    phone.value = "+7 (900) 123-4";
    setPhoneError(true);
  }
  document.querySelectorAll("[data-return]").forEach(link => {
    link.href = route("index.html", visit);
    link.addEventListener("click", rememberDraft);
  });
  chooseAgain.addEventListener("click", rememberDraft);
  renderVisit(visit);
}

function renderBooking(visit) {
  renderVisit(visit);
  document.querySelectorAll("[data-booking-number]").forEach(node => {
    node.textContent = visit.number;
  });
  document.querySelectorAll("[data-booking-status]").forEach(node => updateStatus(node, visit.status));
}

function calendarEntry(visit) {
  const utc = value => new Date(value).toISOString().replaceAll(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const { start, end } = visitInterval(visit);
  const escapeValue = value => value.replaceAll("\\", "\\\\").replaceAll(",", "\\,").replaceAll(";", "\\;");
  const contents = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//STOLIK//Booking demo//RU", "BEGIN:VEVENT",
    `UID:${visit.id}@stolik.example`, `DTSTAMP:${utc(Date.now())}`,
    `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`,
    `SUMMARY:Бронь в ресторане «${restaurant.name}»`, `LOCATION:${escapeValue(restaurant.address)}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  const download = document.createElement("a");
  download.href = URL.createObjectURL(new Blob([contents], { type: "text/calendar;charset=utf-8" }));
  download.download = `stolik-${visit.number}.ics`;
  download.click();
  setTimeout(() => URL.revokeObjectURL(download.href), 1000);
}

function setupConfirmation() {
  const visit = getBooking();
  if (!visit) return missingBooking();
  if (visit.status !== "confirmed") {
    location.replace(route("booking.html", null, visit.token));
    return;
  }
  const details = route("booking.html", null, visit.token);
  const linkField = document.querySelector("#management-link");
  const copy = document.querySelector("#copy-booking-link");
  const copyStatus = document.querySelector("#copy-status");
  const calendar = document.querySelector("#add-to-calendar");
  const desktopCalendar = calendar.parentElement;
  const mobileCalendar = document.querySelector(".visitor-mobile-calendar");
  function placeCalendar() {
    const focused = document.activeElement === calendar;
    (mobile.matches ? mobileCalendar : desktopCalendar).append(calendar);
    if (focused) calendar.focus({ preventScroll: true });
  }
  mobile.addEventListener("change", placeCalendar);
  placeCalendar();

  document.querySelector("#manage-booking").href = details;
  linkField.value = new URL(details, location.href).href;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(linkField.value);
      copy.querySelector("span").textContent = "Ссылка скопирована";
      copyStatus.textContent = "Ссылка скопирована.";
    } catch {
      linkField.focus();
      linkField.select();
      copyStatus.textContent = "Ссылка выделена. Скопируйте её вручную.";
    }
  });
  calendar.addEventListener("click", () => calendarEntry(visit));
  renderBooking(visit);
}

function setupBooking() {
  const initial = getBooking();
  if (!initial) return missingBooking();
  const cancel = document.querySelector("#cancel-booking");
  const edit = document.querySelector("#edit-booking");
  const back = document.querySelector("[data-return]");
  const modal = bootstrap.Modal.getOrCreateInstance("#cancel-dialog");
  const cancelError = document.querySelector("#cancel-error");
  let timer;
  const refresh = (visit = getBooking()) => {
    clearTimeout(timer);
    if (!visit) {
      modal.hide();
      return missingBooking();
    }
    const { day, weekday } = dateParts(visit.date);
    document.querySelector("#cancel-visit-date").textContent = `${capitalize(weekday)}, ${day} · ${visitTime(visit)}`;
    edit.href = route("index.html", null, visit.token);
    const actions = bookingActions(visit, "visitor", now());
    edit.hidden = !actions.edit;
    cancel.hidden = !actions.cancel;
    if (!actions.cancel) modal.hide();
    const untilStart = visitInterval(visit).start - now();
    if (!preview && actions.edit && untilStart < 2 ** 31 - 1) {
      timer = setTimeout(() => refresh(), Math.max(50, untilStart + 10));
    }
    back.href = route("bookings.html" + (activeBooking(visit) ? "" : "?tab=history"), null, null);
    document.querySelector(".visitor-intro p").textContent = actions.edit ?
      "Предстоящий визит в ресторан «Берёзка»." :
      "Визит в ресторан «Берёзка».";
    renderBooking(visit);
  };
  document.querySelector("#cancel-confirm").addEventListener("click", () => {
    if (preview) { modal.hide(); return; }
    try {
      const updated = service.changeStatus(initial.id, "cancelled", { role: "visitor", token });
      modal.hide();
      refresh(updated);
    } catch (problem) {
      cancelError.textContent = problem.message;
      cancelError.hidden = false;
    }
  });
  document.querySelector("#cancel-dialog").addEventListener("show.bs.modal", () => { cancelError.hidden = true; });
  refresh(initial);
  if (!preview) watchBookings(() => refresh());
  if (demo === "cancel" && !cancel.hidden) {
    modal.show();
  }
}

function activeBooking(booking) {
  return ["confirmed", "arrived"].includes(booking.status) && visitInterval(booking).end > now();
}

function setupBookings() {
  const template = document.querySelector("#booking-row-template");
  const lists = [...document.querySelectorAll("[data-booking-list]")];
  function render() {
    const bookings = recordsFor(service).filter(booking => booking.owner === "visitor");
    lists.forEach(list => list.replaceChildren());
    bookings.sort((a, b) => {
      const byStatus = Number(activeBooking(b)) - Number(activeBooking(a));
      const delta = visitInterval(a).start - visitInterval(b).start;
      return byStatus || (activeBooking(a) ? delta : -delta);
    });
    bookings.forEach(booking => {
      const row = template.content.firstElementChild.cloneNode(true);
      const link = row.querySelector("a");
      const { day, weekday } = dateParts(booking.date);
      link.href = route("booking.html", null, booking.token);
      row.querySelector(".visitor-booking-row__text strong").textContent = `${day}, ${weekday}`;
      const info = row.querySelector(".visitor-booking-row__text span");
      const separator = document.createElement("span");
      separator.className = "stolik-desktop-copy";
      separator.textContent = " · ";
      const guests = document.createElement("span");
      guests.className = "visitor-row__guests";
      guests.textContent = guestCount(booking.guests);
      info.append(visitTime(booking) + " · Столик №" + booking.table, separator, guests);
      updateStatus(row.querySelector("[data-booking-status]"), booking.status);
      const section = activeBooking(booking) ? "active" : "history";
      document.querySelector(`[data-booking-list="${section}"]`).append(row);
    });
    for (const list of lists) {
      if (list.childElementCount) continue;
      const empty = document.createElement("li");
      empty.className = "stolik-caption p-3";
      empty.textContent = list.dataset.bookingList === "active" ? "Активных бронирований пока нет." : "История бронирований пока пуста.";
      list.append(empty);
    }
  }
  render();
  if (!preview) watchBookings(render);
  if (params.get("tab") === "history") bootstrap.Tab.getOrCreateInstance("#history-tab").show();
}

if (demo === "menu") bootstrap.Offcanvas.getOrCreateInstance("#visitor-menu").show();

const setup = {
  selection: setupSelection,
  checkout: setupCheckout,
  confirmation: setupConfirmation,
  booking: setupBooking,
  bookings: setupBookings,
};

setup[page]?.();
if (page === "home" && !preview) recordsFor(service);
