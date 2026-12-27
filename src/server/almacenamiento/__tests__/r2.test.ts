import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockEnviar = vi.hoisted(() => vi.fn());

describe("construirClave", () => {
  it("genera clave con convencion escaneos/{escuela}/{tomo}/{folio}.{ext}", async () => {
    const { construirClave } = await import("../r2.util");
    const clave = construirClave(5, 3, 12, "jpg");
    expect(clave).toBe("escaneos/5/3/12.jpg");
  });

  it("normaliza la extension a minusculas", async () => {
    const { construirClave } = await import("../r2.util");
    const clave = construirClave(5, 3, 12, "JPG");
    expect(clave).toBe("escaneos/5/3/12.jpg");
  });

  it("rechaza path traversal en tomo", async () => {
    const { construirClave } = await import("../r2.util");
    expect(() => construirClave(5, -1, 12, "jpg")).toThrow();
  });

  it("rechaza extension no permitida", async () => {
    const { construirClave } = await import("../r2.util");
    expect(() => construirClave(5, 3, 12, "exe")).toThrow();
  });
});

describe("existeArchivo en R2", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("../r2.cliente", () => ({ crearClienteR2: () => ({ send: mockEnviar }) }));
    vi.stubEnv("R2_BUCKET", "escaneos-prueba");
  });

  afterEach(() => {
    vi.doUnmock("../r2.cliente");
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("es verdadero si R2 encuentra el objeto", async () => {
    mockEnviar.mockResolvedValue({});
    const { existeArchivo } = await import("../r2.util");
    expect(await existeArchivo("escaneos/5/3/12.jpg")).toBe(true);
    expect(mockEnviar.mock.lastCall?.[0].input).toEqual({
      Bucket: "escaneos-prueba",
      Key: "escaneos/5/3/12.jpg",
    });
  });

  it("es falso si R2 responde que no existe", async () => {
    mockEnviar.mockRejectedValue(Object.assign(new Error("x"), { name: "NotFound" }));
    const { existeArchivo } = await import("../r2.util");
    expect(await existeArchivo("escaneos/5/3/12.jpg")).toBe(false);
  });

  it("relanza los demás errores para no tratar una falla como archivo ausente", async () => {
    mockEnviar.mockRejectedValue(Object.assign(new Error("sin acceso"), { name: "Forbidden" }));
    const { existeArchivo } = await import("../r2.util");
    await expect(existeArchivo("escaneos/5/3/12.jpg")).rejects.toThrow("sin acceso");
  });
});

describe("cliente R2", () => {
  const originalEnv = process.env;

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("lanza error si faltan variables de entorno de R2", async () => {
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;

    await expect(async () => {
      const { crearClienteR2 } = await import("../r2.cliente");
      crearClienteR2();
    }).rejects.toThrow("R2_");
  });
});
