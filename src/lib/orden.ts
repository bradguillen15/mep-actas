export type DireccionOrden = "asc" | "desc";

export interface Orden<Columna extends string> {
  columna: Columna;
  direccion: DireccionOrden;
}

export function leerOrden<Columna extends string>(
  parametros: URLSearchParams,
  columnasPermitidas: readonly Columna[]
): Orden<Columna> | undefined {
  const columna = columnasPermitidas.find(
    (permitida) => permitida === parametros.get("orden")
  );
  if (!columna) return undefined;
  return {
    columna,
    direccion: parametros.get("direccion") === "desc" ? "desc" : "asc",
  };
}
