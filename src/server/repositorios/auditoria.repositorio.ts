import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type { ConexionDb } from "@/db/tipos";
import { eq, asc, desc, count, sql, type SQL, type SQLWrapper, and } from "drizzle-orm";
import { auditoria } from "@/db/esquema";
import * as esquema from "@/db/esquema";
import type { AmbitoConsulta } from "@/server/auth/ambito";
import type { ColumnaOrdenAuditoria } from "@/lib/auditoria";
import type { Orden } from "@/lib/orden";
import { LIMITE_PAGINA_POR_DEFECTO } from "@/lib/paginacion";

export interface DatosAuditoria {
  usuarioId: number;
  tabla: string;
  registroId: number;
  accion: string;
  datosAnteriores: string | null;
  datosNuevos: string | null;
  escuelaId: number | null;
  regionId: number | null;
  createdAt: string;
}

export type FiltrosAuditoria = {
  usuarioId?: number;
  tabla?: string;
  accion?: string;
  pagina?: number;
  limite?: number;
  orden?: Orden<ColumnaOrdenAuditoria>;
};

export type FilaAuditoriaLista = {
  id: number;
  usuarioId: number;
  usuarioEmail: string;
  tabla: string;
  registroId: number;
  accion: string;
  datosAnteriores: string | null;
  datosNuevos: string | null;
  createdAt: string;
};

export async function insertarRegistroAuditoria(
  db: ConexionDb,
  datos: DatosAuditoria
): Promise<void> {
  await db.insert(auditoria).values({
    usuarioId: datos.usuarioId,
    tabla: datos.tabla,
    registroId: datos.registroId,
    accion: datos.accion,
    datosAnteriores: datos.datosAnteriores,
    datosNuevos: datos.datosNuevos,
    escuelaId: datos.escuelaId,
    regionId: datos.regionId,
    createdAt: datos.createdAt,
  });
}

function condicionAuditoriaEnAmbito(ambito: AmbitoConsulta): SQL | undefined {
  switch (ambito.tipo) {
    case "pais":
      return undefined;
    case "region":
      return eq(esquema.auditoria.regionId, ambito.regionId);
    case "escuela":
      return eq(esquema.auditoria.escuelaId, ambito.escuelaId);
    case "ninguno":
      return sql`0 = 1`;
  }
}

const EXPRESIONES_ORDEN: Record<ColumnaOrdenAuditoria, SQLWrapper> = {
  usuarioEmail: esquema.usuarios.email,
  accion: esquema.auditoria.accion,
  tabla: esquema.auditoria.tabla,
  registroId: esquema.auditoria.registroId,
  createdAt: esquema.auditoria.createdAt,
};

function construirOrden(orden: FiltrosAuditoria["orden"]): SQL[] {
  const desempate = [desc(esquema.auditoria.createdAt), desc(esquema.auditoria.id)];
  if (!orden) return desempate;
  const direccion = orden.direccion === "desc" ? desc : asc;
  return [direccion(EXPRESIONES_ORDEN[orden.columna]), ...desempate];
}

function construirCondiciones(
  filtros: FiltrosAuditoria,
  ambito: AmbitoConsulta
): SQL | undefined {
  const condiciones: (SQL | undefined)[] = [condicionAuditoriaEnAmbito(ambito)];

  if (filtros.usuarioId)
    condiciones.push(eq(esquema.auditoria.usuarioId, filtros.usuarioId));
  if (filtros.tabla)
    condiciones.push(eq(esquema.auditoria.tabla, filtros.tabla));
  if (filtros.accion)
    condiciones.push(eq(esquema.auditoria.accion, filtros.accion));

  return and(...condiciones);
}

export async function contarAuditoria(
  db: LibSQLDatabase<typeof esquema>,
  filtros: FiltrosAuditoria,
  ambito: AmbitoConsulta
): Promise<number> {
  const [{ conteo }] = await db
    .select({ conteo: count() })
    .from(esquema.auditoria)
    .where(construirCondiciones(filtros, ambito));
  return conteo;
}

export async function listarAuditoria(
  db: LibSQLDatabase<typeof esquema>,
  filtros: FiltrosAuditoria,
  ambito: AmbitoConsulta
): Promise<FilaAuditoriaLista[]> {
  const limite = filtros.limite ?? LIMITE_PAGINA_POR_DEFECTO;

  return db
    .select({
      id: esquema.auditoria.id,
      usuarioId: esquema.auditoria.usuarioId,
      usuarioEmail: esquema.usuarios.email,
      tabla: esquema.auditoria.tabla,
      registroId: esquema.auditoria.registroId,
      accion: esquema.auditoria.accion,
      datosAnteriores: esquema.auditoria.datosAnteriores,
      datosNuevos: esquema.auditoria.datosNuevos,
      createdAt: esquema.auditoria.createdAt,
    })
    .from(esquema.auditoria)
    .innerJoin(
      esquema.usuarios,
      eq(esquema.auditoria.usuarioId, esquema.usuarios.id)
    )
    .where(construirCondiciones(filtros, ambito))
    .orderBy(...construirOrden(filtros.orden))
    .limit(limite)
    .offset(((filtros.pagina ?? 1) - 1) * limite);
}
