import { products } from './store';

export type Product = { id: string; name: string; priceCents: number };

export async function listProducts(): Promise<Product[]> {
  return [...products.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function deleteProduct(id: string): Promise<boolean> {
  return products.delete(id);
}
