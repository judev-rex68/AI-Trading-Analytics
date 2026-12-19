// Only the question and allowed route names are sent to the optional local service.
async function route(question, choices, fallback) {
  if (!document.querySelector("#model").checked) return [fallback, "Offline"];
  try {
    const response = await fetch("/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, choices }),
      signal: AbortSignal.timeout(30000),
    });
    const { tool } = await response.json();
    if (!response.ok || !choices.includes(tool)) throw Error();
    return [tool, "Local LLM"];
  } catch {
    return [fallback, "Model unavailable · offline fallback"];
  }
}
const model = document.querySelector("#model");
model.disabled =
  location.protocol === "file:" || location.hostname !== "127.0.0.1";
