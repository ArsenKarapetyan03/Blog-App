"use client";

import { BASE_URL } from "@/config/api";
import Cookies from "js-cookie";

export interface CartItemPayload {
	productId: number;
	quantity: number;
}

export interface AIChatRequestPayload {
	message: string;
	items: CartItemPayload[];
}

export async function sendAIChatMessage(message: string, items: CartItemPayload[]): Promise<string> {
	const token = Cookies.get("token");

	const payload: AIChatRequestPayload = {
		message,
		items: items.map((item) => ({
			productId: Number(item.productId),
			quantity: Number(item.quantity),
		})),
	};

	const response = await fetch(`${BASE_URL}/ai-chat`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		body: JSON.stringify(payload),
	});

	if (!response.ok) {
		throw new Error(`Request failed with status ${response.status}`);
	}

	const result = await response.json();
	return result?.data?.reply ?? "No response received.";
}