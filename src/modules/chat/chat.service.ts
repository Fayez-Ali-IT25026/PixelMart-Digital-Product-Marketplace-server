import { GoogleGenAI } from '@google/genai';

import env from '../../config/env.js';
import { AppError } from '../../utils/app-error.js';
import { statusClause, type ProductLike } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import {
  toPublicProduct,
  type PublicProductDto,
} from '../products/product.serializer.js';
import { userContactMap } from '../users/user.lookup.js';

const MAX_CATALOG_PRODUCTS = 60;
const MAX_RECOMMENDATIONS = 6;

// One client for the process; the key never leaves the backend.
const ai = env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })
  : null;

export type RecommendationResult = {
  query: string;
  summary: string;
  recommendations: PublicProductDto[];
};

/** Reads the strict-JSON answer, tolerating code fences or extra text. */
function parseAiAnswer(text?: string) {
  if (!text) return { productIds: [] as string[], summary: '' };

  const json = text.match(/\{[\s\S]*\}/);
  if (!json) return { productIds: [] as string[], summary: '' };

  try {
    const parsed = JSON.parse(json[0]) as {
      productIds?: unknown;
      summary?: unknown;
    };
    const productIds = Array.isArray(parsed.productIds)
      ? parsed.productIds.filter((id): id is string => typeof id === 'string')
      : [];
    const summary =
      typeof parsed.summary === 'string' ? parsed.summary.slice(0, 240) : '';

    return { productIds, summary };
  } catch {
    return { productIds: [] as string[], summary: '' };
  }
}

/**
 * AI product discovery: the model only sees approved products from MongoDB
 * and may only choose ids from that catalog. Unknown or repeated ids are
 * dropped, so a hallucinated product can never reach the buyer.
 */
export async function getRecommendations(query: string): Promise<RecommendationResult> {
  const products = await Product.find(statusClause('approved'))
    .select(
      'name description category tags price discountPrice stock images sellerId ratingAverage ratingCount fileType'
    )
    .sort({ createdAt: -1 })
    .limit(MAX_CATALOG_PRODUCTS)
    .lean<ProductLike[]>();

  if (products.length === 0) {
    return {
      query,
      summary: 'No products are available yet.',
      recommendations: [],
    };
  }

  if (!ai) {
    throw new AppError(503, 'AI recommendations are not configured');
  }

  const catalog = products
    .map(
      (product) =>
        `id=${product._id.toString()} | ${product.name} | category: ${product.category} | tags: ${
          (product.tags ?? []).join(', ') || 'none'
        } | price: ${product.price} Tk | ${product.description.slice(0, 120)}`
    )
    .join('\n');

  const prompt = `A shopper on PIXELMART (a digital product marketplace) asked:
"${query}"

Available products:
${catalog}

Choose up to ${MAX_RECOMMENDATIONS} products that best match the shopper's intent.
Rules:
- Use only ids from the list above.
- If nothing matches, return an empty list.
- Never invent products.

Reply with strict JSON only:
{"productIds":["<id>"],"summary":"<one short sentence for the shopper>"}`;

  try {
    const interaction = await ai.interactions.create({
      model: env.GEMINI_MODEL,
      system_instruction:
        "You are PIXELMART's product discovery assistant. Recommend only products from the provided catalog and always answer with strict JSON.",
      input: prompt,
    });

    const { productIds, summary } = parseAiAnswer(interaction.output_text);
    const productMap = new Map(
      products.map((product) => [product._id.toString(), product])
    );

    const chosen = [...new Set(productIds)]
      .map((id) => productMap.get(id))
      .filter((product): product is ProductLike => Boolean(product))
      .slice(0, MAX_RECOMMENDATIONS);

    const sellers = await userContactMap(
      chosen.map((product) => product.sellerId)
    );

    return {
      query,
      summary,
      recommendations: chosen.map((product) =>
        toPublicProduct(product, sellers.get(product.sellerId.toString())?.name)
      ),
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('AI recommendation failed:', error);
    throw new AppError(
      502,
      'AI recommendations are unavailable right now. Please try again.'
    );
  }
}
