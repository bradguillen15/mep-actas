import { LIMITE_PAGINA_POR_DEFECTO } from "@/lib/paginacion";

export const LIMITE_GRADUACIONES_POR_PAGINA = LIMITE_PAGINA_POR_DEFECTO;

export const COLUMNAS_ORDEN_GRADUACIONES = [
  "nombreCompleto",
  "identificacion",
  "escuela",
  "tipoActa",
  "fecha",
  "numeroCertificado",
] as const;
export type ColumnaOrdenGraduaciones = (typeof COLUMNAS_ORDEN_GRADUACIONES)[number];
