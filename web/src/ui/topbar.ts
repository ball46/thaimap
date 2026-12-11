import { YIELDS, type YieldKey } from "../../../shared/sectors";
import { be, type AppCtx } from "../app";
import { escapeHtml, formatMillionBaht } from "../format";
import { searchProvinces } from "../search";
import { SCIENCE_SUBTITLE } from "./capitalCard";

const YIELD_HELP: Record<YieldKey, string> = {
  gold: "ผลิตภัณฑ์มวลรวม (GDP) ทั้งประเทศ",
  food: "มูลค่าเพิ่มสาขาเกษตรกรรม ป่าไม้ และประมง",
  production: "มูลค่าเพิ่มสาขาเหมืองแร่ อุตสาหกรรมการผลิต และก่อสร้าง",
  science: "มูลค่าเพิ่มสาขาไอทีและการสื่อสาร กับงานวิชาชีพ วิทยาศาสตร์ และเทคนิค",
  culture: "มูลค่าเพิ่มสาขาศิลปะ ความบันเทิง และนันทนาการ",
};

// Small glyphs drawn in code, one per yield.
const ICONS: Record<YieldKey, string> = {
  gold: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#d8b45c" stroke="#8a6d36" stroke-width="1.5"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#8a6d36" stroke-width="1.2"/><path d="M12 8.5v7M10 10h3.2a1.4 1.4 0 0 1 0 2.8H10.8a1.4 1.4 0 0 0 0 2.8H14" fill="none" stroke="#5a4520" stroke-width="1.1"/></svg>`,
  food: `<svg viewBox="0 0 24 24"><path d="M12 21V8" stroke="#8fbf6a" stroke-width="1.6"/><g fill="#b9d98a"><ellipse cx="9" cy="8" rx="2" ry="3.4" transform="rotate(-25 9 8)"/><ellipse cx="15" cy="8" rx="2" ry="3.4" transform="rotate(25 15 8)"/><ellipse cx="12" cy="5" rx="1.9" ry="3.2"/><ellipse cx="8.6" cy="13" rx="1.9" ry="3.2" transform="rotate(-30 8.6 13)"/><ellipse cx="15.4" cy="13" rx="1.9" ry="3.2" transform="rotate(30 15.4 13)"/></g></svg>`,
  production: `<svg viewBox="0 0 24 24"><g fill="#d08a3c"><circle cx="12" cy="12" r="6"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="10.5" y="2.5" width="3" height="4" rx=".6" transform="rotate(${a} 12 12)"/>`).join("")}</g><circle cx="12" cy="12" r="2.4" fill="#121c27"/></svg>`,
  science: `<svg viewBox="0 0 24 24"><path d="M9.5 3h5M10.5 3v6.2L5 18.5A1.7 1.7 0 0 0 6.5 21h11a1.7 1.7 0 0 0 1.5-2.5L13.5 9.2V3" fill="none" stroke="#c59ae8" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.2 16h9.6l1.7 3H5.5z" fill="#a77fd9"/><circle cx="11" cy="13" r="1" fill="#c59ae8"/></svg>`,
  culture: `<svg viewBox="0 0 24 24"><path d="M5 4h14v6a7 7 0 0 1-14 0z" fill="#f06c9b"/><path d="M8.5 9.5q1.2-1.2 2.4 0M13.1 9.5q1.2-1.2 2.4 0" stroke="#121c27" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M9 13.5q3 2.6 6 0" stroke="#121c27" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>`,
};

export interface TopbarOptions { onAlmanac: () => void }

/** National yields for GPP year index `i` (−1: none), under a caption saying they are value added. */
export function yieldsHtml(nat: Record<YieldKey, readonly (number | null)[]>, i: number): string {
  return `<span class="yields-caption" aria-hidden="true">มูลค่าเพิ่มทั้งประเทศ</span>` + YIELDS.map((y) =>
    `<div class="yield" role="listitem" title="${escapeHtml(YIELD_HELP[y.key])}">${ICONS[y.key]}<span class="yield-text"><span class="yield-label">${y.th}</span>${y.key === "science" ? `<span class="visually-hidden"> (${SCIENCE_SUBTITLE})</span>` : ""} <span class="yield-value num">${formatMillionBaht(nat[y.key][i])}</span></span></div>`,
  ).join("");
}

/** Build the top bar once; the returned function refreshes it from the app state. */
export function createTopbar(el: HTMLElement, ctx: AppCtx, opts: TopbarOptions): (ctx: AppCtx) => void {
  const { yearStatus } = ctx.data.provinces;
  const years = ctx.timeline;
  el.insertAdjacentHTML("beforeend", `
    <div class="yields" role="list" aria-label="ผลผลิตทั้งประเทศ"></div>
    <div class="controls">
      <div class="ctl-time">
      <div class="year">
        <span class="year-label num" aria-hidden="true"></span>
        <span class="year-badge" hidden>เบื้องต้น</span>
        <input id="year" type="range" min="0" max="${years.length - 1}" step="1" aria-label="ปี พ.ศ.">
      </div>
      <label class="visually-hidden" for="lens-select">เลนส์ของแผนที่</label>
      <select id="lens-select" class="lens-select">
        ${ctx.data.lenses.lenses.map((l) => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.th)}</option>`).join("")}
      </select>
      </div>
      <div class="ctl-find">
      <div class="search">
        <label class="visually-hidden" for="search">ค้นหาจังหวัด</label>
        <input id="search" type="search" placeholder="ค้นหาจังหวัด" autocomplete="off" role="combobox"
          aria-expanded="false" aria-controls="search-list" aria-autocomplete="list" aria-keyshortcuts="/">
        <ul id="search-list" role="listbox" aria-label="ผลการค้นหา" hidden></ul>
      </div>
      <button id="open-almanac" class="icon-btn" type="button">อภิธาน</button>
      </div>
    </div>`);
  const yieldsEl = el.querySelector<HTMLElement>(".yields")!;
  const yearLabel = el.querySelector<HTMLElement>(".year-label")!;
  const badge = el.querySelector<HTMLElement>(".year-badge")!;
  const slider = el.querySelector<HTMLInputElement>("#year")!;
  const lensSel = el.querySelector<HTMLSelectElement>("#lens-select")!;
  const input = el.querySelector<HTMLInputElement>("#search")!;
  const list = el.querySelector<HTMLUListElement>("#search-list")!;

  slider.addEventListener("input", () => ctx.set({ year: years[Number(slider.value)]! }));
  lensSel.addEventListener("change", () => ctx.set({ lens: lensSel.value }));
  el.querySelector("#open-almanac")!.addEventListener("click", opts.onAlmanac);

  // ── search combobox ──
  let results: ReturnType<typeof searchProvinces> = [];
  let active = -1;
  const close = () => {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  };
  const paint = () => {
    list.innerHTML = results.length
      ? results.map((p, i) => `<li id="sr-${p.tis}" role="option" data-tis="${p.tis}" aria-selected="${i === active}">${escapeHtml(p.th)} <small>${escapeHtml(p.en)}</small></li>`).join("")
      : `<li role="option" aria-disabled="true" aria-selected="false">ไม่พบจังหวัด</li>`;
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (active >= 0) input.setAttribute("aria-activedescendant", `sr-${results[active]!.tis}`);
    else input.removeAttribute("aria-activedescendant");
  };
  const choose = (tis: string) => {
    close();
    input.value = "";
    input.blur();
    ctx.focusProvince(tis);
  };
  input.addEventListener("input", () => {
    results = searchProvinces(input.value);
    active = results.length ? 0 : -1;
    if (input.value.trim()) paint();
    else close();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!results.length) return;
      e.preventDefault();
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      paint();
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      choose(results[active]!.tis);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  });
  list.addEventListener("pointerdown", (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>("li[data-tis]");
    if (li) {
      e.preventDefault();
      choose(li.dataset.tis!);
    }
  });
  input.addEventListener("blur", () => setTimeout(close, 120));
  document.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (e.key === "/" && !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && !(document.getElementById("almanac") as HTMLDialogElement)?.open) {
      e.preventDefault();
      input.focus();
    }
  });

  return (c: AppCtx) => {
    const i = c.yearIndex();
    const status = i >= 0 ? yearStatus[i] : undefined;
    yearLabel.textContent = String(be(c.state.year));
    badge.hidden = status !== "preliminary";
    slider.value = String(years.indexOf(c.state.year));
    slider.setAttribute("aria-valuetext", `พ.ศ. ${be(c.state.year)}${status === "preliminary" ? " (ตัวเลขเบื้องต้น)" : status === "revised" ? " (ตัวเลขปรับปรุง)" : ""}`);
    lensSel.value = c.state.lens;
    const nat = c.data.provinces.national.yields;
    yieldsEl.setAttribute("aria-label", `มูลค่าเพิ่มทั้งประเทศ ปี พ.ศ. ${be(c.state.year)}`);
    yieldsEl.innerHTML = yieldsHtml(nat, i);
  };
}
