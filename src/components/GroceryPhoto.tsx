"use client";

import Image from "next/image";
import { useState } from "react";
import { productPhoto, type Product } from "@/lib/catalog";

export default function GroceryPhoto({ item, size }: { item: Product; size: number }) {
  const [broken, setBroken] = useState("");
  const source = productPhoto(item);
  return (
    <Image alt="" width={size} height={size} unoptimized referrerPolicy="no-referrer"
      src={broken === source ? `/market/category-${item.category}.webp` : source}
      onError={() => setBroken(source)} />
  );
}
