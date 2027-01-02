import { Area } from "../core/area.ts";
import type { CollectionsChange, State } from "./logic.ts";

export const collections = new Area<State, CollectionsChange>("collections");
