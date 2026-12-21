const secret = process.env.PROJECT_JOBS_SECRET;
if (!secret || secret.length < 32)
  throw Error("Set PROJECT_JOBS_SECRET before starting the worker.");
const base = process.env.PROJECT_JOBS_URL || "http://127.0.0.1:3001";
const endpoint = new URL("/api/projects/jobs", base);
let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: "Bearer " + secret, "x-habraac": "1" },
      signal: AbortSignal.timeout(55000),
    });
    if (!response.ok) throw Error("HTTP " + response.status);
    const result = await response.json();
    if (result.failures)
      process.stderr.write(
        "Projects reminders reported email failures. Inspect the project mail log.\n",
      );
  } catch (error) {
    process.stderr.write(
      "Projects reminder run failed: " + error.message + "\n",
    );
  } finally {
    running = false;
  }
}
await tick();
const timer = setInterval(tick, 60000);
for (const event of ["SIGINT", "SIGTERM"])
  process.once(event, () => clearInterval(timer));
