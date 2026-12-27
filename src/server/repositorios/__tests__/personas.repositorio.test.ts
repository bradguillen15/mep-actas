import { describe, it, expect, beforeAll } from "vitest";
import * as esquema from "@/db/esquema";
import type { AmbitoConsulta } from "@/server/auth/ambito";
import {
  listarPersonas,
  obtenerPersonaMinimaPorIdentificacion,
  obtenerPersonaPorId,
  obtenerPersonaPorIdentificacion,
} from "../personas.repositorio";
import { sembrarEscenarioDeAmbito } from "./datos-ambito";
import { crearDbEnMemoria, type DbEnMemoria } from "./db-en-memoria";

let db: DbEnMemoria;

beforeAll(async () => {
  db = await crearDbEnMemoria();
  await db.insert(esquema.personas).values({
    id: 1,
    identificacion: "101230002",
    nombres: "María",
    apellidos: "González Ruiz",
  });
});

describe("obtenerPersonaMinimaPorIdentificacion", () => {
  it("devuelve solo los campos mínimos ante coincidencia exacta", async () => {
    const persona = await obtenerPersonaMinimaPorIdentificacion(db, "101230002");
    expect(persona).toEqual({
      id: 1,
      identificacion: "101230002",
      nombres: "María",
      apellidos: "González Ruiz",
    });
  });

  it("no coincide con una identificación parcial", async () => {
    expect(await obtenerPersonaMinimaPorIdentificacion(db, "10123")).toBeUndefined();
  });

  it("devuelve undefined si no existe", async () => {
    expect(await obtenerPersonaMinimaPorIdentificacion(db, "999999999")).toBeUndefined();
  });
});

describe("personas con ámbito", () => {
  let dbAmbito: DbEnMemoria;

  beforeAll(async () => {
    dbAmbito = await crearDbEnMemoria();
    await sembrarEscenarioDeAmbito(dbAmbito);
  });

  async function idsVisibles(ambito: AmbitoConsulta, busqueda?: string) {
    const filas = await listarPersonas(dbAmbito, busqueda, ambito);
    return filas.map((fila) => fila.id).sort((a, b) => a - b);
  }

  it("el país ve a todas las personas", async () => {
    expect(await idsVisibles({ tipo: "pais" })).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("la escuela ve estudiantes y funcionarios asignados, sin duplicados", async () => {
    expect(await idsVisibles({ tipo: "escuela", escuelaId: 10 })).toEqual([1, 5, 6]);
  });

  it("incluye a los firmantes de actas del ámbito", async () => {
    expect(await idsVisibles({ tipo: "escuela", escuelaId: 20 })).toEqual([2, 5, 6]);
  });

  it("la región ve por acta y por asignación en sus escuelas", async () => {
    expect(await idsVisibles({ tipo: "region", regionId: 1 })).toEqual([1, 3, 5, 6]);
  });

  it("una persona sin vínculo solo la ve el país", async () => {
    expect(await obtenerPersonaPorId(dbAmbito, 4, { tipo: "region", regionId: 1 })).toBeUndefined();
    expect(await obtenerPersonaPorId(dbAmbito, 4, { tipo: "pais" })).toBeDefined();
  });

  it("la búsqueda parcial no incluye personas fuera del ámbito", async () => {
    expect(await idsVisibles({ tipo: "escuela", escuelaId: 10 }, "Mora")).toEqual([6]);
  });

  it("el ámbito ninguno no ve a nadie", async () => {
    expect(await idsVisibles({ tipo: "ninguno" })).toEqual([]);
  });
});

describe("identificación con y sin separadores", () => {
  let dbCedulas: DbEnMemoria;

  beforeAll(async () => {
    dbCedulas = await crearDbEnMemoria();
    await dbCedulas.insert(esquema.personas).values([
      { id: 1, identificacion: "900010001", nombres: "Ana", apellidos: "Mora" },
      { id: 2, identificacion: "8-0002-0002", nombres: "Beto", apellidos: "Soto" },
      { id: 3, identificacion: "700030003", nombres: "Carla", apellidos: "Ríos" },
      { id: 4, identificacion: "7-0003-0003", nombres: "Carla", apellidos: "Ríos" },
    ]);
  });

  it.each([
    ["9-0001-0001", 1],
    ["9 0001 0001", 1],
    ["800020002", 2],
    ["700030003", 3],
    ["7-0003-0003", 4],
  ])("%s encuentra a la persona %i", async (identificacion, id) => {
    expect((await obtenerPersonaPorIdentificacion(dbCedulas, identificacion))?.id).toBe(id);
    expect((await obtenerPersonaMinimaPorIdentificacion(dbCedulas, identificacion))?.id).toBe(id);
  });

  it("la búsqueda parcial encuentra ambas formas de escribir la cédula", async () => {
    const ids = async (busqueda: string) =>
      (await listarPersonas(dbCedulas, busqueda, { tipo: "pais" })).map((p) => p.id);

    expect(await ids("7-0003")).toEqual([3, 4]);
    expect(await ids("70003")).toEqual([3, 4]);
    expect(await ids("--")).toEqual([]);
  });
});
