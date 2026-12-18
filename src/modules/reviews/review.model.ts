import { Schema, model } from 'mongoose';

import { REVIEW_STATUSES, type IReview } from './review.interface.js';

const reviewSchema = new Schema<IReview>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    // Soft removal: the record and its moderation trail stay in MongoDB.
    status: { type: String, enum: REVIEW_STATUSES, default: 'visible' },
    removalReason: { type: String, trim: true },
    removedAt: { type: Date },
    removedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'reviews' }
);

reviewSchema.index({ productId: 1, createdAt: -1 });
reviewSchema.index({ status: 1, createdAt: -1 });
// One review per buyer per product, enforced by the database too.
reviewSchema.index({ productId: 1, userId: 1 }, { unique: true });

export const Review = model<IReview>('Review', reviewSchema);
