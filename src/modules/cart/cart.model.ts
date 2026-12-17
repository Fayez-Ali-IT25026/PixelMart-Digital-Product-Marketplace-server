import { Schema, model } from 'mongoose';

import type { ICart, ICartItem } from './cart.interface.js';

const cartItemSchema = new Schema<ICartItem>(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    quantity: { type: Number, required: true, min: 1, max: 99, default: 1 },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const cartSchema = new Schema<ICart>(
  {
    // One cart per user - the unique index prevents duplicates under races.
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    items: { type: [cartItemSchema], default: [] },
  },
  { timestamps: true, collection: 'carts' }
);

export const Cart = model<ICart>('Cart', cartSchema);
