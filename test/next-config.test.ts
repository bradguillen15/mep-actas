import { describe, it, expect } from "vitest";
import configuracion from "../next.config";

describe("cabeceras de seguridad", () => {
  it("permite la vista previa local de la imagen que se va a subir", async () => {
    const [{ headers }] = await configuracion.headers!();
    const politica = headers.find(({ key }) => key === "Content-Security-Policy")?.value;
    const fuentesDeImagen = politica
      ?.split(";")
      .map((directiva) => directiva.trim().split(" "))
      .find(([nombre]) => nombre === "img-src");

    expect(fuentesDeImagen).toContain("blob:");
  });
});
