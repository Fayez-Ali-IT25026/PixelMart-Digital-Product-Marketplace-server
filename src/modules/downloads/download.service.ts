import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { Order } from '../orders/order.model.js';
import { normalizeProductStatus, statusClause } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { signedDownloadUrl } from '../storage/r2.service.js';
import type { DownloadItemDto, DownloadLinkDto } from './download.interface.js';
import { DownloadAccess } from './download.model.js';

function toProductId(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'Invalid product id');
  return new Types.ObjectId(id);
}

/** Access requires a paid order containing the product. */
async function hasPaidPurchase(buyerId: Types.ObjectId, productId: Types.ObjectId) {
  const purchase = await Order.exists({
    userId: buyerId,
    status: 'paid',
    'items.productId': productId,
  });
  return Boolean(purchase);
}

/**
 * Returns the delivery link for a purchased product and records the access.
 * The access record is only written after every check passed.
 */
export async function requestDownload(
  buyerId: Types.ObjectId,
  productId: string
): Promise<DownloadLinkDto> {
  const id = toProductId(productId);

  const product = await Product.findById(id)
    .select('name fileUrl fileKey fileName fileType fileSizeBytes status')
    .lean<{
      _id: Types.ObjectId;
      name: string;
      fileUrl?: string;
      fileKey?: string;
      fileName?: string;
      fileType?: string;
      fileSizeBytes?: number;
      status?: string;
    } | null>();

  if (!product || normalizeProductStatus(product.status) !== 'approved') {
    throw new AppError(404, 'Product not found');
  }
  if (!(await hasPaidPurchase(buyerId, id))) {
    throw new AppError(403, 'You have not purchased this product');
  }
  let fileUrl: string;
  if (product.fileKey) {
    // Private R2 object: a short-lived signed URL is generated per request.
    fileUrl = await signedDownloadUrl(product.fileKey, product.fileName);
  } else if (product.fileUrl) {
    // Legacy products stored an external delivery URL.
    fileUrl = product.fileUrl;
  } else {
    throw new AppError(409, 'This product has no downloadable file yet');
  }

  await DownloadAccess.findOneAndUpdate(
    { buyerId, productId: id },
    { $set: { lastAccessedAt: new Date() }, $inc: { downloadCount: 1 } },
    { upsert: true, returnDocument: 'after' }
  );

  return {
    productId: id.toString(),
    name: product.name,
    fileUrl,
    fileType: product.fileType ?? null,
    fileSizeBytes: product.fileSizeBytes ?? null,
  };
}

/** Most recently accessed downloads that are still available. */
export async function recentDownloads(
  buyerId: Types.ObjectId,
  limit = 5
): Promise<DownloadItemDto[]> {
  const accesses = await DownloadAccess.find({ buyerId })
    .sort({ lastAccessedAt: -1 })
    .limit(limit)
    .lean<
      Array<{
        productId: Types.ObjectId;
        lastAccessedAt: Date;
        downloadCount: number;
      }>
    >();

  if (accesses.length === 0) return [];

  const products = await Product.find({
    _id: { $in: accesses.map((access) => access.productId) },
    ...statusClause('approved'),
  })
    .select('name images fileType fileSizeBytes')
    .lean<
      Array<{
        _id: Types.ObjectId;
        name: string;
        images?: string[];
        fileType?: string;
        fileSizeBytes?: number;
      }>
    >();

  const productMap = new Map(
    products.map((product) => [product._id.toString(), product])
  );

  return accesses.flatMap((access) => {
    const product = productMap.get(access.productId.toString());
    // Archived or deleted products are no longer downloadable.
    if (!product) return [];

    return [
      {
        productId: product._id.toString(),
        name: product.name,
        image: product.images?.[0] ?? null,
        fileType: product.fileType ?? null,
        fileSizeBytes: product.fileSizeBytes ?? null,
        lastAccessedAt: access.lastAccessedAt.toISOString(),
        downloadCount: access.downloadCount,
      },
    ];
  });
}
