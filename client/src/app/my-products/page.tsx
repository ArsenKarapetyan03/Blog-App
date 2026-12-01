"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getUserProducts } from "@/actions/product";
import { getBalance, BalanceItem, getSellerStatus, createSellerOnboardingLink, getSellerDashboardLink } from "@/actions/seller";
import { Product } from "@/types/types";
import { formatPrice } from "@/lib/pricing";
import { RefreshCcw, ExternalLink, AlertCircle } from "lucide-react";
import { MyProductLink } from "@/components/Product/MyProductLink";

interface SellerStatus {
	hasSellerAccount: boolean;
	isOnboardingComplete: boolean;
	payoutsEnabled: boolean;
	stripeAccountId: string | null;
}

const MyProductsPage: React.FC = () => {
	const [products, setProducts] = useState<Product[]>([]);
	const [balance, setBalance] = useState<BalanceItem>({
		availableAmount: 0,
		pendingAmount: 0,
		currency: "usd",
	});
	const [sellerStatus, setSellerStatus] = useState<SellerStatus>({
		hasSellerAccount: false,
		isOnboardingComplete: false,
		payoutsEnabled: false,
		stripeAccountId: null,
	});

	const [loading, setLoading] = useState<boolean>(true);
	const [refreshingBalance, setRefreshingBalance] = useState<boolean>(false);
	const [connectingStripe, setConnectingStripe] = useState<boolean>(false);
	const [isOpeningStripe, setIsOpeningStripe] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const isSellerReady = sellerStatus.hasSellerAccount && sellerStatus.payoutsEnabled;

	const handleRefreshBalance = async () => {
		try {
			setRefreshingBalance(true);
			const balanceRes = await getBalance();
			if (balanceRes.success) {
				setBalance(balanceRes.data);
			} else {
				console.error(balanceRes.message);
			}
		} finally {
			setRefreshingBalance(false);
		}
	};

	const handleConnectStripe = async () => {
		try {
			setConnectingStripe(true);
			setError(null);

			const res = await createSellerOnboardingLink();

			if (res.success && res.url) {
				window.location.href = res.url;
			} else {
				setError(res.message || "Could not generate Stripe onboarding link.");
			}
		} catch (err) {
			setError("Failed to connect to Stripe. Please try again.");
		} finally {
			setConnectingStripe(false);
		}
	};

	// const handleOpenDashboard = async () => {
	// 	try {
	// 		setIsOpeningStripe(true);
	//
	// 		const result = await getSellerDashboardLink();
	//
	// 		if (result.success && result.url) {
	// 			window.location.href = result.url;
	// 		} else {
	// 			alert(result.message || "Could not open Stripe Dashboard.");
	// 		}
	// 	} catch (error) {
	// 		console.error("Something went wrong. Please try again.", error);
	// 	} finally {
	// 		setIsOpeningStripe(false);
	// 	}
	// };

	useEffect(() => {
		const loadPageData = async () => {
			try {
				setLoading(true);
				setError(null);

				const [productsData, balanceRes, sellerStatusRes] = await Promise.all([
					getUserProducts(),
					getBalance(),
					getSellerStatus(),
				]);

				setProducts(productsData);

				if (balanceRes.success && balanceRes.data) {
					setBalance(balanceRes.data);
				}

				if (sellerStatusRes.success && sellerStatusRes.data) {
					setSellerStatus(sellerStatusRes.data);
				}
			} catch (err: unknown) {
				if (err instanceof Error) {
					setError(err.message);
				} else {
					setError("An unexpected error occurred");
				}
			} finally {
				setLoading(false);
			}
		};

		loadPageData();
	}, []);

	return (
		<div className="mx-auto w-full max-w-6xl px-4 py-12">
			{!loading && !error && !isSellerReady && (
				<div className="mb-6 flex flex-col justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/30 sm:flex-row sm:items-center">
					<div className="flex items-start gap-3">
						<AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
						<div>
							<h4 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
								{sellerStatus.hasSellerAccount
									? "Complete your Stripe payout setup"
									: "Connect Stripe to start selling"}
							</h4>
							<p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300/80">
								{sellerStatus.hasSellerAccount
									? "You started setting up your seller account, but Stripe still needs your bank or identity details before you can list products."
									: "Link your bank account via Stripe so earnings from your product sales are automatically paid out to you."}
							</p>
						</div>
					</div>

					<button
						type="button"
						onClick={handleConnectStripe}
						disabled={connectingStripe}
						className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-500 disabled:opacity-50 sm:self-auto"
					>
						{connectingStripe
							? "Redirecting..."
							: sellerStatus.hasSellerAccount
								? "Resume Stripe Setup"
								: "Connect Stripe"}
						<ExternalLink size={16} />
					</button>
				</div>
			)}

			<div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
				<div className="flex flex-wrap items-center gap-6 rounded-xl border border-gray-200 bg-white px-5 py-3 shadow-sm dark:border-gray-800 dark:bg-gray-900">
					<div>
						<p className="text-xs font-medium text-gray-500 dark:text-gray-400">
							Available Balance
						</p>
						<p className="mt-0.5 text-lg font-bold text-emerald-600 dark:text-emerald-400">
							{loading || refreshingBalance
								? "..."
								: formatPrice(balance.availableAmount, balance.currency)}
						</p>
					</div>

					<div className="h-8 w-px bg-gray-200 dark:bg-gray-800" />

					<div>
						<p className="text-xs font-medium text-gray-500 dark:text-gray-400">
							Pending Balance
						</p>
						<p className="mt-0.5 text-lg font-semibold text-amber-600 dark:text-amber-400">
							{loading || refreshingBalance
								? "..."
								: formatPrice(balance.pendingAmount, balance.currency)}
						</p>
					</div>

					<button
						type="button"
						onClick={handleRefreshBalance}
						disabled={loading || refreshingBalance}
						aria-label="Refresh balance"
						title="Refresh balance"
						className="ml-auto rounded-lg border border-gray-200 p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200 sm:ml-2"
					>
						<RefreshCcw size={18} />
					</button>

					{/*{isSellerReady &&*/}
          {/*    <button*/}
          {/*        type="button"*/}
          {/*        onClick={handleOpenDashboard}*/}
          {/*        disabled={isOpeningStripe}*/}
          {/*        className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"*/}
          {/*    >*/}
					{/*			{isOpeningStripe ? "Opening..." : "Stripe Dashboard"}*/}
          {/*        <ExternalLink size={16} />*/}
          {/*    </button>*/}
					{/*}*/}
				</div>



				{!loading && isSellerReady && (
					<Link
						href="/my-products/new"
						className="self-start rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 sm:self-auto"
					>
						+ Add Product
					</Link>
				)}
			</div>

			{loading && (
				<div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
					{[1, 2, 3].map((skeleton) => (
						<div
							key={skeleton}
							className="h-56 animate-pulse rounded-xl border border-gray-200 bg-gray-100 p-6 dark:border-gray-800 dark:bg-gray-800/50"
						/>
					))}
				</div>
			)}

			{!loading && error && (
				<div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900/50 dark:bg-red-900/20">
					<p className="font-medium text-red-700 dark:text-red-400">{error}</p>
					<button
						onClick={() => window.location.reload()}
						className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
					>
						Try Again
					</button>
				</div>
			)}

			{!loading && !error && products.length === 0 && (
				<div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 py-16 text-center dark:border-gray-700">
					<h3 className="text-lg font-semibold text-gray-900 dark:text-white">
						{isSellerReady ? "No products found" : "Set up payouts to list your first product"}
					</h3>
					<p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">
						{isSellerReady
							? "You haven't created any products yet. Add your first product to start selling."
							: "Before creating products, connect your Stripe account so you can receive automatic payouts."}
					</p>

					{isSellerReady ? (
						<Link
							href="/my-products/new"
							className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
						>
							Create your first product
						</Link>
					) : (
						<button
							type="button"
							onClick={handleConnectStripe}
							disabled={connectingStripe}
							className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
						>
							{connectingStripe
								? "Redirecting..."
								: sellerStatus.hasSellerAccount
									? "Complete Stripe Setup"
									: "Connect Stripe Account"}
							<ExternalLink size={16} />
						</button>
					)}
				</div>
			)}

			{!loading && !error && products.length > 0 && (
				<div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
					{products.map((product) => (
						<MyProductLink key={product.id} product={product} />
					))}
				</div>
			)}
		</div>
	);
};

export default MyProductsPage;