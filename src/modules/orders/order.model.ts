import { Schema, model } from 'mongoose';

import { ORDER_STATUSES, type IOrder, type IOrderItem } from './order.interface.js';

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Snapshot so order history survives product edits/deletion.
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [orderItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, required: true, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
    paidAt: { type: Date },
  },
  { timestamps: true, collection: 'orders' }
);

orderSchema.index({ userId: 1, status: 1 });
orderSchema.index({ 'items.productId': 1 });

export const Order = model<IOrder>('Order', orderSchema);
