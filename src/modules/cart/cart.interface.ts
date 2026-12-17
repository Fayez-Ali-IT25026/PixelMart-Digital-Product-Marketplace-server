import type { Types } from 'mongoose';

export interface ICartItem {
  productId: Types.ObjectId;
  quantity: number;
  addedAt: Date;
}

export interface ICart {
  userId: Types.ObjectId;
  items: ICartItem[];
  createdAt?: Date;
  updatedAt?: Date;
}

export type CartItemDto = {
  productId: string;
  name: string;
  image: string | null;
  sellerId: string;
  sellerName: string;
  price: number;
  discountPrice: number | null;
  effectivePrice: number;
  quantity: number;
  lineTotal: number;
  stock: number;
  available: boolean;
  reason: string | null;
};

export type CartSummaryDto = {
  itemCount: number;
  subtotal: number;
  discount: number;
  finalAmount: number;
};

export type CartDto = {
  items: CartItemDto[];
  summary: CartSummaryDto;
};
