# shop-admin

Next.js 15 (App Router) admin for the shop's catalogue. The packages are not installed in this checkout.

- `app/admin/products/page.tsx`: the product list, for admins
- `lib/session.ts`: who is signed in
- `lib/products.ts`: reads and writes products

Changes to data go through Server Actions kept beside the page that uses them.
