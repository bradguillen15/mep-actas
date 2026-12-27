import { describe, it, expect, vi, afterEach } from "vitest";
import {
  formatearFechaActa,
  formatearFechaCorta,
  formatearFechaCompleta,
} from "../formato-fecha";

describe("formato-fecha", () => {
  const iso = "2026-03-05T14:30:00.000Z";

  it("formatea una fecha corta en es-CR", () => {
    expect(formatearFechaCorta(iso)).toMatch(/2026/);
  });

  it("incluye la hora en la fecha completa", () => {
    expect(formatearFechaCompleta(iso)).toMatch(/\d{1,2}:\d{2}/);
  });

  it("devuelve el texto original si la fecha es inválida", () => {
    expect(formatearFechaCorta("no-es-fecha")).toBe("no-es-fecha");
  });
});

describe("formatearFechaActa", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["America/Costa_Rica", "UTC", "Asia/Tokyo"])(
    "muestra el día registrado en la zona horaria %s",
    (zona) => {
      vi.stubEnv("TZ", zona);
      expect(formatearFechaActa("2024-12-10T00:00:00.000Z")).toBe("10/12/2024");
      expect(formatearFechaActa("2024-12-10")).toBe("10/12/2024");
    }
  );
});
