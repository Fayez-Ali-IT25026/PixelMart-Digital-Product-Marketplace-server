import type { HydratedDocument, Types } from 'mongoose';

export const PRODUCT_STATUSES = ['draft', 'published'] as const;

export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export interface IProduct {
  /** Set from the verified JWT - never from the request body. */
  sellerId: Types.ObjectId;
  name: string;
  description: string;
  category: string;
  price: number;
  discountPrice?: number;
  stock: number;
  images: string[];
  brand?: string;
  sku?: string;
  status: ProductStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ProductDocument = HydratedDocument<IProduct>;
