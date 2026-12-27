import { NextResponse, NextRequest } from "next/server";
import { crearServicioAuditoria } from "@/server/servicios/auditoria.vistas.servicio";
import * as repositorio from "@/server/repositorios/auditoria.repositorio";
import { clienteDb } from "@/db/cliente";
import { obtenerSesion } from "@/server/auth/sesion.servicio";
import { verificarRol } from "@/server/auth/autorizacion.servicio";
import { respuestaNoAutorizada } from "@/server/http/respuestas";
import { derivarAmbitoConsulta } from "@/server/auth/ambito";
import { COLUMNAS_ORDEN_AUDITORIA } from "@/lib/auditoria";
import { leerOrden } from "@/lib/orden";
import {
  LIMITE_MAXIMO_PAGINA,
  LIMITE_PAGINA_POR_DEFECTO,
  leerEnteroPositivo,
} from "@/lib/paginacion";

const db = clienteDb();

export async function GET(request: NextRequest) {
  const sesion = await obtenerSesion();
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const verificacion = verificarRol(sesion, 4);
  if (!verificacion.autorizado) {
    return respuestaNoAutorizada(verificacion);
  }

  const { searchParams } = new URL(request.url);
  const usuarioId = searchParams.get("usuarioId")
    ? Number(searchParams.get("usuarioId"))
    : undefined;
  const tabla = searchParams.get("tabla") || undefined;
  const accion = searchParams.get("accion") || undefined;
  const pagina = leerEnteroPositivo(searchParams.get("pagina"));
  const limite = Math.min(
    leerEnteroPositivo(searchParams.get("limite")) ?? LIMITE_PAGINA_POR_DEFECTO,
    LIMITE_MAXIMO_PAGINA
  );
  const orden = leerOrden(searchParams, COLUMNAS_ORDEN_AUDITORIA);

  const servicio = crearServicioAuditoria({
    listarAuditoria: (filtros, ambito) =>
      repositorio.listarAuditoria(db, filtros, ambito),
    contarAuditoria: (filtros, ambito) =>
      repositorio.contarAuditoria(db, filtros, ambito),
  });

  const resultado = await servicio.listar(
    { usuarioId, tabla, accion, pagina, limite, orden },
    derivarAmbitoConsulta(sesion)
  );

  return NextResponse.json(resultado);
}
