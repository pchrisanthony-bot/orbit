import type Database from "better-sqlite3";
import { hashSync } from "bcryptjs";
import { randomUUID } from "node:crypto";
import { DEMO_PRODUCTS } from "@/lib/demo/catalog";
import { DEMO_ACCOUNT, DEMO_RETAILER_BY_ID, type DemoRetailerId } from "@/lib/constants";
import { addDays, addMonths, toDateKey, toMonthKey } from "@/lib/format";
import { demoListingId, demoListingUrl, generateDemoPriceHistory } from "@/lib/providers/demo-pricing";

const DEMO_USER_ID = "usr_demo";

function seedCatalog(db: Database.Database): void {
  const count = (db.prepare("SELECT COUNT(*) AS count FROM products").get() as { count: number }).count;
  if (count > 0) return;

  const now = new Date();
  const nowIso = now.toISOString();
  const insertProduct = db.prepare(`
    INSERT INTO products (
      id, name, brand, category, budget_category, description, image_url, rating, review_count,
      attributes_json, colors_json, tags_json, gender, condition, mrp,
      trend_score, trend_change_pct, trend_label, trend_category, trend_note, data_source, created_at
    ) VALUES (
      @id, @name, @brand, @category, @budget_category, @description, @image_url, @rating, @review_count,
      @attributes_json, @colors_json, @tags_json, @gender, @condition, @mrp,
      @trend_score, @trend_change_pct, @trend_label, @trend_category, @trend_note, 'demo', @created_at
    )
  `);
  const insertListing = db.prepare(`
    INSERT INTO retailer_listings (
      id, product_id, retailer_id, retailer_name, retailer_product_id, product_url,
      current_price, mrp, shipping_cost, delivery_days, availability, last_updated,
      data_source, pricing_profile, created_at
    ) VALUES (
      @id, @product_id, @retailer_id, @retailer_name, @retailer_product_id, @product_url,
      @current_price, @mrp, @shipping_cost, @delivery_days, @availability, @last_updated,
      'demo', @pricing_profile, @created_at
    )
  `);
  const insertHistory = db.prepare(`
    INSERT OR IGNORE INTO price_history (listing_id, recorded_price, availability, recorded_at, source)
    VALUES (?, ?, ?, ?, 'demo')
  `);

  const seed = db.transaction(() => {
    for (const product of DEMO_PRODUCTS) {
      insertProduct.run({
        id: product.id,
        name: product.name,
        brand: product.brand,
        category: product.category,
        budget_category: product.budgetCategory,
        description: product.description,
        image_url: product.imageUrl,
        rating: product.rating,
        review_count: product.reviewCount,
        attributes_json: JSON.stringify(product.attributes),
        colors_json: JSON.stringify(product.colors),
        tags_json: JSON.stringify(product.tags),
        gender: product.gender,
        condition: product.condition,
        mrp: product.mrp,
        trend_score: product.trendScore,
        trend_change_pct: product.trendChangePct,
        trend_label: product.trendLabel,
        trend_category: product.trendCategory,
        trend_note: product.trendNote,
        created_at: nowIso,
      });

      for (const listing of product.listings) {
        const listingId = demoListingId(product.id, listing.retailerId);
        const retailer = DEMO_RETAILER_BY_ID[listing.retailerId as DemoRetailerId];
        const history = generateDemoPriceHistory({
          listingId,
          currentPrice: listing.price,
          mrp: product.mrp,
          pricingProfile: listing.pricingProfile,
          days: 180,
          endDate: now,
        });
        const lastUpdated = history[history.length - 1]?.recordedAt ?? nowIso;
        insertListing.run({
          id: listingId,
          product_id: product.id,
          retailer_id: listing.retailerId,
          retailer_name: retailer.name,
          retailer_product_id: listingId,
          product_url: demoListingUrl(listing.retailerId, listingId),
          current_price: listing.price,
          mrp: product.mrp,
          shipping_cost: listing.shippingCost,
          delivery_days: listing.deliveryDays,
          availability: listing.availability,
          last_updated: lastUpdated,
          pricing_profile: listing.pricingProfile,
          created_at: nowIso,
        });
        for (const point of history) {
          insertHistory.run(listingId, point.price, point.availability, point.recordedAt);
        }
      }
    }
  });
  seed();
}

function demoTimestamp(daysAgo: number, minutesAgo = 0): string {
  return new Date(Date.now() - daysAgo * 86_400_000 - minutesAgo * 60_000).toISOString();
}

function seedDemoUser(db: Database.Database): void {
  const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(DEMO_USER_ID);
  if (existing) return;

  const now = new Date();
  const nowIso = now.toISOString();
  const thisMonth = toMonthKey(now);
  const previous = addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -1);

  const dayThisMonth = (day: number) =>
    toDateKey(new Date(now.getFullYear(), now.getMonth(), Math.min(day, now.getDate())));
  const dayLastMonth = (day: number) => {
    const lastDay = new Date(previous.getFullYear(), previous.getMonth() + 1, 0).getDate();
    return toDateKey(new Date(previous.getFullYear(), previous.getMonth(), Math.min(day, lastDay)));
  };

  const japanGoalId = "goal_demo_japan";
  const laptopGoalId = "goal_demo_laptop";

  const seed = db.transaction(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(DEMO_USER_ID, DEMO_ACCOUNT.name, DEMO_ACCOUNT.email, hashSync("OrbitDemo#2026", 10), nowIso, nowIso);

    const profileRow: Record<string, string | number | null> = {
      user_id: DEMO_USER_ID,
      monthly_take_home: 65000,
      annual_ctc: 900000,
      additional_income: 0,
      variable_income: 5000,
      income_type: "fixed",
      salary_date: 1,
      employment_type: "salaried",
      housing_type: "rented",
      rent: 18000,
      maintenance: 0,
      electricity: 2100,
      water: 300,
      internet: 700,
      household_contribution: 400,
      property_commitments: 0,
      groceries: 7200,
      office_meals: 800,
      other_food: 0,
      eating_out: 1800,
      food_delivery: 1200,
      transport_mode: "metro",
      commute_json: JSON.stringify({
        mode: "metro",
        officeDays: 24,
        dailyCost: 110,
        monthlyPass: 0,
        dailyDistance: 0,
        mileage: 45,
        fuelPrice: 105,
        parking: 0,
        tolls: 0,
        maintenance: 0,
        averageDailyFare: 0,
        otherMonthly: 0,
      }),
      commute_monthly_override: null,
      home_loan_emi: 0,
      personal_loan_emi: 3500,
      vehicle_loan_emi: 1500,
      education_loan_emi: 0,
      credit_card_payment: 0,
      other_debt_emi: 0,
      insurance: 0,
      other_essential: 4000,
      clothing: 3000,
      shopping: 2500,
      grooming: 1000,
      entertainment: 1200,
      subscriptions: 600,
      fitness: 1000,
      hobbies: 800,
      travel: 1500,
      other_lifestyle: 500,
      savings_account: 85000,
      emergency_fund: 140000,
      fixed_deposits: 50000,
      investments: 75000,
      monthly_emergency_contribution: 2000,
      preference: "balanced",
      savings_mode: "percent",
      savings_value: 15,
      emergency_target_months: 6,
      safety_buffer: 2000,
      travel_importance: 5,
      big_purchase_planned: 1,
      risk_comfort: "medium",
      onboarding_complete: 1,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const columns = Object.keys(profileRow);
    db.prepare(
      `INSERT INTO profiles (${columns.join(", ")}) VALUES (${columns.map((column) => `@${column}`).join(", ")})`,
    ).run(profileRow);

    db.prepare(
      "INSERT INTO notification_preferences (user_id, price_alerts, goal_updates, monthly_review, email_alerts, updated_at) VALUES (?, 1, 1, 1, 0, ?)",
    ).run(DEMO_USER_ID, nowIso);

    db.prepare(
      `INSERT INTO shopping_preferences (user_id, categories_json, brands_json, retailers_json, colors_json, sizes_json, gender, min_price, max_price, min_rating, condition, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'any', NULL, NULL, NULL, 'any', ?)`,
    ).run(
      DEMO_USER_ID,
      JSON.stringify(["audio", "clothing"]),
      JSON.stringify(["Auralis", "Meridian"]),
      JSON.stringify([]),
      JSON.stringify(["Midnight Navy", "Ivory"]),
      JSON.stringify({}),
      nowIso,
    );

    // Goals
    const insertGoal = db.prepare(`
      INSERT INTO goals (id, user_id, name, target_amount, current_amount, target_date, monthly_contribution, priority, category, created_at, updated_at)
      VALUES (@id, @user_id, @name, @target_amount, @current_amount, @target_date, @monthly_contribution, @priority, @category, @created_at, @updated_at)
    `);
    const japanTarget = addMonths(now, 16);
    insertGoal.run({
      id: japanGoalId,
      user_id: DEMO_USER_ID,
      name: "Japan spring trip",
      target_amount: 100000,
      current_amount: 52000,
      target_date: toDateKey(japanTarget),
      monthly_contribution: 3000,
      priority: "high",
      category: "travel",
      created_at: demoTimestamp(45),
      updated_at: nowIso,
    });
    const laptopTarget = addMonths(now, 18);
    insertGoal.run({
      id: laptopGoalId,
      user_id: DEMO_USER_ID,
      name: "New laptop",
      target_amount: 70000,
      current_amount: 22000,
      target_date: toDateKey(laptopTarget),
      monthly_contribution: 2700,
      priority: "medium",
      category: "electronics",
      created_at: demoTimestamp(20),
      updated_at: nowIso,
    });

    // Transactions: current month actuals (up to today) + previous month for comparisons
    const insertTxn = db.prepare(`
      INSERT INTO transactions (id, user_id, category, description, amount, bucket, is_essential, occurred_on, goal_id, source, created_at)
      VALUES (@id, @user_id, @category, @description, @amount, @bucket, @is_essential, @occurred_on, @goal_id, @source, @created_at)
    `);

    let txnIndex = 0;
    const addTxn = (input: {
      category: string;
      description: string;
      amount: number;
      bucket: "essential" | "lifestyle" | "savings" | "income";
      isEssential?: boolean;
      occurredOn: string;
      goalId?: string | null;
      source?: string;
    }) => {
      txnIndex += 1;
      insertTxn.run({
        id: `txn_demo_${txnIndex}`,
        user_id: DEMO_USER_ID,
        category: input.category,
        description: input.description,
        amount: input.amount,
        bucket: input.bucket,
        is_essential: input.isEssential ? 1 : 0,
        occurred_on: input.occurredOn,
        goal_id: input.goalId ?? null,
        source: input.source ?? "seed",
        created_at: nowIso,
      });
    };

    // Current month — essentials
    addTxn({ category: "rent", description: "Monthly rent", amount: 18000, bucket: "essential", isEssential: true, occurredOn: dayThisMonth(1) });
    addTxn({ category: "utilities", description: "Electricity bill", amount: 1100, bucket: "essential", isEssential: true, occurredOn: dayThisMonth(4) });
    addTxn({ category: "utilities", description: "Broadband", amount: 700, bucket: "essential", isEssential: true, occurredOn: dayThisMonth(3) });
    addTxn({ category: "groceries", description: "Weekly groceries", amount: 5400, bucket: "essential", isEssential: true, occurredOn: dayThisMonth(7) });
    addTxn({ category: "commute", description: "Metro card top-ups", amount: 1980, bucket: "essential", isEssential: true, occurredOn: dayThisMonth(10) });
    addTxn({ category: "debt", description: "Personal loan EMI", amount: 3500, bucket: "essential", isEssential: true, occurredOn: dayThisMonth(5) });
    addTxn({ category: "debt", description: "Two-wheeler loan EMI", amount: 1500, bucket: "essential", isEssential: true, occurredOn: dayThisMonth(5) });
    addTxn({ category: "other_essential", description: "Household help & essentials", amount: 2700, bucket: "essential", isEssential: true, occurredOn: dayThisMonth(9) });
    // Current month — lifestyle
    addTxn({ category: "clothing", description: "Weekend tee", amount: 500, bucket: "lifestyle", occurredOn: dayThisMonth(6), source: "manual" });
    addTxn({ category: "dining", description: "Sunday brunch with friends", amount: 1150, bucket: "lifestyle", occurredOn: dayThisMonth(8), source: "manual" });
    addTxn({ category: "dining", description: "Food delivery", amount: 750, bucket: "lifestyle", occurredOn: dayThisMonth(12), source: "manual" });
    addTxn({ category: "entertainment", description: "Movie night", amount: 499, bucket: "lifestyle", occurredOn: dayThisMonth(11), source: "manual" });
    // Current month — savings
    addTxn({ category: "savings", description: "Emergency fund top-up", amount: 2000, bucket: "savings", occurredOn: dayThisMonth(5), source: "manual" });
    addTxn({ category: "savings", description: "Japan spring trip contribution", amount: 3000, bucket: "savings", occurredOn: dayThisMonth(5), goalId: japanGoalId, source: "goal" });
    addTxn({ category: "savings", description: "New laptop contribution", amount: 2700, bucket: "savings", occurredOn: dayThisMonth(5), goalId: laptopGoalId, source: "goal" });

    // Previous month — complete month for review comparisons
    const prevEssentials: [string, string, number][] = [
      ["rent", "Monthly rent", 18000],
      ["utilities", "Electricity bill", 1450],
      ["utilities", "Water bill", 300],
      ["utilities", "Broadband", 700],
      ["groceries", "Monthly groceries", 7250],
      ["commute", "Metro card top-ups", 2640],
      ["debt", "Personal loan EMI", 3500],
      ["debt", "Two-wheeler loan EMI", 1500],
      ["other_essential", "Household help & essentials", 4200],
    ];
    prevEssentials.forEach(([category, description, amount], index) => {
      addTxn({ category, description, amount, bucket: "essential", isEssential: true, occurredOn: dayLastMonth(Math.min(index + 2, 24)) });
    });
    const prevLifestyle: [string, string, number][] = [
      ["clothing", "Winter layers", 3400],
      ["dining", "Dinner with friends", 2000],
      ["dining", "Food delivery", 1100],
      ["entertainment", "Concert tickets", 1499],
      ["grooming", "Haircut & grooming", 900],
      ["fitness", "Gym membership", 1000],
    ];
    prevLifestyle.forEach(([category, description, amount], index) => {
      addTxn({ category, description, amount, bucket: "lifestyle", occurredOn: dayLastMonth(Math.min(index + 3, 25)) });
    });
    addTxn({ category: "savings", description: "Emergency fund top-up", amount: 2000, bucket: "savings", occurredOn: dayLastMonth(5) });
    addTxn({ category: "savings", description: "Japan spring trip contribution", amount: 3000, bucket: "savings", occurredOn: dayLastMonth(5), goalId: japanGoalId, source: "goal" });
    addTxn({ category: "savings", description: "New laptop contribution", amount: 2700, bucket: "savings", occurredOn: dayLastMonth(5), goalId: laptopGoalId, source: "goal" });

    // Wishlist planner seeds
    const insertWishlist = db.prepare(`
      INSERT INTO wishlists (id, user_id, product_id, listing_id, target_price, priority, desired_date, saved_amount, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertWishlist.run(
      "wl_demo_headphones",
      DEMO_USER_ID,
      "auralis-halo-anc-headphones",
      demoListingId("auralis-halo-anc-headphones", "demokart"),
      7999,
      "high",
      toDateKey(addMonths(now, 5)),
      2500,
      demoTimestamp(12),
      demoTimestamp(2),
    );
    insertWishlist.run(
      "wl_demo_sneakers",
      DEMO_USER_ID,
      "nimbus-run-knit-sneakers",
      demoListingId("nimbus-run-knit-sneakers", "demokart"),
      2999,
      "medium",
      toDateKey(addMonths(now, 3)),
      600,
      demoTimestamp(6),
      demoTimestamp(1),
    );

    // Price alerts (not yet triggered — targets sit below the current demo price)
    const insertAlert = db.prepare(`
      INSERT INTO price_alerts (id, user_id, product_id, listing_id, target_price, is_active, last_notified_at, last_triggered_price, last_checked_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, NULL, NULL, NULL, ?, ?)
    `);
    insertAlert.run(
      "alert_demo_headphones",
      DEMO_USER_ID,
      "auralis-halo-anc-headphones",
      demoListingId("auralis-halo-anc-headphones", "demokart"),
      7999,
      demoTimestamp(10),
      demoTimestamp(10),
    );
    insertAlert.run(
      "alert_demo_sneakers",
      DEMO_USER_ID,
      "nimbus-run-knit-sneakers",
      demoListingId("nimbus-run-knit-sneakers", "demokart"),
      2999,
      demoTimestamp(4),
      demoTimestamp(4),
    );

    const insertNotification = db.prepare(`
      INSERT INTO notifications (id, user_id, title, message, notification_type, href, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertNotification.run(
      "notif_demo_welcome",
      DEMO_USER_ID,
      "Welcome to your ORBIT demo plan",
      "This is a sample profile with ₹65,000 monthly take-home pay. Every product and price is simulated demo data — explore, edit any number, and nothing here touches a real account.",
      "welcome",
      "/dashboard",
      0,
      demoTimestamp(0, 35),
    );
    insertNotification.run(
      "notif_demo_alerts",
      DEMO_USER_ID,
      "2 price alerts are watching demo listings",
      "Your target prices for the Auralis Halo headphones and Nimbus Run sneakers are active. No live retailer is connected; alerts evaluate simulated prices only.",
      "system",
      "/watch",
      1,
      demoTimestamp(0, 20),
    );
  });
  seed();
}

export function seedDatabase(db: Database.Database): void {
  seedCatalog(db);
  seedDemoUser(db);
}

/** Used when creating a brand-new account so preferences rows always exist. */
export function ensureUserPreferenceRows(db: Database.Database, userId: string): void {
  const now = new Date().toISOString();
  db.prepare("INSERT OR IGNORE INTO notification_preferences (user_id, updated_at) VALUES (?, ?)").run(userId, now);
  db.prepare("INSERT OR IGNORE INTO shopping_preferences (user_id, updated_at) VALUES (?, ?)").run(userId, now);
}

/** Test helper: restores the built-in sample profile to its seeded state. */
export function resetDemoUser(db: Database.Database): void {
  db.prepare("DELETE FROM users WHERE id = ?").run(DEMO_USER_ID);
  seedDemoUser(db);
}

export const DEMO_SEED_INFO = {
  userId: DEMO_USER_ID,
  email: DEMO_ACCOUNT.email,
  previousMonth: toMonthKey(addMonths(new Date(), -1)),
  currentMonth: toMonthKey(new Date()),
  note: "Seeded demo data is simulated and for demonstration only.",
};

/** Available to test utilities that need an unused id. */
export function newId(prefix: string): string {
  return `${prefix}_${randomUUID()}`;
}
