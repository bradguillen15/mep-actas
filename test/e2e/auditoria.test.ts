import { describe, it, expect, beforeAll } from "vitest";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import path from "path";
import * as esquema from "@/db/esquema";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { crearServicioAuditoria } from "@/server/servicios/auditoria.vistas.servicio";
import * as repositorio from "@/server/repositorios/auditoria.repositorio";

const DB_PATH = path.resolve(__dirname, "../../temp-e2e.db");
let db: LibSQLDatabase<typeof esquema>;

beforeAll(async () => {
  const client = createClient({ url: `file:${DB_PATH}` });
  db = drizzle(client, { schema: esquema }) as LibSQLDatabase<typeof esquema>;
});

function crearServicio() {
  return crearServicioAuditoria({
    listarAuditoria: (filtros, ambito) =>
      repositorio.listarAuditoria(db, filtros, ambito),
    contarAuditoria: (filtros, ambito) =>
      repositorio.contarAuditoria(db, filtros, ambito),
  });
}

describe("Auditoria e2e", () => {
  it("lista registros de auditoria", async () => {
    const servicio = crearServicio();

    const { datos: registros } = await servicio.listar({ limite: 10 }, { tipo: "pais" });
    expect(Array.isArray(registros)).toBe(true);
  });

  it("filtra por tabla", async () => {
    const servicio = crearServicio();

    const { datos: registros } = await servicio.listar({ tabla: "regiones" }, { tipo: "pais" });
    expect(Array.isArray(registros)).toBe(true);
  });

  it("filtra por accion", async () => {
    const servicio = crearServicio();

    const { datos: registros } = await servicio.listar({ accion: "crear" }, { tipo: "pais" });
    expect(Array.isArray(registros)).toBe(true);
  });

  it("incluye email del usuario en los resultados", async () => {
    const servicio = crearServicio();

    const { datos: registros } = await servicio.listar({ limite: 5 }, { tipo: "pais" });
    for (const r of registros) {
      expect(r.usuarioEmail).toBeDefined();
      expect(typeof r.usuarioEmail).toBe("string");
    }
  });

  it("recorre todo el historial por páginas sin repetir registros", async () => {
    const [usuario] = await db.select().from(esquema.usuarios).limit(1);
    const tabla = "prueba_paginacion";
    await db.insert(esquema.auditoria).values(
      Array.from({ length: 105 }, (_, i) => ({
        usuarioId: usuario.id,
        tabla,
        registroId: i + 1,
        accion: "crear",
        createdAt: "2026-01-01T00:00:00.000Z",
      }))
    );

    try {
      const servicio = crearServicio();
      const paginas = await Promise.all(
        [1, 2, 3].map((pagina) =>
          servicio.listar({ tabla, pagina, limite: 50 }, { tipo: "pais" })
        )
      );
      expect(paginas.map((pagina) => pagina.total)).toEqual([105, 105, 105]);
      const ids = paginas.flatMap((pagina) => pagina.datos.map((r) => r.registroId));
      expect(new Set(ids).size).toBe(105);
      expect(ids.at(-1)).toBe(1);
    } finally {
      await db.delete(esquema.auditoria).where(eq(esquema.auditoria.tabla, tabla));
    }
  });
});
