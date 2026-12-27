import { describe, it, expect } from "vitest";
import { leerOrden } from "../orden";

const COLUMNAS = ["nombre", "fecha"] as const;
const leer = (consulta: string) => leerOrden(new URLSearchParams(consulta), COLUMNAS);

describe("leerOrden", () => {
  it("lee la columna y la dirección", () => {
    expect(leer("orden=nombre&direccion=desc")).toEqual({ columna: "nombre", direccion: "desc" });
  });

  it("ordena ascendente si no se indica una dirección válida", () => {
    expect(leer("orden=fecha")).toEqual({ columna: "fecha", direccion: "asc" });
    expect(leer("orden=fecha&direccion=x")).toEqual({ columna: "fecha", direccion: "asc" });
  });

  it("ignora columnas que no están permitidas", () => {
    expect(leer("orden=password_hash")).toBeUndefined();
    expect(leer("")).toBeUndefined();
  });
});
