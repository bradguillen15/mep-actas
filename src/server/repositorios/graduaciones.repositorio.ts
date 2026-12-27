import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { eq, and, or, asc, desc, gte, sql, count, type SQL, type SQLWrapper } from "drizzle-orm";
import * as esquema from "@/db/esquema";
import {
  LIMITE_GRADUACIONES_POR_PAGINA,
  type ColumnaOrdenGraduaciones,
} from "@/lib/graduaciones";
import type { Orden } from "@/lib/orden";
import type { AmbitoConsulta } from "@/server/auth/ambito";
import { condicionEscuelaEnAmbito } from "./ambito.condiciones";
import { condicionIdentificacionContiene } from "./identificacion.condiciones";

export type ResultadoGraduacion = {
  actaEstudianteId: number;
  actaId: number;
  titulo: string;
  fecha: string;
  numeroTomo: number;
  folioInicio: number;
  folioFin: number;
  tipoActaNombre: string;
  escuelaId: number;
  escuelaNombre: string;
  estudianteId: number;
  personaId: number;
  identificacion: string;
  nombres: string;
  apellidos: string;
  numeroCertificado: number;
};

export type ParametrosBusquedaGraduaciones = {
  busqueda?: string;
  identificacion?: string;
  nombre?: string;
  escuelaId?: number;
  tipoActaId?: number;
  fechaDesde?: string;
  fechaHasta?: string;
  numeroCertificado?: string;
  tituloActa?: string;
  pagina?: number;
  limite?: number;
  orden?: Orden<ColumnaOrdenGraduaciones>;
};

export type ResultadoBusquedaGraduaciones = {
  datos: ResultadoGraduacion[];
  total: number;
  pagina: number;
  limite: number;
};

const COLUMNAS = {
  actaEstudianteId: esquema.actaEstudiantes.id,
  actaId: esquema.actas.id,
  titulo: esquema.actas.titulo,
  fecha: esquema.actas.fecha,
  numeroTomo: esquema.actas.numeroTomo,
  folioInicio: esquema.actas.folioInicio,
  folioFin: esquema.actas.folioFin,
  tipoActaNombre: esquema.tiposActas.nombre,
  escuelaId: esquema.escuelas.id,
  escuelaNombre: esquema.escuelas.nombre,
  estudianteId: esquema.estudiantes.id,
  personaId: esquema.personas.id,
  identificacion: esquema.personas.identificacion,
  nombres: esquema.personas.nombres,
  apellidos: esquema.personas.apellidos,
  numeroCertificado: esquema.actaEstudiantes.numeroCertificado,
};

const LETRAS_CON_TILDE = ["Áá", "Éé", "Íí", "Óó", "Úú", "Üü", "Ññ"];

// lower() de SQLite solo convierte letras ASCII.
function minusculas(expresion: SQLWrapper): SQL {
  return LETRAS_CON_TILDE.reduce(
    (resultado, [mayuscula, minuscula]) =>
      sql`replace(${resultado}, ${mayuscula}, ${minuscula})`,
    sql`lower(${expresion})`
  );
}

const NOMBRE_COMPLETO = sql`${esquema.personas.nombres} || ' ' || ${esquema.personas.apellidos}`;

const LETRAS_PARA_ORDENAR = ["áa", "ée", "íi", "óo", "úu", "üu"];

function claveAlfabetica(expresion: SQLWrapper): SQL {
  const sinTildes = LETRAS_PARA_ORDENAR.reduce(
    (resultado, [conTilde, sinTilde]) =>
      sql`replace(${resultado}, ${conTilde}, ${sinTilde})`,
    minusculas(expresion)
  );
  // «~» va después de la z en ASCII: deja la ñ entre la n y la o.
  return sql`replace(${sinTildes}, 'ñ', 'n~')`;
}

const EXPRESIONES_ORDEN: Record<ColumnaOrdenGraduaciones, SQLWrapper> = {
  nombreCompleto: claveAlfabetica(NOMBRE_COMPLETO),
  identificacion: esquema.personas.identificacion,
  escuela: claveAlfabetica(esquema.escuelas.nombre),
  tipoActa: claveAlfabetica(esquema.tiposActas.nombre),
  fecha: esquema.actas.fecha,
  numeroCertificado: esquema.actaEstudiantes.numeroCertificado,
};

function construirOrden(orden: ParametrosBusquedaGraduaciones["orden"]): SQL[] {
  const desempate = [desc(esquema.actas.fecha), desc(esquema.actaEstudiantes.id)];
  if (!orden) return desempate;
  const direccion = orden.direccion === "desc" ? desc : asc;
  return [direccion(EXPRESIONES_ORDEN[orden.columna]), ...desempate];
}

function patronLike(term: string): string {
  return `%${term.trim().toLowerCase()}%`;
}

function construirCondiciones(
  params: ParametrosBusquedaGraduaciones,
  ambito: AmbitoConsulta
): SQL[] {
  const condiciones: SQL[] = [];
  const condicionAmbito = condicionEscuelaEnAmbito(ambito, esquema.actas.escuelaId);
  if (condicionAmbito) condiciones.push(condicionAmbito);

  if (params.busqueda) {
    const patron = patronLike(params.busqueda);
    const patronCertificado = `%${params.busqueda.trim()}%`;
    condiciones.push(
      or(
        condicionIdentificacionContiene(params.busqueda),
        sql`${minusculas(esquema.personas.nombres)} like ${patron}`,
        sql`${minusculas(esquema.personas.apellidos)} like ${patron}`,
        sql`${minusculas(NOMBRE_COMPLETO)} like ${patron}`,
        sql`${minusculas(esquema.tiposActas.nombre)} like ${patron}`,
        sql`cast(${esquema.actaEstudiantes.numeroCertificado} as text) like ${patronCertificado}`,
        sql`${minusculas(esquema.actas.titulo)} like ${patron}`
      )!
    );
  }

  if (params.identificacion) {
    condiciones.push(condicionIdentificacionContiene(params.identificacion));
  }

  if (params.nombre) {
    const patron = patronLike(params.nombre);
    condiciones.push(
      or(
        sql`${minusculas(esquema.personas.nombres)} like ${patron}`,
        sql`${minusculas(esquema.personas.apellidos)} like ${patron}`,
        sql`${minusculas(NOMBRE_COMPLETO)} like ${patron}`
      )!
    );
  }

  if (params.escuelaId) {
    condiciones.push(eq(esquema.actas.escuelaId, params.escuelaId));
  }

  if (params.tipoActaId) {
    condiciones.push(eq(esquema.actas.tipoActaId, params.tipoActaId));
  }

  if (params.fechaDesde) {
    condiciones.push(gte(esquema.actas.fecha, params.fechaDesde));
  }

  if (params.fechaHasta) {
    condiciones.push(sql`substr(${esquema.actas.fecha}, 1, 10) <= ${params.fechaHasta}`);
  }

  if (params.numeroCertificado) {
    const patron = `%${params.numeroCertificado.trim()}%`;
    condiciones.push(
      sql`cast(${esquema.actaEstudiantes.numeroCertificado} as text) like ${patron}`
    );
  }

  if (params.tituloActa) {
    const patron = patronLike(params.tituloActa);
    condiciones.push(sql`${minusculas(esquema.actas.titulo)} like ${patron}`);
  }

  return condiciones;
}

export async function buscarGraduaciones(
  db: LibSQLDatabase<typeof esquema>,
  params: ParametrosBusquedaGraduaciones,
  ambito: AmbitoConsulta
): Promise<ResultadoBusquedaGraduaciones> {
  const condiciones = construirCondiciones(params, ambito);
  const limite = params.limite ?? LIMITE_GRADUACIONES_POR_PAGINA;
  const pagina = Math.max(1, params.pagina ?? 1);
  const offset = (pagina - 1) * limite;
  const filtro = condiciones.length > 0 ? and(...condiciones) : undefined;

  const conteoQuery = db
    .select({ conteo: count() })
    .from(esquema.actas)
    .innerJoin(
      esquema.tiposActas,
      eq(esquema.actas.tipoActaId, esquema.tiposActas.id)
    )
    .innerJoin(
      esquema.escuelas,
      eq(esquema.actas.escuelaId, esquema.escuelas.id)
    )
    .innerJoin(
      esquema.actaEstudiantes,
      eq(esquema.actas.id, esquema.actaEstudiantes.actaId)
    )
    .innerJoin(
      esquema.estudiantes,
      eq(esquema.actaEstudiantes.estudianteId, esquema.estudiantes.id)
    )
    .innerJoin(
      esquema.personas,
      eq(esquema.estudiantes.personaId, esquema.personas.id)
    );

  const [{ conteo: total }] = filtro
    ? await conteoQuery.where(filtro)
    : await conteoQuery;

  const datosQuery = db
    .select(COLUMNAS)
    .from(esquema.actas)
    .innerJoin(
      esquema.tiposActas,
      eq(esquema.actas.tipoActaId, esquema.tiposActas.id)
    )
    .innerJoin(
      esquema.escuelas,
      eq(esquema.actas.escuelaId, esquema.escuelas.id)
    )
    .innerJoin(
      esquema.actaEstudiantes,
      eq(esquema.actas.id, esquema.actaEstudiantes.actaId)
    )
    .innerJoin(
      esquema.estudiantes,
      eq(esquema.actaEstudiantes.estudianteId, esquema.estudiantes.id)
    )
    .innerJoin(
      esquema.personas,
      eq(esquema.estudiantes.personaId, esquema.personas.id)
    )
    .orderBy(...construirOrden(params.orden))
    .limit(limite)
    .offset(offset);

  const datos = filtro ? await datosQuery.where(filtro) : await datosQuery;

  return { datos, total, pagina, limite };
}

export async function obtenerGraduacionPorId(
  db: LibSQLDatabase<typeof esquema>,
  id: number,
  ambito: AmbitoConsulta
): Promise<ResultadoGraduacion[]> {
  return db
    .select(COLUMNAS)
    .from(esquema.actas)
    .innerJoin(
      esquema.tiposActas,
      eq(esquema.actas.tipoActaId, esquema.tiposActas.id)
    )
    .innerJoin(
      esquema.escuelas,
      eq(esquema.actas.escuelaId, esquema.escuelas.id)
    )
    .innerJoin(
      esquema.actaEstudiantes,
      eq(esquema.actas.id, esquema.actaEstudiantes.actaId)
    )
    .innerJoin(
      esquema.estudiantes,
      eq(esquema.actaEstudiantes.estudianteId, esquema.estudiantes.id)
    )
    .innerJoin(
      esquema.personas,
      eq(esquema.estudiantes.personaId, esquema.personas.id)
    )
    .where(
      and(
        eq(esquema.actas.id, id),
        condicionEscuelaEnAmbito(ambito, esquema.actas.escuelaId)
      )
    );
}
