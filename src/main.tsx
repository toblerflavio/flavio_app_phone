import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { areas } from "./areas.ts";
import { finishLogin } from "./core/auth.ts";
import { showError, start } from "./core/sync.ts";
import "./styles.css";

const problem = finishLogin();
start(areas);
if (problem) showError(problem);
void navigator.storage?.persist?.(); // please don't clear it when space gets tight
if ("serviceWorker" in navigator && import.meta.env.PROD) void navigator.serviceWorker.register("./sw.js");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
