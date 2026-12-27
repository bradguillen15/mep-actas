export const OPCIONES_LIMITE_PAGINA = [20, 50, 100] as const;
export type LimitePagina = (typeof OPCIONES_LIMITE_PAGINA)[number];
export const LIMITE_PAGINA_POR_DEFECTO: LimitePagina = 20;
export const LIMITE_MAXIMO_PAGINA = Math.max(...OPCIONES_LIMITE_PAGINA);

export function leerEnteroPositivo(valor: string | null): number | undefined {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : undefined;
}
