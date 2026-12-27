import { sql, type SQL } from "drizzle-orm";
import * as esquema from "@/db/esquema";
import { quitarSeparadores } from "@/lib/identificacion";

const IDENTIFICACION_SIN_SEPARADORES = sql`replace(replace(${esquema.personas.identificacion}, '-', ''), ' ', '')`;

export function condicionMismaIdentificacion(identificacion: string): SQL {
  return sql`${IDENTIFICACION_SIN_SEPARADORES} = ${quitarSeparadores(identificacion)}`;
}

// Antes se podía registrar dos veces la misma cédula con distinto formato.
export function ordenCoincidenciaExactaPrimero(identificacion: string): SQL {
  return sql`${esquema.personas.identificacion} = ${identificacion} desc`;
}

export function condicionIdentificacionContiene(termino: string): SQL {
  const sinSeparadores = quitarSeparadores(termino);
  return sinSeparadores === ""
    ? sql`0 = 1`
    : sql`${IDENTIFICACION_SIN_SEPARADORES} like ${`%${sinSeparadores}%`}`;
}
