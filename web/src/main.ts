import type { LensesJson, ProvincesJson, SourcesJson, WorldJson } from "../../shared/contracts";
import { be, type AppCtx, type AppData } from "./app";
import { PROVINCE_BY_TIS } from "../../shared/provinces";
import type { SectorKey } from "../../shared/sectors";
import { Camera } from "./camera";
import { MapView } from "./map";
import { decodeHash, encodeHash, mapExtent, type AppState } from "./state";
import { lensValue, timeline } from "./lensValue";
import { redrawWhenFontsLoad } from "./fonts";
import { createTopbar } from "./ui/topbar";
import { legendModel, renderLegend } from "./ui/legend";
import { panelModel, renderPanel } from "./ui/panel";
import { capitalCardModel, renderCapitalCard } from "./ui/capitalCard";
import { renderAlmanac } from "./ui/almanac";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function load<T>(file: string): Promise<T> {
  const r = await fetch(`data/${file}`, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return (await r.json()) as T;
}

/** Bounds of Thai land hexes, so zoom 1 frames the country rather than the padded grid. */
function landBounds(w: WorldJson) {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  w.cells.kind.forEach((k, i) => {
    if (k !== 1) return;
    b.minX = Math.min(b.minX, w.cells.x[i]!); b.maxX = Math.max(b.maxX, w.cells.x[i]!);
    b.minY = Math.min(b.minY, w.cells.y[i]!); b.maxY = Math.max(b.maxY, w.cells.y[i]!);
  });
  return b;
}

async function start(): Promise<void> {
  const status = $<HTMLDivElement>("status");
  let data: AppData;
  try {
    const [world, provinces, lenses, sources] = await Promise.all([
      load<WorldJson>("world.json"), load<ProvincesJson>("provinces.json"), load<LensesJson>("lenses.json"), load<SourcesJson>("sources.json"),
    ]);
    data = { world, provinces, lenses, sources };
  } catch (e) {
    status.textContent = `โหลดข้อมูลไม่สำเร็จ (${(e as Error).message}) ลองโหลดหน้าใหม่อีกครั้ง`;
    return;
  }

  const canvas = $<HTMLCanvasElement>("map");
  const view = new MapView(canvas, data.world);
  const bounds = landBounds(data.world);
  const fit = () => {
    const { width, height } = view.resize();
    return Camera.fit(bounds, width, height, Math.min(width, height) < 500 ? 12 : 40);
  };
  let cam = fit();

  const years = data.provinces.years;
  const allYears = timeline(years, data.lenses.lenses);
  const defaults: AppState = { lens: data.lenses.default, year: years.at(-1)!, selected: null, cam: { x: cam.x, y: cam.y, zoom: 1 } };
  const valid = { lenses: data.lenses.lenses.map((l) => l.id), years: allYears, tis: Object.keys(data.provinces.provinces), bounds: mapExtent(data.world) };
  const state: AppState = decodeHash(location.hash, defaults, valid);
  Object.assign(cam, state.cam);

  const renderers: ((ctx: AppCtx) => void)[] = [];
  let dirty = true;
  let hashTimer = 0;
  const requestRender = () => {
    if (dirty) return;
    dirty = true;
    requestAnimationFrame(frame);
  };
  // map names drawn before the web fonts arrive use a fallback face until the next frame
  redrawWhenFontsLoad(document.fonts, requestRender);
  const writeHash = () => {
    clearTimeout(hashTimer);
    hashTimer = window.setTimeout(() => {
      state.cam = { x: cam.x, y: cam.y, zoom: cam.zoom };
      history.replaceState(null, "", encodeHash(state));
    }, 200);
  };

  const ctx: AppCtx = {
    data,
    state,
    set(patch) {
      Object.assign(state, patch);
      renderUi();
      requestRender();
      writeHash();
    },
    lens: () => data.lenses.lenses.find((l) => l.id === state.lens) ?? data.lenses.lenses[0]!,
    timeline: allYears,
    yearIndex: () => years.indexOf(state.year),
    focusProvince(tis) {
      const p = data.world.provinces[tis];
      if (p) {
        cam.x = p.label[0];
        cam.y = p.label[1];
        cam.zoom = Math.max(cam.zoom, 3);
      }
      ctx.set({ selected: tis });
    },
  };
  const renderUi = () => renderers.forEach((r) => r(ctx));
  const almanac = $<HTMLDialogElement>("almanac");
  renderers.push(createTopbar($("topbar"), ctx, { onAlmanac: () => almanac.showModal() }));
  renderers.push((c) => renderLegend($("legend"), legendModel(c.lens(), c.state.year, years)));
  // On phones the card starts collapsed to the winner line, leaving the map visible.
  if (matchMedia("(max-width: 700px)").matches) $("capital").classList.add("collapsed");
  renderers.push((c) => renderCapitalCard($("capital"), capitalCardModel(c.yearIndex(), c.data.provinces), be(c.state.year), (tis) => c.focusProvince(tis)));
  const panel = $<HTMLElement>("panel");
  let shownTis: string | null = null;
  renderers.push((c) => {
    const tis = c.state.selected;
    if (!tis || !c.data.provinces.provinces[tis]) {
      panel.hidden = true;
      shownTis = null;
      return;
    }
    const keepScroll = tis === shownTis ? panel.scrollTop : 0;
    renderPanel(panel, panelModel(tis, c.state.year, c.data.provinces, c.data.lenses), c.yearIndex(), () => {
      c.set({ selected: null });
      canvas.focus();
    });
    panel.hidden = false;
    panel.scrollTop = keepScroll;
    shownTis = tis;
  });
  renderAlmanac(almanac, data);

  const names = (tis: string) => PROVINCE_BY_TIS.get(tis)?.th ?? tis;
  const specialtyOf = (tis: string) => (data.provinces.provinces[tis]?.specialty[ctx.yearIndex()] ?? null) as SectorKey | null;
  function frame() {
    dirty = false;
    const lens = ctx.lens();
    const sel = state.selected ? ` เลือก${names(state.selected)}` : "";
    view.render(cam, {
      lens,
      valueOf: (tis) => lensValue(lens, tis, state.year, years),
      selected: state.selected,
      names,
      specialty: specialtyOf,
      ariaLabel: `แผนที่ประเทศไทย เลนส์${lens.th} ปี พ.ศ. ${be(state.year)}${sel}`,
    });
  }

  // ── pointer, wheel and keyboard ─────────────────────
  const pointers = new Map<number, { x: number; y: number }>();
  let tap: { x: number; y: number; t: number } | null = null;
  const pos = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = pos(e);
    pointers.set(e.pointerId, p);
    tap = pointers.size === 1 ? { ...p, t: performance.now() } : null;
  });
  canvas.addEventListener("pointermove", (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = pos(e);
    if (pointers.size === 1) {
      cam.pan(cur.x - prev.x, cur.y - prev.y);
      if (tap && Math.hypot(cur.x - tap.x, cur.y - tap.y) > 6) tap = null;
    } else if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(cur.x - other.x, cur.y - other.y);
      const m0 = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
      const m1 = { x: (cur.x + other.x) / 2, y: (cur.y + other.y) / 2 };
      if (d0 > 0) cam.zoomAt([m1.x, m1.y], d1 / d0);
      cam.pan(m1.x - m0.x, m1.y - m0.y);
    }
    pointers.set(e.pointerId, cur);
    requestRender();
    writeHash();
  });
  const end = (e: PointerEvent) => {
    if (tap && pointers.size === 1 && performance.now() - tap.t < 500) {
      ctx.set({ selected: view.hitTest(cam, tap.x, tap.y) });
    }
    pointers.delete(e.pointerId);
    tap = null;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", (e) => { pointers.delete(e.pointerId); tap = null; });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const p = pos(e);
    cam.zoomAt([p.x, p.y], Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)));
    requestRender();
    writeHash();
  }, { passive: false });

  const zoomCentre = (f: number) => {
    cam.zoomAt([cam.width / 2, cam.height / 2], f);
    requestRender();
    writeHash();
  };
  $("zoom-in").addEventListener("click", () => zoomCentre(1.5));
  $("zoom-out").addEventListener("click", () => zoomCentre(1 / 1.5));
  $("zoom-fit").addEventListener("click", () => {
    cam = fit();
    requestRender();
    writeHash();
  });
  canvas.addEventListener("keydown", (e) => {
    const step = 60;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) cam.pan(...moves[e.key]!);
    else if (e.key === "+" || e.key === "=") cam.zoomAt([cam.width / 2, cam.height / 2], 1.5);
    else if (e.key === "-") cam.zoomAt([cam.width / 2, cam.height / 2], 1 / 1.5);
    else return;
    e.preventDefault();
    requestRender();
    writeHash();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.selected && !($("almanac") as HTMLDialogElement).open) ctx.set({ selected: null });
  });

  // The stage starts below the top bar, whose height depends on the viewport, fonts and text size.
  const topbar = $("topbar");
  new ResizeObserver(() => document.documentElement.style.setProperty("--topbar-h", `${topbar.offsetHeight}px`)).observe(topbar);
  new ResizeObserver(() => {
    const keep = { x: cam.x, y: cam.y, zoom: cam.zoom };
    cam = fit();
    Object.assign(cam, keep);
    requestRender();
  }).observe(canvas);
  window.addEventListener("hashchange", () => {
    const next = decodeHash(location.hash, defaults, valid);
    if (encodeHash(next) === encodeHash({ ...state, cam: { x: cam.x, y: cam.y, zoom: cam.zoom } })) return;
    Object.assign(state, next);
    Object.assign(cam, next.cam);
    renderUi();
    requestRender();
  });

  status.hidden = true;
  renderUi();
  dirty = false;
  requestRender();
}

start();
