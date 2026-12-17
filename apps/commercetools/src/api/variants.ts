import type { ProductProjection, ProductVariant } from '@commercetools/platform-sdk';
import { Pagination } from '@contentful/ecommerce-app-base';
import { CommerceToolsProduct, ConfigurationParameters } from '../types';
import { createClient } from './client';
import { getLocalizedValue } from './localisation-helpers';
import { getProductAttributes, getProductExternalLink, MAX_LIMIT } from './products';

function getVariants(item: ProductProjection): ProductVariant[] {
  return [item.masterVariant, ...(item.variants ?? [])].filter(
    (variant): variant is ProductVariant => !!variant?.sku
  );
}

/**
 * Turns a product projection into one row per variant that has a SKU.
 * Row ids combine product and variant id, so they stay unique across variants
 * of the same product.
 */
export function variantTransformer(config: ConfigurationParameters) {
  return (item: ProductProjection): CommerceToolsProduct[] => {
    const productId = item.id ?? '';
    const productName = getLocalizedValue(item.name) ?? '';
    const externalLink = getProductExternalLink(config, productId);
    const attributeDefinitions = item.productType?.obj?.attributes ?? [];

    return getVariants(item).map((variant) => {
      const sku = variant.sku as string;

      return {
        id: `${productId}:${variant.id}`,
        sku,
        image: variant.images?.[0]?.url ?? item.masterVariant?.images?.[0]?.url ?? '',
        name: productName ? `${productName} (${sku})` : sku,
        externalLink,
        description: getLocalizedValue(item.description),
        additionalData: {
          createdAt: item.createdAt,
          updatedAt: item.lastModifiedAt,
          attributes: getProductAttributes(attributeDefinitions, variant.attributes ?? []),
        },
      };
    });
  };
}

export async function fetchVariantPreviews(
  skus: string[],
  config: ConfigurationParameters
): Promise<CommerceToolsProduct[]> {
  if (skus.length === 0) {
    return [];
  }

  const client = createClient(config);
  const response = await client
    .productProjections()
    .search()
    .get({
      queryArgs: {
        expand: ['description', 'productType'],
        'filter.query': [`variants.sku:${skus.map((sku) => `"${sku}"`).join(',')}`],
        limit: MAX_LIMIT,
      },
    })
    .execute();

  if (response.statusCode !== 200) {
    throw new Error(`Request failed with status ${response.statusCode}`);
  }

  const rowsBySku = new Map<string, CommerceToolsProduct>();
  for (const row of response.body.results.flatMap(variantTransformer(config))) {
    rowsBySku.set(row.sku, row);
  }

  return skus.map(
    (sku) =>
      rowsBySku.get(sku) ?? {
        sku,
        image: '',
        id: `missing:${sku}`,
        name: '',
        isMissing: true,
      }
  );
}

/**
 * Searches products like `fetchProducts`, but returns one row per variant.
 *
 * Pagination is per product, as commercetools paginates product projections:
 * `limit`, `offset`, `count` and `total` count products, so a page can contain
 * more rows than `limit`.
 */
export async function fetchVariants(
  config: ConfigurationParameters,
  search: string,
  pagination: { offset: number; limit: number },
  searchBySku: boolean
): Promise<{
  pagination: Pagination;
  products: CommerceToolsProduct[];
}> {
  const client = createClient(config);
  const isSkuSearch = !!search && searchBySku;

  const response = await client
    .productProjections()
    .search()
    .get({
      queryArgs: {
        ...(isSkuSearch
          ? { 'filter.query': [`variants.sku:"${search}"`] }
          : { [`text.${config.locale}`]: search }),
        limit: pagination?.limit,
        offset: pagination?.offset,
      },
    })
    .execute();

  if (response.statusCode !== 200) {
    throw new Error(`Request failed with status ${response.statusCode}`);
  }

  const rows = response.body.results.flatMap(variantTransformer(config));

  return {
    pagination: {
      offset: response.body.offset,
      total: response.body.total!,
      count: response.body.count,
      limit: response.body.limit,
      hasNextPage: response.body.offset + response.body.count < response.body.total!,
    },
    products: isSkuSearch ? rows.filter((row) => row.sku === search) : rows,
  };
}
