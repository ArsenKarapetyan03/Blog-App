"use client";

import Cookies from "js-cookie";
import { BASE_URL } from "@/config/api";

export interface BalanceItem {
	availableAmount: number;
	pendingAmount: number;
	currency: string;
}

export const getBalance = async () => {
	const token = Cookies.get("token");

	try {
		const response = await fetch(`${BASE_URL}/seller/balance`, {
			method: "GET",
			headers: {
				...(token && { Authorization: `Bearer ${token}` }),
				"Content-Type": "application/json",
			},
		});

		if (!response.ok) {
			return {
				success: false,
				message: "Failed to load balance.",
				data: null,
			};
		}

		const result = await response.json();

		if (!result.success) {
			return {
				success: false,
				message: result.message || "Failed to load balance.",
				data: null,
			};
		}

		return {
			success: true,
			message: result.message || "Balance loaded successfully!",
			data: result.data || null,
		};
	} catch (error) {
		return {
			success: false,
			message: error.message || "Network error.",
			data: null,
		};
	}
};

export const getSellerStatus = async () => {
	const token = Cookies.get("token");

	const response = await fetch(`${BASE_URL}/seller/status`, {
		method: "GET",
		headers: {
			...(token && { Authorization: `Bearer ${token}` }),
			"Content-Type": "application/json",
		},
	});

	if (!response.ok) {
		return {
			success: false,
			message: "Failed to load seller status.",
			data: [],
		};
	}

	const result = await response.json();

	if (!result.success) {
		return {
			success: false,
			message: result.message || "Failed to load seller status.",
			data: [],
		};
	}

	const status = result.data || {};

	return {
		success: true,
		message: result.message || "Seller status loaded successfully!",
		data: status,
	};
};

export const createSellerOnboardingLink = async () => {
	const token = Cookies.get("token");

	const response = await fetch(`${BASE_URL}/seller/onboarding-link`, {
		method: "POST",
		headers: {
			...(token && { Authorization: `Bearer ${token}` }),
			"Content-Type": "application/json",
		},
	});

	const result = await response.json();

	if (!response.ok || !result.success) {
		return {
			success: false,
			message: result.message || "Failed to start Stripe onboarding.",
			url: null,
		};
	}

	return {
		success: true,
		message: result.message,
		url: result.data?.url || null,
	};
};

export const getSellerDashboardLink = async () => {
	const token = Cookies.get("token");

	const response = await fetch(`${BASE_URL}/seller/dashboard-link`, {
		method: "GET",
		headers: {
			...(token && { Authorization: `Bearer ${token}` }),
			"Content-Type": "application/json",
		},
	});

	const result = await response.json();

	if (!response.ok || !result.success) {
		return {
			success: false,
			message: result.message || "Failed to start Stripe onboarding.",
			url: null,
		};
	}

	return {
		success: true,
		message: result.message,
		url: result.data || null,
	};
};