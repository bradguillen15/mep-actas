import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import * as esquema from "@/db/esquema";
import type { AmbitoConsulta } from "@/server/auth/ambito";
import {
  buscarGraduaciones,
  obtenerGraduacionPorId,
} from "../graduaciones.repositorio";
import { crearDbEnMemoria, type DbEnMemoria } from "./db-en-memoria";

let db: DbEnMemoria;

beforeAll(async () => {
  db = await crearDbEnMemoria();
  await db.insert(esquema.regiones).values([
    { id: 1, nombre: "Región Uno" },
    { id: 2, nombre: "Región Dos" },
  ]);
  await db.insert(esquema.escuelas).values([
    { id: 10, regionId: 1, codigoMep: "E10", nombre: "Escuela 10" },
    { id: 11, regionId: 1, codigoMep: "E11", nombre: "Escuela 11" },
    { id: 20, regionId: 2, codigoMep: "E20", nombre: "Escuela 20" },
  ]);
  await db.insert(esquema.tiposActas).values({ id: 1, nombre: "Bachillerato" });
  await db.insert(esquema.actas).values(
    [10, 11, 20].map((escuelaId) => ({
      id: escuelaId,
      escuelaId,
      tipoActaId: 1,
      titulo: `Acta ${escuelaId}`,
      numeroTomo: 1,
      folioInicio: 1,
      folioFin: 2,
      fecha: "2025-12-01",
    }))
  );
  await db.insert(esquema.personas).values(
    [10, 11, 20].map((escuelaId) => ({
      id: escuelaId,
      identificacion: `1000000${escuelaId}`,
      nombres: "Ana",
      apellidos: `Mora ${escuelaId}`,
    }))
  );
  await db
    .insert(esquema.estudiantes)
    .values([10, 11, 20].map((id) => ({ id, personaId: id })));
  await db.insert(esquema.actaEstudiantes).values(
    [10, 11, 20].map((id) => ({ actaId: id, estudianteId: id, numeroCertificado: id }))
  );
});

async function escuelasEncontradas(ambito: AmbitoConsulta) {
  const resultado = await buscarGraduaciones(db, { nombre: "mora" }, ambito);
  return {
    escuelas: resultado.datos.map((fila) => fila.escuelaId).sort(),
    total: resultado.total,
  };
}

describe("buscarGraduaciones con ámbito", () => {
  it("el país ve todas las escuelas", async () => {
    expect(await escuelasEncontradas({ tipo: "pais" })).toEqual({
      escuelas: [10, 11, 20],
      total: 3,
    });
  });

  it("la región ve solo sus escuelas y el total coincide", async () => {
    expect(await escuelasEncontradas({ tipo: "region", regionId: 1 })).toEqual({
      escuelas: [10, 11],
      total: 2,
    });
  });

  it("la escuela ve solo sus graduaciones", async () => {
    expect(await escuelasEncontradas({ tipo: "escuela", escuelaId: 20 })).toEqual({
      escuelas: [20],
      total: 1,
    });
  });

  it("una identificación de otra escuela no aparece en la búsqueda", async () => {
    const resultado = await buscarGraduaciones(
      db,
      { identificacion: "100000020" },
      { tipo: "escuela", escuelaId: 10 }
    );
    expect(resultado).toMatchObject({ datos: [], total: 0 });
  });
});

describe("buscarGraduaciones con término único", () => {
  const ambitoPais: AmbitoConsulta = { tipo: "pais" };

  it("encuentra por cédula, nombre, tipo de acta, certificado o título", async () => {
    const porCedula = await buscarGraduaciones(
      db,
      { busqueda: "100000011" },
      ambitoPais
    );
    expect(porCedula.datos.map((f) => f.escuelaId)).toEqual([11]);

    const porNombre = await buscarGraduaciones(
      db,
      { busqueda: "Mora 20" },
      ambitoPais
    );
    expect(porNombre.datos.map((f) => f.escuelaId)).toEqual([20]);

    const porTipo = await buscarGraduaciones(
      db,
      { busqueda: "Bachillerato" },
      ambitoPais
    );
    expect(porTipo.total).toBe(3);

    const porCertificado = await buscarGraduaciones(
      db,
      { busqueda: "11" },
      ambitoPais
    );
    expect(porCertificado.datos.some((f) => f.numeroCertificado === 11)).toBe(
      true
    );

    const porTitulo = await buscarGraduaciones(
      db,
      { busqueda: "Acta 10" },
      ambitoPais
    );
    expect(porTitulo.datos.map((f) => f.escuelaId)).toEqual([10]);
  });

  it("combina el término con el rango de fechas", async () => {
    const resultado = await buscarGraduaciones(
      db,
      { busqueda: "Ana", fechaDesde: "2026-01-01" },
      ambitoPais
    );
    expect(resultado).toMatchObject({ datos: [], total: 0 });
  });
});

describe("obtenerGraduacionPorId con ámbito", () => {
  it("devuelve el acta dentro del ámbito", async () => {
    const filas = await obtenerGraduacionPorId(db, 20, { tipo: "region", regionId: 2 });
    expect(filas).toHaveLength(1);
  });

  it("no devuelve un acta fuera del ámbito", async () => {
    const filas = await obtenerGraduacionPorId(db, 20, { tipo: "escuela", escuelaId: 10 });
    expect(filas).toEqual([]);
  });
});

describe("buscarGraduaciones con mayúsculas tildadas", () => {
  let dbTildes: DbEnMemoria;

  beforeAll(async () => {
    dbTildes = await crearDbEnMemoria();
    await dbTildes.insert(esquema.regiones).values({ id: 1, nombre: "Región Uno" });
    await dbTildes
      .insert(esquema.escuelas)
      .values({ id: 10, regionId: 1, codigoMep: "E10", nombre: "Escuela 10" });
    await dbTildes.insert(esquema.tiposActas).values({ id: 1, nombre: "Bachillerato" });
    await dbTildes.insert(esquema.actas).values({
      id: 10,
      escuelaId: 10,
      tipoActaId: 1,
      titulo: "GRADUACIÓN 2025",
      numeroTomo: 1,
      folioInicio: 1,
      folioFin: 2,
      fecha: "2025-12-01T00:00:00.000Z",
    });
    await dbTildes.insert(esquema.personas).values([
      { id: 1, identificacion: "1", nombres: "Óscar", apellidos: "PÉREZ" },
      { id: 2, identificacion: "2", nombres: "Ñurinda", apellidos: "Mora" },
    ]);
    await dbTildes.insert(esquema.estudiantes).values([
      { id: 1, personaId: 1 },
      { id: 2, personaId: 2 },
    ]);
    await dbTildes.insert(esquema.actaEstudiantes).values([
      { actaId: 10, estudianteId: 1, numeroCertificado: 501 },
      { actaId: 10, estudianteId: 2, numeroCertificado: 502 },
    ]);
  });

  it.each([
    ["Óscar", 1],
    ["óscar", 1],
    ["ÓSCAR", 1],
    ["Pérez", 1],
    ["óscar pérez", 1],
    ["ñurinda", 1],
    ["graduación", 2],
  ])("la búsqueda general de %s encuentra %i", async (busqueda, total) => {
    const resultado = await buscarGraduaciones(dbTildes, { busqueda }, { tipo: "pais" });
    expect(resultado.total).toBe(total);
  });

  it("los filtros por nombre y por título también ignoran mayúsculas tildadas", async () => {
    const pais: AmbitoConsulta = { tipo: "pais" };
    expect((await buscarGraduaciones(dbTildes, { nombre: "óscar" }, pais)).total).toBe(1);
    expect((await buscarGraduaciones(dbTildes, { tituloActa: "Graduación" }, pais)).total).toBe(2);
  });
});

describe("buscarGraduaciones por rango de fechas", () => {
  const pais: AmbitoConsulta = { tipo: "pais" };

  it("incluye las actas del último día aunque la fecha guarde la hora", async () => {
    await db
      .update(esquema.actas)
      .set({ fecha: "2025-12-01T00:00:00.000Z" })
      .where(eq(esquema.actas.id, 10));
    const total = async (fechaDesde: string, fechaHasta: string) =>
      (await buscarGraduaciones(db, { fechaDesde, fechaHasta }, pais)).total;

    expect(await total("2025-12-01", "2025-12-01")).toBe(3);
    expect(await total("2025-11-01", "2025-11-30")).toBe(0);
    expect(await total("2025-12-02", "2025-12-31")).toBe(0);
  });
});

describe("buscarGraduaciones por cédula con y sin guiones", () => {
  const pais: AmbitoConsulta = { tipo: "pais" };

  it.each(["10000001", "1-0000-0010", "1 0000 0010"])(
    "la cédula %s coincide en la búsqueda general y en el filtro",
    async (cedula) => {
      const general = await buscarGraduaciones(db, { busqueda: cedula }, pais);
      const filtro = await buscarGraduaciones(db, { identificacion: cedula }, pais);
      expect(general.datos.map((fila) => fila.personaId)).toContain(10);
      expect(filtro.datos.map((fila) => fila.personaId)).toContain(10);
    }
  );

  it("un guion solo no coincide con todas las cédulas", async () => {
    expect((await buscarGraduaciones(db, { busqueda: "-" }, pais)).total).toBe(0);
  });
});

describe("orden de buscarGraduaciones", () => {
  let dbOrden: DbEnMemoria;
  const nombres = ["Zoila", "Óscar", "Ana", "Pablo", "Ángela", "Ñurinda", "Nuria"];

  beforeAll(async () => {
    dbOrden = await crearDbEnMemoria();
    await dbOrden.insert(esquema.regiones).values({ id: 1, nombre: "Región Uno" });
    await dbOrden
      .insert(esquema.escuelas)
      .values({ id: 10, regionId: 1, codigoMep: "E10", nombre: "Escuela 10" });
    await dbOrden.insert(esquema.tiposActas).values({ id: 1, nombre: "Bachillerato" });
    await dbOrden.insert(esquema.actas).values({
      id: 10,
      escuelaId: 10,
      tipoActaId: 1,
      titulo: "Acta",
      numeroTomo: 1,
      folioInicio: 1,
      folioFin: 2,
      fecha: "2025-12-01",
    });
    await dbOrden.insert(esquema.personas).values(
      nombres.map((nombre, i) => ({
        id: i + 1,
        identificacion: `${i + 1}`,
        nombres: nombre,
        apellidos: "Mora",
      }))
    );
    await dbOrden
      .insert(esquema.estudiantes)
      .values(nombres.map((_, i) => ({ id: i + 1, personaId: i + 1 })));
    await dbOrden.insert(esquema.actaEstudiantes).values(
      nombres.map((_, i) => ({ actaId: 10, estudianteId: i + 1, numeroCertificado: 100 - i }))
    );
  });

  async function recorrerPaginas(
    orden?: Parameters<typeof buscarGraduaciones>[1]["orden"]
  ) {
    const paginas = await Promise.all(
      [1, 2, 3, 4].map((pagina) =>
        buscarGraduaciones(dbOrden, { orden, pagina, limite: 2 }, { tipo: "pais" })
      )
    );
    return paginas.flatMap((pagina) => pagina.datos);
  }

  it("ordena por nombre toda la lista, no solo una página, sin relegar las tildes", async () => {
    const filas = await recorrerPaginas({ columna: "nombreCompleto", direccion: "asc" });
    expect(filas.map((fila) => fila.nombres)).toEqual([
      "Ana", "Ángela", "Nuria", "Ñurinda", "Óscar", "Pablo", "Zoila",
    ]);
  });

  it("ordena en forma descendente por número de certificado", async () => {
    const filas = await recorrerPaginas({ columna: "numeroCertificado", direccion: "desc" });
    expect(filas.map((fila) => fila.numeroCertificado)).toEqual([100, 99, 98, 97, 96, 95, 94]);
  });

  it("sin orden solicitado, los empates de fecha no se repiten ni se pierden entre páginas", async () => {
    const filas = await recorrerPaginas();
    expect(filas.map((fila) => fila.actaEstudianteId)).toEqual([7, 6, 5, 4, 3, 2, 1]);
  });
});
