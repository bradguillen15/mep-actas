import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type { ConexionDb } from "@/db/tipos";
import { and, eq, or, like } from "drizzle-orm";
import * as esquema from "@/db/esquema";
import type { AmbitoConsulta } from "@/server/auth/ambito";
import { condicionPersonaEnAmbito } from "./ambito.condiciones";
import {
  condicionIdentificacionContiene,
  condicionMismaIdentificacion,
  ordenCoincidenciaExactaPrimero,
} from "./identificacion.condiciones";

export type FilaPersona = typeof esquema.personas.$inferSelect;
export type DatosNuevaPersona = Pick<
  typeof esquema.personas.$inferInsert,
  "identificacion" | "nombres" | "apellidos"
>;

export async function listarPersonas(
  db: LibSQLDatabase<typeof esquema>,
  busqueda: string | undefined,
  ambito: AmbitoConsulta
): Promise<FilaPersona[]> {
  const coincidenciaBusqueda = busqueda
    ? or(
        condicionIdentificacionContiene(busqueda),
        like(esquema.personas.nombres, `%${busqueda}%`),
        like(esquema.personas.apellidos, `%${busqueda}%`)
      )
    : undefined;

  return db
    .select()
    .from(esquema.personas)
    .where(
      and(
        condicionPersonaEnAmbito(ambito, esquema.personas.id),
        coincidenciaBusqueda
      )
    );
}

export async function obtenerPersonaPorId(
  db: LibSQLDatabase<typeof esquema>,
  id: number,
  ambito: AmbitoConsulta
): Promise<FilaPersona | undefined> {
  const resultado = await db
    .select()
    .from(esquema.personas)
    .where(
      and(
        eq(esquema.personas.id, id),
        condicionPersonaEnAmbito(ambito, esquema.personas.id)
      )
    );
  return resultado[0];
}

export async function obtenerPersonaPorIdentificacion(
  db: ConexionDb,
  identificacion: string
): Promise<FilaPersona | undefined> {
  const resultado = await db
    .select()
    .from(esquema.personas)
    .where(condicionMismaIdentificacion(identificacion))
    .orderBy(ordenCoincidenciaExactaPrimero(identificacion))
    .limit(1);
  return resultado[0];
}

export type PersonaMinima = {
  id: number;
  nombres: string;
  apellidos: string;
  identificacion: string;
};

export async function obtenerPersonaMinimaPorIdentificacion(
  db: LibSQLDatabase<typeof esquema>,
  identificacion: string
): Promise<PersonaMinima | undefined> {
  const resultado = await db
    .select({
      id: esquema.personas.id,
      nombres: esquema.personas.nombres,
      apellidos: esquema.personas.apellidos,
      identificacion: esquema.personas.identificacion,
    })
    .from(esquema.personas)
    .where(condicionMismaIdentificacion(identificacion))
    .orderBy(ordenCoincidenciaExactaPrimero(identificacion))
    .limit(1);
  return resultado[0];
}

export async function crearPersona(
  db: ConexionDb,
  datos: DatosNuevaPersona
): Promise<FilaPersona> {
  const [persona] = await db
    .insert(esquema.personas)
    .values(datos)
    .returning()
    .all();
  return persona;
}

export async function actualizarPersona(
  db: LibSQLDatabase<typeof esquema>,
  id: number,
  datos: Partial<DatosNuevaPersona>
): Promise<FilaPersona | undefined> {
  const [persona] = await db
    .update(esquema.personas)
    .set(datos)
    .where(eq(esquema.personas.id, id))
    .returning()
    .all();
  return persona;
}
