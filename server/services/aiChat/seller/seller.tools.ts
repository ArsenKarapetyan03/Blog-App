import { type ChatCompletionTool } from "openai/resources/chat/completions";
import { sellerHelpers } from "./seller.helper.js";
import { type CreateProductParams, productService } from "@/services/product.service.js";
import { stripeService } from "@/services/stripe/stripe.service.js";
import type {
	ArchiveProductArgs,
	CreateProductArgs,
	GetOneProductArgs,
	GetOwnProductsArgs, RecurringAmounts, RecurringIntervalKey,
	SellerToolContext,
	SellerToolHandler,
	UpdateProductArgs,
} from "./seller.types.js";

export const sellerToolDefinitions: ChatCompletionTool[] = [
	{
		type: "function",
		function: {
			name: "getSellerBalance",
			description: "Get the currently logged-in seller's available and pending payout balance.",
			parameters: {
				type: "object",
				properties: {},
			},
		},
	},
	{
		type: "function",
		function: {
			name: "getOwnProducts",
			description: "Get a list of products owned by the currently logged-in seller.",
			parameters: {
				type: "object",
				properties: {
					searchString: {
						type: "string",
						description: "Optional keyword to filter the seller's products by name or description.",
					},
					limit: {
						type: "number",
						description: "Max number of items to return (default 10, max 20).",
					},
					offset: {
						type: "number",
						description: "Number of items to skip for pagination (default 0).",
					},
				},
			},
		},
	},
	{
		type: "function",
		function: {
			name: "getOneProduct",
			description: "Get full details of a single product owned by the seller using its productId.",
			parameters: {
				type: "object",
				properties: {
					productId: { type: "number" },
				},
				required: ["productId"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "createProduct",
			description: "Create a new product listing for the seller.",
			parameters: {
				type: "object",
				properties: {
					name: { type: "string", description: "Product title/name." },
					description: { type: "string", description: "Detailed product description." },
					price: { type: "number", description: "Price in major currency units (e.g., 25.50 for $25.50)." },
					currency: { type: "string", description: "3-letter currency code, default 'usd'." },
				},
				required: ["name", "description", "price"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "updateProduct",
			description: "Update an existing active product owned by the seller (name, description, one-time price, or recurring subscription pricing).",
			parameters: {
				type: "object",
				properties: {
					productId: { type: "number" },
					name: { type: "string" },
					description: { type: "string" },
					price: {
						type: "number",
						description: "Updated one-time price in major currency units (e.g., 29.99 for $29.99).",
					},
					currency: {
						type: "string",
						description: "3-letter currency code (e.g., 'usd').",
					},
					allowRecurring: {
						type: "boolean",
						description: "Enable or disable recurring subscription options for this product.",
					},
					recurringPrices: {
						type: "object",
						description: "Optional custom prices in major currency units per billing interval.",
						properties: {
							day: { type: "number" },
							week: { type: "number" },
							month: { type: "number" },
							year: { type: "number" },
						},
					},
				},
				required: ["productId"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "archiveProduct",
			description: "Archive (deactivate) a product owned by the seller. Only call after seller confirms.",
			parameters: {
				type: "object",
				properties: {
					productId: { type: "number" },
				},
				required: ["productId"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "checkSellerAccountStatus",
			description:
				"Checks whether the seller has a connected Stripe account and completed onboarding. Always call this before helping a user create a product.",
			parameters: {
				type: "object",
				properties: {},
				required: [],
			},
		}
	},
];

const sellerToolHandlers: Record<string, SellerToolHandler<any>> = {
	getSellerBalance: async (_args: Record<string, never>, context: SellerToolContext) => {
		const balance = await stripeService.getSellerStripeBalance(context.sellerId);

		return JSON.stringify({
			success: true,
			availableAmount: balance.availableAmount,
			pendingAmount: balance.pendingAmount,
			currency: balance.currency,
		});
	},

	checkSellerAccountStatus: async (_args: Record<string, never>, context: SellerToolContext) => {
		const status = await stripeService.checkSellerAccountStatus(context.sellerId);

		return JSON.stringify(status);
	},

	getOwnProducts: async (args: GetOwnProductsArgs, context: SellerToolContext) => {
		const searchString = String(args.searchString ?? "").trim();
		const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 20);
		const offset = Math.max(Math.floor(Number(args.offset) || 0), 0);

		const result = await productService.getUserProducts({
			userId: context.sellerId,
			searchString,
			limit,
			offset,
		});

		return JSON.stringify({
			totalFound: result.count,
			limit,
			offset,
			hasMore: offset + result.products.length < result.count,
			products: sellerHelpers.formatSellerProductsForAI(result.products),
		});
	},

	getOneProduct: async (args: GetOneProductArgs, context: SellerToolContext) => {
		const productId = Number(args.productId);
		if (!Number.isFinite(productId) || productId <= 0) {
			return JSON.stringify({ error: "Invalid productId." });
		}

		const product = await productService.getProductById(productId);
		if (!product || product.Seller?.id !== context.sellerId) {
			return JSON.stringify({ error: `Product ${productId} was not found in your store.` });
		}

		return JSON.stringify({
			product: sellerHelpers.formatSellerProductsForAI([product])[0],
		});
	},

	createProduct: async (args: CreateProductArgs, context: SellerToolContext) => {
		const accountStatus = await stripeService.checkSellerAccountStatus(context.sellerId);
		if (!accountStatus.isOnboardingComplete) {
			return JSON.stringify({
				error: "Seller onboarding is incomplete. Please connect and verify your Stripe account before creating products.",
				status: accountStatus,
			});
		}

		const name = String(args.name ?? "").trim();
		const description = args.description ? String(args.description).trim() : undefined;
		const currency = String(args.currency ?? "usd").toLowerCase();
		const allowRecurring = Boolean(args.allowRecurring);

		if (!name || !description) {
			return JSON.stringify({ error: "Product name and description are required." });
		}

		const price = Number(args.price);
		if (!Number.isFinite(price) || price <= 0) {
			return JSON.stringify({ error: "A valid positive one-time price is required." });
		}
		const unitAmount = Math.round(price * 100);

		let recurringAmounts: RecurringAmounts | undefined;
		if (allowRecurring && args.recurringPrices) {
			recurringAmounts = {};
			const intervals: RecurringIntervalKey[] = ["day", "week", "month", "year"];

			for (const interval of intervals) {
				const rawVal = args.recurringPrices[interval];
				if (rawVal !== undefined && rawVal !== null) {
					const parsedVal = Number(rawVal);
					if (!Number.isFinite(parsedVal) || parsedVal <= 0) {
						return JSON.stringify({ error: `Recurring ${interval} price must be a positive number.` });
					}
					recurringAmounts[interval] = Math.round(parsedVal * 100);
				}
			}

			if (Object.keys(recurringAmounts).length === 0) {
				recurringAmounts = undefined;
			}
		}

		if (allowRecurring && !recurringAmounts) {
			return JSON.stringify({
				error: "When allowRecurring is true, provide at least one recurring price (day, week, month, or year).",
			});
		}

		const payload: CreateProductParams = {
			userId: context.sellerId,
			name,
			...(description ? { description } : {}),
			unitAmount,
			currency,
			allowRecurring,
			...(recurringAmounts ? { recurringAmounts } : {}),
		};

		const createdProduct = await productService.createProduct(payload);

		context.sellerActions?.push({
			type: "PRODUCT_CREATED",
			productId: createdProduct.product.id,
			Product: createdProduct.product,
		});

		return JSON.stringify({
			success: true,
			product: sellerHelpers.formatSellerProductsForAI([createdProduct])[0],
		});
	},

	updateProduct: async (args: UpdateProductArgs, context: SellerToolContext) => {
		const productId = Number(args.productId);
		if (!Number.isFinite(productId) || productId <= 0) {
			return JSON.stringify({ error: "Invalid productId." });
		}

		let unitAmount: number | undefined;
		if (args.price !== undefined) {
			const price = Number(args.price);
			if (!Number.isFinite(price) || price <= 0) {
				return JSON.stringify({ error: "Price must be a positive number." });
			}
			unitAmount = Math.round(price * 100);
		}

		let recurringAmounts: Record<string, number> | undefined;
		if (args.recurringPrices) {
			recurringAmounts = {};
			for (const [interval, val] of Object.entries(args.recurringPrices)) {
				if (val !== undefined) {
					const numVal = Number(val);
					if (!Number.isFinite(numVal) || numVal <= 0) {
						return JSON.stringify({ error: `Recurring price for '${interval}' must be positive.` });
					}
					recurringAmounts[interval] = Math.round(numVal * 100);
				}
			}
		}

		const { product, prices } = await productService.updateProduct({
			productId,
			userId: context.sellerId,
			...(args.name !== undefined ? { name: String(args.name).trim() } : {}),
			...(args.description !== undefined ? { description: String(args.description).trim() } : {}),
			...(unitAmount !== undefined ? { unitAmount } : {}),
			...(args.currency !== undefined ? { currency: String(args.currency).toLowerCase() } : {}),
			...(args.allowRecurring !== undefined ? { allowRecurring: Boolean(args.allowRecurring) } : {}),
			...(recurringAmounts !== undefined ? { recurringAmounts } : {}),
		});

		const hydratedProduct = { ...product.toJSON?.() ?? product, Prices: prices };

		context.sellerActions?.push({
			type: "PRODUCT_UPDATED",
			productId,
			Product: hydratedProduct,
		});

		return JSON.stringify({
			success: true,
			product: sellerHelpers.formatSellerProductsForAI([hydratedProduct])[0],
		});
	},

	archiveProduct: async (args: ArchiveProductArgs, context: SellerToolContext) => {
		const productId = Number(args.productId);
		if (!Number.isFinite(productId) || productId <= 0) {
			return JSON.stringify({ error: "Invalid productId." });
		}

		const existing = await productService.getProductById(productId);
		if (!existing || existing.Seller?.id !== context.sellerId) {
			return JSON.stringify({ error: `Product ${productId} was not found in your store.` });
		}


		await productService.archiveProduct({ productId, userId: context.sellerId });

		context.sellerActions?.push({
			type: "PRODUCT_ARCHIVED",
			productId,
		});

		return JSON.stringify({
			success: true,
			archivedProductId: productId,
			name: existing.name,
		});
	},
};

export async function executeSellerToolCall(
	name: string,
	rawArgs: string | undefined,
	context: SellerToolContext
): Promise<string> {
	const handler = sellerToolHandlers[name];
	if (!handler) {
		return JSON.stringify({ error: `Tool '${name}' is not supported.` });
	}

	try {
		const parsedArgs = rawArgs ? JSON.parse(rawArgs) : {};
		return await handler(parsedArgs, context);
	} catch (error) {
		const message = error instanceof Error ? error.message : "Tool execution failed";
		return JSON.stringify({ error: message });
	}
}