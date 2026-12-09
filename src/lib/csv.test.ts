import { describe, expect, it } from "vitest";
import { csvCell } from "./csv";

describe("admin CSV spreadsheet safety", () => {
  it.each(["=1+1", "+SUM(A1:A2)", "-2+3", "@cmd", "  =HYPERLINK(\"https://example.invalid\")"])(
    "neutralizes formula input %s",
    (value) => {
      expect(csvCell(value)).toBe(`"'${value.replaceAll('"', '""')}"`);
    },
  );

  it.each(["+971500000000", "\t=1+1", "\r=1+1", "\n=1+1"])(
    "keeps risky leading text literal in spreadsheets: %s",
    (value) => {
      expect(csvCell(value)).toBe(`"'${value}"`);
    },
  );

  it("leaves ordinary Arabic customer text unchanged", () => {
    expect(csvCell("سلطان العوفي")).toBe('"سلطان العوفي"');
  });

  it("continues to escape quotes correctly", () => {
    expect(csvCell('قال "مرحباً"')).toBe('"قال ""مرحباً"""');
  });

  it("does not alter numeric values", () => {
    expect(csvCell(-19)).toBe('"-19"');
  });
});
