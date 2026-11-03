import { OnboardingFlow } from "@/onboarding/OnboardingFlow";

// Signed-out users answer the setup questions first and create their account at the end.
export default function Start() {
  return <OnboardingFlow guest />;
}
