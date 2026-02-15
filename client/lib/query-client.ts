import { QueryClient, QueryFunction } from "@tanstack/react-query";
import type { Persister, PersistedClient } from "@tanstack/react-query-persist-client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

function getDevFallbackHost(): string {
  // Android emulator maps host loopback to 10.0.2.2.
  if (Platform.OS === "android") return "10.0.2.2:5000";
  return "localhost:5000";
}

function getProdFallbackHost(): string {
  // Competition build safety: ensure prod has a working API even if EXPO_PUBLIC_DOMAIN
  // isn't injected into the JS bundle.
  return "localagent.replit.app";
}

export function getApiUrl(): string {
  let hostOrUrl = process.env.EXPO_PUBLIC_DOMAIN?.trim();

  if (!hostOrUrl) {
    hostOrUrl = __DEV__ ? getDevFallbackHost() : getProdFallbackHost();
    console.warn(
      `[Axyl] EXPO_PUBLIC_DOMAIN is not set. Falling back to ${hostOrUrl}.`,
    );
  }

  if (/^https?:\/\//i.test(hostOrUrl)) {
    return new URL(hostOrUrl).origin;
  }

  const isLocalHost =
    hostOrUrl.startsWith("localhost") ||
    hostOrUrl.startsWith("127.0.0.1") ||
    hostOrUrl.startsWith("10.0.2.2") ||
    hostOrUrl.startsWith("192.168.") ||
    hostOrUrl.startsWith("10.");
  const protocol = __DEV__ && isLocalHost ? "http" : "https";

  return new URL(`${protocol}://${hostOrUrl}`).origin;
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  route: string,
  data?: unknown | undefined,
): Promise<Response> {
  const baseUrl = getApiUrl();
  const url = new URL(route, baseUrl);

  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const baseUrl = getApiUrl();
    const url = new URL(queryKey.join("/") as string, baseUrl);

    const res = await fetch(url, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 60 * 24,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});

const CACHE_KEY = "AXYL_QUERY_CACHE";
let throttleTimer: ReturnType<typeof setTimeout> | null = null;

export const asyncStoragePersister: Persister = {
  persistClient: async (client: PersistedClient) => {
    if (throttleTimer) return;
    throttleTimer = setTimeout(() => { throttleTimer = null; }, 1000);
    try {
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(client));
    } catch {}
  },
  restoreClient: async () => {
    try {
      const data = await AsyncStorage.getItem(CACHE_KEY);
      return data ? (JSON.parse(data) as PersistedClient) : undefined;
    } catch {
      return undefined;
    }
  },
  removeClient: async () => {
    try {
      await AsyncStorage.removeItem(CACHE_KEY);
    } catch {}
  },
};
