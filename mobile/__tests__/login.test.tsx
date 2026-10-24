import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Login from "@/app/(auth)/login";
import { useAuth } from "@/stores/auth";

jest.mock("expo-router", () => ({ Link: ({ children }: { children: unknown }) => children }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

it("disables submit until both fields are filled, then logs in", async () => {
  const login = jest.fn().mockResolvedValue(undefined);
  useAuth.setState({ login } as never);
  await render(<Login />);

  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));
  expect(login).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText("Email"), "me@example.com");
  await fireEvent.changeText(screen.getByLabelText("Password"), "password123");
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

  await waitFor(() => expect(login).toHaveBeenCalledWith("me@example.com", "password123"));
});

it("shows the server error message on failure", async () => {
  const { ApiError } = jest.requireActual("@/api/client");
  useAuth.setState({ login: jest.fn().mockRejectedValue(new ApiError(401, "invalid_credentials", "Invalid email or password")) } as never);
  await render(<Login />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "me@example.com");
  await fireEvent.changeText(screen.getByLabelText("Password"), "wrong");
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

  expect(await screen.findByText("Invalid email or password")).toBeTruthy();
});
