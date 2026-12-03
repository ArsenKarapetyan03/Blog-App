export interface SellerToolContext {
	sellerId: number;
	sellerActions?: SellerAction[];
}

export interface SellerAction {
	type: "PRODUCT_CREATED" | "PRODUCT_UPDATED" | "PRODUCT_ARCHIVED";
	productId?: number;
	Product?: unknown;
}

export interface GetOwnProductsArgs {
	searchString?: string;
	limit?: number;
	offset?: number;
}

export interface GetOneProductArgs {
	productId: number;
}

export interface CreateProductArgs {
	name: string;
	description: string;
	price: number;
	currency?: string;
	type?: "one_time" | "recurring";
}

export interface UpdateProductArgs {
	productId: number;
	name?: string;
	description?: string;
	price?: number;
	currency?: string;
	allowRecurring?: boolean;
	recurringPrices?: {
		day?: number;
		week?: number;
		month?: number;
		year?: number;
	};
}

export interface ArchiveProductArgs {
	productId: number;
}

export type SellerToolHandler<TArgs = Record<string, unknown>> = (
	args: TArgs,
	context: SellerToolContext
) => Promise<string>;