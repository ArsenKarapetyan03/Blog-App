import { type ChatCompletionMessageParam } from "openai/resources/chat/completions";

const userSessions = new Map<string, ChatCompletionMessageParam[]>();

const SYSTEM_PROMPT =
	"You are a helpful marketplace assistant. Use your tools to search active products and assist customers with checkout." +
	" Only recommend products returned by your tools.";

export const aiHelpers = {
	getOrCreateSession(userId: string): ChatCompletionMessageParam[] {
		if (!userSessions.has(userId)) {
			userSessions.set(userId, [{ role: "system", content: SYSTEM_PROMPT }]);
		}
		return userSessions.get(userId)!;
	},

	clearSession(userId: string): void {
		userSessions.delete(userId);
	},

	formatProductsForAI(products: any[]) {
		return products.map((product) => ({
			id: product.id,
			name: product.name,
			description: product.description,
			seller: product.Seller?.name ?? "Unknown Seller",
			prices: (product.Prices ?? []).map((price: any) => ({
				priceId: price.id,
				amount: (price.unitAmount / 100).toFixed(2),
				currency: String(price.currency).toUpperCase(),
				billing:
					price.type === "recurring"
						? `every ${price.intervalCount ?? 1} ${price.interval}`
						: "one-time",
			})),
		}));
	},
};