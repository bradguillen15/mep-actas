import { NextResponse, NextRequest } from "next/server";
import { clienteDb } from "@/db/cliente";
import { obtenerSesion } from "@/server/auth/sesion.servicio";
import { verificarRol } from "@/server/auth/autorizacion.servicio";
import { ambitoDeEscuelaObjetivo, derivarAmbitoConsulta } from "@/server/auth/ambito";
import { resolverAmbitoDeEscuela } from "@/server/repositorios/escuelas.repositorio";
import { crearServicioActasDesdeDb } from "@/server/servicios/actas.fabrica";
import {
  responderErrorDeRecurso,
  respuestaNoAutorizada,
} from "@/server/http/respuestas";

const CAMPOS_EDITABLES = [
  "escuelaId",
  "tipoActaId",
  "titulo",
  "numeroTomo",
  "folioInicio",
  "folioFin",
  "fecha",
  "actaReferenciaId",
];

type Parametros = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Parametros) {
  const sesion = await obtenerSesion();
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;
  const servicio = crearServicioActasDesdeDb(clienteDb());

  try {
    const resultado = await servicio.obtenerActaPorId(
      Number(id),
      derivarAmbitoConsulta(sesion)
    );
    return NextResponse.json(resultado);
  } catch (error) {
    return responderErrorDeRecurso(error, "Acta no encontrada");
  }
}

export async function PATCH(request: NextRequest, { params }: Parametros) {
  const sesion = await obtenerSesion();
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const verificacion = verificarRol(sesion, 4);
  if (!verificacion.autorizado) {
    return respuestaNoAutorizada(verificacion);
  }

  const { id } = await params;
  const cuerpo: Record<string, unknown> = await request.json();
  const cambios = Object.fromEntries(
    Object.entries(cuerpo).filter(([campo]) => CAMPOS_EDITABLES.includes(campo))
  );
  if (Object.keys(cambios).length === 0) {
    return NextResponse.json({ error: "Sin campos para actualizar" }, { status: 400 });
  }

  const db = clienteDb();
  if (cambios.escuelaId !== undefined) {
    const ambitoDestino = await ambitoDeEscuelaObjetivo(
      sesion,
      Number(cambios.escuelaId),
      (escuelaId) => resolverAmbitoDeEscuela(db, escuelaId)
    );
    const verificacionDestino = verificarRol(sesion, 4, ambitoDestino);
    if (!verificacionDestino.autorizado) {
      return respuestaNoAutorizada(verificacionDestino);
    }
  }

  const servicio = crearServicioActasDesdeDb(db);

  try {
    const acta = await servicio.actualizarActa(Number(id), cambios, sesion);
    if (!acta) {
      return NextResponse.json({ error: "Acta no encontrada" }, { status: 404 });
    }
    return NextResponse.json(acta);
  } catch (error) {
    return responderErrorDeRecurso(error, "Acta no encontrada");
  }
}
