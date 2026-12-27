import { describe, it, expect, vi, beforeEach } from "vitest";

const mockObtenerSesion = vi.fn();
const mockListarAuditoria = vi.fn();
const mockContarAuditoria = vi.fn();

vi.mock("@/server/auth/sesion.servicio", () => ({ obtenerSesion: mockObtenerSesion }));
vi.mock("next-auth", () => ({
  default: () => ({ auth: vi.fn(), handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
}));
vi.mock("@/db/cliente", () => ({ clienteDb: () => ({}) }));
vi.mock("@/server/repositorios/auditoria.repositorio", () => ({
  listarAuditoria: mockListarAuditoria,
  contarAuditoria: mockContarAuditoria,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockListarAuditoria.mockResolvedValue([]);
  mockContarAuditoria.mockResolvedValue(0);
});

async function consultarComo(sesion: object | null, consulta = "") {
  mockObtenerSesion.mockResolvedValue(sesion);
  const { GET } = await import("../route");
  return GET(new Request(`http://localhost/api/auditoria${consulta}`) as never);
}

describe("GET /api/auditoria", () => {
  it.each([
    [{ nivel: 4, escuelaId: 5 }, { tipo: "escuela", escuelaId: 5 }],
    [{ nivel: 3, escuelaId: 5 }, { tipo: "escuela", escuelaId: 5 }],
    [{ nivel: 2, regionId: 1 }, { tipo: "region", regionId: 1 }],
    [{ nivel: 1 }, { tipo: "pais" }],
  ])("la sesión %o consulta con el ámbito %o", async (parcial, ambito) => {
    const respuesta = await consultarComo({
      usuarioId: 9, email: "x@mep.go.cr", rolId: 1, funcionarioId: 9, ...parcial,
    });
    expect(respuesta.status).toBe(200);
    expect(mockListarAuditoria).toHaveBeenCalledWith(expect.anything(), expect.any(Object), ambito);
  });

  const adminPais = {
    usuarioId: 1, email: "p@mep.go.cr", nivel: 1, rolId: 1, funcionarioId: 1,
  };

  it("devuelve la página solicitada con el total", async () => {
    mockContarAuditoria.mockResolvedValue(150);
    const respuesta = await consultarComo(
      adminPais,
      "?pagina=3&limite=50&tabla=actas&accion=crear&orden=createdAt&direccion=asc"
    );
    expect(await respuesta.json()).toEqual({ datos: [], total: 150, pagina: 3, limite: 50 });
    expect(mockListarAuditoria.mock.lastCall?.[1]).toMatchObject({
      pagina: 3,
      limite: 50,
      tabla: "actas",
      accion: "crear",
      orden: { columna: "createdAt", direccion: "asc" },
    });
  });

  it.each(["?pagina=0&limite=-1", "?pagina=x&limite=x", ""])(
    "usa la primera página y el límite por defecto con %s",
    async (consulta) => {
      const respuesta = await consultarComo(adminPais, consulta);
      expect(await respuesta.json()).toMatchObject({ pagina: 1, limite: 20 });
    }
  );

  it("no entrega más de 100 registros por página", async () => {
    const respuesta = await consultarComo(adminPais, "?limite=5000");
    expect(await respuesta.json()).toMatchObject({ limite: 100 });
  });

  it("sin sesión responde 401", async () => {
    const respuesta = await consultarComo(null);
    expect(respuesta.status).toBe(401);
  });
});

describe("la auditoría es de solo lectura", () => {
  it("no expone métodos para modificar o eliminar registros", async () => {
    const ruta: Record<string, unknown> = await import("../route");
    expect(ruta.POST).toBeUndefined();
    expect(ruta.PATCH).toBeUndefined();
    expect(ruta.PUT).toBeUndefined();
    expect(ruta.DELETE).toBeUndefined();
  });
});
