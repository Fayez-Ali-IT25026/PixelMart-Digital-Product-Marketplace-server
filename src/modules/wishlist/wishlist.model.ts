import { Schema, model } from 'mongoose';

import type { IWishlist } from './wishlist.interface.js';

// One document per buyer - never one per product or page interaction.
const wishlistSchema = new Schema<IWishlist>(
  {
    buyerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    productIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
      default: [],
    },
  },
  { timestamps: true, collection: 'wishlists' }
);

export const Wishlist = model<IWishlist>('Wishlist', wishlistSchema);
