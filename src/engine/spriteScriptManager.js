import { createPlaybackClock } from "./blockRuntime.js";

/**
 * Owns independent script lifecycles per sprite. A sprite can run, pause,
 * resume or stop its own script without changing another sprite's clock.
 */
export function createSpriteScriptManager({ run, onChange, onError } = {}) {
  if (typeof run !== "function") throw new Error("Une fonction d’exécution est requise.");

  const scripts = new Map();

  const publish = (name, entry, status) => {
    entry.status = status;
    onChange?.({ spriteName: name, status, elapsed: entry.clock.elapsed() });
  };

  const start = (spriteName, script) => {
    const name = String(spriteName || "").trim();
    if (!name || name.length > 80) throw new Error("Nom de sprite invalide.");
    const existing = scripts.get(name);
    if (existing && ["running", "paused"].includes(existing.status)) return existing.promise;

    const controller = new AbortController();
    const clock = createPlaybackClock();
    const entry = { controller, clock, status: "running", promise: null };
    scripts.set(name, entry);
    publish(name, entry, "running");

    entry.promise = Promise.resolve()
      .then(() => run(name, script, { signal: controller.signal, playback: clock }))
      .then((result) => {
        if (scripts.get(name) === entry && entry.status !== "stopped") publish(name, entry, "finished");
        return result;
      })
      .catch((error) => {
        if (scripts.get(name) === entry && entry.status !== "stopped") {
          publish(name, entry, controller.signal.aborted ? "stopped" : "error");
          if (!controller.signal.aborted) onError?.(name, error);
        }
        return undefined;
      });
    return entry.promise;
  };

  const pause = (spriteName) => {
    const entry = scripts.get(String(spriteName || ""));
    if (!entry || entry.status !== "running") return false;
    entry.clock.pause();
    publish(String(spriteName), entry, "paused");
    return true;
  };

  const resume = (spriteName) => {
    const entry = scripts.get(String(spriteName || ""));
    if (!entry || entry.status !== "paused") return false;
    entry.clock.resume();
    publish(String(spriteName), entry, "running");
    return true;
  };

  const stop = (spriteName) => {
    const name = String(spriteName || "");
    const entry = scripts.get(name);
    if (!entry || !["running", "paused"].includes(entry.status)) return false;
    entry.status = "stopped";
    entry.controller.abort();
    entry.clock.pause();
    onChange?.({ spriteName: name, status: "stopped", elapsed: entry.clock.elapsed() });
    return true;
  };

  const pauseAll = () => {
    let changed = 0;
    for (const name of scripts.keys()) if (pause(name)) changed += 1;
    return changed;
  };

  const resumeAll = () => {
    let changed = 0;
    for (const name of scripts.keys()) if (resume(name)) changed += 1;
    return changed;
  };

  const stopAll = () => {
    let changed = 0;
    for (const name of scripts.keys()) if (stop(name)) changed += 1;
    return changed;
  };

  const getStatus = (spriteName) => scripts.get(String(spriteName || ""))?.status || "idle";
  const getStatuses = () => Object.fromEntries([...scripts].map(([name, entry]) => [name, {
    status: entry.status,
    elapsed: entry.clock.elapsed(),
  }]));

  return { start, pause, resume, pauseAll, resumeAll, stop, stopAll, getStatus, getStatuses };
}
