import { extname, isAbsolute, join } from "path";

export const IMAGE_LIMIT = 10 * 1024 * 1024;
export const VIDEO_OUTPUT_LIMIT = 200 * 1024 * 1024;
export const UPLOAD_LIMIT = 500 * 1024 * 1024;

type UploadFileMetadata = Pick<Express.Multer.File, "mimetype" | "originalname">;

const uploadMimeTypes: Record<string, readonly string[]> = {
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".webp": ["image/webp"],
  ".gif": ["image/gif"],
  ".mp4": ["video/mp4"],
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip"],
  ".xls": ["application/vnd.ms-excel"],
  ".xlsx": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/zip"],
  ".csv": ["text/csv", "text/comma-separated-values", "application/csv", "application/vnd.ms-excel"],
  ".ppt": ["application/vnd.ms-powerpoint"],
  ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/zip"],
  ".txt": ["text/plain"],
  ".rtf": ["application/rtf", "text/rtf", "text/richtext"],
  ".odt": ["application/vnd.oasis.opendocument.text", "application/zip"],
  ".ods": ["application/vnd.oasis.opendocument.spreadsheet", "application/zip"],
  ".odp": ["application/vnd.oasis.opendocument.presentation", "application/zip"],
  ".zip": ["application/zip", "application/x-zip-compressed"],
  ".rar": ["application/vnd.rar", "application/x-rar-compressed"],
  ".7z": ["application/x-7z-compressed"],
};

const genericMimeExtensions = new Set([
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".csv",
  ".ppt",
  ".pptx",
  ".txt",
  ".rtf",
  ".odt",
  ".ods",
  ".odp",
  ".zip",
  ".rar",
  ".7z",
]);

export const uploadExtension = (file: UploadFileMetadata) => {
  const extension = extname(file.originalname).toLowerCase();
  if (!extension) {
    return (
      {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
      }[file.mimetype] || ""
    );
  }
  const mimeTypes = uploadMimeTypes[extension];
  if (!mimeTypes) return "";
  if (mimeTypes.includes(file.mimetype)) return extension === ".jpeg" ? ".jpg" : extension;
  if (file.mimetype === "application/octet-stream" && genericMimeExtensions.has(extension)) return extension;
  return "";
};

export const isUploadTypeAllowed = (file: UploadFileMetadata) => Boolean(uploadExtension(file));

export const resolveUploadDir = () => {
  const configured = process.env.UPLOAD_DIR || "uploads";
  return isAbsolute(configured) ? configured : join(process.cwd(), configured);
};
