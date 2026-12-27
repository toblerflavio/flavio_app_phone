/** Google login by going to Google's page and back: no foreign code runs in this app. Google gives
 * access for about an hour; after that it takes another tap. */
import { CLIENT_ID, SCOPE } from "./config.ts";
import { load, newId, save } from "./store.ts";

interface Token {
  token: string;
  until: number;
}

export function accessToken(): string | null {
  const x = load<Token>("token");
  return x && x.until > Date.now() ? x.token : null;
}
export const dropToken = () => save("token", null);

export function login(): void {
  const state = newId();
  save("login", state);
  const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: location.origin + location.pathname, response_type: "token", scope: SCOPE, state });
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
}

/** Back from Google: takes the access out of the address. Returns what went wrong, if anything. */
export function finishLogin(): string | null {
  const q = new URLSearchParams(location.hash.slice(1));
  if (!q.has("state")) return null;
  history.replaceState(null, "", location.pathname);
  const expected = load<string>("login");
  save("login", null);
  if (!expected || q.get("state") !== expected) return "Die Anmeldung hat nicht geklappt. Versuche es nochmals.";
  const token = q.get("access_token");
  if (!token) return q.get("error") === "access_denied" ? "Du hast den Zugriff nicht erlaubt." : `Google meldet: ${q.get("error")}`;
  if (!(q.get("scope") ?? "").split(" ").includes(SCOPE)) return "Ohne Zugriff auf Google Drive geht der Abgleich nicht. Melde dich nochmals an und erlaube ihn.";
  save("token", { token, until: Date.now() + (Number(q.get("expires_in")) - 60) * 1000 });
  return null;
}
