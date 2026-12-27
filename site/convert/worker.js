import { Engine } from "./engine.js";

let engine;
addEventListener("message", async ({ data }) => {
  if (data.type === "init") {
    try {
      engine = await Engine.create(data.module, data.glue);
      postMessage({ type: "ready" });
    } catch (error) {
      postMessage({ type: "dead", message: String(error?.message ?? error) });
    }
  } else if (data.type === "forget") {
    engine?.forget(data.ids);
  } else {
    try {
      const result = await engine.run(data.job);
      postMessage({ type: "done", n: data.n, result }, result.buffer ? [result.buffer] : []);
    } catch (error) {
      postMessage({ type: "failed", n: data.n, message: error.message });
    }
  }
});
