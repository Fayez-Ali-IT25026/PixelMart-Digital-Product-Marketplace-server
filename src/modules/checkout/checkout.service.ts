import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import type { ICartItem } from '../cart/cart.interface.js';
import {
  assertPurchasableProduct,
  cartViewForItems,
  getCart,
} from '../cart/cart.service.js';
import type { BuyNowInput } from '../cart/cart.validation.js';

/**
 * Builds the checkout summary from current database prices.
 * With `productId` it quotes a single Buy Now product, otherwise the cart.
 * Nothing is trusted from the client besides ids and quantities.
 */
export async function getCheckoutQuote(
  userId: Types.ObjectId,
  productId?: string,
  quantity = 1
) {
  if (productId) {
    await assertPurchasableProduct(userId, productId, quantity);

    const item: ICartItem = {
      productId: new Types.ObjectId(productId),
      quantity,
      addedAt: new Date(),
    };
    const view = await cartViewForItems([item]);

    return {
      ...view,
      mode: 'buy-now' as const,
      canCheckout: view.items.every((entry) => entry.available),
    };
  }

  const view = await getCart(userId);
  if (view.items.length === 0) throw new AppError(400, 'Your cart is empty');

  return {
    ...view,
    mode: 'cart' as const,
    // Unavailable items keep the summary honest instead of silently checking out.
    canCheckout: view.items.every((entry) => entry.available),
  };
}

/** Validates a direct purchase without writing anything to the cart. */
export async function buyNow(userId: Types.ObjectId, input: BuyNowInput) {
  await assertPurchasableProduct(userId, input.productId, input.quantity);

  const params = new URLSearchParams({ productId: input.productId });
  if (input.quantity > 1) params.set('quantity', String(input.quantity));

  return {
    productId: input.productId,
    quantity: input.quantity,
    checkoutPath: `/checkout?${params.toString()}`,
  };
}
