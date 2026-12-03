import { aiHelpers } from "./customer.helper.js";
import { executeToolCall, toolDefinitions } from "./customer.tools.js";
import type { CartItem, ToolContext } from "./customer.types.js";
import { runAiToolLoop } from "../aiChat.runner.js";

export const customerService = {
	getMessages: async (userId: number) => {
		const history = aiHelpers.getOrCreateSession(userId);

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

	sendMessage: async (userId: number, content: string, cartItems: CartItem[]) => {
		const history = aiHelpers.getOrCreateSession(userId);
		history.push({ role: "user", content });

		const context: ToolContext = {
			userId,
			cartItems,
			cartActions: [],
		};

		const reply = await runAiToolLoop(
			history,
			toolDefinitions,
			executeToolCall,
			context
		);

		return {
			reply,
			cartActions: context.cartActions ?? [],
			checkoutUrl: context.checkoutUrl,
		};
	},

	resetChat: (userId: number): void => {
		aiHelpers.clearSession(userId);
	},
};