import type { APIRoute } from "astro";

/** Yandex and legacy browsers request /favicon.ico by default. */
export const GET: APIRoute = () =>
  new Response(null, {
    status: 308,
    headers: { Location: "/favicon.png" },
  });
