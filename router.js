// GitHub Pages and local files never attempt to contact a private server.
const localAPI = location.origin === "http://127.0.0.1:8765";
const model = document.querySelector("#model");
model.disabled = true;
const banner = document.createElement("div");
banner.className = "result";
document.querySelector("main").prepend(banner);
banner.textContent = localAPI
  ? "Connecting to the local API…"
  : "Browser demo · Offline rules · Session only";
if (!localAPI) model.closest("label").hidden = true;
async function api(path, body) {
  const response = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!response.ok)
    throw Error("API request failed (" + response.status + ").");
  return response.json();
}
async function connect() {
  if (!localAPI) return [];
  const status = await api("status");
  model.disabled = !status.model_configured;
  model.checked = status.model_configured;
  banner.textContent =
    "Local API · SQLite stores demo inputs and results on this device · " +
    (model.checked ? "LLM requested" : "Rules only");
  return await api("history");
}
function failed(err) {
  banner.textContent =
    err.message + " Check the server and refresh. No automatic retry.";
}
