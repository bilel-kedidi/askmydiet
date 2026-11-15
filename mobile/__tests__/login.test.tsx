import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Login from "@/app/(auth)/login";
import { GoogleSignInCancelled } from "@/lib/googleSignIn";
import { useAuth } from "@/stores/auth";

jest.mock("expo-router", () => ({ Link: ({ children }: { children: unknown }) => children }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-native-google-signin/google-signin", () => ({ GoogleSignin: {} }));

it("offers only Google sign-in, no email or password fields", async () => {
  await render(<Login />);
  expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
  expect(screen.queryByLabelText("Email")).toBeNull();
  expect(screen.queryByLabelText("Password")).toBeNull();
});

it("signs in with Google when the button is pressed", async () => {
  const signInWithGoogle = jest.fn().mockResolvedValue(undefined);
  useAuth.setState({ signInWithGoogle } as never);
  await render(<Login />);

  await fireEvent.press(screen.getByRole("button", { name: "Continue with Google" }));
  await waitFor(() => expect(signInWithGoogle).toHaveBeenCalled());
});

it("shows the server error message on failure", async () => {
  const { ApiError } = jest.requireActual("@/api/client");
  useAuth.setState({ signInWithGoogle: jest.fn().mockRejectedValue(new ApiError(401, "invalid_credentials", "Google sign-in failed")) } as never);
  await render(<Login />);

  await fireEvent.press(screen.getByRole("button", { name: "Continue with Google" }));
  expect(await screen.findByText("Google sign-in failed")).toBeTruthy();
});

it("shows nothing when the Google sheet is closed", async () => {
  useAuth.setState({ signInWithGoogle: jest.fn().mockRejectedValue(new GoogleSignInCancelled()) } as never);
  await render(<Login />);

  await fireEvent.press(screen.getByRole("button", { name: "Continue with Google" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy());
  expect(screen.queryByText("cancelled")).toBeNull();
});
