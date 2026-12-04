import React from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { BackButton } from "@/components/ui/BackButton";
import { CartProvider } from "@/context/CartContext";
import { CartButton } from "@/components/ui/CartButton";
import { AIAssistant } from "@/components/AiAssistant";

export default async function ProductsLayout({ children }: { children: React.ReactNode }) {
	const cookieStore = await cookies();
	const token = cookieStore.get("token")?.value;
	const isAuthenticated = !!token;

	return (
		<div className="w-full px-4 py-12">
			<div className="mb-4">
				<BackButton label="Back" />
			</div>

			<div className="mb-8 flex flex-col justify-between gap-4 border-b border-gray-200 pb-6 dark:border-gray-800 sm:flex-row sm:items-center">
				<div>
					<h1 className="text-4xl font-serif font-bold text-slate-900">
						Products
					</h1>
					<p className="mt-2 text-slate-500">
						Pick your favorites and add them to your cart.
					</p>
				</div>

				<div className="flex flex-wrap items-center gap-3">
					<CartButton />
				</div>
			</div>

			{children}
		</div>
	);
}