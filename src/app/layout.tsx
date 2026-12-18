import type { Metadata } from "next";

import "./globals.css";



export const metadata: Metadata = {
  title: "RapidCart | Rapid Grocery Delivery App",
  description: "Groceries In a Minutes",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
  
    >
      <body className="w-full min-h-screen bg-[#F7F6F2]" >
        {children}
      </body>
    </html>
  );
}
