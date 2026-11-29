import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SplitsBuilder } from "../SplitsBuilder";

describe("SplitsBuilder chip time override", () => {
  it("overrides the finish time on the poster when a valid chip time is entered", () => {
    render(<SplitsBuilder />);

    const finalTimeEl = screen.getByTestId("poster-final-time");
    const timeSourceEl = screen.getByTestId("poster-time-source");
    const chipInput = screen.getByTestId("chip-time-input");

    // Default uses file's elapsed time
    const initialTime = finalTimeEl.textContent;
    expect(initialTime).toMatch(/^\d+:\d{2}:\d{2}$/);
    expect(timeSourceEl.textContent).toContain("ELAPSED TIME");

    // Enter a chip time override
    fireEvent.change(chipInput, { target: { value: "2:58:41" } });

    expect(finalTimeEl.textContent).toBe("2:58:41");
    expect(timeSourceEl.textContent).toContain("CHIP TIME");

    // Clearing restores the file's elapsed time
    fireEvent.change(chipInput, { target: { value: "" } });
    expect(finalTimeEl.textContent).toBe(initialTime);
    expect(timeSourceEl.textContent).toContain("ELAPSED TIME");
  });
});
