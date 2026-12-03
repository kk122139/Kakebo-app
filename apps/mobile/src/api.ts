import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
const base = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000";
export const usesHostedApi = base.startsWith("https://");

export async function waitForHostedApi() {
  if (!usesHostedApi) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 75000);
  try {
    const response = await fetch(base + "/health", {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error();
  } catch {
    // Allow the user to open the login screen if the host is unavailable.
  } finally {
    clearTimeout(timer);
  }
}
let access = "";
let refresh = "";
let refreshPending: Promise<boolean> | null = null;
// En web los tokens viven solo en memoria: no se persisten en localStorage.
export async function storeSession(tokens: {
  accessToken: string;
  refreshToken: string;
}) {
  access = tokens.accessToken;
  refresh = tokens.refreshToken;
  if (Platform.OS !== "web")
    await SecureStore.setItemAsync("kakebo.refresh", refresh);
}
export async function clearSession() {
  access = "";
  refresh = "";
  if (Platform.OS !== "web")
    await SecureStore.deleteItemAsync("kakebo.refresh");
}
async function sessionFetch(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
async function renew() {
  if (!refresh) return false;
  try {
    const res = await sessionFetch(base + "/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: refresh }),
    });
    if (!res.ok) {
      await clearSession();
      return false;
    }
    await storeSession(await res.json());
    return true;
  } catch {
    return false;
  }
}
export async function restore() {
  if (Platform.OS !== "web")
    refresh = (await SecureStore.getItemAsync("kakebo.refresh")) || "";
  return renew();
}
export async function logout() {
  try {
    if (refresh)
      await sessionFetch(base + "/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: refresh }),
      });
  } catch {
    // Even offline, sign out locally; the remote refresh token expires normally.
  } finally {
    await clearSession();
  }
}
export async function api(
  path: string,
  method = "GET",
  body?: unknown,
  retry = true,
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(access ? { Authorization: "Bearer " + access } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new Error("No se pudo conectar. Revisa la API y tu conexión.");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 && retry && !path.startsWith("/auth")) {
    if (!refreshPending)
      refreshPending = renew().finally(() => {
        refreshPending = null;
      });
    if (await refreshPending) return api(path, method, body, false);
  }
  const raw = await res.text();
  let data: any = null;
  if (raw.trim()) {
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(
        "La API devolvió una respuesta no válida. Intenta nuevamente.",
      );
    }
  }
  if (!res.ok)
    throw new Error(
      Array.isArray(data?.message)
        ? data.message.join(" · ")
        : data?.message || "No se pudo completar la operación",
    );
  return data;
}
