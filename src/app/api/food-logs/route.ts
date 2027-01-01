import { NextResponse } from "next/server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { computeLogTotals } from "@/lib/nutrition/calculator";
import {
  FoodLogCreateSchema,
  type FoodLogDocument,
} from "@/lib/nutrition/schemas";
import { isValidDateKey } from "@/lib/date";

export async function GET(request: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin SDK is not configured on this server." },
      { status: 503 }
    );
  }
  const user = await verifyBearerToken(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const dateKey = searchParams.get("dateKey");
  const startDateKey = searchParams.get("startDateKey");
  const endDateKey = searchParams.get("endDateKey");

  let ref: FirebaseFirestore.Query = db
    .collection("users")
    .doc(user.uid)
    .collection("foodLogs");

  if (dateKey && isValidDateKey(dateKey)) {
    ref = ref.where("dateKey", "==", dateKey).orderBy("loggedAt", "asc");
  } else if (
    startDateKey &&
    endDateKey &&
    isValidDateKey(startDateKey) &&
    isValidDateKey(endDateKey)
  ) {
    ref = ref
      .where("dateKey", ">=", startDateKey)
      .where("dateKey", "<=", endDateKey)
      .orderBy("dateKey", "asc");
  } else {
    ref = ref.orderBy("dateKey", "desc").limit(100);
  }

  const snap = await ref.get();
  const logs: FoodLogDocument[] = snap.docs.map((doc) => ({
    ...(doc.data() as Omit<FoodLogDocument, "id">),
    id: doc.id,
  }));

  return NextResponse.json({ logs });
}

export async function POST(request: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin SDK is not configured on this server." },
      { status: 503 }
    );
  }
  const user = await verifyBearerToken(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const validated = FoodLogCreateSchema.safeParse(body);
  if (!validated.success) {
    return NextResponse.json(
      {
        error: validated.error.issues[0]?.message || "Invalid food log payload.",
        issues: validated.error.issues,
      },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
  }

  const timestamp = new Date().toISOString();
  const totals = computeLogTotals(validated.data.items);
  const payload: Omit<FoodLogDocument, "id"> = {
    mealType: validated.data.mealType,
    description: validated.data.description,
    loggedAt: validated.data.loggedAt || timestamp,
    dateKey: validated.data.dateKey,
    items: validated.data.items,
    totalCalories: totals.totalCalories,
    totalProtein: totals.totalProtein,
    totalCarbs: totals.totalCarbs,
    totalFat: totals.totalFat,
    totalFibre: totals.totalFibre,
    nutritionStatus: totals.nutritionStatus,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const docRef = await db
    .collection("users")
    .doc(user.uid)
    .collection("foodLogs")
    .add(payload);

  return NextResponse.json(
    { log: { id: docRef.id, ...payload } },
    { status: 201 }
  );
}
