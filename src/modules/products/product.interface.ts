import type { QueryFilter, HydratedDocument, Types } from 'mongoose';

export const PRODUCT_STATUSES = ['pending', 'approved', 'rejected', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

/** Digital file formats a listing can deliver. */
export const PRODUCT_FILE_TYPES = [
  'PDF',
  'ZIP',
  'MP4',
  'MP3',
  'PNG',
  'JPG',
  'Other',
] as const;
export type ProductFileType = (typeof PRODUCT_FILE_TYPES)[number];

/** Private digital file limits and the extensions we accept. */
export const MAX_PRODUCT_FILE_BYTES = 50 * 1024 * 1024;

export const PRODUCT_FILE_EXTENSIONS: Record<string, ProductFileType> = {
  pdf: 'PDF',
  zip: 'ZIP',
  mp4: 'MP4',
  mp3: 'MP3',
  png: 'PNG',
  jpg: 'JPG',
  jpeg: 'JPG',
  gif: 'Other',
  webp: 'Other',
  txt: 'Other',
  md: 'Other',
  csv: 'Other',
  json: 'Other',
  epub: 'Other',
};

/** Values stored before moderation existed. Never written again. */
export const LEGACY_PRODUCT_STATUSES = ['draft', 'published'] as const;
export type LegacyProductStatus = (typeof LEGACY_PRODUCT_STATUSES)[number];
export type StoredProductStatus = ProductStatus | LegacyProductStatus;

export interface IProduct {
  /** Set from the verified JWT - never from the request body. */
  sellerId: Types.ObjectId;
  name: string;
  shortDescription?: string;
  description: string;
  category: string;
  price: number;
  discountPrice?: number;
  stock: number;
  images: string[];
  brand?: string;
  sku?: string;
  fileType?: ProductFileType;
  /** Size of the delivered digital file, in bytes. */
  fileSizeBytes?: number;
  /** Legacy external delivery URL (older products). Not exposed publicly. */
  fileUrl?: string;
  /** Private R2 object key - never exposed publicly. */
  fileKey?: string;
  fileName?: string;
  fileMimeType?: string;
  tags?: string[];
  /** Aggregates maintained by the (future) reviews module. */
  ratingAverage?: number;
  ratingCount?: number;
  /** Missing on very old records - treated as approved (they were public). */
  status?: StoredProductStatus;
  rejectionReason?: string;
  reviewedAt?: Date;
  reviewedBy?: Types.ObjectId;
  archivedAt?: Date;
  archivedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ProductDocument = HydratedDocument<IProduct>;

/** Structural view shared by Mongoose documents and lean query results. */
export type ProductLike = {
  _id: Types.ObjectId;
  sellerId: Types.ObjectId;
  name: string;
  shortDescription?: string;
  description: string;
  category: string;
  price: number;
  discountPrice?: number;
  stock: number;
  images?: string[];
  brand?: string;
  sku?: string;
  fileType?: string;
  fileSizeBytes?: number;
  fileUrl?: string;
  fileName?: string;
  tags?: string[];
  ratingAverage?: number;
  ratingCount?: number;
  status?: string;
  rejectionReason?: string;
  reviewedAt?: Date;
  reviewedBy?: Types.ObjectId;
  archivedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};

/**
 * Maps any stored value to a moderation status.
 * Old records predate moderation: "published" (or no status) was public, so
 * they stay visible as approved; "draft" was private, so it becomes pending.
 */
export function normalizeProductStatus(status?: string | null): ProductStatus {
  switch (status) {
    case 'pending':
    case 'draft':
      return 'pending';
    case 'rejected':
      return 'rejected';
    case 'archived':
      return 'archived';
    case 'approved':
    case 'published':
      return 'approved';
    case undefined:
    case null:
      return 'approved';
    default:
      return 'pending';
  }
}

/** Mongo clause matching every stored value that means the given status. */
export function statusClause(status: ProductStatus): QueryFilter<IProduct> {
  switch (status) {
    case 'approved':
      return {
        $or: [
          { status: 'approved' },
          { status: 'published' },
          { status: { $exists: false } },
          { status: null },
        ],
      };
    case 'pending':
      return { $or: [{ status: 'pending' }, { status: 'draft' }] };
    default:
      return { status };
  }
}

/** Only approved products may be shown publicly. */
export const PUBLIC_PRODUCT_CLAUSE = statusClause('approved');
