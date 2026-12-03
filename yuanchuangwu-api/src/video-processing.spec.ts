import { parseProgress, runProcess } from "./video-processing";

describe("video processing", () => {
  it("parses ffmpeg progress and caps it before completion", () => {
    expect(parseProgress("out_time_ms=5000000\nprogress=continue\n", 10)).toBe(50);
    expect(parseProgress("out_time_ms=20000000\n", 10)).toBe(99);
    expect(parseProgress("progress=continue\n", 10)).toBe(0);
  });

  it("terminates a process group when aborted", async () => {
    const controller = new AbortController();
    const pending = runProcess(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { signal: controller.signal });
    setTimeout(() => controller.abort(), 50);
    await expect(pending).rejects.toThrow("任务已取消");
  });

  it("enforces a hard timeout", async () => {
    await expect(runProcess(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { timeoutMs: 50 })).rejects.toThrow("视频压缩超时");
  });
});
