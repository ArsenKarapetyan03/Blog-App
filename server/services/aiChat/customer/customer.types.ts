export interface CartItem {
	productId: number;
	quantity: number;
}

export interface CheckoutItem {
	productId: number;
	priceId: number;
	quantity?: number;
	isSubscription?: boolean;
}

export interface ToolContext {
	userId: number;
	cartItems: CartItem[];
	cartActions?: CartAction[];
	checkoutUrl?: string;
}

export interface SearchProductsArgs {
	query?: string;
	limit?: number;
}

export interface CartAction {
	type: "ADD_ITEM" | "REMOVE_ITEM" | "UPDATE_QUANTITY" | "CLEAR_CART";
	productId?: number;
	quantity?: number;
	Product?: unknown;
}

export type ToolHandler<TArgs = Record<string, unknown>> = (
	args: TArgs,
	context: ToolContext
) => Promise<string>;
