export async function startAssistant() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;

  try {
    const { boot } = await import("./runtime/index.js");

    const result = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href
    });

    const engine = result.engine;
    const needsKey = !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");

    status.textContent = needsKey
      ? "Assistant loaded. Add your own AI provider key in settings to start."
      : "Assistant connected to this page.";

    return engine;
  } catch (error) {
    status.textContent =
      "Assistant unavailable. You can still use the evidence portal directly.";
    console.error("Assistant startup failed:", error);
    return null;
  }
}