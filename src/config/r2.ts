import { S3Client } from '@aws-sdk/client-s3';

import env from './env.js';

export const R2_BUCKET = env.R2_BUCKET_NAME;

/** True only when every R2 credential is present. */
export const isR2Configured = Boolean(
  env.R2_ACCOUNT_ID &&
    env.R2_ACCESS_KEY_ID &&
    env.R2_SECRET_ACCESS_KEY &&
    env.R2_BUCKET_NAME
);

/**
 * Private Cloudflare R2 bucket, accessed through its S3-compatible API.
 * Credentials exist only in the backend environment.
 */
export const r2Client = isR2Configured
  ? new S3Client({
      region: 'auto',
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    })
  : null;
