import { useLocalSearchParams } from "expo-router";

import { OnboardingFlow } from "@/onboarding/OnboardingFlow";

// First-run setup, and "Edit goal & profile" (?edit=1).
export default function Onboarding() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  return <OnboardingFlow edit={!!edit} />;
}
