import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import { userContact, userContactMap } from '../users/user.lookup.js';
import { PUBLIC_PRODUCT_CLAUSE, type ProductLike } from './product.interface.js';
import { Product } from './product.model.js';
import { toPublicProduct } from './product.serializer.js';
import type { PublicListQueryInput } from './product.validation.js';

function toProductId(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'Invalid product id');
  return new Types.ObjectId(id);
}

/** Public listing - approved products only. */
export async function listPublicProducts(query: PublicListQueryInput) {
  const { search, category, page, limit } = query;

  const clauses: Record<string, unknown>[] = [PUBLIC_PRODUCT_CLAUSE];
  if (category) clauses.push({ category });
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    clauses.push({ $or: [{ name: pattern }, { description: pattern }] });
  }

  const filter = { $and: clauses };

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ProductLike[]>(),
    Product.countDocuments(filter),
  ]);

  const sellers = await userContactMap(products.map((product) => product.sellerId));

  return {
    products: products.map((product) =>
      toPublicProduct(product, sellers.get(product.sellerId.toString())?.name)
    ),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

/** Public details - 404 for pending, rejected and archived products. */
export async function getPublicProduct(productId: string) {
  const product = await Product.findOne({
    $and: [{ _id: toProductId(productId) }, PUBLIC_PRODUCT_CLAUSE],
  }).lean<ProductLike | null>();

  if (!product) throw new AppError(404, 'Product not found');

  const seller = await userContact(product.sellerId);
  return toPublicProduct(product, seller?.name);
}
