import type { PublicCategoryDto } from '../categories/category.service.js';
import type { PublicProductDto } from '../products/product.serializer.js';

export type HomeStatisticsDto = {
  products: number;
  sellers: number;
  categories: number;
  reviews: number;
  averageRating: number;
};

export type HomeCreatorDto = {
  id: string;
  name: string;
  image: string | null;
  productCount: number;
};

export type HomeReviewDto = {
  id: string;
  reviewerName: string;
  rating: number;
  comment: string;
  createdAt: string | null;
  product: { id: string; name: string } | null;
};

export type HomeDataDto = {
  statistics: HomeStatisticsDto;
  categories: PublicCategoryDto[];
  featuredProducts: PublicProductDto[];
  trendingProducts: PublicProductDto[];
  featuredCreators: HomeCreatorDto[];
  recentReviews: HomeReviewDto[];
};
