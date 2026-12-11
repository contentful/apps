import { DialogAppSDK } from '@contentful/app-sdk';
import { Pagination, ProductsFn } from '@contentful/ecommerce-app-base';
import { CommerceToolsProduct, ConfigurationParameters, SkuType } from '../types';
import { fetchCategories, fetchCategoryPreviews } from './categories';
import { fetchProductPreviews, fetchProducts } from './products';
import { fetchVariantPreviews, fetchVariants } from './variants';

export async function fetchPreviews(
  skus: string[],
  config: ConfigurationParameters,
  skuType?: string
): Promise<CommerceToolsProduct[]> {
  if (skuType === 'category') {
    return await fetchCategoryPreviews(skus, config);
  } else if (skuType === 'variant') {
    return await fetchVariantPreviews(skus, config);
  } else {
    return await fetchProductPreviews(skus, config);
  }
}

const LIMIT = 20;

function getFetchFn(skuType: SkuType) {
  if (skuType === 'category') {
    return fetchCategories;
  }

  if (skuType === 'variant') {
    return fetchVariants;
  }

  return fetchProducts;
}

export function createResolver(sdk: DialogAppSDK, skuType: SkuType): ProductsFn {
  let offset = 0;

  const fetchFn = getFetchFn(skuType);

  return async (search: string, updatedPagination?: Partial<Pagination>, searchBySku?: boolean) => {
    offset = updatedPagination?.offset ?? offset;

    const fetched = await fetchFn(
      sdk.parameters.installation,
      search,
      {
        offset: offset,
        limit: LIMIT,
      },
      !!searchBySku
    );

    offset += fetched.pagination.count;

    return fetched;
  };
}
