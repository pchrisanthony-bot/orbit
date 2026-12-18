import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ProductDetail } from "@/components/product-detail";
import { getSessionUser } from "@/lib/auth/session";
import { getProductView } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const user = await getSessionUser();
  const { id } = await params;
  if (!user) return { title: "Product" };
  const { product } = getProductView(user.id, id, { includeHistory: false });
  return { title: product ? product.name : "Product not found" };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const { product, context } = getProductView(user.id, id, { includeHistory: true });
  if (!context) redirect("/onboarding");
  if (!product) notFound();

  return <ProductDetail product={product} />;
}
