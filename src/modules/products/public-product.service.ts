import { Types, type QueryFilter } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import { userContact, userContactMap } from '../users/user.lookup.js';
import { User } from '../users/user.model.js';
import {
  PUBLIC_PRODUCT_CLAUSE,
  type IProduct,
  type ProductLike,
} from './product.interface.js';
import { Product } from './product.model.js';
import { toPublicProduct } from './product.serializer.js';
import type { PublicListQueryInput } from './product.validation.js';

function toProductId(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'Invalid product id');
  return new Types.ObjectId(id);
}

/** Buyers see the discount price when it exists, otherwise the price. */
const EFFECTIVE_PRICE = { $ifNull: ['$discountPrice', '$price'] };

/**
 * Public explore listing: approved products only, with search, category,
 * price range, rating, file type, sorting and pagination applied in MongoDB.
 */
export async function listPublicProducts(query: PublicListQueryInput) {
  const {
    search,
    category,
    minPrice,
    maxPrice,
    rating,
    fileType,
    sellerId,
    sort,
    page,
    limit,
  } = query;

  const clauses: QueryFilter<IProduct>[] = [PUBLIC_PRODUCT_CLAUSE];

  if (category) clauses.push({ category });
  if (fileType) clauses.push({ fileType });
  if (sellerId) clauses.push({ sellerId: new Types.ObjectId(sellerId) });
  if (rating !== undefined && rating > 0) {
    clauses.push({ ratingAverage: { $gte: rating } });
  }
  if (search) {
    // Escaped and length-limited by the query schema - no regex injection.
    const pattern = new RegExp(escapeRegex(search), 'i');

    const matchingSellers = await User.find({ name: pattern })
      .select('_id')
      .lean<Array<{ _id: Types.ObjectId }>>();

    clauses.push({
      $or: [
        { name: pattern },
        { description: pattern },
        { tags: pattern },
        { category: pattern },
        { sellerId: { $in: matchingSellers.map((seller) => seller._id) } },
      ],
    });
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    const range: Record<string, unknown>[] = [];
    if (minPrice !== undefined) range.push({ $gte: [EFFECTIVE_PRICE, minPrice] });
    if (maxPrice !== undefined) range.push({ $lte: [EFFECTIVE_PRICE, maxPrice] });
    clauses.push({ $expr: range.length === 1 ? range[0] : { $and: range } });
  }

  const match: QueryFilter<IProduct> = { $and: clauses };
  const sortStage: Record<string, 1 | -1> =
    sort === 'price-asc'
      ? { effectivePrice: 1 }
      : sort === 'price-desc'
        ? { effectivePrice: -1 }
        : sort === 'popular'
          ? { salesCount: -1, createdAt: -1 }
          : { createdAt: -1 };

  type ProductPipeline = NonNullable<Parameters<typeof Product.aggregate>[0]>;
  const pipeline: ProductPipeline = [
    { $match: match },
    { $addFields: { effectivePrice: EFFECTIVE_PRICE } },
  ];

  if (sort === 'popular') {
    // Units sold, counted only from paid orders (never pending/cancelled).
    pipeline.push({
      $lookup: {
        from: 'orders',
        let: { productId: '$_id' },
        pipeline: [
          { $match: { status: 'paid' } },
          { $unwind: '$items' },
          { $match: { $expr: { $eq: ['$items.productId', '$$productId'] } } },
          { $group: { _id: null, sold: { $sum: '$items.quantity' } } },
        ],
        as: 'salesInfo',
      },
    });
    pipeline.push({
      $addFields: {
        salesCount: { $ifNull: [{ $first: '$salesInfo.sold' }, 0] },
      },
    });
  }

  pipeline.push({ $sort: sortStage });
  pipeline.push({
    $facet: {
      items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
      total: [{ $count: 'count' }],
    },
  });

  const [result] = await Product.aggregate<{
    items: ProductLike[];
    total: Array<{ count: number }>;
  }>(pipeline);

  const products = result?.items ?? [];
  const total = result?.total[0]?.count ?? 0;
  const sellers = await userContactMap(products.map((product) => product.sellerId));

  return {
    products: products.map((product) =>
      toPublicProduct(product, sellers.get(product.sellerId.toString())?.name)
    ),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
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
