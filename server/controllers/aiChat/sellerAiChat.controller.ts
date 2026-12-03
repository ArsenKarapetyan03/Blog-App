import type { Request, Response } from "express";
import { sellerAiChatService } from "@/services/aiChat/seller/seller.service.js";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";

export const getSellerMessages = async (req: Request, res: Response) => {
	const sellerId = res.locals.user!.id;
	const result = await sellerAiChatService.getMessages(sellerId);

	return res.status(200).json({ success: true, data: result });
};

export const sendSellerChatMessage = async (req: Request, res: Response) => {
	const sellerId = res.locals.user!.id;
	const message = String(req.body?.message ?? "").trim();

	if (!message) {
		throw new AppError("Message is required", 400);
	}

	const result = await sellerAiChatService.sendMessage(sellerId, message);

	return res.status(200).json({ success: true, data: result });
};

export const resetSellerChat = async (req: Request, res: Response) => {
	const sellerId = res.locals.user!.id;
	sellerAiChatService.resetChat(sellerId);

	return res.status(200).json({ success: true, message: "Seller chat reset" });
};