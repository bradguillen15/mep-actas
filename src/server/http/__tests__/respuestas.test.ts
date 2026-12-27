import { describe, it, expect, beforeAll } from "vitest";
import * as esquema from "@/db/esquema";
import {
  ErrorNoEncontrado,
  ErrorProhibido,
  ErrorConflicto,
  ErrorValidacion,
} from "@/server/errores";
import { sembrarEscenarioDeAmbito } from "@/server/repositorios/__tests__/datos-ambito";
import { crearDbEnMemoria, type DbEnMemoria } from "@/server/repositorios/__tests__/db-en-memoria";
import { respuestaNoAutorizada, responderErrorDeRecurso } from "../respuestas";

describe("respuestaNoAutorizada", () => {
  it("devuelve el estado y el mensaje legible de la verificación rechazada", async () => {
    const respuesta = respuestaNoAutorizada({
      autorizado: false,
      estado: 403,
      mensaje: "No tiene permisos para realizar esta acción",
    });

    expect(respuesta.status).toBe(403);
    expect(await respuesta.json()).toEqual({
      error: "No tiene permisos para realizar esta acción",
    });
  });

  it("devuelve 401 con el mensaje de no autenticado", async () => {
    const respuesta = respuestaNoAutorizada({
      autorizado: false,
      estado: 401,
      mensaje: "No autorizado",
    });

    expect(respuesta.status).toBe(401);
    expect(await respuesta.json()).toEqual({ error: "No autorizado" });
  });
});

describe("responderErrorDeRecurso", () => {
  it("mapea ErrorNoEncontrado a 404 con el mensaje indicado", async () => {
    const respuesta = responderErrorDeRecurso(new ErrorNoEncontrado("x"), "Acta no encontrada");

    expect(respuesta.status).toBe(404);
    expect(await respuesta.json()).toEqual({ error: "Acta no encontrada" });
  });

  it("mapea ErrorProhibido a 403 con el mensaje del error", async () => {
    const respuesta = responderErrorDeRecurso(new ErrorProhibido("Sin acceso"), "No encontrado");

    expect(respuesta.status).toBe(403);
    expect(await respuesta.json()).toEqual({ error: "Sin acceso" });
  });

  it("mapea ErrorConflicto a 409 con el mensaje del error", async () => {
    const respuesta = responderErrorDeRecurso(
      new ErrorConflicto("El código MEP ya existe"),
      "No encontrado"
    );

    expect(respuesta.status).toBe(409);
    expect(await respuesta.json()).toEqual({
      error: "El código MEP ya existe",
    });
  });

  it("mapea ErrorValidacion a 400 con el mensaje del error", async () => {
    const respuesta = responderErrorDeRecurso(
      new ErrorValidacion("El nombre no puede estar vacío"),
      "No encontrado"
    );

    expect(respuesta.status).toBe(400);
    expect(await respuesta.json()).toEqual({
      error: "El nombre no puede estar vacío",
    });
  });

  it("relanza los errores desconocidos", () => {
    expect(() => responderErrorDeRecurso(new Error("inesperado"), "No encontrado")).toThrow(
      "inesperado"
    );
  });
});

describe("responderErrorDeRecurso ante restricciones de la base (SQLite en memoria)", () => {
  let db: DbEnMemoria;

  beforeAll(async () => {
    db = await crearDbEnMemoria();
    await sembrarEscenarioDeAmbito(db);
    await db.insert(esquema.roles).values({ id: 4, nombre: "Staff", nivel: 4 });
    await db.insert(esquema.usuarios).values({
      id: 2, funcionarioId: 2, rolId: 4, email: "uno@e2e.test", passwordHash: "h",
    });
  });

  async function responderAlFallar(operacion: PromiseLike<unknown>) {
    const error = await Promise.resolve(operacion).then(
      () => undefined,
      (causa: unknown) => causa
    );
    return responderErrorDeRecurso(error, "No encontrado");
  }

  it.each([
    {
      caso: "una región",
      insertar: () => db.insert(esquema.regiones).values({ nombre: "Región Uno" }),
      mensaje: "Ya existe una región con ese nombre",
    },
    {
      caso: "un tipo de acta",
      insertar: () => db.insert(esquema.tiposActas).values({ nombre: "Bachillerato" }),
      mensaje: "Ya existe un tipo de acta con ese nombre",
    },
    {
      caso: "la cuenta de un funcionario",
      insertar: () =>
        db.insert(esquema.usuarios).values({
          funcionarioId: 2, rolId: 4, email: "dos@e2e.test", passwordHash: "h",
        }),
      mensaje: "El funcionario ya tiene una cuenta",
    },
    {
      caso: "un dato sin mensaje propio",
      insertar: () => db.insert(esquema.roles).values({ nombre: "Staff", nivel: 3 }),
      mensaje: "Ya existe un registro con esos datos",
    },
  ])("responde 409 al repetir $caso", async ({ insertar, mensaje }) => {
    const respuesta = await responderAlFallar(insertar());

    expect(respuesta.status).toBe(409);
    expect(await respuesta.json()).toEqual({ error: mensaje });
  });

  it("responde 400 si el acta de referencia no existe", async () => {
    const respuesta = await responderAlFallar(
      db.insert(esquema.actas).values({
        escuelaId: 10, tipoActaId: 1, actaReferenciaId: 999, titulo: "Acta",
        numeroTomo: 1, folioInicio: 1, folioFin: 1, fecha: "2025-12-01",
      })
    );

    expect(respuesta.status).toBe(400);
    expect(await respuesta.json()).toEqual({
      error: "Uno de los registros relacionados no existe",
    });
  });
});
