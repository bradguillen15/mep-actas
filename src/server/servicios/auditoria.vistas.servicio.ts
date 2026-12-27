import type {
  FilaAuditoriaLista,
  FiltrosAuditoria,
} from "@/server/repositorios/auditoria.repositorio";
import type { AmbitoConsulta } from "@/server/auth/ambito";
import { LIMITE_PAGINA_POR_DEFECTO } from "@/lib/paginacion";

type RepositorioAuditoria = {
  listarAuditoria: (
    filtros: FiltrosAuditoria,
    ambito: AmbitoConsulta
  ) => Promise<FilaAuditoriaLista[]>;
  contarAuditoria: (
    filtros: FiltrosAuditoria,
    ambito: AmbitoConsulta
  ) => Promise<number>;
};

export type PaginaAuditoria = {
  datos: FilaAuditoriaLista[];
  total: number;
  pagina: number;
  limite: number;
};

export type ServicioAuditoria = {
  listar: (
    filtros: FiltrosAuditoria,
    ambito: AmbitoConsulta
  ) => Promise<PaginaAuditoria>;
};

export function crearServicioAuditoria(
  repositorio: RepositorioAuditoria
): ServicioAuditoria {
  return {
    async listar(filtros, ambito) {
      const pagina = filtros.pagina ?? 1;
      const limite = filtros.limite ?? LIMITE_PAGINA_POR_DEFECTO;
      const [datos, total] = await Promise.all([
        repositorio.listarAuditoria({ ...filtros, pagina, limite }, ambito),
        repositorio.contarAuditoria(filtros, ambito),
      ]);
      return { datos, total, pagina, limite };
    },
  };
}
