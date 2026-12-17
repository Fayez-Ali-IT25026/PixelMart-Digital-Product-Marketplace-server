import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { normalizeProductStatus, type IProduct } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { userContactMap } from '../users/user.lookup.js';
import type { CartDto, CartSummaryDto, ICartItem } from './cart.interface.js';
import { Cart } from './cart.model.js';
import type { AddCartItemInput } from './cart.validation.js';

type CartProduct = Pick<
  IProduct,
  'name' | 'images' | 'price' | 'discountPrice' | 'stock' | 'sellerId' | 'status'
> & { _id: Types.ObjectId };

function emptySummary(): CartSummaryDto {
  return { itemCount: 0, subtotal: 0, discount: 0, finalAmount: 0 };
}

/**
 * Validates a product for purchase. Prices are never taken from the client -
 * only ids and quantities are, and the product is re-read here.
 */
export async function assertPurchasableProduct(
  userId: Types.ObjectId,
  productId: string,
  quantity: number
) {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError(400, 'Invalid product id');
  }

  const product = await Product.findById(productId)
    .select('name stock sellerId status')
    .lean<{
      _id: Types.ObjectId;
      name: string;
      stock: number;
      sellerId: Types.ObjectId;
      status?: string;
    } | null>();

  if (!product) throw new AppError(404, 'Product not found');

  if (normalizeProductStatus(product.status) !== 'approved') {
    throw new AppError(409, 'This product is not available for purchase');
  }
  if (product.stock <= 0) {
    throw new AppError(409, 'This product is out of stock');
  }
  if (product.sellerId.equals(userId)) {
    throw new AppError(403, 'You cannot purchase your own product');
  }
  if (quantity > product.stock) {
    throw new AppError(409, `Only ${product.stock} item(s) available`);
  }

  return product;
}

/** Builds the priced view of a set of cart items from current database data. */
export async function cartViewForItems(items: ICartItem[]): Promise<CartDto> {
  if (items.length === 0) return { items: [], summary: emptySummary() };

  const products = await Product.find({
    _id: { $in: items.map((item) => item.productId) },
  })
    .select('name images price discountPrice stock sellerId status')
    .lean<CartProduct[]>();

  const productMap = new Map(products.map((product) => [product._id.toString(), product]));
  const sellers = await userContactMap(products.map((product) => product.sellerId));
  const summary = emptySummary();

  const dtoItems = items.map((item) => {
    const product = productMap.get(item.productId.toString());
    const seller = product ? sellers.get(product.sellerId.toString()) : undefined;

    const price = product?.price ?? 0;
    const discountPrice = product?.discountPrice ?? null;
    const effectivePrice = discountPrice ?? price;

    let reason: string | null = null;
    if (!product) reason = 'This product no longer exists.';
    else if (normalizeProductStatus(product.status) !== 'approved') {
      reason = 'This product is not available.';
    } else if (product.stock <= 0) {
      reason = 'This product is out of stock.';
    }

    const available = reason === null;
    if (available) {
      summary.itemCount += item.quantity;
      summary.subtotal += price * item.quantity;
      summary.discount += (price - effectivePrice) * item.quantity;
      summary.finalAmount += effectivePrice * item.quantity;
    }

    return {
      productId: item.productId.toString(),
      name: product?.name ?? 'Unavailable product',
      image: product?.images?.[0] ?? null,
      sellerId: product?.sellerId.toString() ?? '',
      sellerName: seller?.name ?? 'Unknown seller',
      price,
      discountPrice,
      effectivePrice,
      quantity: item.quantity,
      lineTotal: effectivePrice * item.quantity,
      stock: product?.stock ?? 0,
      available,
      reason,
    };
  });

  return { items: dtoItems, summary };
}

export async function getCart(userId: Types.ObjectId) {
  const cart = await Cart.findOne({ userId }).lean<{ items: ICartItem[] } | null>();
  return cartViewForItems(cart?.items ?? []);
}

async function getOrCreateCart(userId: Types.ObjectId) {
  const existing = await Cart.findOne({ userId });
  if (existing) return existing;

  try {
    return await Cart.create({ userId, items: [] });
  } catch (error) {
    // Unique userId index: a concurrent request created it first.
    if ((error as { code?: number }).code === 11000) {
      const cart = await Cart.findOne({ userId });
      if (cart) return cart;
    }
    throw error;
  }
}

export async function addItem(userId: Types.ObjectId, input: AddCartItemInput) {
  const product = await assertPurchasableProduct(
    userId,
    input.productId,
    input.quantity
  );
  const productId = new Types.ObjectId(input.productId);
  const cart = await getOrCreateCart(userId);

  const existing = cart.items.find((item) => item.productId.equals(productId));
  if (existing) {
    // Never create a duplicate entry - merge the quantity instead.
    existing.quantity = Math.min(existing.quantity + input.quantity, product.stock, 99);
  } else {
    cart.items.push({
      productId,
      quantity: Math.min(input.quantity, product.stock),
      addedAt: new Date(),
    });
  }

  await cart.save();
  return cartViewForItems(cart.items);
}

export async function updateItemQuantity(
  userId: Types.ObjectId,
  productId: string,
  quantity: number
) {
  const product = await assertPurchasableProduct(userId, productId, quantity);
  const cart = await Cart.findOne({ userId });
  if (!cart) throw new AppError(404, 'This product is not in your cart');

  const item = cart.items.find(
    (entry) => entry.productId.toString() === productId
  );
  if (!item) throw new AppError(404, 'This product is not in your cart');

  item.quantity = Math.min(quantity, product.stock);
  await cart.save();
  return cartViewForItems(cart.items);
}

export async function removeItem(userId: Types.ObjectId, productId: string) {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError(400, 'Invalid product id');
  }

  const cart = await Cart.findOne({ userId });
  if (!cart) throw new AppError(404, 'This product is not in your cart');

  const before = cart.items.length;
  cart.items = cart.items.filter(
    (entry) => entry.productId.toString() !== productId
  );
  if (cart.items.length === before) {
    throw new AppError(404, 'This product is not in your cart');
  }

  await cart.save();
  return cartViewForItems(cart.items);
}

export async function clearCart(userId: Types.ObjectId) {
  await Cart.findOneAndUpdate({ userId }, { $set: { items: [] } });
  return { items: [], summary: emptySummary() };
}
