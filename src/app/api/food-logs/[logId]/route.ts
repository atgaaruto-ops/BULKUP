import { NextResponse } from "next/server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";
import { computeLogTotals } from "@/lib/nutrition/calculator";
import { FoodLogUpdateSchema } from "@/lib/nutrition/schemas";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ logId: string }> }
) {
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

  const { logId } = await context.params;
  if (!logId) {
    return NextResponse.json({ error: "Missing logId." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const validated = FoodLogUpdateSchema.safeParse(body);
  if (!validated.success) {
    return NextResponse.json(
      {
        error: validated.error.issues[0]?.message || "Invalid update payload.",
        issues: validated.error.issues,
      },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
  }

  const docRef = db
    .collection("users")
    .doc(user.uid)
    .collection("foodLogs")
    .doc(logId);

  const existing = await docRef.get();
  if (!existing.exists) {
    return NextResponse.json({ error: "Food log not found." }, { status: 404 });
  }

  const updates: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };

  if (validated.data.mealType !== undefined) updates.mealType = validated.data.mealType;
  if (validated.data.description !== undefined)
    updates.description = validated.data.description;
  if (validated.data.dateKey !== undefined) updates.dateKey = validated.data.dateKey;
  if (validated.data.loggedAt !== undefined) updates.loggedAt = validated.data.loggedAt;
  if (validated.data.items !== undefined) {
    const totals = computeLogTotals(validated.data.items);
    updates.items = validated.data.items;
    updates.totalCalories = totals.totalCalories;
    updates.totalProtein = totals.totalProtein;
    updates.totalCarbs = totals.totalCarbs;
    updates.totalFat = totals.totalFat;
    updates.totalFibre = totals.totalFibre;
    updates.nutritionStatus = totals.nutritionStatus;
  }

  await docRef.update(updates);
  const updated = await docRef.get();

  return NextResponse.json({
    log: { id: updated.id, ...updated.data() },
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ logId: string }> }
) {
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

  const { logId } = await context.params;
  if (!logId) {
    return NextResponse.json({ error: "Missing logId." }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
  }

  const docRef = db
    .collection("users")
    .doc(user.uid)
    .collection("foodLogs")
    .doc(logId);

  const existing = await docRef.get();
  if (!existing.exists) {
    return NextResponse.json({ error: "Food log not found." }, { status: 404 });
  }

  await docRef.delete();
  return NextResponse.json({ deleted: true, id: logId });
}
