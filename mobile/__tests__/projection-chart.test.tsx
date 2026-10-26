import { render, screen } from "@testing-library/react-native";

import { ProjectionChart } from "@/ui/ProjectionChart";

describe("ProjectionChart", () => {
  it("describes the projection for screen readers, in the chosen units", () => {
    render(<ProjectionChart startKg={85} targetKg={75} endDate="2027-03-01" units="metric" />);
    expect(screen.getByLabelText(/85 kg.*75 kg/)).toBeTruthy();
  });

  it("copes with a target equal to the start", () => {
    expect(() => render(<ProjectionChart startKg={80} targetKg={80} endDate="2027-03-01" units="imperial" />)).not.toThrow();
  });
});
