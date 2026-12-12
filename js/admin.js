import {
  adminAccount, restaurant, tables, exampleForm, statuses,
  journalDate, journalTime, journalDuration, seedBookings,
} from "../data/demo-data.js";
import {
  bookingActions, blockingBookings, createBookingService, findTable, restaurantDate, validPhone, visitError, visitInterval,
} from "./booking-service.js";
import { readSession, sessionKey, watchBookings, writeSession } from "./storage.js";
import {
  dateParts, capitalize, compactDate, fullDate, guestCount, seatCount,
  visitTime, durationLabel, addOptions,
} from "./visit-format.js";
import { mountFloorPlan, updateFloorTable } from "./floor-plan.js";
import {
  datesForBooking, defaultVisit, demo, durations, maxGuests, now, params as query, preview,
  previewMessage, readVisit, recordsFor, setDateRange, showUnavailable, states, timesForVisit,
} from "./booking-ui.js";

const page = document.body.dataset.adminPage;
const mobile = matchMedia("(width < 992px)");
const iconPath = "../assets/icons/";
const durationOptions = durations.map(hours => [hours, durationLabel(hours)]);
const get = id => document.getElementById(id);
const service = createBookingService();
const findBooking = id => recordsFor(service).find(booking => booking.id === id || (preview && booking.number === id));
const initialDate = preview ? journalDate : restaurantDate(now());

function linkTo(pageName, values) {
  const search = new URLSearchParams(values);
  if (preview) search.set("demo", "layout");
  return pageName + ".html" + (search.size ? "?" + search : "");
}

function missingBooking(text = "Бронирование не найдено") {
  showUnavailable(text, linkTo("journal"), "К журналу бронирований");
}

function statusBadge(badge, id) {
  const status = statuses[id];
  badge.className = "stolik-status admin-badge" +
    (status.modifier ? " stolik-status--" + status.modifier : "");
  badge.querySelector("span").textContent = status.label;
  badge.querySelector("img").src = iconPath + status.icon + ".svg";
}

function setupLogin() {
  if (!preview) recordsFor(service);
  const form = get("admin-login-form");
  const email = get("admin-email");
  const password = get("admin-password");
  const toggle = form.querySelector(".admin-password-toggle");
  const error = get("admin-login-error");
  const next = query.get("next") ?? "";
  const returnTo = /^(journal|plan|create|booking)\.html(?:\?[^#\r\n]*)?$/.test(next) ? next : "journal.html";
  email.value = adminAccount.email;
  password.value = adminAccount.password;

  form.addEventListener("input", () => { error.hidden = true; });

  toggle.addEventListener("click", () => {
    const visible = password.type === "password";
    password.type = visible ? "text" : "password";
    toggle.setAttribute("aria-pressed", visible);
    toggle.setAttribute("aria-label", visible ? "Скрыть пароль" : "Показать пароль");
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    if (email.value.trim().toLowerCase() !== adminAccount.email || password.value !== adminAccount.password) {
      error.textContent = "Проверьте демонстрационную почту и пароль.";
    } else if (!writeSession(sessionKey, "signed-in")) {
      error.textContent = "Браузер не разрешил сохранить демонстрационный сеанс.";
    } else {
      location.replace(returnTo);
      return;
    }
    error.hidden = false;
  });
}

function setupJournal() {
  const search = get("journal-search");
  const statusFilter = get("journal-status");
  const tbody = get("journal-records");
  const announcement = get("journal-announcement");
  const template = get("journal-row");
  const cards = get("journal-cards");
  const mobileCard = get("journal-card");
  const dateSelect = get("journal-date");
  const dateChoice = get("journal-date-choice");
  const desktopDate = get("journal-desktop-date");
  const scopes = [...document.querySelectorAll("[data-date-scope]")];
  const floor = get("journal-floor");
  const buttons = mountFloorPlan(floor);
  let date = initialDate;
  const referenceYear = dateParts(initialDate).year;
  let scope = "selected";
  let records = [];
  let firstLoad = true;

  addOptions(statusFilter, [["", "Все статусы"], ...Object.entries(statuses).map(([id, status]) => [id, status.label])], "");
  dateChoice.hidden = !preview;
  desktopDate.hidden = preview;

  function loadRecords() {
    records = recordsFor(service);
    const dates = datesForBooking([date, ...records.map(booking => booking.date)]);
    if (firstLoad && dates.some(([value]) => value === query.get("date"))) {
      date = query.get("date");
    }
    firstLoad = false;
    const options = [["", "Все даты"], ...dates.map(([key]) => [key, compactDate(key, referenceYear)])];
    addOptions(dateSelect, options, date);
    if (!preview) addOptions(desktopDate, options, date);
  }

  function renderDate() {
    const { day } = dateParts(date);
    const dateRecords = records.filter(booking => booking.date === date);
    const bookedTables = new Set(blockingBookings(dateRecords, { date, time: journalTime, duration: journalDuration }).map(booking => booking.table));
    dateChoice.textContent = day;
    get("journal-count").textContent = dateRecords.length;
    get("journal-guests").textContent = dateRecords.reduce((sum, booking) => sum + booking.guests, 0);
    get("journal-occupied").textContent = bookedTables.size + " из " + tables.length;
    get("journal-plan-period").textContent = fullDate(date) + " · " +
      visitTime({ time: journalTime, duration: journalDuration }) + " · " + durationLabel(journalDuration);
    buttons.forEach((button, index) => {
      const table = tables[index];
      updateFloorTable(button, table, { occupied: bookedTables.has(table.id) });
    });
    scopes.forEach(option => option.setAttribute("aria-pressed", option.dataset.dateScope === scope));
    dateSelect.value = scope === "selected" ? date : "";
    if (!preview) desktopDate.value = scope === "selected" ? date : "";
  }

  buttons.forEach((button, index) => button.addEventListener("click", () => {
    location.href = linkTo("plan", { date, table: tables[index].id });
  }));

  function matchesSearch(booking, value) {
    if (!value) return true;
    if ([booking.guest, booking.number, booking.phone].some(item => item.toLocaleLowerCase("ru").includes(value))) {
      return true;
    }
    const digits = value.replace(/\D/g, "");
    return /^[+\d\s()-]+$/.test(value) && digits.length > 0 &&
      booking.phone.replace(/\D/g, "").includes(digits);
  }

  function renderRows() {
    const value = search.value.trim().toLocaleLowerCase("ru");
    const filtered = records
      .filter(booking => scope === "all" || booking.date === date)
      .filter(booking => !statusFilter.value || booking.status === statusFilter.value)
      .filter(booking => matchesSearch(booking, value));
    if (!preview) filtered.sort((a, b) => visitInterval(b).start - visitInterval(a).start);

    const rows = filtered.map(booking => {
      const row = template.content.firstElementChild.cloneNode(true);
      const table = findTable(booking.table);
      const fields = {
        guest: booking.guest,
        number: booking.number,
        time: visitTime(booking),
        table: "№" + booking.table,
        capacity: `${booking.guests} / ${table.seats} мест`,
      };
      row.querySelectorAll("[data-record]").forEach(node => {
        node.textContent = fields[node.dataset.record];
      });
      const link = row.querySelector("a");
      link.href = linkTo("booking", { booking: booking.id });
      link.setAttribute("aria-label", "Открыть бронь " + booking.number + " · " + booking.guest);
      statusBadge(row.querySelector(".admin-badge"), booking.status);
      return row;
    });
    if (rows.length === 0) {
      const row = document.createElement("tr");
      const message = row.insertCell();
      message.colSpan = 5;
      message.className = "admin-journal-empty";
      message.textContent = "Бронирования не найдены.";
      rows.push(row);
    }
    tbody.replaceChildren(...rows);
    if (filtered.length) {
      cards.replaceChildren(...filtered.map((booking, index) => {
        const card = mobileCard.content.firstElementChild.cloneNode(true);
        const details = card.querySelector("details");
        details.open = index < 2;
        const digits = booking.phone.replace(/\D/g, "");
        const fields = {
          guest: booking.guest,
          number: "Бронь " + booking.number,
          time: visitTime(booking),
          table: "Столик №" + booking.table + " · " + guestCount(booking.guests),
          compact: booking.guest + " · " + guestCount(booking.guests),
          phone: "+7 (" + digits.slice(1, 4) + ") ***-**-" + digits.slice(-2),
        };
        card.querySelectorAll("[data-card]").forEach(node => {
          node.textContent = fields[node.dataset.card];
        });
        const link = card.querySelector("a");
        link.href = linkTo("booking", { booking: booking.id });
        link.setAttribute("aria-label", "Открыть бронь " + booking.number + " · " + booking.guest);
        statusBadge(card.querySelector(".admin-badge"), booking.status);
        return card;
      }));
    } else {
      const empty = document.createElement("li");
      empty.className = "admin-journal-cards__empty";
      empty.textContent = "Бронирования не найдены.";
      cards.replaceChildren(empty);
    }
    announcement.textContent = "Записей в журнале: " + filtered.length;
  }

  search.addEventListener("input", renderRows);
  statusFilter.addEventListener("change", renderRows);
  scopes.forEach(button => button.addEventListener("click", () => {
    scope = button.dataset.dateScope;
    renderDate();
    renderRows();
  }));
  for (const select of [dateSelect, desktopDate]) {
    select.addEventListener("change", () => {
      scope = select.value ? "selected" : "all";
      if (select.value) date = select.value;
      renderDate();
      renderRows();
    });
  }
  const updatePlaceholder = () => {
    search.placeholder = mobile.matches ? "Поиск по номеру, имени или телефону" : "Имя, телефон или номер";
  };
  mobile.addEventListener("change", updatePlaceholder);
  updatePlaceholder();
  if (demo === "menu") bootstrap.Offcanvas.getOrCreateInstance("#admin-menu").show();
  function refresh() {
    loadRecords();
    renderDate();
    renderRows();
  }
  refresh();
  if (!preview) watchBookings(refresh);
}

function setupPlan() {
  const date = get("plan-date");
  const time = get("plan-time");
  const duration = get("plan-duration");
  const action = get("plan-table-action");
  const icon = get("plan-table-icon");
  const list = get("plan-table-bookings");
  const buttons = mountFloorPlan(get("admin-floor"));
  let selected = findTable(query.get("table")) ?? findTable(7);
  const dates = datesForBooking(recordsFor(service).map(record => record.date));
  const visit = readVisit({ date: initialDate, time: journalTime, duration: journalDuration }, dates);

  addOptions(date, dates, visit.date);
  addOptions(duration, durationOptions, visit.duration);
  const initialTimes = timesForVisit(visit, false);
  addOptions(time, initialTimes.map(value => [value, value]),
    initialTimes.includes(visit.time) ? visit.time : initialTimes[0]);

  function render() {
    const period = { date: date.value, time: time.value, duration: Number(duration.value) };
    const times = timesForVisit(period, false);
    if (!times.includes(period.time)) period.time = times[0];
    addOptions(time, times.map(value => [value, value]), period.time);
    const matches = blockingBookings(recordsFor(service), period).sort((a, b) => a.time.localeCompare(b.time));
    const occupied = new Set(matches.map(booking => booking.table));
    get("plan-period").textContent = visitTime(period);
    buttons.forEach((button, index) => {
      const table = tables[index];
      updateFloorTable(button, table, {
        occupied: occupied.has(table.id),
        selected: table.id === selected.id,
        highlight: false,
      });
    });

    const records = matches.filter(booking => booking.table === selected.id);
    const [record] = records;
    const booked = Boolean(record);
    get("plan-table-heading").textContent = `Столик №${selected.id} · ${booked ? "занят" : "свободен"}`;
    get("plan-table-details").textContent = records.length > 1 ? "Бронирования на проверяемый интервал" :
      record ? `Бронь ${record.number} · ${visitTime(record)}` :
      `${capitalize(selected.zone)} · ${seatCount(selected.seats)}`;
    icon.src = iconPath + (booked ? "lock.svg" : "table.svg");
    list.hidden = records.length < 2;
    action.parentElement.hidden = records.length > 1;
    list.replaceChildren(...records.map(booking => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = linkTo("booking", { booking: booking.id });
      link.textContent = booking.number + " · " + visitTime(booking);
      item.append(link);
      return item;
    }));
    if (record) {
      action.href = linkTo("booking", { booking: record.id });
      action.textContent = "Открыть бронь " + record.number;
    } else {
      action.href = linkTo("create", { ...period, table: selected.id });
      action.textContent = "Создать бронь";
    }
  }

  buttons.forEach((button, index) => button.addEventListener("click", () => {
    selected = tables[index];
    render();
  }));
  [date, time, duration].forEach(field => field.addEventListener("change", render));
  render();
  if (!preview) watchBookings(render);
}

function setupCreate() {
  const form = get("admin-create-form");
  const date = get("create-date");
  const time = get("create-time");
  const duration = get("create-duration");
  const guests = get("create-guests");
  const table = get("create-table");
  const name = get("create-name");
  const phone = get("create-phone");
  const phoneError = get("admin-phone-error");
  const comment = get("create-comment");
  const capacity = get("admin-capacity");
  const tableIcon = table.parentElement.querySelector("img");
  const submit = get("admin-create-submit");
  const counter = get("admin-comment-count");
  const result = get("admin-create-result");
  const id = query.get("booking");
  const editing = id ? findBooking(id) : null;
  if (id && !editing) return missingBooking();
  if (editing && !preview && !bookingActions(editing, "admin", now()).edit) {
    return missingBooking("Эту бронь больше нельзя изменить");
  }
  const initial = editing ?? (preview ? exampleForm : { ...defaultVisit(), table: 1 });
  const dates = datesForBooking();
  const visit = readVisit(initial, dates);
  const showError = demo === "capacity-error";
  const showFixed = demo === "capacity-fixed";
  let capacityWasInvalid = showError || showFixed;
  let submitting = false;
  let activeTimes = null;

  if (editing) {
    document.querySelector(".admin-intro h1").textContent = "Изменить бронирование";
    submit.querySelector("span").textContent = "Сохранить бронь";
    get("admin-create-cancel").href = linkTo("booking", { booking: editing.id });
  } else if (showError || showFixed) {
    visit.time = "16:00";
    visit.guests = 8;
    visit.table = showError ? 7 : 9;
  }
  addOptions(date, datesForBooking(editing ? [editing.date] : []), visit.date);
  setDateRange(document.querySelector("[data-date-range]"), dates);
  addOptions(duration, durationOptions, visit.duration);
  addOptions(guests, Array.from({ length: maxGuests }, (_, index) => [index + 1, guestCount(index + 1)]), visit.guests);
  const tableChoices = () => tables.map(option => [
    option.id,
    mobile.matches ? "№" + option.number + " · " + seatCount(option.seats) :
      "Столик №" + option.number + " · " + seatCount(option.seats) + " · " +
      (option.zone === "в тихой зоне" ? "тихая зона" : option.zone),
  ]);
  addOptions(table, tableChoices(), visit.table);

  const capacityField = capacity.parentElement;
  const visitFields = capacityField.parentElement;
  function arrangeCapacityField() {
    (mobile.matches ? visitFields : capacityField).append(capacity);
    tableChoices().forEach(([, label], index) => { table.options[index].text = label; });
  }
  mobile.addEventListener("change", arrangeCapacityField);
  arrangeCapacityField();
  name.value = initial.guest ?? "";
  phone.value = initial.phone ?? "";
  comment.value = initial.comment ?? "";

  function readForm() {
    return {
      date: date.value, time: time.value, duration: Number(duration.value), guests: Number(guests.value),
      table: Number(table.value), guest: name.value, phone: phone.value, comment: comment.value,
    };
  }

  function presentResult(message, isError = true) {
    result.textContent = message;
    result.hidden = !message;
    result.classList.toggle("stolik-field-error", isError);
  }

  function updateTimeOptions(value) {
    const times = timesForVisit(readForm());
    if (activeTimes !== times.join()) {
      activeTimes = times.join();
      addOptions(time, times.length ? times.map(item => [item, item]) : [["", "Нет времени"]],
        times.includes(value) ? value : times[0] ?? "");
    }
    time.disabled = !times.length;
  }

  function updateCapacity() {
    const option = findTable(table.value);
    const guestNumber = Number(guests.value);
    const invalid = option.seats < guestNumber;
    if (invalid) capacityWasInvalid = true;
    capacity.hidden = !capacityWasInvalid;
    capacity.classList.toggle("admin-capacity--valid", !invalid);
    capacity.textContent = invalid ?
      `У столика №${option.number} только ${seatCount(option.seats)}. Нужен столик на ${guestCount(guestNumber)}.` :
      `Столик подходит для ${guestNumber} ${guestNumber === 1 ? "гостя" : "гостей"}.`;
    table.setAttribute("aria-invalid", invalid);
    tableIcon.src = iconPath + (invalid ? "staff-table-error.svg" : "table.svg");
    submit.disabled = invalid || !time.value || submitting;
    submit.querySelector("img").hidden = invalid;
  }

  function updateCount() {
    counter.textContent = `${comment.value.length} / ${comment.maxLength}`;
  }

  function checkAvailability() {
    updateCapacity();
    if (preview || submitting) return;
    const selected = readForm();
    const records = recordsFor(service);
    const error = visitError(selected, now());
    const conflict = !error && blockingBookings(records, selected, editing?.id).some(item => item.table === selected.table);
    presentResult(error || (conflict ? "Столик уже занят на это время. Выберите другой столик или интервал." : ""));
    if (error || conflict) submit.disabled = true;
  }
  for (const field of [date, time, duration, table, guests]) {
    field.addEventListener("change", () => {
      updateTimeOptions(time.value);
      checkAvailability();
    });
  }
  comment.addEventListener("input", updateCount);
  name.addEventListener("input", () => name.setCustomValidity(""));
  phone.addEventListener("input", () => {
    phone.setAttribute("aria-invalid", "false");
    phoneError.hidden = true;
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!name.value.trim()) {
      name.setCustomValidity("Введите имя гостя.");
      name.reportValidity();
      return;
    }
    const number = phone.value.trim();
    const invalid = !validPhone(number);
    phone.setAttribute("aria-invalid", invalid);
    phoneError.hidden = !invalid;
    if (invalid) {
      phone.focus();
      return;
    }
    if (preview) {
      presentResult(previewMessage, false);
      return;
    }
    submitting = submit.disabled = true;
    try {
      const saved = service.save(readForm(), { role: "admin", id: editing?.id });
      location.href = editing ? linkTo("booking", { booking: saved.id }) : linkTo("journal", { date: saved.date });
    } catch (problem) {
      submitting = submit.disabled = false;
      presentResult(problem.message);
    }
  });
  updateTimeOptions(visit.time);
  checkAvailability();
  updateCount();
  if (!preview) {
    watchBookings(checkAvailability);
    window.addEventListener("pageshow", event => {
      if (!event.persisted) return;
      submitting = false;
      checkAvailability();
    });
  }
}

function setupBooking() {
  const id = query.get("booking");
  let booking = id ? findBooking(id) : preview ? { ...seedBookings[0] } : null;
  if (!booking) return missingBooking();
  const status = get("admin-booking-status");
  const phaseLabel = get("admin-booking-phase");
  const phases = {
    before: "До визита",
    current: "Время визита наступило",
    arrived: "Посещение началось",
    completed: "Посещение завершено",
    cancelled: "Бронирование отменено",
    "no-show": "Гость не пришёл",
  };
  const requested = query.get("state");
  const modal = bootstrap.Modal.getOrCreateInstance("#admin-cancel-dialog");
  const edit = get("admin-booking-edit");
  const cancel = get("admin-booking-cancel");
  const cancelHome = cancel.parentElement;
  const cancelSlot = get("admin-booking-late-cancel");
  const noShow = document.querySelector('[data-next="no-show"]');
  const message = get("admin-booking-error");
  const modalMessage = get("admin-cancel-error");
  let previewPhase = states.includes(requested) ? requested : "before";
  let timer;

  function render() {
    const table = findTable(booking.table);
    const { start } = visitInterval(booking);
    const { day, weekday } = dateParts(booking.date);
    const actions = bookingActions(booking, "admin", now());
    const phase = preview ? previewPhase : booking.status === "confirmed" ? (actions.arrived ? "current" : "before") : booking.status;
    const facts = {
      guest: booking.guest, phone: booking.phone, date: fullDate(booking.date), time: visitTime(booking),
      duration: durationLabel(booking.duration), table: `№${table.number} · ${table.zone}`,
      guests: guestCount(booking.guests), zone: capitalize(table.zone), capacity: seatCount(table.seats),
    };
    document.querySelectorAll("[data-detail]").forEach(node => {
      node.textContent = facts[node.dataset.detail];
    });
    const title = get("admin-booking-title");
    title.querySelector(".stolik-desktop-copy").textContent = "Бронирование " + booking.number;
    title.querySelector(".stolik-mobile-copy").textContent = "Бронь " + booking.number;
    get("admin-booking-table-number").textContent = "Столик №" + table.number;
    edit.href = linkTo("create", { booking: booking.id });
    get("admin-cancel-number").textContent = booking.number;
    get("admin-cancel-when").textContent = `${capitalize(weekday)}, ${day} · ${facts.time}`;
    statusBadge(status, ["before", "current"].includes(phase) ? "confirmed" : phase);
    phaseLabel.textContent = phases[phase];
    document.querySelectorAll("[data-actions]").forEach(group => {
      group.hidden = group.dataset.actions !== phase;
    });
    if (!preview) {
      edit.hidden = !actions.edit;
      cancel.hidden = !actions.cancel;
      cancelSlot.hidden = phase !== "current";
      const target = phase === "current" ? cancelSlot : cancelHome;
      if (cancel.parentElement !== target) target.append(cancel);
      noShow.disabled = !actions["no-show"];
      noShow.title = noShow.disabled ? "Неявку можно отметить через 15 минут после начала визита." : "";
      clearTimeout(timer);
      if (booking.status === "confirmed") {
        const next = [start, start + restaurant.lateMinutes * 60_000].find(value => value > now());
        if (next && next - now() < 2 ** 31 - 1) timer = setTimeout(render, Math.max(50, next - now() + 10));
      }
    }
  }

  document.querySelectorAll("[data-next]").forEach(button => {
    button.addEventListener("click", () => {
      const next = button.dataset.next;
      const feedback = next === "cancelled" ? modalMessage : message;
      feedback.hidden = true;
      if (preview) {
        previewPhase = next;
        if (next === "cancelled") modal.hide();
        render();
        return;
      }
      try {
        booking = service.changeStatus(booking.id, next, { role: "admin" });
        if (next === "cancelled") modal.hide();
        render();
      } catch (problem) {
        feedback.textContent = problem.message;
        feedback.hidden = false;
      }
    });
  });
  get("admin-cancel-dialog").addEventListener("show.bs.modal", () => { modalMessage.hidden = true; });
  render();
  if (demo === "cancel" && previewPhase === "before") modal.show();
  if (!preview) {
    watchBookings(() => {
      const latest = findBooking(booking.id);
      if (!latest) {
        modal.hide();
        clearTimeout(timer);
        return missingBooking();
      }
      booking = latest;
      render();
    });
  }
}

const setup = {
  login: setupLogin,
  journal: setupJournal,
  plan: setupPlan,
  create: setupCreate,
  booking: setupBooking,
};

function requireSession() {
  if (page === "login" || readSession(sessionKey) === "signed-in") return true;
  const next = location.pathname.split("/").pop() + location.search;
  document.querySelector("main").hidden = true;
  location.replace("index.html?" + new URLSearchParams({ next }));
  return false;
}

if (requireSession()) {
  window.addEventListener("pageshow", event => {
    if (event.persisted) requireSession();
  });
  document.querySelectorAll(".admin-drawer__logout").forEach(link => {
    link.addEventListener("click", () => writeSession(sessionKey, null));
  });
  setup[page]?.();
}
