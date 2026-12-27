import { NextRequest, NextResponse } from "next/server";
import { clienteDb } from "@/db/cliente";
import { ambitoDeEscuelaObjetivo } from "@/server/auth/ambito";
import { verificarRol } from "@/server/auth/autorizacion.servicio";
import { obtenerSesion } from "@/server/auth/sesion.servicio";
import {
  responderErrorDeRecurso,
  respuestaNoAutorizada,
} from "@/server/http/respuestas";
import { resolverAmbitoDeEscuela } from "@/server/repositorios/escuelas.repositorio";
import { crearServicioEscaneosDesdeDb } from "@/server/servicios/escaneos.fabrica";

export async function POST(request: NextRequest) {
  const sesion = await obtenerSesion();
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const cuerpo = await request.json();
  const db = clienteDb();
  const ambitoObjetivo = await ambitoDeEscuelaObjetivo(
    sesion,
    Number(cuerpo.escuelaId),
    (escuelaId) => resolverAmbitoDeEscuela(db, escuelaId)
  );
  const verificacion = verificarRol(sesion, 4, ambitoObjetivo);
  if (!verificacion.autorizado) {
    return respuestaNoAutorizada(verificacion);
  }

  try {
    const escaneo = await crearServicioEscaneosDesdeDb(db).confirmarSubida(cuerpo, sesion);
    return NextResponse.json(escaneo, { status: 201 });
  } catch (error) {
    return responderErrorDeRecurso(error, "Escaneo no encontrado");
  }
}
