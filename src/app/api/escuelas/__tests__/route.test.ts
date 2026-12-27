import { describe, it, expect, vi, beforeEach } from "vitest";

import { ErrorProhibido, ErrorValidacion } from "@/server/errores";

const mockObtenerSesion = vi.fn();
const mockCrearEscuela = vi.fn();
const mockListarEscuelas = vi.fn();

vi.mock("@/db/cliente", () => ({ clienteDb: () => ({}) }));

vi.mock("@/server/servicios/escuelas.fabrica", () => ({
  crearServicioEscuelasDesdeDb: () => ({
    listarEscuelas: mockListarEscuelas,
    crearEscuela: mockCrearEscuela,
  }),
}));

vi.mock("@/server/auth/sesion.servicio", () => ({
  obtenerSesion: mockObtenerSesion,
}));

vi.mock("next-auth", () => ({
  default: () => ({
    auth: vi.fn(),
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));

describe("GET /api/escuelas", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("retorna 401 si no hay sesion", async () => {
    mockObtenerSesion.mockResolvedValue(null);

    const { GET } = await import("../route");
    const req = new Request("http://localhost/api/escuelas");
    const respuesta = await GET(req);

    expect(respuesta.status).toBe(401);
  });
});

describe("GET /api/escuelas con ámbito", () => {
  const base = { usuarioId: 9, email: "x@mep.go.cr", rolId: 1, funcionarioId: 9 };

  beforeEach(() => {
    vi.clearAllMocks();
    mockListarEscuelas.mockResolvedValue([]);
  });

  it.each([
    [{ nivel: 1 }, { tipo: "pais" }],
    [{ nivel: 2, regionId: 1 }, { tipo: "region", regionId: 1 }],
    [{ nivel: 3, escuelaId: 5 }, { tipo: "escuela", escuelaId: 5 }],
    [{ nivel: 4, escuelaId: 5 }, { tipo: "escuela", escuelaId: 5 }],
    [{ nivel: 2 }, { tipo: "ninguno" }],
  ])("la sesión %o lista con el ámbito %o", async (parcial, ambito) => {
    mockObtenerSesion.mockResolvedValue({ ...base, ...parcial });

    const { GET } = await import("../route");
    const respuesta = await GET(new Request("http://localhost/api/escuelas?region_id=2"));

    expect(respuesta.status).toBe(200);
    expect(mockListarEscuelas).toHaveBeenCalledWith(ambito, { regionId: 2 });
  });
});

describe("POST /api/escuelas", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("retorna 401 si no hay sesion", async () => {
    mockObtenerSesion.mockResolvedValue(null);

    const { POST } = await import("../route");
    const req = new Request("http://localhost/api/escuelas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        regionId: 1,
        codigoMep: "MEP-001",
        nombre: "Escuela Central",
      }),
    });
    const respuesta = await POST(req);
    expect(respuesta.status).toBe(401);
  });

  it("retorna 403 si es Admin Escuela (nivel=3)", async () => {
    mockObtenerSesion.mockResolvedValue({
      usuarioId: 3,
      email: "admin@escuela.go.cr",
      nivel: 3,
      rolId: 3,
      funcionarioId: 3,
      escuelaId: 10,
    });

    const { POST } = await import("../route");
    const req = new Request("http://localhost/api/escuelas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        regionId: 1,
        codigoMep: "MEP-001",
        nombre: "Escuela Central",
      }),
    });
    const respuesta = await POST(req);
    expect(respuesta.status).toBe(403);
  });
});

describe("POST /api/escuelas ante errores del servicio", () => {
  const sesionRegional = {
    usuarioId: 2,
    email: "regional@mep.go.cr",
    nivel: 2,
    rolId: 2,
    funcionarioId: 2,
    regionId: 1,
  };

  function peticion() {
    return new Request("http://localhost/api/escuelas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regionId: 9, codigoMep: "MEP-009", nombre: "Escuela" }),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockObtenerSesion.mockResolvedValue(sesionRegional);
  });

  it("retorna 403 con el mensaje legible cuando el servicio lanza ErrorProhibido", async () => {
    mockCrearEscuela.mockRejectedValue(
      new ErrorProhibido("No tiene permisos para crear escuelas en esta región")
    );

    const { POST } = await import("../route");
    const respuesta = await POST(peticion());

    expect(respuesta.status).toBe(403);
    expect(await respuesta.json()).toEqual({
      error: "No tiene permisos para crear escuelas en esta región",
    });
  });

  it("mantiene 400 para errores de validación del servicio", async () => {
    mockCrearEscuela.mockRejectedValue(
      new ErrorValidacion("El código MEP no puede estar vacío")
    );

    const { POST } = await import("../route");
    const respuesta = await POST(peticion());

    expect(respuesta.status).toBe(400);
    expect(await respuesta.json()).toEqual({
      error: "El código MEP no puede estar vacío",
    });
  });
});
