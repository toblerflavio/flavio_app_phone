import { Area } from "../core/area.ts";
import type { BucketChange, State } from "./logic.ts";

export const bucket = new Area<State, BucketChange>("bucket");
