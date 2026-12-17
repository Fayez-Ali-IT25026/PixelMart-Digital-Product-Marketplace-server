import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { normalizeProductStatus } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { userContactMap } from '../users/user.lookup.js';
import type { WishlistDto, WishlistItemDto } from './wishlist.interface.js';
import { Wishlist } from './wishlist.model.js';

type WishlistProduct = {
  _id: Types.ObjectId;
  name: string;
  category: string;
  images?: string[];
  price: number;
  discountPrice?: number;
  ratingAverage?: number;
  ratingCount?: number;
  sellerId: Types.ObjectId;
  status?: string;
};

function toProductId(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'Invalid product id');
  return new Types.ObjectId(id);
}

/** GET /wishlist - the buyer's own saved products, including unavailable ones. */
export async function getWishlist(buyerId: Types.ObjectId): Promise<WishlistDto> {
  const wishlist = await Wishlist.findOne({ buyerId }).lean<{
    productIds: Types.ObjectId[];
  } | null>();

  const productIds = wishlist?.productIds ?? [];
  if (productIds.length === 0) return { items: [], total: 0 };

  const products = await Product.find({ _id: { $in: productIds } })
    .select(
      'name category images price discountPrice ratingAverage ratingCount sellerId status'
    )
    .lean<WishlistProduct[]>();

  const productMap = new Map(
    products.map((product) => [product._id.toString(), product])
  );
  const sellers = await userContactMap(products.map((product) => product.sellerId));

  const items: WishlistItemDto[] = productIds.map((id) => {
    const product = productMap.get(id.toString());

    if (!product) {
      return {
        productId: id.toString(),
        name: 'Unavailable product',
        category: '',
        image: null,
        sellerId: '',
        sellerName: 'Unknown seller',
        price: 0,
        discountPrice: null,
        ratingAverage: 0,
        ratingCount: 0,
        available: false,
        reason: 'This product no longer exists.',
      };
    }

    const available = normalizeProductStatus(product.status) === 'approved';

    return {
      productId: id.toString(),
      name: product.name,
      category: product.category,
      image: product.images?.[0] ?? null,
      sellerId: product.sellerId.toString(),
      sellerName: sellers.get(product.sellerId.toString())?.name ?? 'Unknown seller',
      price: product.price,
      discountPrice: product.discountPrice ?? null,
      ratingAverage: product.ratingAverage ?? 0,
      ratingCount: product.ratingCount ?? 0,
      available,
      reason: available ? null : 'This product is no longer available.',
    };
  });

  return { items, total: items.length };
}

/** POST /wishlist/:productId - approved products only, idempotent. */
export async function addToWishlist(buyerId: Types.ObjectId, productId: string) {
  const id = toProductId(productId);

  const product = await Product.findById(id)
    .select('status')
    .lean<{ status?: string } | null>();

  if (!product || normalizeProductStatus(product.status) !== 'approved') {
    throw new AppError(404, 'Product not found');
  }

  let wishlist;
  try {
    wishlist = await Wishlist.findOneAndUpdate(
      { buyerId },
      { $addToSet: { productIds: id } },
      { upsert: true, returnDocument: 'after' }
    );
  } catch (error) {
    // Unique buyerId index: a concurrent request created the document.
    if ((error as { code?: number }).code === 11000) {
      wishlist = await Wishlist.findOneAndUpdate(
        { buyerId },
        { $addToSet: { productIds: id } },
        { returnDocument: 'after' }
      );
    } else {
      throw error;
    }
  }

  return { wishlisted: true, total: wishlist?.productIds.length ?? 0 };
}

/** DELETE /wishlist/:productId - idempotent. */
export async function removeFromWishlist(buyerId: Types.ObjectId, productId: string) {
  const id = toProductId(productId);

  const wishlist = await Wishlist.findOneAndUpdate(
    { buyerId },
    { $pull: { productIds: id } },
    { returnDocument: 'after' }
  );

  return { wishlisted: false, total: wishlist?.productIds.length ?? 0 };
}

/** GET /wishlist/check/:productId */
export async function checkWishlist(buyerId: Types.ObjectId, productId: string) {
  const id = toProductId(productId);
  const wishlisted = Boolean(await Wishlist.exists({ buyerId, productIds: id }));
  return { wishlisted };
}
