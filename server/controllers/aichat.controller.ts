import type { Request, Response } from "express";
import { aiChatService } from "@/services/ai/aichat.service.js";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";

export const sendChatMessage = async (req: Request, res: Response) => {
	const userId = res.locals.userId;
	const message = String(req.body.message ?? "").trim();

	if (!message) {
		throw new AppError("Message is required", 400);
	}

	const reply = await aiChatService.sendMessage(userId, message);

	return res.status(200).json({
		success: true,
		data: { reply },
	});
};