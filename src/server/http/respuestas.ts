import { NextResponse } from "next/server";
import type { VerificacionRechazada } from "@/server/auth/tipos";

const MENSAJES_DATO_REPETIDO = new Map([
  ["regiones.nombre", "Ya existe una región con ese nombre"],
  ["tipos_acta.nombre", "Ya existe un tipo de acta con ese nombre"],
  ["escuelas.codigo_mep", "El código MEP ya existe"],
  ["personas.identificacion", "Ya existe una persona con esa identificación"],
  ["usuarios.funcionario_id", "El funcionario ya tiene una cuenta"],
  ["usuarios.email", "El email ya está registrado"],
]);

function mensajesDeCausas(error: unknown): string {
  const mensajes: string[] = [];
  let actual = error;
  while (actual instanceof Error) {
    mensajes.push(actual.message);
    actual = actual.cause;
  }
  return mensajes.join("\n");
}

function responderRestriccionDeBase(error: unknown): NextResponse | undefined {
  const mensajes = mensajesDeCausas(error);
  const repetido = /UNIQUE constraint failed: ([\w.]+)/.exec(mensajes);
  if (repetido) {
    return NextResponse.json(
      {
        error:
          MENSAJES_DATO_REPETIDO.get(repetido[1]) ??
          "Ya existe un registro con esos datos",
      },
      { status: 409 }
    );
  }
  if (mensajes.includes("FOREIGN KEY constraint failed")) {
    return NextResponse.json(
      { error: "Uno de los registros relacionados no existe" },
      { status: 400 }
    );
  }
  return undefined;
}

export function respuestaNoAutorizada(
  verificacion: VerificacionRechazada
): NextResponse {
  return NextResponse.json(
    { error: verificacion.mensaje },
    { status: verificacion.estado }
  );
}

export function responderErrorDeRecurso(
  error: unknown,
  mensajeNoEncontrado: string
): NextResponse {
  if (error instanceof Error && error.name === "NotFoundError") {
    return NextResponse.json({ error: mensajeNoEncontrado }, { status: 404 });
  }
  if (error instanceof Error && error.name === "ForbiddenError") {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof Error && error.name === "ValidationError") {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof Error && error.name === "ConflictError") {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof Error && error.name === "PersistenceError") {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const respuestaDeRestriccion = responderRestriccionDeBase(error);
  if (respuestaDeRestriccion) return respuestaDeRestriccion;
  throw error;
}
