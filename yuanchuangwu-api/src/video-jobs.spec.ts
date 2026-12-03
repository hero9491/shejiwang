import { NotFoundException } from "@nestjs/common";
jest.mock("sanitize-html", () => jest.fn((value: string) => value));
import { UploadController } from "./controllers";
import { VideoJobMode, VideoJobStatus } from "./entities";

const owner = { user: { id: 7, username: "owner", isAdmin: false, status: "active" } } as never;
const other = { user: { id: 8, username: "other", isAdmin: false, status: "active" } } as never;
const admin = { user: { id: 1, username: "admin", isAdmin: true, status: "active" } } as never;

describe("video job access", () => {
  const job = { id: 3, userId: 7, status: VideoJobStatus.Queued, mode: VideoJobMode.Smooth, sourcePath: "source.mp4", originalSize: 300, progress: 0 };
  const repository = {
    findOneBy: jest.fn(),
    save: jest.fn(async value => value),
    create: jest.fn(value => value),
  };
  const controller = new UploadController(repository as never);

  beforeEach(() => jest.clearAllMocks());

  it("allows the owner and an admin to query a job repeatedly", async () => {
    repository.findOneBy.mockResolvedValue(job);
    await expect(controller.videoJob(owner, "3")).resolves.toMatchObject({ jobId: 3, status: "queued" });
    await expect(controller.videoJob(owner, "3")).resolves.toMatchObject({ jobId: 3, progress: 0 });
    await expect(controller.videoJob(admin, "3")).resolves.toMatchObject({ jobId: 3 });
  });

  it("hides another user's job", async () => {
    repository.findOneBy.mockResolvedValue(job);
    await expect(controller.videoJob(other, "3")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("marks an active job failed when cancelled", async () => {
    repository.findOneBy.mockResolvedValue({ ...job });
    await expect(controller.cancelVideoJob(owner, "3")).resolves.toEqual({ success: true });
    expect(repository.save).toHaveBeenCalledWith(expect.objectContaining({ status: VideoJobStatus.Failed, error: "任务已取消" }));
  });

  it("queues video compression and returns 202 without starting ffmpeg", async () => {
    repository.save.mockImplementation(async value => ({ id: 9, ...value }));
    const response = { status: jest.fn() };
    const file = { filename: "large.mp4", originalname: "large.mp4", mimetype: "video/mp4", size: 250 * 1024 * 1024 };
    await expect(controller.upload(owner, response as never, "original", file as never)).resolves.toMatchObject({ jobId: 9, status: "queued" });
    expect(response.status).toHaveBeenCalledWith(202);
    expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 7, sourcePath: "large.mp4", mode: VideoJobMode.Standard }));
  });
});
