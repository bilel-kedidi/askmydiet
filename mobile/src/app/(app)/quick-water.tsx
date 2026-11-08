import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator } from "react-native";

import { useAddWater } from "@/api/hooks";
import { Centered } from "@/ui";

/** Deep-link target (askmydiet:///quick-water?ml=250) for widgets that can only open links: log the water, then go to Today. */
export default function QuickWater() {
  const { ml } = useLocalSearchParams<{ ml?: string }>();
  const router = useRouter();
  const add = useAddWater();
  useEffect(() => {
    const amount = Number(ml);
    if (amount > 0) add.mutate({ amount_ml: amount }, { onSettled: () => router.replace("/") });
    else router.replace("/");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Centered><ActivityIndicator /></Centered>;
}
