import React from "react";
import { CartProvider } from "@/context/CartContext";
import { AIAssistant } from "@/components/AiAssistant";

export default async function MarketplaceLayout({ children }: { children: React.ReactNode }) {

	return (
		<CartProvider>
			{children}

			<AIAssistant
				title="Shopping Assistant"
				initialMessage="Hi! Need help finding a product or checking your cart?"
			/>
		</CartProvider>
	);
}