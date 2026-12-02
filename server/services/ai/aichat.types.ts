export interface CartItem {
	productId: number;
	quantity: number;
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
	type: "ADD_ITEM" | "CLEAR_CART";
	productId?: number;
	quantity?: number;
	product?: unknown;
}

export type ToolHandler<TArgs = Record<string, unknown>> = (
	args: TArgs,
	context: ToolContext
) => Promise<string>;
