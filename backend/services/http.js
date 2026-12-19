export const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export function handle(fn) {
  return async (req) => {
    if (req.headers.get("x-habraac") !== "1") return reply("Forbidden", 403);
    try {
      return await fn(req);
    } catch (e) {
      return reply(
        e instanceof SyntaxError
          ? "Invalid request"
          : "Check MongoDB and backend/.env.local",
        503,
      );
    }
  };
}
