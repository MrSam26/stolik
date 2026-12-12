export const restaurant = {
  name: "Берёзка",
  hall: { name: "Основной зал", columns: 3, rows: 3, windows: 3 },
  address: "Владимир, Большая Московская, 45",
  timeZone: "Europe/Moscow",
  offset: "+03:00",
  opens: "12:00",
  closes: "23:00",
  horizonDays: 30,
  stepMinutes: 30,
  durations: [1, 1.5, 2, 2.5, 3],
  preparationMinutes: 15,
  lateMinutes: 15,
};

export const tables = [
  { id: 1, number: 1, seats: 2, zone: "у окна", column: 1, row: 1, shape: "round" },
  { id: 2, number: 2, seats: 4, zone: "у окна", column: 2, row: 1 },
  { id: 3, number: 3, seats: 4, zone: "у окна", column: 3, row: 1, shape: "round" },
  { id: 4, number: 4, seats: 4, zone: "в зале", column: 1, row: 2 },
  { id: 5, number: 5, seats: 6, zone: "в зале", column: 2, row: 2, shape: "wide" },
  { id: 6, number: 6, seats: 2, zone: "в зале", column: 3, row: 2, shape: "round" },
  { id: 7, number: 7, seats: 6, zone: "в тихой зоне", column: 1, row: 3, shape: "wide" },
  { id: 8, number: 8, seats: 4, zone: "в тихой зоне", column: 2, row: 3 },
  { id: 9, number: 9, seats: 8, zone: "в тихой зоне", column: 3, row: 3, shape: "wide" },
];

export const adminAccount = { email: "admin@example.com", password: "demo2027" };
export const journalDate = "2027-01-30";
export const journalTime = "19:00";
export const journalDuration = 2;
export const emptyDate = "2027-02-14";
export const previewNow = Date.parse("2027-01-24T12:00:00+03:00");
export const previewTimes = ["16:00", "17:00", "18:00", "19:00", "20:00", "21:00"];
export const previewDurations = [1, 2, 3];
export const exampleForm = { guest: "Мария Соколова", phone: "+7 (900) 567-89-01", date: journalDate,
  time: "20:00", duration: 2, guests: 4, table: 8, comment: "День рождения" };

export const seedBookings = [
  { number: "BR-00427", guest: "Иван Петров", phone: "+7 (900) 123-45-67", date: journalDate,
    time: "19:00", duration: 2, guests: 2, table: 3, status: "confirmed", owner: "visitor", comment: "У окна, пожалуйста" },
  { number: "BR-00428", guest: "Анна Смирнова", phone: "+7 (900) 456-12-78", date: journalDate,
    time: "20:00", duration: 2, guests: 4, table: 5, status: "confirmed" },
  { number: "BR-00429", guest: "Сергей Волков", phone: "+7 (900) 234-56-89", date: journalDate,
    time: "19:00", duration: 2, guests: 6, table: 7, status: "confirmed" },
  { number: "BR-00430", guest: "Ольга Миронова", phone: "+7 (900) 345-67-90", date: journalDate,
    time: "18:00", duration: 2, guests: 4, table: 4, status: "confirmed" },
  { number: "BR-00431", guest: "Мария Соколова", phone: "+7 (900) 567-89-01", date: "2027-02-06",
    time: "18:00", duration: 3, guests: 4, table: 8, status: "confirmed", owner: "visitor", comment: "День рождения" },
  { number: "BR-00422", guest: "Павел Орлов", phone: "+7 (900) 456-78-90", date: "2027-01-23",
    time: "18:00", duration: 2, guests: 4, table: 4, status: "completed", owner: "visitor" },
  { number: "BR-00418", guest: "Елена Морозова", phone: "+7 (900) 678-90-12", date: "2027-01-16",
    time: "19:00", duration: 2, guests: 2, table: 2, status: "cancelled", owner: "visitor" },
].map(booking => ({
  owner: null, comment: "", ...booking,
  id: "sample-" + booking.number,
  token: "demo-" + booking.number.toLowerCase(),
  createdAt: "2027-01-10T09:00:00Z",
}));

export const statuses = {
  confirmed: { label: "Подтверждена", modifier: "", icon: "check-status" },
  arrived: { label: "Гость пришёл", modifier: "", icon: "staff-arrived" },
  completed: { label: "Завершена", modifier: "completed", icon: "check-status" },
  cancelled: { label: "Отменена", modifier: "cancelled", icon: "cross-status" },
  "no-show": { label: "Неявка", modifier: "cancelled", icon: "cross-status" },
};

export const tableStatuses = {
  available: { label: "Свободен", modifier: "", icon: "check-status" },
  selected: { label: "Выбран", modifier: "selected", icon: "check-selected" },
  occupied: { label: "Занят", modifier: "occupied", icon: "lock-occupied" },
};
