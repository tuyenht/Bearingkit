import { redirect } from 'next/navigation';
import { listProducts } from '@/lib/products';
import { getSession } from '@/lib/session';

export default async function ProductsPage() {
  const session = await getSession();
  if (session?.role !== 'admin') redirect('/login');
  const products = await listProducts();
  return (
    <main>
      <h1>Products</h1>
      <ul>
        {products.map((product) => (
          <li key={product.id}>
            {product.name} <span>{(product.priceCents / 100).toFixed(2)}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
