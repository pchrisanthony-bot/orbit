import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { answerQuestion, type AssistantContext, type AssistantTransaction } from "@/lib/assistant/engine";
import { previousMonthKey } from "@/lib/format";
import { getProductViews } from "@/lib/server/catalog";
import { getPlanContext, getTransactionsForMonth } from "@/lib/server/plan";
import { assistantSchema } from "@/lib/validation";

function toAssistantTransactions(rows: ReturnType<typeof getTransactionsForMonth>): AssistantTransaction[] {
  return rows.map((row) => ({
    category: row.category,
    description: row.description,
    amount: row.amount,
    bucket: row.bucket,
    source: row.source,
  }));
}

/**
 * Deterministic rules-based assistant. Every number comes from the financial
 * engine, price-intelligence rules or the user's recorded data; no external
 * language model is called and nothing is invented.
 */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, assistantSchema);
  if ("response" in parsed) return parsed.response;

  const context = getPlanContext(auth.user.id);
  if (!context) {
    return jsonError("Finish setting up your financial plan first, then ask ORBIT anything.", 409);
  }

  const { products } = getProductViews(auth.user.id);
  const previousKey = previousMonthKey(context.monthKey);
  const assistantContext: AssistantContext = {
    userName: auth.user.name,
    profile: context.profile,
    summary: context.summary,
    allocation: context.allocation,
    goals: context.goals,
    currentTransactions: toAssistantTransactions(getTransactionsForMonth(auth.user.id, context.monthKey)),
    previousTransactions: toAssistantTransactions(getTransactionsForMonth(auth.user.id, previousKey)),
    currentMonthKey: context.monthKey,
    previousMonthKey: previousKey,
    products: products.map((product) => ({
      id: product.id,
      name: product.name,
      brand: product.brand,
      category: product.category,
      categoryLabel: product.categoryLabel,
      budgetCategory: product.budgetCategory,
      currentPrice: product.currentPrice,
      totalCost: product.totalCost,
      recommendation: product.recommendation,
      budgetRemaining: product.budget.remainingBefore,
    })),
    now: new Date(),
  };

  const reply = answerQuestion(parsed.data.question, assistantContext);
  return jsonOk({ reply });
}
