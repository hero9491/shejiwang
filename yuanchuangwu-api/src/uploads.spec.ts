import { isAbsolute } from "path";
import { isUploadTypeAllowed, resolveUploadDir, uploadExtension } from "./uploads";

describe("upload directory", () => {
  const original = process.env.UPLOAD_DIR;

  afterEach(() => {
    if (original === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = original;
  });

  it("preserves an absolute configured path", () => {
    process.env.UPLOAD_DIR = "/opt/yuanchuangwu/shared/uploads";
    expect(resolveUploadDir()).toBe("/opt/yuanchuangwu/shared/uploads");
  });

  it("resolves a relative configured path", () => {
    process.env.UPLOAD_DIR = "uploads";
    expect(isAbsolute(resolveUploadDir())).toBe(true);
  });
});

describe("upload file types", () => {
  const file = (originalname: string, mimetype: string) => ({ originalname, mimetype });

  it.each([
    ["guide.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
    ["sheet.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"],
    ["slides.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx"],
    ["safari-document.docx", "application/zip", ".docx"],
    ["archive.rar", "application/vnd.rar", ".rar"],
    ["portable.7z", "application/octet-stream", ".7z"],
    ["clipboard", "image/png", ".png"],
  ])("accepts %s and preserves its extension", (originalname, mimetype, extension) => {
    expect(uploadExtension(file(originalname, mimetype))).toBe(extension);
    expect(isUploadTypeAllowed(file(originalname, mimetype))).toBe(true);
  });

  it.each([
    ["script.html", "text/html"],
    ["payload.exe", "application/octet-stream"],
    ["fake.docx", "text/html"],
  ])("rejects unsafe or mismatched file %s", (originalname, mimetype) => {
    expect(uploadExtension(file(originalname, mimetype))).toBe("");
    expect(isUploadTypeAllowed(file(originalname, mimetype))).toBe(false);
  });
});
