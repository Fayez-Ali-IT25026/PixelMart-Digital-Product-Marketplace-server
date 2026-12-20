import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { isR2Configured, R2_BUCKET, r2Client } from '../../config/r2.js';
import { AppError } from '../../utils/app-error.js';

/** How long a buyer's download link stays valid. */
export const DOWNLOAD_URL_TTL_SECONDS = 300;

function client() {
  if (!r2Client || !isR2Configured) {
    throw new AppError(503, 'File storage is not configured');
  }
  return r2Client;
}

/** Stores a private object and returns its key. */
export async function uploadFile(
  key: string,
  body: Buffer,
  contentType: string
) {
  await client().send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
  return key;
}

/** Best-effort removal; never fails the caller's main operation. */
export async function deleteFile(key: string) {
  if (!r2Client || !isR2Configured) return;

  try {
    await r2Client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: key }));
  } catch (error) {
    console.error('Failed to delete R2 object:', key, error);
  }
}

/** Short-lived signed GET URL - the bucket itself stays private. */
export async function signedDownloadUrl(key: string, fileName?: string) {
  const safeName = fileName?.replace(/["\r\n]/g, '').slice(0, 150);

  const command = new GetObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    ...(safeName
      ? { ResponseContentDisposition: `attachment; filename="${safeName}"` }
      : {}),
  });

  return getSignedUrl(client(), command, {
    expiresIn: DOWNLOAD_URL_TTL_SECONDS,
  });
}
