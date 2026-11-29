import { describe, expect, it } from "vitest";
import { listaCertificaciones } from "@/lib/certificaciones";

describe("certificaciones del instructor (HU-34)", () => {
  it("separa por línea, quita viñetas, vacías y repetidas", () => {
    expect(listaCertificaciones("- Cisco CCNA (2024)\r\n\n• Azure Fundamentals\n  Cisco CCNA (2024)  \n")).toEqual(["Cisco CCNA (2024)", "Azure Fundamentals"]);
    expect(listaCertificaciones(null)).toEqual([]);
    expect(listaCertificaciones("   ")).toEqual([]);
  });
});
