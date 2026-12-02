import { type ChatCompletionMessageParam } from "openai/resources/chat/completions";

const userSessions = new Map<number, ChatCompletionMessageParam[]>();

const SYSTEM_PROMPT =
	"You are a helpful marketplace assistant. Use your tools to search active products and assist customers with checkout." +
	" Only recommend products returned by your tools." +
	"Respond in plain text only as a single short paragraph. Never use Markdown tables, pipes (|), bullet points, asterisks (**), or line breaks.";

export const aiHelpers = {
	getOrCreateSession(userId: number): ChatCompletionMessageParam[] {
		if (!userSessions.has(userId)) {
			userSessions.set(userId, [{ role: "system", content: SYSTEM_PROMPT }]);
		}
		return userSessions.get(userId)!;
	},

	clearSession(userId: number): void {
		userSessions.delete(userId);
	},

	formatProductsForAI(products: any[], userId: number) {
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
				currentUserId: userId,
			})),
		}));
	},
};