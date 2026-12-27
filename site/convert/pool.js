// Compile heme.wasm once, share the module with a set of workers and keep them fed.
import { Engine } from "./engine.js";

const GRACE = 120; // ms an unwanted job may keep a core before its worker is replaced
const HEAD_START = 300; // ms the first worker gets to fill the HTTP cache for the others

/** Rank for work nobody asked for yet. */
export const GUESS = 2;
export const CORES = Math.min(navigator.hardwareConcurrency || 4, 6);

// The served folder decides where the glue lives: deployed beside the playground,
// or straight from pkg/ when this repo itself is the web root.
function glueUrl() {
  const checkout = isLocal() && location.pathname.includes("/site/convert/");
  return new URL(checkout ? "../../pkg/wasm/web/heme-wasm.js" : "../playground/heme-wasm.js", location.href).href;
}

function isLocal() {
  return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(location.hostname);
}

// ?wasm= is for local testing. In production it can't point the page at someone else's binary.
export function wasmUrl() {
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

export class Pool {
  #module; #glue = glueUrl();
  #slots = []; #queue = [];
  #n = 0; #timer;

  /** @param {(lane: number, busy: boolean) => void} onLane */
  constructor(onLane) {
    this.onLane = onLane;
  }

  get size() { return this.#slots.length; }
  get mode() { return this.#slots[0]?.engine ? "main" : "workers"; }

  /** Jobs can be queued before this resolves. They start as soon as the first worker is up. */
  async start() {
    this.#module = await compileModule(wasmUrl());
    import(this.#glue).catch(() => {}); // in memory in case we ever need #runHere() offline
    const first = this.#spawn(0);
    await Promise.race([first.catch(() => {}), pause(HEAD_START)]);
    const booting = [first, ...Array.from({ length: CORES - 1 }, (_, i) => this.#spawn(i + 1))];
    try {
      await Promise.any(booting);
    } catch {
      await this.#runHere();
    }
    // One stalled worker shouldn't hold up the rest.
    await Promise.race([Promise.allSettled(booting), pause(1000)]);
  }

  // Workers can be blocked by policy, or lack module support. One slow lane beats none.
  async #runHere() {
    const engine = await Engine.create(this.#module, this.#glue);
    this.#slots = [{ lane: 0, engine, task: null, files: new Set() }];
    this.#pump();
  }

  /** Boot a worker, trying again once in case the network dropped one of its modules. */
  #spawn(lane) {
    return this.#boot(lane).catch(() => pause(400).then(() => this.#boot(lane)));
  }

  #boot(lane) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module", name: `heme-${lane + 1}` });
      const slot = { lane, worker, task: null, files: new Set() };
      const die = message => {
        worker.terminate();
        reject(new Error(message));
        if (!this.#slots.includes(slot)) return;
        this.#slots = this.#slots.filter(other => other !== slot);
        this.#release(slot)?.reject(new Error("This one was too much for the browser. Try a max size."));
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

  // A replacement only takes over if the old worker is still stuck on unwanted work.
  #install(slot) {
    const old = this.#slots.find(({ lane }) => lane === slot.lane);
    if (old && !old.replacing) {
      slot.worker.terminate();
      return;
    }
    if (old) {
      const task = this.#release(old);
      // Only retry a live thumbnail once its worker is actually interrupted.
      // It may have finished or been cancelled while the replacement booted.
      if (!task.stale) this.#queue.push(task);
      old.worker.terminate();
    }
    this.#slots = this.#slots.filter(other => other !== old).concat(slot).sort((a, b) => a.lane - b.lane);
  }

  #release(slot) {
    const { task } = slot;
    slot.task = null;
    slot.replacing = false;
    if (task) this.onLane(slot.lane, false);
    return task;
  }

  /**
   * Queue a job. A newer job with the same key supersedes the older one, which resolves to null.
   * @param {{key: string, rank?: number, weight?: number}} options Lower ranks run first, then heavier jobs.
   */
  run(job, { key, rank = 0, weight = 0 }) {
    this.#drop(task => task.key === key);
    return new Promise((resolve, reject) => {
      this.#queue.push({ n: ++this.#n, job, key, rank, weight, resolve, reject });
      this.#pump();
    });
  }

  cancel(match) {
    this.#drop(match);
    this.#pump();
  }

  // A running job is only marked here. #reap() decides its fate.
  #drop(match) {
    this.#queue = this.#queue.filter(task => {
      if (match(task)) task.resolve(null);
      return !match(task);
    });
    for (const { task } of this.#slots) {
      if (task && !task.stale && match(task)) {
        task.stale = true;
        task.resolve(null);
      }
    }
  }

  forget(ids) {
    for (const slot of this.#slots) {
      slot.engine?.forget(ids);
      slot.worker?.postMessage({ type: "forget", ids });
      for (const id of ids) slot.files.delete(id);
    }
  }

  #pump() {
    clearTimeout(this.#timer);
    // Heaviest first keeps every core busy to the end of a batch.
    this.#queue.sort((a, b) => a.rank - b.rank || b.weight - a.weight || a.n - b.n);
    let idle = this.#slots.filter(slot => !slot.task);
    while (idle.length && this.#queue.length) {
      // Guesses never take the last core, so a real job always starts at once.
      if (this.#queue[0].rank >= GUESS && idle.length < 2) break;
      const task = this.#queue.shift();
      const slot = idle.find(({ files }) => files.has(task.job.id)) ?? idle[0];
      idle = idle.filter(other => other !== slot);
      this.#assign(slot, task);
    }
    this.#reap();
  }

  #assign(slot, task) {
    slot.task = task;
    task.since = performance.now();
    slot.files.add(task.job.id);
    this.onLane(slot.lane, true);
    if (slot.worker) slot.worker.postMessage({ type: "job", n: task.n, job: task.job });
    else {
      // Let the page paint between jobs when there is no worker to hide behind.
      setTimeout(() => slot.engine.run(task.job).then(task.resolve, task.reject).finally(() => {
        this.#release(slot);
        this.#pump();
      }), 16);
    }
  }

  // Wasm runs to completion, so an unwanted job is ended by replacing its worker. The new one
  // boots first: if it can't load, say offline, the old worker simply finishes and carries on.
  #reap() {
    const now = performance.now();
    const rank = this.#queue[0]?.rank ?? Infinity;
    let wanted = this.#queue.filter(task => task.rank === rank).length;
    for (const slot of this.#slots) {
      const { task, worker, lane } = slot;
      if (!worker || !task || slot.replacing) continue;
      if (!task.stale && !(task.rank > rank && wanted-- > 0)) continue;
      if (now - task.since < GRACE) {
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => this.#pump(), GRACE);
        continue;
      }
      slot.replacing = true;
      // Leave a live thumbnail pending until #install can requeue it.
      if (task.rank !== 1) {
        task.stale = true;
        task.resolve(null);
      }
      this.#boot(lane).catch(() => { slot.replacing = false; });
    }
  }
}
