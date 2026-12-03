import { formatGbp } from "~/lib/utils";
import type { MonthlyRevenue } from "~/services/revenueService";

// "2026-03" → "Mar 26". Months are UTC calendar months, so format in UTC.
function formatMonthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

/**
 * Hand-rolled bar chart of revenue per calendar month, in GBP.
 * Expects entries in chronological order, amounts in minor units.
 */
export function RevenueBarChart({ data }: { data: MonthlyRevenue[] }) {
  if (data.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No sales yet. Monthly revenue will appear here once your courses are
        purchased.
      </p>
    );
  }

  const maxAmount = Math.max(...data.map((entry) => entry.amount));

  return (
    <ol className="flex gap-3 overflow-x-auto" aria-label="Revenue by month">
      {data.map((entry) => {
        const heightPercent =
          maxAmount > 0 ? (entry.amount / maxAmount) * 100 : 0;

        return (
          <li
            key={entry.month}
            className="flex min-w-14 flex-1 flex-col items-center gap-1"
          >
            <div className="flex h-40 w-full items-end">
              <div
                className="w-full rounded-t bg-primary"
                style={{ height: `${heightPercent}%` }}
                role="img"
                aria-label={`${formatMonthLabel(entry.month)}: ${formatGbp(entry.amount)}`}
              />
            </div>
            <span className="text-xs font-medium">
              {formatMonthLabel(entry.month)}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatGbp(entry.amount)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
