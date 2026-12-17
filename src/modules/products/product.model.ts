import { Schema, model } from 'mongoose';

import { PRODUCT_STATUSES, type IProduct } from './product.interface.js';

const productSchema = new Schema<IProduct>(
  {
    sellerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    images: { type: [String], default: [] },
    brand: { type: String, trim: true },
    sku: { type: String, trim: true },
    status: {
      type: String,
      enum: PRODUCT_STATUSES,
      default: 'draft',
    },
  },
  { timestamps: true }
);

export const Product = model<IProduct>('Product', productSchema);
