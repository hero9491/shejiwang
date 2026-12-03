import { spawn } from "child_process";

export type ProcessResult = { stdout: string; stderr: string; code: number | null };

export const runProcess = (
  command: string,
  args: string[],
  options: { signal?: AbortSignal; timeoutMs?: number; onStdout?: (chunk: string) => void } = {},
) => new Promise<ProcessResult>((resolve, reject) => {
  const child = spawn(command, args, { detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "", settled = false;
  let timedOut = false;
  let forceTimer: NodeJS.Timeout | undefined;
  const terminate = () => {
    if (child.pid) {
      try { process.kill(-child.pid, "SIGTERM"); } catch { /* process already exited */ }
      forceTimer = setTimeout(() => {
        try { if (child.pid) process.kill(-child.pid, "SIGKILL"); } catch { /* process already exited */ }
      }, 5000);
      forceTimer.unref();
    }
  };
  const abort = () => terminate();
  if (options.signal?.aborted) terminate();
  else options.signal?.addEventListener("abort", abort, { once: true });
  const timeout = options.timeoutMs ? setTimeout(() => { timedOut = true; terminate(); }, options.timeoutMs) : undefined;
  timeout?.unref();
  child.stdout.on("data", chunk => {
    const text = String(chunk);
    stdout += text;
    options.onStdout?.(text);
  });
  child.stderr.on("data", chunk => { stderr = `${stderr}${String(chunk)}`.slice(-8000); });
  child.on("error", error => {
    if (settled) return;
    settled = true;
    options.signal?.removeEventListener("abort", abort);
    if (timeout) clearTimeout(timeout);
    if (forceTimer) clearTimeout(forceTimer);
    reject(error);
  });
  child.on("close", code => {
    if (settled) return;
    settled = true;
    options.signal?.removeEventListener("abort", abort);
    if (timeout) clearTimeout(timeout);
    if (forceTimer) clearTimeout(forceTimer);
    if (options.signal?.aborted) reject(new Error("任务已取消"));
    else if (timedOut) reject(new Error("视频压缩超时"));
    else resolve({ stdout: stdout.trim(), stderr, code });
  });
});

export const parseProgress = (buffer: string, duration: number) => {
  const matches = [...buffer.matchAll(/out_time_ms=(\d+)/g)];
  if (!matches.length || duration <= 0) return 0;
  return Math.max(1, Math.min(99, Math.floor(Number(matches.at(-1)?.[1]) / 1_000_000 / duration * 100)));
};
