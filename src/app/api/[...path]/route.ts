import { connection } from "next/server";

// Catch-all for unknown /api paths (the i18n proxy skips /api): a JSON 404
// instead of falling through to the HTML not-found page.
async function notFound() {
  await connection();

  return Response.json(
    { error: "not_found" },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

export {
  notFound as GET,
  notFound as POST,
  notFound as PUT,
  notFound as PATCH,
  notFound as DELETE,
  notFound as HEAD,
  notFound as OPTIONS,
};
