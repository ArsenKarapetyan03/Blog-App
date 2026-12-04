"use client";

import Cookies from "js-cookie";
import { BASE_URL } from "@/config/api";
import type { Product } from "@/types/types";
import { useCart } from "@/context/CartContext";

export type AssistantMode = "customer" | "seller";

export interface ChatMessage {
	role: "user" | "assistant";
	content: string;
}

export interface CartItemPayload {
	productId: number;
	quantity: number;
}

export interface AIChatRequestPayload {
	message: string;
	items?: CartItemPayload[];
}

export interface AiCartAction {
	type: "ADD_ITEM" | "REMOVE_ITEM" | "UPDATE_QUANTITY" | "CLEAR_CART";
	productId?: number;
	priceId?: number;
	quantity?: number;
	Product?: Product;
}

export interface AiSellerAction {
	type: "PRODUCT_CREATED" | "PRODUCT_UPDATED" | "PRODUCT_ARCHIVED";
	productId?: number;
	Product?: Product;
}

export interface AIChatResponseData {
	reply: string;
	cartActions?: AiCartAction[];
	checkoutUrl?: string;
	sellerActions?: AiSellerAction[];
}

export async function getAIChatMessages(mode: AssistantMode = "customer"): Promise<ChatMessage[]> {
	try {
		const token = Cookies.get("token");
		const endpoint = mode === "seller" ? `${BASE_URL}/ai-chat/seller` : `${BASE_URL}/ai-chat/customer`;

		const response = await fetch(endpoint, {
			headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
		});

		if (!response.ok) {
			return [];
		}

		const result = await response.json();
		return Array.isArray(result?.data) ? result.data : [];
	} catch {
		return [];
	}
}

export async function sendAIChatMessage(
	message: string,
	items: CartItemPayload[] = [],
	mode: AssistantMode = "customer"
): Promise<AIChatResponseData> {
	try {
		const token = Cookies.get("token");
		const isSeller = mode === "seller";

		const endpoint = isSeller
			? `${BASE_URL}/ai-chat/seller`
			: `${BASE_URL}/ai-chat/customer`;

		const payload: AIChatRequestPayload = isSeller
			? { message }
			: {
				message,
				items: items.map((item) => ({
					productId: Number(item.productId),
					quantity: Number(item.quantity),
				})),
			};

		const response = await fetch(endpoint, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(token ? { Authorization: `Bearer ${token}` } : {}),
			},
			body: JSON.stringify(payload),
		});

		if (!response.ok) {
			return { reply: "Sorry. Server error", cartActions: [], sellerActions: [] };
		}

		const result = await response.json();
		return {
			reply: result?.data?.reply ?? "",
			cartActions: result?.data?.cartActions ?? [],
			checkoutUrl: result?.data?.checkoutUrl,
			sellerActions: result?.data?.sellerActions ?? [],
		};
	} catch {
		return { reply: "", cartActions: [], sellerActions: [] };
	}
}

export function useAiCartHandler() {
	const { cart, addToCart, removeFromCart, updateQuantity, clearCart } = useCart();

	const handleAiResponse = (data: {
		cartActions?: AiCartAction[];
		checkoutUrl?: string;
	}) => {
		for (const action of data.cartActions ?? []) {
			if (action.type === "ADD_ITEM" && action.Product) {
				addToCart(action.Product, undefined, action.quantity ?? 1);
			}

			if (action.type === "REMOVE_ITEM") {
				const targetPriceId =
					action.priceId ??
					cart.find((item) => item.productId === action.productId)?.priceId;

				if (targetPriceId !== undefined) {
					removeFromCart(targetPriceId);
				}
			}

			if (action.type === "UPDATE_QUANTITY" && action.quantity !== undefined) {
				const existing = cart.find((item) => item.productId === action.productId);
				if (existing) {
					const delta = action.quantity - existing.quantity;
					updateQuantity(existing.priceId, delta);
				}
			}

			if (action.type === "CLEAR_CART") {
				clearCart();
			}
		}

		if (data.checkoutUrl) {
			sessionStorage.setItem("checkout_source", "cart");
			window.location.href = data.checkoutUrl;
		}
	};

	return { handleAiResponse };
}