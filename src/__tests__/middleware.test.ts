import { describe, it, expect, vi } from "vitest";

type Manejador = (peticion: {
  auth: unknown;
  url: string;
  nextUrl: URL;
}) => Response | undefined;

vi.mock("next-auth", () => ({
  default: () => ({ auth: (manejador: Manejador) => manejador }),
}));

vi.mock("@/server/auth/configuracion", () => ({ config: {} }));

async function solicitar(ruta: string, auth: unknown = null) {
  const { default: middleware } = await import("../middleware");
  const url = `http://localhost${ruta}`;
  return (middleware as unknown as Manejador)({ auth, url, nextUrl: new URL(url) });
}

describe("middleware", () => {
  it("responde 401 en JSON a la API cuando la sesión venció", async () => {
    const respuesta = await solicitar("/api/actas/1");

    expect(respuesta?.status).toBe(401);
    expect(await respuesta?.json()).toEqual({
      error: "Su sesión venció. Inicie sesión de nuevo; el cambio no se guardó.",
    });
  });

  it.each(["/actas", "/apiario"])("redirige la página %s al ingreso sin sesión", async (ruta) => {
    const respuesta = await solicitar(ruta);

    expect(respuesta?.status).toBe(302);
    expect(respuesta?.headers.get("location")).toBe("http://localhost/iniciar-sesion");
  });

  it("deja pasar las peticiones con sesión", async () => {
    expect(await solicitar("/api/actas/1", { user: {} })).toBeUndefined();
  });
});
