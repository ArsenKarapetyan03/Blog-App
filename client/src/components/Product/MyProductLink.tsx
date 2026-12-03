import Link from "next/link";
import { Product } from "@/types/types";
import { formatPrice } from "@/lib/pricing";

export const MyProductLink = ({ product }: { product: Product }) => {
	return (
		<Link
			key={product.id}
			href={`/client/src/app/(marketplace)/my-products/${product.id}`}
			className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:border-gray-300 hover:shadow-md dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
		>
			<div>
				<h2 className="text-lg font-semibold text-gray-900 dark:text-white">
					{product.name}
				</h2>

				{product.description && (
					<p className="mt-2 line-clamp-2 text-sm text-gray-600 dark:text-gray-400">
						{product.description}
					</p>
				)}
			</div>

			<div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
				<div className="flex flex-wrap gap-2">
									<span className="text-base font-bold text-gray-900 dark:text-white">
										{formatPrice(product.Prices?.[0].unitAmount, product.Prices?.[0].currency)}
									</span>
				</div>

				<span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
									View details
								</span>
			</div>
		</Link>
	)
}