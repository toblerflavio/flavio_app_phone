import { Area } from "../core/area.ts";
import type { PlanChange, PlanState, SportChange, SportState } from "./logic.ts";

export const plan = new Area<PlanState, PlanChange>("yearplan");
export const sport = new Area<SportState, SportChange>("exercise");
