import * as React from "react";
import { FoodLogScreen } from "@/components/log/food-log-screen";
import { Skeleton } from "@/components/ui/skeleton";

export default function LogFoodPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-2xl space-y-4">
          <Skeleton className="h-14 w-56" />
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <FoodLogScreen />
    </React.Suspense>
  );
}
