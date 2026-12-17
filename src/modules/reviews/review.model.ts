import { Schema, model } from 'mongoose';

import type { IReview } from './review.interface.js';

const reviewSchema = new Schema<IReview>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true, collection: 'reviews' }
);

reviewSchema.index({ productId: 1, createdAt: -1 });
// One review per buyer per product, enforced by the database too.
reviewSchema.index({ productId: 1, userId: 1 }, { unique: true });

export const Review = model<IReview>('Review', reviewSchema);
