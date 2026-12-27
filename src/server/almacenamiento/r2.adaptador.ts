import type { AlmacenamientoEscaneos } from "./puerto";
import { existeArchivo, generarUrlLectura, generarUrlSubida } from "./r2.util";

export function crearAlmacenamientoR2(): AlmacenamientoEscaneos {
  return {
    generarUrlLectura: (clave) => generarUrlLectura(clave),
    generarUrlSubida: (clave, tipoContenido) => generarUrlSubida(clave, tipoContenido),
    existeArchivo: (clave) => existeArchivo(clave),
  };
}
