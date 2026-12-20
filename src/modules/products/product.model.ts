import { Schema, model } from 'mongoose';

import {
  LEGACY_PRODUCT_STATUSES,
  PRODUCT_FILE_TYPES,
  PRODUCT_STATUSES,
  type IProduct,
} from './product.interface.js';

const productSchema = new Schema<IProduct>(
  {
    sellerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    shortDescription: { type: String, trim: true, maxlength: 300 },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    images: { type: [String], default: [] },
    brand: { type: String, trim: true },
    sku: { type: String, trim: true },
    fileType: { type: String, enum: PRODUCT_FILE_TYPES },
    fileSizeBytes: { type: Number, min: 0 },
    fileUrl: { type: String, trim: true },
    // Private R2 object key + metadata; the public API never returns these.
    fileKey: { type: String, trim: true },
    fileName: { type: String, trim: true },
    fileMimeType: { type: String, trim: true },
    tags: { type: [String], default: [] },
    // Aggregates for the explore filters; filled by the reviews module later.
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },

    // Moderation. Legacy values stay allowed so old records can still be
    // saved until the migration script has run.
    status: {
      type: String,
      enum: [...PRODUCT_STATUSES, ...LEGACY_PRODUCT_STATUSES],
      default: 'pending',
      index: true,
    },
    rejectionReason: { type: String, trim: true },
    reviewedAt: { type: Date },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    archivedAt: { type: Date },
    archivedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ category: 1, status: 1, createdAt: -1 });

export const Product = model<IProduct>('Product', productSchema);
