import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getShopper, StoreError } from "@/lib/store";
import PaymentReturn from "./PaymentReturn";

export const metadata: Metadata = { title: "Card payment | RapidCart", robots: { index: false } };

export default async function PaymentPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cancel?: string }>;
}) {
  const { id } = await params;
  const db = await getShopper().catch(error => {
    if (error instanceof StoreError && error.status === 401) redirect("/login");
    if (error instanceof StoreError && error.status === 403) redirect("/");
    throw error;
  });
  if (!/^[a-f0-9]{64}$/.test(id) || db.courier) notFound();
  const order = await db.orders.findOne({ _id: id, owner: db.id, payment: "stripe" }, {
    projection: { total: 1, status: 1 },
  });
  if (!order) notFound();
  return <PaymentReturn userId={db.id} id={id} total={order.total}
    cancel={(await searchParams).cancel === "1"} />;
}
