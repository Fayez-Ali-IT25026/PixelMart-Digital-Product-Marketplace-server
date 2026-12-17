import { Schema, model } from 'mongoose';

import {
  APPLICATION_STATUSES,
  type ISellerApplication,
} from './seller-application.interface.js';

const sellerApplicationSchema = new Schema<ISellerApplication>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'pending',
      required: true,
    },
    businessName: { type: String, required: true, trim: true },
    businessDescription: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    website: { type: String, trim: true },
    submittedAt: { type: Date, default: Date.now, required: true },
    reviewedAt: { type: Date },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: { type: String, trim: true },
  },
  { collection: 'seller_applications' }
);

sellerApplicationSchema.index({ userId: 1, submittedAt: -1 });
sellerApplicationSchema.index({ status: 1, submittedAt: -1 });

// The database guarantees at most one pending application per user, even
// when two submissions race.
sellerApplicationSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);

export const SellerApplication = model<ISellerApplication>(
  'SellerApplication',
  sellerApplicationSchema
);
