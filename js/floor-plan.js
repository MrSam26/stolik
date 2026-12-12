import { restaurant, tables } from "../data/demo-data.js";
import { seatCount } from "./visit-format.js";

const iconPath = "../assets/icons/";

function seatPositions(seats) {
  if (seats === 2) return ["top", "bottom"];
  const positions = ["top-left", "top-right", "bottom-left", "bottom-right"];
  if (seats >= 6) positions.push("left", "right");
  return positions;
}

export function mountFloorPlan(board) {
  const { columns, rows, windows } = restaurant.hall;
  board.innerHTML = `
    <div class="stolik-plan__windows" aria-hidden="true">
      ${'<span class="stolik-plan__window"></span>'.repeat(windows)}
    </div>
    <span class="stolik-plan__window-label" aria-hidden="true">Окна</span>
    <span class="stolik-plan__bench stolik-plan__bench--left" aria-hidden="true"></span>
    <span class="stolik-plan__bench stolik-plan__bench--right" aria-hidden="true"></span>
    <span class="stolik-plan__entrance" aria-hidden="true">Вход</span>
    <div class="stolik-plan__tables" style="--stolik-plan-columns: ${columns}; --stolik-plan-rows: ${rows}">
      ${tables.map(table => `
        <div class="stolik-table-position" style="grid-column: ${table.column}; grid-row: ${table.row}">
          ${seatPositions(table.seats).map(position => `<span class="stolik-table-seat stolik-table-seat--${position}" aria-hidden="true"></span>`).join("")}
          <button class="stolik-table${table.shape ? " stolik-table--" + table.shape : ""}" type="button" data-table="${table.id}" aria-pressed="false">
            <span class="stolik-table__number">${table.number}</span>
            <span class="stolik-table__capacity" data-table-capacity>${seatCount(table.seats)}</span>
            <img class="stolik-plan__icon" src="${iconPath}check-table.svg" alt="" aria-hidden="true" data-table-selected hidden>
            <img class="stolik-plan__icon" src="${iconPath}lock-table.svg" alt="" aria-hidden="true" data-table-occupied hidden>
          </button>
          <span class="stolik-plan__tag" aria-hidden="true"><img class="stolik-plan__icon" alt=""> <span></span></span>
        </div>`).join("")}
    </div>`;
  return [...board.querySelectorAll("[data-table]")];
}

export function updateFloorTable(button, table, {
  occupied = false, selected = false, disabled = false, highlight = selected,
} = {}) {
  button.disabled = disabled;
  button.classList.toggle("stolik-table--occupied", occupied);
  button.toggleAttribute("data-table-highlight", highlight);
  button.setAttribute("aria-pressed", selected);
  button.setAttribute("aria-label", `Столик №${table.number}, ${seatCount(table.seats)}` +
    (occupied ? ", занят" : disabled ? ", недостаточно мест" : ""));
  button.querySelector("[data-table-capacity]").hidden = highlight || occupied;
  button.querySelector("[data-table-selected]").hidden = !highlight;
  button.querySelector("[data-table-occupied]").hidden = !occupied;
  const tag = button.nextElementSibling;
  const tone = occupied ? ["occupied", "Занят", "lock-occupied"] :
    highlight ? ["selected", "Выбран", "check-selected"] : ["available", "Свободен", "check-status"];
  tag.dataset.status = tone[0];
  tag.querySelector("span").textContent = tone[1];
  tag.querySelector("img").src = iconPath + tone[2] + ".svg";
}
