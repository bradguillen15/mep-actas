import { describe, it, expect, vi } from "vitest";

import { crearServicioEscaneos } from "../escaneos.servicio";
import type { AlmacenamientoEscaneos } from "@/server/almacenamiento/puerto";

const mockGenerarUrlLectura = vi.fn();
const mockGenerarUrlSubida = vi.fn();
const mockExisteArchivo = vi.fn();

const almacenamiento: AlmacenamientoEscaneos = {
  generarUrlLectura: mockGenerarUrlLectura,
  generarUrlSubida: mockGenerarUrlSubida,
  existeArchivo: mockExisteArchivo,
};

describe("listarConUrlLectura", () => {
  it("adjunta la URL firmada de lectura a cada escaneo listado", async () => {
    mockGenerarUrlLectura.mockImplementation(
      async (clave: string) => `https://r2.example/${clave}?firmado=1`
    );

    const repositorio = {
      listarEscaneos: vi.fn().mockResolvedValue([
        {
          id: 1,
          escuelaId: 1,
          numeroTomo: 1,
          numeroFolio: 1,
          url: "escaneos/1/1/1.jpg",
          formato: "jpg",
          uploadedBy: 1,
          createdAt: "2026-01-01",
        },
      ]),
      listarResumenTomos: vi.fn(),
      obtenerEscaneoPorId: vi.fn(),
      obtenerEscaneoPorEscuelaTomoFolio: vi.fn(),
      crearEscaneo: vi.fn(),
      actualizarArchivoEscaneo: vi.fn(),
      eliminarEscaneo: vi.fn(),
    };

    const servicio = crearServicioEscaneos(repositorio, vi.fn(), almacenamiento);
    const resultado = await servicio.listarConUrlLectura({}, { tipo: "pais" });

    expect(resultado[0].urlLectura).toBe(
      "https://r2.example/escaneos/1/1/1.jpg?firmado=1"
    );
    expect(resultado[0].url).toBe("escaneos/1/1/1.jpg");
  });
});

describe("escaneos con ámbito", () => {
  function crearDobles() {
    const repositorio = {
      listarEscaneos: vi.fn().mockResolvedValue([]),
      listarResumenTomos: vi.fn().mockResolvedValue([]),
      obtenerEscaneoPorId: vi.fn().mockResolvedValue(undefined),
      obtenerEscaneoPorEscuelaTomoFolio: vi.fn(),
      crearEscaneo: vi.fn(),
      actualizarArchivoEscaneo: vi.fn(),
      eliminarEscaneo: vi.fn(),
    };
    const auditor = vi.fn();
    return { repositorio, auditor, servicio: crearServicioEscaneos(repositorio, auditor, almacenamiento) };
  }

  const staff = {
    usuarioId: 4, email: "s@mep.go.cr", rolId: 4, nivel: 4 as const, funcionarioId: 4, escuelaId: 5,
  };

  it("propaga el ámbito al listar", async () => {
    const { repositorio, servicio } = crearDobles();
    await servicio.listarConUrlLectura({ tomo: 2 }, { tipo: "escuela", escuelaId: 5 });
    expect(repositorio.listarEscaneos).toHaveBeenCalledWith(
      { tomo: 2 },
      { tipo: "escuela", escuelaId: 5 }
    );
  });

  it("no firma URL de un escaneo fuera del ámbito", async () => {
    mockGenerarUrlLectura.mockClear();
    const { servicio } = crearDobles();
    const url = await servicio.generarUrlLectura(1, { tipo: "escuela", escuelaId: 5 });
    expect(url).toBeUndefined();
    expect(mockGenerarUrlLectura).not.toHaveBeenCalled();
  });

  it("eliminar fuera del ámbito lanza NotFoundError sin borrar ni auditar", async () => {
    const { repositorio, auditor, servicio } = crearDobles();
    await expect(servicio.eliminarEscaneo(1, staff)).rejects.toMatchObject({
      name: "NotFoundError",
    });
    expect(repositorio.obtenerEscaneoPorId).toHaveBeenCalledWith(1, {
      tipo: "escuela",
      escuelaId: 5,
    });
    expect(repositorio.eliminarEscaneo).not.toHaveBeenCalled();
    expect(auditor).not.toHaveBeenCalled();
  });
});

describe("prepararSubida", () => {
  function crearServicio() {
    const repositorio = {
      listarEscaneos: vi.fn(),
      listarResumenTomos: vi.fn(),
      obtenerEscaneoPorId: vi.fn(),
      obtenerEscaneoPorEscuelaTomoFolio: vi.fn().mockResolvedValue(undefined),
      crearEscaneo: vi.fn().mockResolvedValue({ id: 9, escuelaId: 5 }),
      actualizarArchivoEscaneo: vi.fn(),
      eliminarEscaneo: vi.fn(),
    };
    mockGenerarUrlSubida.mockReset().mockResolvedValue("/api/almacenamiento-local/x");
    return {
      servicio: crearServicioEscaneos(repositorio, vi.fn(), almacenamiento),
      repositorio,
    };
  }

  it.each([
    ["pdf", "application/pdf"],
    ["png", "image/png"],
    ["jpg", "image/jpeg"],
    ["jpeg", "image/jpeg"],
  ])("pide la URL de subida con el tipo de contenido de %s", async (formato, tipo) => {
    const { servicio } = crearServicio();
    const resultado = await servicio.prepararSubida(
      { escuelaId: 5, numeroTomo: 2, numeroFolio: 3, formato }
    );
    expect(resultado.clave).toBe(`escaneos/5/2/3.${formato}`);
    expect(mockGenerarUrlSubida).toHaveBeenCalledWith(resultado.clave, tipo);
  });

  it("no registra el folio antes de que llegue el archivo", async () => {
    const { servicio, repositorio } = crearServicio();
    await servicio.prepararSubida({
      escuelaId: 5,
      numeroTomo: 2,
      numeroFolio: 3,
      formato: "png",
    });
    expect(repositorio.crearEscaneo).not.toHaveBeenCalled();
  });

  it("rechaza formatos no permitidos", async () => {
    const { servicio } = crearServicio();
    await expect(
      servicio.prepararSubida({ escuelaId: 5, numeroTomo: 2, numeroFolio: 3, formato: "exe" })
    ).rejects.toThrow(/no permitido/i);
  });

  it("rechaza un folio cuyo archivo ya está almacenado sin emitir una URL de subida", async () => {
    const { servicio, repositorio } = crearServicio();
    repositorio.obtenerEscaneoPorEscuelaTomoFolio.mockResolvedValue({
      id: 3,
      url: "escaneos/5/2/3.jpg",
    });
    mockExisteArchivo.mockResolvedValue(true);

    await expect(
      servicio.prepararSubida(
        { escuelaId: 5, numeroTomo: 2, numeroFolio: 3, formato: "png" }
      )
    ).rejects.toMatchObject({ name: "ConflictError", message: expect.stringContaining("folio 3") });
    expect(mockExisteArchivo).toHaveBeenCalledWith("escaneos/5/2/3.jpg");
    expect(mockGenerarUrlSubida).not.toHaveBeenCalled();
  });

  it("permite reintentar un folio registrado cuyo archivo no existe", async () => {
    const { servicio, repositorio } = crearServicio();
    mockExisteArchivo.mockResolvedValue(false);
    const existente = {
      id: 3,
      escuelaId: 5,
      numeroTomo: 2,
      numeroFolio: 3,
      url: "escaneos/5/2/3.jpg",
      formato: "jpg",
      uploadedBy: 1,
      createdAt: "2026-01-01",
    };
    repositorio.obtenerEscaneoPorEscuelaTomoFolio.mockResolvedValue(existente);

    const resultado = await servicio.prepararSubida({
      escuelaId: 5,
      numeroTomo: 2,
      numeroFolio: 3,
      formato: "jpg",
    });

    expect(resultado).toEqual({
      clave: "escaneos/5/2/3.jpg",
      urlSubida: "/api/almacenamiento-local/x",
    });
    expect(repositorio.crearEscaneo).not.toHaveBeenCalled();
  });

  it("no inserta la fila del escaneo si el almacenamiento no puede generar la URL", async () => {
    const { servicio, repositorio } = crearServicio();
    mockGenerarUrlSubida.mockRejectedValue(new Error("Faltan variables de entorno para Cloudflare R2"));

    await expect(
      servicio.prepararSubida({ escuelaId: 5, numeroTomo: 2, numeroFolio: 3, formato: "pdf" })
    ).rejects.toThrow(/R2/);
    expect(repositorio.crearEscaneo).not.toHaveBeenCalled();
  });
});

describe("confirmarSubida", () => {
  const sesion = {
    usuarioId: 4, email: "s@mep.go.cr", rolId: 4, nivel: 4 as const, funcionarioId: 4, escuelaId: 5,
  };
  const datos = { escuelaId: 5, numeroTomo: 2, numeroFolio: 3, formato: "png" };
  const clave = "escaneos/5/2/3.png";
  const fila = {
    id: 9,
    escuelaId: 5,
    numeroTomo: 2,
    numeroFolio: 3,
    url: clave,
    formato: "png",
    uploadedBy: 4,
    createdAt: "2026-01-01",
  };

  function crearServicio(existente?: typeof fila, archivos: string[] = [clave]) {
    const repositorio = {
      listarEscaneos: vi.fn(),
      listarResumenTomos: vi.fn(),
      obtenerEscaneoPorId: vi.fn(),
      obtenerEscaneoPorEscuelaTomoFolio: vi.fn().mockResolvedValue(existente),
      crearEscaneo: vi.fn().mockResolvedValue(fila),
      actualizarArchivoEscaneo: vi.fn().mockResolvedValue(fila),
      eliminarEscaneo: vi.fn(),
    };
    const auditor = vi.fn();
    mockExisteArchivo
      .mockReset()
      .mockImplementation(async (consultada: string) => archivos.includes(consultada));
    return {
      repositorio,
      auditor,
      servicio: crearServicioEscaneos(repositorio, auditor, almacenamiento),
    };
  }

  it("registra y audita el folio cuando el archivo llegó", async () => {
    const { servicio, repositorio, auditor } = crearServicio();
    expect(await servicio.confirmarSubida(datos, sesion)).toEqual(fila);
    expect(repositorio.crearEscaneo).toHaveBeenCalledWith({
      escuelaId: 5,
      numeroTomo: 2,
      numeroFolio: 3,
      url: clave,
      formato: "png",
      uploadedBy: 4,
    });
    expect(auditor).toHaveBeenCalledWith(
      expect.objectContaining({ accion: "subir", registroId: 9, escuelaId: 5 })
    );
  });

  it("no registra nada si el archivo no llegó", async () => {
    const { servicio, repositorio, auditor } = crearServicio(undefined, []);
    await expect(servicio.confirmarSubida(datos, sesion)).rejects.toMatchObject({
      name: "ValidationError",
    });
    expect(repositorio.crearEscaneo).not.toHaveBeenCalled();
    expect(auditor).not.toHaveBeenCalled();
  });

  it("confirmar dos veces no duplica el registro ni la auditoría", async () => {
    const { servicio, repositorio, auditor } = crearServicio(fila);
    expect(await servicio.confirmarSubida(datos, sesion)).toEqual(fila);
    expect(repositorio.crearEscaneo).not.toHaveBeenCalled();
    expect(auditor).not.toHaveBeenCalled();
  });

  it("actualiza un folio que había quedado sin archivo en otro formato", async () => {
    const vacio = { ...fila, url: "escaneos/5/2/3.jpg", formato: "jpg" };
    const { servicio, repositorio, auditor } = crearServicio(vacio);
    await servicio.confirmarSubida(datos, sesion);
    expect(repositorio.actualizarArchivoEscaneo).toHaveBeenCalledWith(9, {
      url: clave,
      formato: "png",
      uploadedBy: 4,
    });
    expect(auditor).toHaveBeenCalledWith(
      expect.objectContaining({ accion: "subir", datosAnteriores: JSON.stringify(vacio) })
    );
  });

  it("rechaza reemplazar un folio que ya tiene archivo en otro formato", async () => {
    const previo = { ...fila, url: "escaneos/5/2/3.jpg", formato: "jpg" };
    const { servicio, repositorio } = crearServicio(previo, [clave, previo.url]);
    await expect(servicio.confirmarSubida(datos, sesion)).rejects.toMatchObject({
      name: "ConflictError",
    });
    expect(repositorio.actualizarArchivoEscaneo).not.toHaveBeenCalled();
  });

  it.each([0, 1.5, Number.NaN])("rechaza el folio %s", async (numeroFolio) => {
    const { servicio } = crearServicio();
    await expect(
      servicio.confirmarSubida({ ...datos, numeroFolio }, sesion)
    ).rejects.toMatchObject({ name: "ValidationError" });
  });
});
