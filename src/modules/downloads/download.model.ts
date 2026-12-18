import { Schema, model } from 'mongoose';

import type { IDownloadAccess } from './download.interface.js';

const downloadAccessSchema = new Schema<IDownloadAccess>(
  {
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    lastAccessedAt: { type: Date, required: true, default: Date.now },
    downloadCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, collection: 'download_accesses' }
);

// One record per buyer/product, and fast "recent downloads" lookups.
downloadAccessSchema.index({ buyerId: 1, productId: 1 }, { unique: true });
downloadAccessSchema.index({ buyerId: 1, lastAccessedAt: -1 });

export const DownloadAccess = model<IDownloadAccess>(
  'DownloadAccess',
  downloadAccessSchema
);
