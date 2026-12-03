import { sellerHelpers } from "./seller.helper.js";
import { executeSellerToolCall, sellerToolDefinitions } from "./seller.tools.js";
import type { SellerToolContext } from "./seller.types.js";
import { runAiToolLoop } from "../aiChat.runner.js";

export const sellerAiChatService = {
	getMessages: async (sellerId: number) => {
		const history = sellerHelpers.getOrCreateSession(sellerId);

		return history
			.filter(
				(msg) =>
					(msg.role === "user" || msg.role === "assistant") &&
					typeof msg.content === "string" &&
					msg.content.trim().length > 0
			)
			.map((msg) => ({
				role: msg.role,
				content: msg.content,
			}));
	},

	sendMessage: async (sellerId: number, content: string) => {
		const history = sellerHelpers.getOrCreateSession(sellerId);
		history.push({ role: "user", content });

		const context: SellerToolContext = {
			sellerId,
			sellerActions: [],
		};

		const reply = await runAiToolLoop(
			history,
			sellerToolDefinitions,
			executeSellerToolCall,
			context
		);

		return {
			reply,
			sellerActions: context.sellerActions ?? [],
		};
	},

	resetChat: (sellerId: number): void => {
		sellerHelpers.clearSession(sellerId);
	},
};