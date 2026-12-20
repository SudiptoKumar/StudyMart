import { callApi } from "./api";

export const PRODUCT_IMAGES_BUCKET = "product-images";
export const PRODUCT_FILES_BUCKET = "product-files";

type StorageKind = "image" | "file" | "preview";

type PresignResult = {
  key: string;
  uploadUrl: string;
  publicUrl: string | null;
};

async function presign(
  kind: StorageKind,
  name: string,
  contentType: string,
  size: number,
): Promise<PresignResult> {
  return callApi<PresignResult>("storage.presign", { kind, name, contentType, size });
}

function putWithProgress(
  uploadUrl: string,
  body: Blob,
  contentType: string,
  onProgress?: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", contentType);
    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Upload failed (HTTP ${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    xhr.send(body);
  });
}

async function uploadViaPresign(
  kind: StorageKind,
  body: Blob,
  name: string,
  contentType: string,
  onProgress?: (pct: number) => void,
): Promise<PresignResult> {
  onProgress?.(5);
  const result = await presign(kind, name, contentType, body.size);
  await putWithProgress(result.uploadUrl, body, contentType, onProgress);
  onProgress?.(100);
  return result;
}

/** Upload a product cover image. Returns the storage key and public URL. */
export async function uploadProductImage(file: Blob, originalName = "image.jpg") {
  const ext = originalName.split(".").pop()?.toLowerCase() || "jpg";
  const contentType = file.type || `image/${ext}`;
  const { key, publicUrl } = await uploadViaPresign("image", file, originalName, contentType);
  return { path: key, publicUrl: publicUrl ?? key };
}

/** Upload a sellable digital file. Returns the storage key. */
export async function uploadProductFile(file: File, onProgress?: (pct: number) => void) {
  const contentType = file.type || "application/octet-stream";
  const { key } = await uploadViaPresign("file", file, file.name, contentType, onProgress);
  return { path: key, name: file.name, size: file.size };
}

/** Upload a public preview file (sample). Returns the storage key. */
export async function uploadProductPreview(file: File) {
  const contentType = file.type || "application/octet-stream";
  const { key } = await uploadViaPresign("preview", file, file.name, contentType);
  return { path: key, name: file.name, size: file.size };
}

/** Detect a preview type from a File or filename. */
export function previewTypeFromFile(file: File | string): "pdf" | "image" | "video" | null {
  const name = typeof file === "string" ? file : file.name;
  const mime = typeof file === "string" ? "" : file.type || "";
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (mime.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp"].includes(ext))
    return "image";
  if (mime.startsWith("video/") || ["mp4", "mov", "webm", "m4v"].includes(ext)) return "video";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  return null;
}

/**
 * Create a signed URL for a preview file. The expiry is decided by the
 * server; expiresIn is kept for signature compatibility only.
 */
export async function createPreviewSignedUrl(path: string, expiresIn = 60 * 60) {
  void expiresIn;
  const { url } = await callApi<{ url: string }>("storage.previewUrl", { key: path });
  return url;
}

/** Delete a preview file by storage key. */
export async function deleteProductPreview(path: string) {
  await callApi("storage.delete", { kind: "preview", key: path });
}

/**
 * Create a short-lived signed URL to stream a purchased product file.
 * Takes the product slug, not a storage key: the server checks ownership
 * and resolves the file itself, so arbitrary keys cannot be signed.
 * expiresIn and downloadName are kept for signature compatibility only.
 */
export async function createProductFileSignedUrl(
  slug: string,
  expiresIn = 60 * 60,
  downloadName?: string,
) {
  void expiresIn;
  void downloadName;
  const { url } = await callApi<{ url: string; filename: string }>("storage.streamUrl", {
    slug,
  });
  return url;
}

/** Recover the original filename from a stored path like `<randomId>-<safeName>`. */
export function originalNameFromPath(path: string): string {
  const base = path.split("/").pop() ?? path;
  const dashIdx = base.indexOf("-");
  if (dashIdx === -1) return base;
  return base.slice(dashIdx + 1) || base;
}

/**
 * Download the digital file for a product slug as a real file save.
 * The server checks ownership and returns a signed URL plus filename.
 */
export async function downloadProductFile(slug: string): Promise<void> {
  const { url, filename } = await callApi<{ url: string; filename: string }>(
    "storage.downloadUrl",
    { slug },
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function imageKeyFromPathOrUrl(pathOrUrl: string): string {
  let key = pathOrUrl;
  if (key.includes("/product-images/")) {
    key = key.split("/product-images/")[1];
  } else if (/^https?:\/\//i.test(key)) {
    try {
      key = new URL(key).pathname.replace(/^\/+/, "");
    } catch {
      // Keep the raw value as the key.
    }
  }
  return key.replace(/^product-images\//, "");
}

/** Delete a product image by storage key or public URL. */
export async function deleteProductImage(pathOrUrl: string) {
  await callApi("storage.delete", { kind: "image", key: imageKeyFromPathOrUrl(pathOrUrl) });
}

/** Delete a product file by storage key. */
export async function deleteProductFile(path: string) {
  await callApi("storage.delete", { kind: "file", key: path });
}

/** Infer a friendly format label from a filename. */
export function formatFromFilename(name: string): string {
  const ext = name.split(".").pop()?.toUpperCase() || "";
  const map: Record<string, string> = {
    JPG: "Image",
    JPEG: "Image",
    PNG: "Image",
    GIF: "Image",
    WEBP: "Image",
    MP3: "Audio",
    MP4: "Video",
    MOV: "Video",
    DOCX: "DOCX",
    XLSX: "XLSX",
    XLS: "XLS",
    PPTX: "PPTX",
    PDF: "PDF",
    EPUB: "ePub",
    TXT: "Text",
    MD: "Markdown",
    HTML: "HTML",
    JSON: "JSON",
    CSV: "CSV",
    ZIP: "ZIP",
  };
  return map[ext] || ext || "File";
}

export function humanFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
