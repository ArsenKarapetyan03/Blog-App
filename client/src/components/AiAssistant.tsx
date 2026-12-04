"use client";

import React, { useState, useRef, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageSquare, X, Send, Bot, User, Loader2, Sparkles } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/useAuth";
import {
	getAIChatMessages,
	sendAIChatMessage,
	CartItemPayload,
	useAiCartHandler,
	AssistantMode,
	AiSellerAction,
} from "@/actions/aiChat";

export interface Message {
	id: string;
	role: "user" | "assistant";
	content: string;
	timestamp?: Date;
}

interface AIAssistantProps {
	mode?: AssistantMode;
	title?: string;
	subtitle?: string;
	placeholder?: string;
	initialMessage?: string;
	onSellerAction?: (actions: AiSellerAction[]) => void;
}

const MODE_CONFIG: Record<
	AssistantMode,
	{ title: string; subtitle: string; placeholder: string; initialMessage: string }
> = {
	customer: {
		title: "Shopping Assistant",
		subtitle: "Online • Ready to help",
		placeholder: "Ask about products or your cart...",
		initialMessage: "Hi there! How can I help you with your products today?",
	},
	seller: {
		title: "Seller Assistant",
		subtitle: "Online • Store & Balance Manager",
		placeholder: "Check balance, create, or update products...",
		initialMessage: "Hi! Ask me to check your balance or manage your store products.",
	},
};

export const AIAssistant: React.FC<AIAssistantProps> = (
	{
		mode: explicitMode,
		title,
		subtitle,
		placeholder,
		initialMessage,
		onSellerAction,
	}) => {
	const pathname = usePathname();
	const router = useRouter();

	const activeMode: AssistantMode =
		explicitMode ?? (pathname?.startsWith("/seller") ? "seller" : "customer");

	const defaults = MODE_CONFIG[activeMode];
	const resolvedTitle = title ?? defaults.title;
	const resolvedSubtitle = subtitle ?? defaults.subtitle;
	const resolvedPlaceholder = placeholder ?? defaults.placeholder;
	const resolvedInitialMessage = initialMessage ?? defaults.initialMessage;

	const [isOpen, setIsOpen] = useState(false);
	const [input, setInput] = useState("");
	const [isLoading, setIsLoading] = useState(false);
	const [messages, setMessages] = useState<Message[]>([
		{
			id: "welcome-msg",
			role: "assistant",
			content: resolvedInitialMessage,
			timestamp: new Date(),
		},
	]);

	const {isAuthenticated} = useAuth();
	const {cart} = useCart();
	const {handleAiResponse} = useAiCartHandler();

	const messagesEndRef = useRef<HTMLDivElement>(null);
	const textareaRef = useRef<HTMLTextAreaElement>(null);

	useEffect(() => {
		if (!isAuthenticated) {
			return;
		}

		let isMounted = true;
		getAIChatMessages(activeMode).then((history) => {
			if (!isMounted) {
				return;
			}

			if (history.length === 0) {
				setMessages([
					{
						id: "welcome-msg",
						role: "assistant",
						content: resolvedInitialMessage,
						timestamp: new Date(),
					},
				]);
				return;
			}

			const loadedMessages: Message[] = history.map((msg) => ({
				id: crypto.randomUUID(),
				role: msg.role,
				content: msg.content,
			}));

			setMessages(loadedMessages);
		});

		return () => {
			isMounted = false;
		};
	}, [isAuthenticated, activeMode, resolvedInitialMessage]);

	useEffect(() => {
		if (isOpen) {
			messagesEndRef.current?.scrollIntoView({behavior: "smooth"});
		}
	}, [messages, isLoading, isOpen]);

	useEffect(() => {
		if (isOpen && !isLoading) {
			textareaRef.current?.focus();
		}
	}, [isOpen, isLoading]);

	if (!isAuthenticated) {
		return null;
	}

	const handleSend = async (e?: React.FormEvent) => {
		e?.preventDefault();
		const trimmed = input.trim();
		if (!trimmed || isLoading) {
			return;
		}

		const userMessage: Message = {
			id: crypto.randomUUID(),
			role: "user",
			content: trimmed,
			timestamp: new Date(),
		};

		setMessages((prev) => [...prev, userMessage]);
		setInput("");
		setIsLoading(true);

		const formattedItems: CartItemPayload[] =
			activeMode === "customer"
				? (cart ?? []).map((item) => ({
					productId: Number(item.productId),
					quantity: Number(item.quantity),
				}))
				: [];

		const data = await sendAIChatMessage(trimmed, formattedItems, activeMode);
		setIsLoading(false);

		const hasActions =
			(data.cartActions && data.cartActions.length > 0) ||
			(data.sellerActions && data.sellerActions.length > 0);

		if (!data.reply && !hasActions) {
			setMessages((prev) => [
				...prev,
				{
					id: crypto.randomUUID(),
					role: "assistant",
					content: "Sorry, I couldn't connect to the assistant right now.",
					timestamp: new Date(),
				},
			]);
			return;
		}

		if (activeMode === "customer") {
			handleAiResponse(data);
		} else if (data.sellerActions && data.sellerActions.length > 0) {
			if (onSellerAction) {
				onSellerAction(data.sellerActions);
			} else {
				router.refresh();
			}
		}

		if (data.reply) {
			setMessages((prev) => [
				...prev,
				{
					id: crypto.randomUUID(),
					role: "assistant",
					content: data.reply,
					timestamp: new Date(),
				},
			]);
		}
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			handleSend();
		}
	};

	return (
		<div className="fixed bottom-5 right-5 z-50 flex flex-col items-end font-sans">
			{isOpen && (
				<div
					className="mb-4 flex h-130 w-90 sm:w-100 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl transition-all">
					<div className="flex items-center justify-between bg-indigo-600 px-4 py-3.5 text-white">
						<div className="flex items-center gap-2.5">
							<div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
								<Sparkles className="h-5 w-5"/>
							</div>
							<div>
								<h3 className="text-sm font-semibold leading-tight">{resolvedTitle}</h3>
								<p className="text-xs text-indigo-100">{resolvedSubtitle}</p>
							</div>
						</div>
						<button
							onClick={() => setIsOpen(false)}
							aria-label="Close assistant"
							className="rounded-lg p-1.5 text-indigo-100 transition hover:bg-white/15 hover:text-white"
						>
							<X className="h-5 w-5"/>
						</button>
					</div>

					<div className="flex-1 space-y-4 overflow-y-auto bg-gray-50 p-4">
						{messages.map((msg) => {
							const isUser = msg.role === "user";
							return (
								<div
									key={msg.id}
									className={`flex items-end gap-2 ${
										isUser ? "flex-row-reverse" : "flex-row"
									}`}
								>
									<div
										className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
											isUser
												? "bg-indigo-600 text-white"
												: "border border-gray-200 bg-white text-indigo-600"
										}`}
									>
										{isUser ? <User className="h-4 w-4"/> : <Bot className="h-4 w-4"/>}
									</div>

									<div
										className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
											isUser
												? "rounded-br-none bg-indigo-600 text-white"
												: "rounded-bl-none border border-gray-200 bg-white text-gray-800"
										}`}
									>
										<p className="whitespace-pre-wrap wrap-break-word">{msg.content}</p>
										{msg.timestamp && (
											<span
												className={`mt-1 block text-[10px] ${
													isUser ? "text-indigo-200 text-right" : "text-gray-400"
												}`}
											>
												{msg.timestamp.toLocaleTimeString([], {
													hour: "2-digit",
													minute: "2-digit",
												})}
											</span>
										)}
									</div>
								</div>
							);
						})}

						{isLoading && (
							<div className="flex items-end gap-2">
								<div
									className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-indigo-600">
									<Bot className="h-4 w-4"/>
								</div>
								<div
									className="flex items-center gap-2 rounded-2xl rounded-bl-none border border-gray-200 bg-white px-4 py-3 text-sm text-gray-500 shadow-sm">
									<Loader2 className="h-4 w-4 animate-spin text-indigo-600"/>
									<span>Thinking...</span>
								</div>
							</div>
						)}
						<div ref={messagesEndRef}/>
					</div>

					<form
						onSubmit={handleSend}
						className="flex items-end gap-2 border-t border-gray-200 bg-white p-3"
					>
						<textarea
							ref={textareaRef}
							rows={1}
							value={input}
							onChange={(e) => setInput(e.target.value)}
							onKeyDown={handleKeyDown}
							placeholder={resolvedPlaceholder}
							disabled={isLoading}
							className="max-h-28 flex-1 resize-none rounded-xl border border-gray-300 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50"
						/>
						<button
							type="submit"
							disabled={!input.trim() || isLoading}
							aria-label="Send message"
							className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
						>
							<Send className="h-4 w-4"/>
						</button>
					</form>
				</div>
			)}

			<button
				onClick={() => setIsOpen((prev) => !prev)}
				aria-label={isOpen ? "Close chat" : "Open chat"}
				className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-indigo-700 active:scale-95"
			>
				{isOpen ? <X className="h-6 w-6"/> : <MessageSquare className="h-6 w-6"/>}
			</button>
		</div>
	);
};