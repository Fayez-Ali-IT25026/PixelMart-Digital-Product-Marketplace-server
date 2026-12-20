import {
  normalizeProductStatus,
  type ProductLike,
  type ProductStatus,
} from './product.interface.js';

export type SellerProductDto = {
  _id: string;
  name: string;
  shortDescription: string | null;
  description: string;
  category: string;
  price: number;
  discountPrice: number | null;
  stock: number;
  images: string[];
  brand: string | null;
  sku: string | null;
  fileType: string | null;
  fileSizeBytes: number | null;
  fileUrl: string | null;
  fileName: string | null;
  tags: string[];
  ratingAverage: number;
  ratingCount: number;
  /** Units sold - only filled in by the seller's product list. */
  sales?: number;
  status: ProductStatus;
  rejectionReason: string | null;
  reviewedAt: string | null;
  archivedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type AdminProductDto = {
  id: string;
  name: string;
  shortDescription: string | null;
  description: string;
  category: string;
  price: number;
  discountPrice: number | null;
  stock: number;
  images: string[];
  brand: string | null;
  sku: string | null;
  fileType: string | null;
  fileUrl: string | null;
  status: ProductStatus;
  rejectionReason: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  archivedAt: string | null;
  sellerId: string;
  sellerName: string;
  sellerEmail: string;
  createdAt: string | null;
  updatedAt: string | null;
};

export type PublicProductDto = {
  id: string;
  name: string;
  shortDescription: string | null;
  description: string;
  category: string;
  price: number;
  discountPrice: number | null;
  stock: number;
  images: string[];
  brand: string | null;
  fileType: string | null;
  fileSizeBytes: number | null;
  tags: string[];
  ratingAverage: number;
  ratingCount: number;
  sellerId: string;
  sellerName: string;
  createdAt: string | null;
  updatedAt: string | null;
};

export type SellerInfo = { name: string; email: string } | null | undefined;

function iso(value?: Date | null) {
  return value ? value.toISOString() : null;
}

/** Seller's own view - never includes other sellers' or admin-only fields. */
export function toSellerProduct(product: ProductLike): SellerProductDto {
  return {
    _id: product._id.toString(),
    name: product.name,
    shortDescription: product.shortDescription ?? null,
    description: product.description,
    category: product.category,
    price: product.price,
    discountPrice: product.discountPrice ?? null,
    stock: product.stock,
    images: product.images ?? [],
    brand: product.brand ?? null,
    sku: product.sku ?? null,
    fileType: product.fileType ?? null,
    fileSizeBytes: product.fileSizeBytes ?? null,
    fileUrl: product.fileUrl ?? null,
    fileName: product.fileName ?? null,
    tags: product.tags ?? [],
    ratingAverage: product.ratingAverage ?? 0,
    ratingCount: product.ratingCount ?? 0,
    status: normalizeProductStatus(product.status),
    rejectionReason: product.rejectionReason ?? null,
    reviewedAt: iso(product.reviewedAt),
    archivedAt: iso(product.archivedAt),
    createdAt: iso(product.createdAt),
    updatedAt: iso(product.updatedAt),
  };
}

export function toAdminProduct(
  product: ProductLike,
  seller?: SellerInfo,
  reviewerName?: string | null
): AdminProductDto {
  return {
    id: product._id.toString(),
    name: product.name,
    shortDescription: product.shortDescription ?? null,
    description: product.description,
    category: product.category,
    price: product.price,
    discountPrice: product.discountPrice ?? null,
    stock: product.stock,
    images: product.images ?? [],
    brand: product.brand ?? null,
    sku: product.sku ?? null,
    fileType: product.fileType ?? null,
    fileUrl: product.fileUrl ?? null,
    status: normalizeProductStatus(product.status),
    rejectionReason: product.rejectionReason ?? null,
    reviewedAt: iso(product.reviewedAt),
    reviewedByName: reviewerName ?? null,
    archivedAt: iso(product.archivedAt),
    sellerId: product.sellerId.toString(),
    sellerName: seller?.name ?? 'Unknown seller',
    sellerEmail: seller?.email ?? '',
    createdAt: iso(product.createdAt),
    updatedAt: iso(product.updatedAt),
  };
}

/** Public marketplace view - approved products only, no moderation data. */
export function toPublicProduct(product: ProductLike, sellerName?: string): PublicProductDto {
  return {
    id: product._id.toString(),
    name: product.name,
    shortDescription: product.shortDescription ?? null,
    description: product.description,
    category: product.category,
    price: product.price,
    discountPrice: product.discountPrice ?? null,
    stock: product.stock,
    images: product.images ?? [],
    brand: product.brand ?? null,
    fileType: product.fileType ?? null,
    fileSizeBytes: product.fileSizeBytes ?? null,
    tags: product.tags ?? [],
    ratingAverage: product.ratingAverage ?? 0,
    ratingCount: product.ratingCount ?? 0,
    sellerId: product.sellerId.toString(),
    sellerName: sellerName ?? 'PIXELMART seller',
    createdAt: iso(product.createdAt),
    updatedAt: iso(product.updatedAt),
  };
}
