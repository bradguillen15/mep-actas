import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorConflicto, ErrorValidacion } from "@/server/errores";

const mockObtenerSesion = vi.fn();
const mockConfirmarSubida = vi.fn();

vi.mock("@/server/auth/sesion.servicio", () => ({ obtenerSesion: mockObtenerSesion }));
vi.mock("next-auth", () => ({
  default: () => ({ auth: vi.fn(), handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
}));
vi.mock("@/db/cliente", () => ({ clienteDb: () => ({}) }));
vi.mock("@/server/servicios/escaneos.fabrica", () => ({
  crearServicioEscaneosDesdeDb: () => ({ confirmarSubida: mockConfirmarSubida }),
}));

const staff = {
  usuarioId: 4, email: "s@mep.go.cr", nivel: 4, rolId: 4, funcionarioId: 4, escuelaId: 5,
};

async function confirmar(escuelaId = 5) {
  const { POST } = await import("../route");
  return POST(
    new Request("http://localhost/api/escaneos/confirmar", {
      method: "POST",
      body: JSON.stringify({ escuelaId, numeroTomo: 1, numeroFolio: 1, formato: "png" }),
    }) as never
  );
}

describe("POST /api/escaneos/confirmar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockObtenerSesion.mockResolvedValue(staff);
    mockConfirmarSubida.mockResolvedValue({ id: 1 });
  });

  it("registra el folio de su escuela", async () => {
    expect((await confirmar()).status).toBe(201);
  });

  it("responde 401 sin sesión", async () => {
    mockObtenerSesion.mockResolvedValue(null);
    expect((await confirmar()).status).toBe(401);
  });

  it("responde 403 para otra escuela sin registrar nada", async () => {
    expect((await confirmar(10)).status).toBe(403);
    expect(mockConfirmarSubida).not.toHaveBeenCalled();
  });

  it.each([
    [new ErrorValidacion("El archivo no llegó"), 400],
    [new ErrorConflicto("Ya tiene un archivo"), 409],
  ])("traduce %s a %i", async (error, estado) => {
    mockConfirmarSubida.mockRejectedValue(error);
    expect((await confirmar()).status).toBe(estado);
  });
});
