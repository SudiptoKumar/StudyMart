import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  GetObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const IMAGES_BUCKET = "product-images";
export const FILES_BUCKET = "product-files";

export function isStorageConfigured() {
  return Boolean(
    process.env.NEON_STORAGE_ENDPOINT &&
      process.env.NEON_STORAGE_ACCESS_KEY_ID &&
      process.env.NEON_STORAGE_SECRET_ACCESS_KEY,
  );
}

function client() {
  if (!isStorageConfigured()) {
    throw new Error("File storage is not configured yet. Set NEON_STORAGE env vars in Vercel.");
  }
  return new S3Client({
    endpoint: process.env.NEON_STORAGE_ENDPOINT,
    region: process.env.NEON_STORAGE_REGION || "ap-southeast-1",
    credentials: {
      accessKeyId: process.env.NEON_STORAGE_ACCESS_KEY_ID as string,
      secretAccessKey: process.env.NEON_STORAGE_SECRET_ACCESS_KEY as string,
    },
    forcePathStyle: true,
  });
}

export function publicImageUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  if (key.startsWith("http://") || key.startsWith("https://") || key.startsWith("/")) return key;
  const endpoint = (process.env.NEON_STORAGE_ENDPOINT || "").replace(/\/$/, "");
  if (!endpoint) return key;
  return `${endpoint}/${IMAGES_BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

export function imageKeyFromValue(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith("/assets/")) return value;
  const marker = `/${IMAGES_BUCKET}/`;
  if (value.includes(marker)) return decodeURIComponent(value.split(marker)[1]);
  return value;
}

export async function presignUpload(input: {
  bucket: string;
  key: string;
  contentType: string;
}) {
  const url = await getSignedUrl(
    client(),
    new PutObjectCommand({
      Bucket: input.bucket,
      Key: input.key,
      ContentType: input.contentType,
    }),
    { expiresIn: 15 * 60 },
  );
  return url;
}

export async function presignDownload(input: {
  bucket: string;
  key: string;
  downloadName?: string;
  inline?: boolean;
}) {
  const disposition = input.inline
    ? "inline"
    : `attachment; filename="${(input.downloadName || "download").replace(/"/g, "")}"`;
  return getSignedUrl(
    client(),
    new GetObjectCommand({
      Bucket: input.bucket,
      Key: input.key,
      ResponseContentDisposition: disposition,
    }),
    { expiresIn: 60 * 60 },
  );
}

export async function deleteObject(bucket: string, key: string) {
  if (!isStorageConfigured() || !key || key.startsWith("/")) return;
  await client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function objectExists(bucket: string, key: string) {
  try {
    await client().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}
