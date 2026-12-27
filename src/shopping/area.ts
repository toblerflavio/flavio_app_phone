import { Area } from "../core/area.ts";
import type { ShoppingChange, State } from "./logic.ts";

export const shopping = new Area<State, ShoppingChange>("shopping");
