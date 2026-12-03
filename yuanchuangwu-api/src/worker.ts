import "reflect-metadata";
import { ConfigModule } from "@nestjs/config";
import { rm, stat } from "fs/promises";
import { basename, join } from "path";
import { DataSource, Repository } from "typeorm";
import { databaseConfig } from "./database";
import * as entities from "./entities";
import { VideoJob, VideoJobMode, VideoJobStatus } from "./entities";
import { resolveUploadDir, VIDEO_OUTPUT_LIMIT } from "./uploads";
import { parseProgress, runProcess } from "./video-processing";

ConfigModule.forRoot();
const uploadDir = resolveUploadDir();
const entityList = Object.values(entities).filter(value => typeof value === "function");
const dataSource = new DataSource({ ...databaseConfig(), entities: entityList, synchronize: false } as never);
const pollMs = Number(process.env.VIDEO_WORKER_POLL_MS || 2000);
const timeoutMs = Number(process.env.VIDEO_WORKER_TIMEOUT_MS || 45 * 60 * 1000);
let stopping = false;
let activeController: AbortController | undefined;

const filePath = (name: string) => {
  if (basename(name) !== name) throw new Error("任务文件名无效");
  return join(uploadDir, name);
};

const failJob = async (repository: Repository<VideoJob>, job: VideoJob, error: unknown) => {
  const message = error instanceof Error ? error.message : "未知错误";
  job.status = VideoJobStatus.Failed;
  job.error = message.slice(0, 2000);
  job.completedAt = new Date();
  await repository.save(job);
  await Promise.all([
    rm(filePath(job.sourcePath), { force: true }),
    job.outputPath ? rm(filePath(job.outputPath), { force: true }) : Promise.resolve(),
  ]);
  console.error(JSON.stringify({ event: "video_job_failed", jobId: job.id, attempts: job.attempts, error: job.error }));
};

const claimNextJob = async (repository: Repository<VideoJob>) => dataSource.transaction(async manager => {
  const job = await manager.getRepository(VideoJob).createQueryBuilder("job")
    .setLock("pessimistic_write")
    .where("job.status = :status", { status: VideoJobStatus.Queued })
    .orderBy("job.createdAt", "ASC")
    .getOne();
  if (!job) return null;
  job.status = VideoJobStatus.Running;
  job.attempts += 1;
  job.progress = 0;
  job.error = undefined;
  job.startedAt = new Date();
  return manager.save(job);
});

const processJob = async (repository: Repository<VideoJob>, job: VideoJob) => {
  const source = filePath(job.sourcePath);
  const outputName = `video-job-${job.id}-${Date.now()}.mp4`;
  const output = filePath(outputName);
  job.outputPath = outputName;
  await repository.save(job);
  const started = Date.now();
  activeController = new AbortController();
  const cancelPoll = setInterval(async () => {
    const current = await repository.findOneBy({ id: job.id });
    if (!current || current.status !== VideoJobStatus.Running) activeController?.abort();
  }, 1000);
  cancelPoll.unref();
  try {
    const probe = await runProcess("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", source], { signal: activeController.signal, timeoutMs: 30_000 });
    if (probe.code !== 0) throw new Error(`无法读取视频：${probe.stderr || `ffprobe exited with ${probe.code}`}`);
    const duration = Number(probe.stdout);
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("无法读取视频时长");
    const targetBytes = job.mode === VideoJobMode.Smooth
      ? Math.max(1024 * 1024, Math.min(Math.floor(Number(job.originalSize) * 0.06), 190 * 1024 * 1024))
      : 190 * 1024 * 1024;
    const audioKbps = job.mode === VideoJobMode.Smooth ? 24 : 48;
    const videoKbps = Math.max(64, Math.floor(targetBytes * 8 / duration / 1000) - audioKbps - 12);
    const filter = job.mode === VideoJobMode.Smooth
      ? "scale=min(360\\,iw):-2:flags=lanczos,fps=24"
      : "scale=min(1920\\,iw):-2:flags=lanczos,fps=30";
    let progressBuffer = "", lastProgress = 0, lastSavedAt = 0;
    const result = await runProcess("ffmpeg", [
      "-y", "-i", source, "-vf", filter, "-c:v", "libx264", "-preset", "veryfast", "-threads", "1",
      "-b:v", `${videoKbps}k`, "-maxrate", `${videoKbps}k`, "-bufsize", `${videoKbps * 2}k`,
      "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", `${audioKbps}k`, "-ac", job.mode === VideoJobMode.Smooth ? "1" : "2",
      "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", output,
    ], {
      signal: activeController.signal,
      timeoutMs,
      onStdout: chunk => {
        progressBuffer = `${progressBuffer}${chunk}`.slice(-4000);
        const progress = parseProgress(progressBuffer, duration);
        if (progress > lastProgress && Date.now() - lastSavedAt >= 1000) {
          lastProgress = progress;
          lastSavedAt = Date.now();
          void repository.update({ id: job.id, status: VideoJobStatus.Running }, { progress });
        }
      },
    });
    if (result.code !== 0) throw new Error(result.stderr || `ffmpeg exited with ${result.code}`);
    const outputInfo = await stat(output);
    if (outputInfo.size > VIDEO_OUTPUT_LIMIT) throw new Error("压缩后视频仍超过 200MB");
    await rm(source, { force: true });
    job.status = VideoJobStatus.Completed;
    job.progress = 100;
    job.outputSize = outputInfo.size;
    job.completedAt = new Date();
    await repository.save(job);
    console.log(JSON.stringify({ event: "video_job_completed", jobId: job.id, inputBytes: Number(job.originalSize), outputBytes: outputInfo.size, durationSeconds: duration, elapsedMs: Date.now() - started }));
  } catch (error) {
    const current = await repository.findOneBy({ id: job.id });
    if (stopping && current?.status === VideoJobStatus.Running) {
      // Leave the task running so the replacement worker can recover it.
    } else if (current?.status === VideoJobStatus.Running && job.attempts < 2) {
      current.status = VideoJobStatus.Queued;
      current.error = error instanceof Error ? error.message.slice(0, 2000) : "未知错误";
      current.progress = 0;
      await repository.save(current);
      if (job.outputPath) await rm(filePath(job.outputPath), { force: true });
      console.warn(JSON.stringify({ event: "video_job_retry", jobId: job.id, attempts: job.attempts, error: current.error }));
    } else if (current?.status === VideoJobStatus.Running) {
      await failJob(repository, current, error);
    } else if (current?.status === VideoJobStatus.Failed) {
      await Promise.all([
        rm(filePath(current.sourcePath), { force: true }),
        current.outputPath ? rm(filePath(current.outputPath), { force: true }) : Promise.resolve(),
      ]);
    }
  } finally {
    clearInterval(cancelPoll);
    activeController = undefined;
  }
};

const recoverInterruptedJobs = async (repository: Repository<VideoJob>) => {
  const jobs = await repository.findBy({ status: VideoJobStatus.Running });
  for (const job of jobs) {
    if (job.outputPath) await rm(filePath(job.outputPath), { force: true });
    if (job.attempts < 2) {
      job.status = VideoJobStatus.Queued;
      job.progress = 0;
      job.error = "Worker 中断，任务自动重试";
      await repository.save(job);
    } else await failJob(repository, job, new Error("视频压缩服务中断，重试后仍未完成"));
  }
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const shutdown = () => { stopping = true; activeController?.abort(); };
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

async function bootstrap() {
  await dataSource.initialize();
  const repository = dataSource.getRepository(VideoJob);
  if (process.argv.includes("--check")) {
    await repository.count();
    await dataSource.destroy();
    return;
  }
  await recoverInterruptedJobs(repository);
  console.log(JSON.stringify({ event: "video_worker_started", pollMs, timeoutMs }));
  while (!stopping) {
    const job = await claimNextJob(repository);
    if (job) await processJob(repository, job);
    else await sleep(pollMs);
  }
  await dataSource.destroy();
}

bootstrap().catch(error => {
  console.error(JSON.stringify({ event: "video_worker_crashed", error: error instanceof Error ? error.message : String(error) }));
  process.exitCode = 1;
});
