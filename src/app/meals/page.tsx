import * as React from "react";
import { MealsScreen } from "@/components/meals/meals-screen";
import { Skeleton } from "@/components/ui/skeleton";

export default function MealsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-12 w-48" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      }
    >
      <MealsScreen />
    </React.Suspense>
  );
}
