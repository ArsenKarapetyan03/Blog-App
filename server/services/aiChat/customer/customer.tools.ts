import { type ChatCompletionTool } from "openai/resources/chat/completions";
import { aiHelpers } from "./customer.helper.js";
import { productService } from "@/services/product.service.js";
import { stripeService } from "@/services/stripe/stripe.service.js";
import type {
	CartItem,
	CheckoutItem,
	SearchProductsArgs,
	ToolContext,
	ToolHandler
} from "./customer.types.js";
import { subscriptionService } from "@/services/subscription.service.js";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";
import { orderService } from "@/services/order.service.js";

export const toolDefinitions: ChatCompletionTool[] = [
	{
		type: "function",
		function: {
			name: "searchProducts",
			description: "Search for products by checking both the product name and description. Dont include in reply unnecessary info about product like id",
			parameters: {
				type: "object",
				properties: {
					query: {
						type: "string",
						description: "Keywords, product name, or features to look for in the name and description.",
					},
					limit: {
						type: "number",
						description: "Max number of items to return (default 5, max 10)",
					},
				},
				required: ["query"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "addToCart",
			description: "Add a product to the user's local cart using its productId.",
			parameters: {
				type: "object",
				properties: {
					productId: { type: "number" },
					quantity: { type: "number" },
				},
				required: ["productId", "quantity"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "removeFromCart",
			description: "Remove a product from the user's local cart using its productId.",
			parameters: {
				type: "object",
				properties: {
					productId: { type: "number" },
					quantity: {
						type: "number",
						description: "Optional quantity to remove. Omit to remove the item completely.",
					},
				},
				required: ["productId"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "getCart",
			description: "Get the items currently in the user's cart along with product names, prices, and total cost.",
			parameters: {
				type: "object",
				properties: {},
			},
		},
	},
	{
		type: "function",
		function: {
			name: "createCheckout",
			description: "Creates a Stripe checkout session. Pass items with priceId or isSubscription=true for direct subscription checkout. Leave items empty to checkout the current shopping cart.",
			parameters: {
				type: "object",
				properties: {
					items: {
						type: "array",
						description: "Required for direct subscription checkout. Omit when checking out the shopping cart.",
						items: {
							type: "object",
							properties: {
								productId: { type: "number", description: "The product ID" },
								priceId: { type: "number", description: "The database Price ID (use the recurring price ID for subscriptions)" },
								isSubscription: { type: "boolean", description: "Set to true when purchasing a subscription" },
								quantity: { type: "number", description: "Quantity (always 1 for subscriptions)" },
							},
							required: ["productId"],
						},
					},
				},
			},
		}
	},
	{
		type: "function",
		function: {
			name: "getSubscriptions",
			description: "Search for subscriptions",
			parameters: {},
		},
	},
	{
		type: "function",
		function: {
			name: "cancelSubscriptionAtPeriodEnd",
			description: "Schedules an active subscription to cancel at the end of the current billing period. The customer keeps access until the period ends. Always ask for confirmation before calling this tool.",
			parameters: {
				type: "object",
				properties: {
					subscriptionId: {
						type: "number",
						description: "The ID of the subscription to cancel at period end.",
					},
				},
				required: ["subscriptionId"],
			},
		}
	},
	{
		type: "function",
		function: {
			name: "cancelSubscriptionNow",
			description: "Cancels a subscription immediately and revokes access right away. Only use this when the customer explicitly asks for immediate cancellation. Always ask for confirmation before calling this tool.",
			parameters: {
				type: "object",
				properties: {
					subscriptionId: {
						type: "number",
						description: "The ID of the subscription to cancel immediately.",
					},
				},
				required: ["subscriptionId"],
			},
		}
	},
	{
		type: "function",
		function: {
			name: "getMyOrders",
			description: "Retrieves the currently logged-in customer's order history, including order status, total amount, date, and purchased items. Can optionally filter by product name or description.",
			parameters: {
				type: "object",
				properties: {
					searchString: {
						type: "string",
						description: "Optional product name or keyword to filter the customer's orders.",
					},
					limit: {
						type: "number",
						description: "Maximum number of orders to return (default 10).",
					},
					offset: {
						type: "number",
						description: "Number of orders to skip for pagination (default 0).",
					},
				},
			},
		}
	},
];

const toolHandlers: Record<string, ToolHandler<any>> = {
	searchProducts: async (args: SearchProductsArgs, context: ToolContext) => {
		const searchString = String(args.query ?? "").trim();
		const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 10);

		const result = await productService.getAllProducts({
			searchString,
			limit,
			offset: 0,
		});

		return JSON.stringify({
			totalFound: result.count,
			products: aiHelpers.formatProductsForAI(result.products, context.userId),
		});
	},

	addToCart: async (args: CartItem, context: ToolContext) => {
		const productId = Number(args.productId);
		const quantity = Math.max(1, Math.floor(Number(args.quantity) || 1));

		if (!Number.isFinite(productId)) {
			return JSON.stringify({error: "Invalid productId."});
		}

		const Product = await productService.getProductById(productId);
		if (!Product) {
			return JSON.stringify({error: `No product found with productId ${productId}.`});
		}

		if (Product.Seller?.id === context.userId) {
			return JSON.stringify({error: "You cannot add your own product to your cart."});
		}

		context.cartActions?.push({
			type: "ADD_ITEM",
			productId,
			quantity,
			Product,
		});

		const existingItem = context.cartItems?.find((i) => i.productId === productId);
		if (existingItem) {
			existingItem.quantity += quantity;
		} else {
			context.cartItems?.push({ productId, quantity });
		}

		return JSON.stringify({
			success: true,
			added: {
				productId,
				name: Product.name,
				quantity,
			},
		});
	},

	removeFromCart: async (args: Partial<CartItem>, context: ToolContext) => {
		const productId = Number(args.productId);
		if (!Number.isFinite(productId) || productId <= 0) {
			return JSON.stringify({ error: "Invalid productId." });
		}

		const items = context.cartItems ?? [];
		const existingIndex = items.findIndex((item) => item.productId === productId);

		if (existingIndex === -1) {
			return JSON.stringify({ error: "That product is not in your cart." });
		}

		const existingItem = items[existingIndex]!;
		const removeQty =	args.quantity !== undefined ? Math.max(1, Math.floor(Number(args.quantity))) : existingItem.quantity;

		const remainingQty = existingItem.quantity - removeQty;

		if (remainingQty <= 0) {
			items.splice(existingIndex, 1);
			context.cartActions?.push({
				type: "REMOVE_ITEM",
				productId,
			});

			return JSON.stringify({
				success: true,
				removedCompletely: true,
				productId,
			});
		}

		existingItem.quantity = remainingQty;
		context.cartActions?.push({
			type: "UPDATE_QUANTITY",
			productId,
			quantity: remainingQty,
		});

		return JSON.stringify({
			success: true,
			removedCompletely: false,
			productId,
			remainingQuantity: remainingQty,
		});
	},

	getCart: async (_args: Record<string, never>, context: ToolContext) => {
		const items = context.cartItems ?? [];
		if (items.length === 0) {
			return JSON.stringify({ items: [], total: 0, message: "Cart is empty." });
		}

		const hydratedItems = await Promise.all(
			items.map(async (item) => {
				const product = await productService.getProductById(Number(item.productId));
				if (!product) {
					return null;
				}

				const activePrice = product.Prices?.find((p) => p.active) ?? product.Prices?.at(0);
				if (!activePrice) {
					return null;
				}

				const unitPrice = activePrice.unitAmount / 100;

				return {
					productId: product.id,
					priceId: activePrice.id,
					name: product.name,
					quantity: item.quantity,
					unitPrice,
					currency: activePrice.currency.toUpperCase(),
					subtotal: unitPrice * item.quantity,
				};
			})
		);

		const validItems = hydratedItems.filter((item): item is NonNullable<typeof item> => item !== null);
		const total = validItems.reduce((sum, item) => sum + item.subtotal, 0);

		return JSON.stringify({ items: validItems, total });
	},

	createCheckout: async (args, context) => {
		try {
			const isDirectCheckout = Boolean(args.items && args.items.length > 0);
			const items: CheckoutItem[] = isDirectCheckout ? args.items! : context.cartItems;

			if (items.length === 0) {
				return JSON.stringify({error: "Cannot checkout because your cart is empty."});
			}

			const checkoutItems = await Promise.all(
				items.map(async (item) => {
					const product = await productService.getProductById(Number(item.productId));
					if (!product) {
						throw new AppError(`Product ${item.productId} was not found.`, 404);
					}

					const prices = product.Prices ?? [];
					const selectedPrice =
						item.priceId != null
							? prices.find((p) => p.id === Number(item.priceId))
							: prices.find((p) => p.type === (item.isSubscription ? "recurring" : "one_time"));

					if (!selectedPrice) {
						throw new AppError(
							`No active ${item.isSubscription ? "subscription" : "one-time"} price found for ${product.name}.`,
							400
						);
					}

					return {
						priceId: selectedPrice.id,
						quantity: selectedPrice.type === "recurring" ? 1 : (item.quantity ?? 1),
					};
				})
			);

			const checkoutUrl = await stripeService.createCheckoutSession({
				userId: context.userId,
				items: checkoutItems,
			});

			context.checkoutUrl = checkoutUrl;

			if (!isDirectCheckout) {
				context.cartActions?.push({type: "CLEAR_CART"});
			}

			return JSON.stringify({success: true, checkoutUrl});
		} catch (error) {
			const message = error instanceof Error ? error.message : "Failed to create checkout session.";
			return JSON.stringify({error: message});
		}
	},

	getSubscriptions: async (_args: Record<string, never>, context: ToolContext) => {
		return JSON.stringify(await subscriptionService.getMySubscriptions(context.userId));
	},

	cancelSubscriptionAtPeriodEnd: async (args, context) => {
		const subscriptionId = Number(args.subscriptionId);
		if (!Number.isInteger(subscriptionId) || subscriptionId <= 0) {
			return JSON.stringify({ error: "A valid subscriptionId is required." });
		}

		const subscription = await subscriptionService.cancelAtPeriodEndSubscription(
			context.userId,
			subscriptionId
		);

		return JSON.stringify({
			success: true,
			message: "Subscription scheduled to cancel at the end of the current billing period.",
			subscription: {
				id: subscription.id,
				status: subscription.status,
				cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
				currentPeriodEnd: subscription.currentPeriodEnd,
			},
		});
	},

	cancelSubscriptionNow: async (args, context) => {
		const subscriptionId = Number(args.subscriptionId);
		if (!Number.isInteger(subscriptionId) || subscriptionId <= 0) {
			return JSON.stringify({ error: "A valid subscriptionId is required." });
		}

		const subscription = await subscriptionService.cancelSubscriptionNow(
			context.userId,
			subscriptionId
		);

		return JSON.stringify({
			success: true,
			message: "Subscription canceled immediately.",
			subscription: {
				id: subscription.id,
				status: subscription.status,
				canceledAt: subscription.canceledAt,
			},
		});
	},

	getMyOrders: async (args, context) => {
		const limit = Math.min(Math.max(Number(args.limit ?? 10), 1), 25);
		const offset = Math.max(Number(args.offset ?? 0), 0);

		const result = await orderService.getUserOrders({
			userId: context.userId,
			searchString: args.searchString?.trim() || undefined,
			limit,
			offset,
		});

		return JSON.stringify(result);
	}
};

export async function executeToolCall(name: string, rawArgs: string | undefined, context: ToolContext): Promise<string> {
	const handler = toolHandlers[name];
	if (!handler) {
		return JSON.stringify({error: `Tool '${name}' is not supported.`});
	}

	try {
		const parsedArgs = rawArgs ? JSON.parse(rawArgs) : {};
		return await handler(parsedArgs, context);
	} catch (error) {
		const message = error instanceof Error ? error.message : "Tool execution failed";
		return JSON.stringify({error: message});
	}
}