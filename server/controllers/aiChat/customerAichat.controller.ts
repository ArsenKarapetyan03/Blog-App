import type { Request, Response } from "express";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";
import type { CartItem } from "@/services/aiChat/customer/customer.types.js";
import { customerService } from "@/services/aiChat/customer/customer.service.js";

export const getCustomerMessages = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;
	const result = await customerService.getMessages(userId);

	return res.status(200).json({ success: true, data: result });
};

export const sendCustomerChatMessage = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;
	const message = String(req.body?.message ?? "").trim();

	if (!message) {
		throw new AppError("Message is required", 400);
	}

	const rawItems: unknown[] = Array.isArray(req.body?.items) ? req.body.items : [];

	const cartItems = rawItems.reduce<CartItem[]>((valid, item) => {
		if (typeof item !== "object" || item === null) {
			return valid;
		}

		const { productId: rawProductId, quantity: rawQuantity } = item as Record<string, unknown>;
		const productId = Number(rawProductId);
		const quantity = Number(rawQuantity);

		if (Number.isInteger(productId) && productId > 0 && Number.isInteger(quantity) && quantity > 0) {
			valid.push({ productId, quantity });
		}

		return valid;
	}, []);

	const result = await customerService.sendMessage(userId, message, cartItems);

	return res.status(200).json({	success: true, data: result });
};