import { PUBLIC_PRODUCT_CLAUSE } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';

export type PublicCategoryDto = {
  name: string;
  slug: string;
  productCount: number;
};

function toSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Categories are derived from the real catalogue - there is no separate
 * category collection to drift out of sync. A category is "active" when at
 * least one approved product uses it, and the count is approved products only.
 */
export async function listPublicCategories(): Promise<PublicCategoryDto[]> {
  const rows = await Product.aggregate<{ _id: string | null; products: number }>([
    { $match: PUBLIC_PRODUCT_CLAUSE },
    { $group: { _id: '$category', products: { $sum: 1 } } },
    { $match: { _id: { $nin: [null, ''] } } },
    { $sort: { products: -1, _id: 1 } },
  ]);

  return rows.map((row) => ({
    name: row._id as string,
    slug: toSlug(row._id as string),
    productCount: row.products,
  }));
}
