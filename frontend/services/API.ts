import axios, { type InternalAxiosRequestConfig } from "axios";
import {
  lerToken,
  removerToken,
} from "@/app/(acesso_gestor)/login/acesso";

const rotasPublicas = ["/login"];

function endereco(config: InternalAxiosRequestConfig) {
  const caminho = config.url ?? "";
  if (caminho.startsWith("http://") || caminho.startsWith("https://")) {
    return caminho;
  }
  const base = config.baseURL?.replace(/\/$/, "") ?? "";
  return `${base}${caminho.startsWith("/") ? caminho : `/${caminho}`}`;
}

function anexarToken(config: InternalAxiosRequestConfig) {
  if (typeof window === "undefined") return config;

  const token = lerToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.delete("Content-Type");
  }

  return config;
}

const API = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "/api/node",
  headers: {
    "Content-Type": "application/json",
  },
});

API.interceptors.request.use(
  (config) => {
    const preparado = anexarToken(config);
    const metodo = preparado.method?.toUpperCase() ?? "GET";
    console.info(`[api] ${metodo} ${endereco(preparado)}`);
    return preparado;
  },
  (error: unknown) =>
    Promise.reject(error instanceof Error ? error : new Error(String(error))),
);

API.interceptors.response.use(
  (response) => {
    const metodo = response.config.method?.toUpperCase() ?? "GET";
    console.info(`[api] ${response.status} ${metodo} ${endereco(response.config)}`);
    return response;
  },
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const metodo = error.config?.method?.toUpperCase() ?? "GET";
      const destino = error.config ? endereco(error.config) : "";
      const status = error.response?.status ?? "sem resposta";
      console.error(`[api] falha ${status} ${metodo} ${destino}`);
    }

    if (axios.isAxiosError(error) && error.response?.status === 401) {
      if (typeof window !== "undefined") {
        removerToken();
        const publica = rotasPublicas.some((rota) =>
          window.location.pathname.startsWith(rota),
        );
        if (!publica) {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- interceptor sem router; a navegação completa limpa o estado
          window.location.href = "/login?sessao=invalida";
        }
      }
    }

    return Promise.reject(
      error instanceof Error ? error : new Error(String(error)),
    );
  },
);

export default API;
