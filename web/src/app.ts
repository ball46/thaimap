import type { Lens, LensesJson, ProvincesJson, SourcesJson, WorldJson } from "../../shared/contracts";
import type { AppState } from "./state";

export interface AppData { world: WorldJson; provinces: ProvincesJson; lenses: LensesJson; sources: SourcesJson }

export interface AppCtx {
  data: AppData;
  state: AppState;
  set(patch: Partial<Omit<AppState, "cam">>): void;
  lens(): Lens;
  /** every year the slider offers (CE) */
  timeline: number[];
  /** index of the selected year in the GPP years, or −1 when GPP has no such year */
  yearIndex(): number;
  focusProvince(tis: string): void;
}

/** Buddhist-era year, which Thai readers expect. */
export const be = (ce: number) => ce + 543;
