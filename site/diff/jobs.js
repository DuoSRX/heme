// Compile heme.wasm once and share it with a few workers: one for each image, one for the diff.
import { Engine } from "./engine.js";

const LANES = Math.min(navigator.hardwareConcurrency || 2, 3);
const GRACE = 120; // ms an outdated job may keep a worker that something else is waiting for

function isLocal() {
  return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(location.hostname);
}

// Deployed, the glue sits beside the playground. With this repo as the web root it is under pkg/.
function glueUrl() {
  const checkout = isLocal() && location.pathname.includes("/site/diff/");
  return new URL(checkout ? "../../pkg/wasm/web/heme-wasm.js" : "../playground/heme-wasm.js", location.href).href;
}

// ?wasm= is for local testing. In production it can't point the page at someone else's binary.
function wasmUrl() {
  const fallback = new URL("../playground/heme.wasm", location.href);
  const asked = new URLSearchParams(location.search).get("wasm");
  if (!asked || !URL.canParse(asked, location.href)) return fallback;
  const url = new URL(asked, location.href);
  return isLocal() || url.origin === location.origin ? url : fallback;
}

async function compileModule(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`heme.wasm didn’t load (HTTP ${response.status})`);
  return response.headers.get("content-type")?.startsWith("application/wasm")
    ? WebAssembly.compileStreaming(response)
    : WebAssembly.compile(await response.arrayBuffer());
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export class Jobs {
  #module; #glue = glueUrl();
  #slots = []; #queue = [];
  #n = 0; #timer;

  get size() { return this.#slots.length; }

  /** Jobs can be queued before this resolves. They start as soon as the first worker is up. */
  async start() {
    this.#module = await compileModule(wasmUrl());
    import(this.#glue).catch(() => {}); // in memory in case we ever need #runHere() offline
    const booting = Array.from({ length: LANES }, (_, lane) => this.#spawn(lane));
    try {
      await Promise.any(booting);
    } catch {
      await this.#runHere();
    }
  }

  // Workers can be blocked by policy, or lack module support. The page itself can do the work.
  async #runHere() {
    this.#slots = [{ lane: 0, engine: await Engine.create(this.#module, this.#glue), task: null }];
    this.#pump();
  }

  /** Boot a worker, trying again once in case the network dropped one of its modules. */
  #spawn(lane) {
    return this.#boot(lane).catch(() => pause(400).then(() => this.#boot(lane)));
  }

  #boot(lane) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module", name: `heme-diff-${lane + 1}` });
      const slot = { lane, worker, task: null };
      const die = message => {
        worker.terminate();
        reject(new Error(message));
        if (!this.#slots.includes(slot)) return;
        this.#slots = this.#slots.filter(other => other !== slot);
        this.#release(slot)?.reject(new Error("This one was too much for the browser. Try the CLI."));
        this.#spawn(lane).catch(() => { if (!this.#slots.length) return this.#runHere(); });
      };
      worker.addEventListener("error", event => {
        event.preventDefault();
        die(event.message);
      });
      worker.addEventListener("messageerror", () => die("The compiled module could not be shared"));
      worker.addEventListener("message", ({ data }) => {
        if (data.type === "ready") {
          this.#install(slot);
          resolve();
        } else if (data.type === "dead") {
          die(data.message);
        } else if (slot.task?.n === data.n) {
          const task = this.#release(slot);
          if (data.type === "done") task.resolve(data.result);
          else task.reject(new Error(data.message));
        }
        this.#pump();
      });
      worker.postMessage({ type: "init", module: this.#module, glue: this.#glue });
    });
  }

  // A replacement only takes over if the old worker is still stuck on outdated work.
  #install(slot) {
    const old = this.#slots.find(({ lane }) => lane === slot.lane);
    if (old && !old.replacing) return slot.worker.terminate();
    old?.worker.terminate();
    this.#slots = this.#slots.filter(other => other !== old).concat(slot);
  }

  #release(slot) {
    const { task } = slot;
    slot.task = null;
    slot.replacing = false;
    return task;
  }

  /** Queue a job. A newer job with the same key supersedes the older one, which resolves to null. */
  run(job, key) {
    this.cancel(key);
    if (key !== "warm") this.cancel("warm");
    return new Promise((resolve, reject) => {
      this.#queue.push({ n: ++this.#n, job, key, resolve, reject });
      this.#pump();
    });
  }

  cancel(key) {
    this.#queue = this.#queue.filter(task => {
      if (task.key === key) task.resolve(null);
      return task.key !== key;
    });
    for (const { task } of this.#slots) {
      if (task?.key !== key) continue;
      task.stale = true;
      task.resolve(null);
    }
  }

  forget(ids) {
    for (const { engine, worker } of this.#slots) {
      engine?.forget(ids);
      worker?.postMessage({ type: "forget", ids });
    }
  }

  #pump() {
    clearTimeout(this.#timer);
    for (const slot of this.#slots) {
      if (!this.#queue.length) return;
      if (!slot.task) this.#assign(slot, this.#queue.shift());
    }
    if (this.#queue.length) this.#reap();
  }

  #assign(slot, task) {
    slot.task = task;
    task.since = performance.now();
    if (slot.worker) return slot.worker.postMessage({ type: "job", n: task.n, job: task.job });
    // Let the page paint between jobs when there is no worker to hide behind.
    setTimeout(() => slot.engine.run(task.job).then(task.resolve, task.reject).finally(() => {
      this.#release(slot);
      this.#pump();
    }), 16);
  }

  // Wasm runs to completion, so an outdated job is ended by replacing its worker. The new one
  // boots first: if it can't load, say offline, the old worker simply finishes and carries on.
  #reap() {
    const now = performance.now();
    let waiting = this.#queue.length;
    for (const slot of this.#slots) {
      if (!slot.worker || !slot.task?.stale || !waiting) continue;
      waiting--;
      if (slot.replacing) continue;
      if (now - slot.task.since < GRACE) {
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => this.#pump(), GRACE);
        continue;
      }
      slot.replacing = true;
      this.#boot(slot.lane).catch(() => { slot.replacing = false; });
    }
  }
}
