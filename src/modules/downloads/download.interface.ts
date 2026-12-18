import type { Types } from 'mongoose';

/** One buyer's access record for one purchased product. */
export interface IDownloadAccess {
  buyerId: Types.ObjectId;
  productId: Types.ObjectId;
  lastAccessedAt: Date;
  downloadCount: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type DownloadItemDto = {
  productId: string;
  name: string;
  image: string | null;
  fileType: string | null;
  fileSizeBytes: number | null;
  lastAccessedAt: string | null;
  downloadCount: number;
};

export type DownloadLinkDto = {
  productId: string;
  name: string;
  fileUrl: string;
  fileType: string | null;
  fileSizeBytes: number | null;
};
