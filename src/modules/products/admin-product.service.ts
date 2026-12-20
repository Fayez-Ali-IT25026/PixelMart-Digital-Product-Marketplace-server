import { Types, type QueryFilter } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import { userContact, userContactMap } from '../users/user.lookup.js';
import { User } from '../users/user.model.js';
import { statusClause, type IProduct, type ProductLike } from './product.interface.js';
import { Product } from './product.model.js';
import { cleanupProductFile } from './product.service.js';
import { toAdminProduct } from './product.serializer.js';
import type { ListQueryInput } from './product.validation.js';

function toProductId(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'Invalid product id');
  return new Types.ObjectId(id);
}

/** GET /admin/products - every product, all statuses. */
export async function listProducts(query: ListQueryInput) {
  const { search, category, status, page, limit } = query;

  const clauses: Record<string, unknown>[] = [];
  if (status) clauses.push(statusClause(status));
  if (category) clauses.push({ category });

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    const sellers = await User.find({
      $or: [{ name: pattern }, { email: pattern }],
    })
      .select('_id')
      .lean<Array<{ _id: Types.ObjectId }>>();

    clauses.push({
      $or: [
        { name: pattern },
        { sellerId: { $in: sellers.map((seller) => seller._id) } },
      ],
    });
  }

  const filter = clauses.length > 0 ? { $and: clauses } : {};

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
      toAdminProduct(product, sellers.get(product.sellerId.toString()))
    ),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

/** GET /admin/products/:productId */
export async function getProduct(productId: string) {
  const product = await Product.findById(toProductId(productId)).lean<ProductLike | null>();
  if (!product) throw new AppError(404, 'Product not found');

  const [seller, reviewer] = await Promise.all([
    userContact(product.sellerId),
    product.reviewedBy
      ? User.findById(product.reviewedBy)
          .select('name')
          .lean<{ name: string } | null>()
      : Promise.resolve(null),
  ]);

  return toAdminProduct(product, seller, reviewer?.name ?? null);
}

/** Loads a product for moderation and blocks self-review. */
async function findForModeration(productId: string, adminId: string) {
  const id = toProductId(productId);
  const existing = await Product.findById(id)
    .select('sellerId')
    .lean<{ sellerId: Types.ObjectId } | null>();

  if (!existing) throw new AppError(404, 'Product not found');
  if (existing.sellerId.equals(new Types.ObjectId(adminId))) {
    throw new AppError(403, 'You cannot moderate your own product');
  }
  return id;
}

async function adminDto(product: ProductLike) {
  const seller = await userContact(product.sellerId);
  return toAdminProduct(product, seller);
}

/** Statuses that can still be moderated, including legacy stored values. */
const MODERATABLE_CLAUSE: QueryFilter<IProduct> = {
  $or: [
    { status: 'pending' },
    { status: 'draft' },
    { status: 'approved' },
    { status: 'published' },
    { status: { $exists: false } },
    { status: null },
  ],
};

/** PATCH /admin/products/:productId/approve - pending only. */
export async function approveProduct(productId: string, adminId: string) {
  const id = await findForModeration(productId, adminId);

  const product = await Product.findOneAndUpdate(
    { _id: id, ...statusClause('pending') },
    {
      $set: {
        status: 'approved',
        reviewedAt: new Date(),
        reviewedBy: new Types.ObjectId(adminId),
      },
      // A resubmitted product's old rejection is no longer active.
      $unset: { rejectionReason: '' },
    },
    { returnDocument: 'after' }
  );

  if (!product) {
    throw new AppError(409, 'This product cannot be approved from its current status');
  }

  return adminDto(product);
}

/** PATCH /admin/products/:productId/reject - pending or approved. */
export async function rejectProduct(productId: string, adminId: string, reason: string) {
  const id = await findForModeration(productId, adminId);

  const product = await Product.findOneAndUpdate(
    { _id: id, ...MODERATABLE_CLAUSE },
    {
      $set: {
        status: 'rejected',
        rejectionReason: reason,
        reviewedAt: new Date(),
        reviewedBy: new Types.ObjectId(adminId),
      },
    },
    { returnDocument: 'after' }
  );

  if (!product) {
    throw new AppError(409, 'This product cannot be rejected from its current status');
  }

  return adminDto(product);
}

/** PATCH /admin/products/:productId/archive - removes it from the marketplace. */
export async function archiveProduct(productId: string, adminId: string) {
  const id = await findForModeration(productId, adminId);

  const product = await Product.findOneAndUpdate(
    { _id: id, status: { $ne: 'archived' } },
    {
      $set: {
        status: 'archived',
        archivedAt: new Date(),
        archivedBy: new Types.ObjectId(adminId),
      },
    },
    { returnDocument: 'after' }
  );

  if (!product) {
    throw new AppError(409, 'This product is already archived');
  }

  return adminDto(product);
}

/**
 * DELETE /admin/products/:productId
 * Images are external imgbb URLs, so nothing is removed from disk and shared
 * URLs stay intact. Order/payment records (once implemented) must keep their
 * own snapshots - this only removes the product document.
 */
export async function deleteProduct(productId: string) {
  const product = await Product.findByIdAndDelete(toProductId(productId));
  if (!product) throw new AppError(404, 'Product not found');

  // Private file is kept if a paid order still references the product.
  await cleanupProductFile(product._id, product.fileKey).catch((error) => {
    console.error('Failed to clean up product file:', error);
  });

  return { id: product._id.toString() };
}
