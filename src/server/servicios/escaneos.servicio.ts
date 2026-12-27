import type { Auditor } from "./auditoria.servicio";
import type {
  FilaEscaneo,
  ResumenTomo,
} from "../repositorios/escaneos.repositorio";
import { construirClave } from "../almacenamiento/r2.util";
import type { AlmacenamientoEscaneos } from "../almacenamiento/puerto";
import { tipoContenidoDeExtension } from "@/lib/escaneos";
import type { SesionUsuario } from "@/server/auth/tipos";
import { derivarAmbitoConsulta, type AmbitoConsulta } from "@/server/auth/ambito";
import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from "@/server/errores";

export type FiltrosEscaneos = { escuelaId?: number; tomo?: number };

export type DatosFolio = {
  escuelaId: number;
  numeroTomo: number;
  numeroFolio: number;
  formato: string;
};

export interface RepositorioEscaneos {
  listarEscaneos: (
    filtros: FiltrosEscaneos,
    ambito: AmbitoConsulta
  ) => Promise<FilaEscaneo[]>;
  listarResumenTomos: (
    escuelaId: number,
    ambito: AmbitoConsulta
  ) => Promise<ResumenTomo[]>;
  obtenerEscaneoPorId: (
    id: number,
    ambito: AmbitoConsulta
  ) => Promise<FilaEscaneo | undefined>;
  obtenerEscaneoPorEscuelaTomoFolio: (
    escuelaId: number,
    numeroTomo: number,
    numeroFolio: number
  ) => Promise<FilaEscaneo | undefined>;
  crearEscaneo: (datos: {
    escuelaId: number;
    numeroTomo: number;
    numeroFolio: number;
    url: string;
    formato: string;
    uploadedBy: number;
  }) => Promise<FilaEscaneo>;
  actualizarArchivoEscaneo: (
    id: number,
    archivo: { url: string; formato: string; uploadedBy: number }
  ) => Promise<FilaEscaneo | undefined>;
  eliminarEscaneo: (id: number) => Promise<FilaEscaneo | undefined>;
}

export interface ServicioEscaneos {
  listarEscaneos: (
    filtros: FiltrosEscaneos,
    ambito: AmbitoConsulta
  ) => Promise<FilaEscaneo[]>;
  listarResumenTomos: (
    escuelaId: number,
    ambito: AmbitoConsulta
  ) => Promise<ResumenTomo[]>;
  listarConUrlLectura: (
    filtros: FiltrosEscaneos,
    ambito: AmbitoConsulta
  ) => Promise<(FilaEscaneo & { urlLectura: string })[]>;
  obtenerEscaneoPorId: (
    id: number,
    ambito: AmbitoConsulta
  ) => Promise<FilaEscaneo | undefined>;
  prepararSubida: (
    datos: DatosFolio
  ) => Promise<{ urlSubida: string; clave: string }>;
  confirmarSubida: (
    datos: DatosFolio,
    sesion: SesionUsuario
  ) => Promise<FilaEscaneo>;
  generarUrlLectura: (
    id: number,
    ambito: AmbitoConsulta
  ) => Promise<string | undefined>;
  eliminarEscaneo: (
    id: number,
    sesion: SesionUsuario
  ) => Promise<FilaEscaneo | undefined>;
}

const EXTENSIONES_PERMITIDAS = ["jpg", "jpeg", "png", "pdf"];

function resolverArchivoDeFolio(datos: DatosFolio) {
  const extension = String(datos.formato).toLowerCase();
  if (!EXTENSIONES_PERMITIDAS.includes(extension)) {
    throw new ErrorValidacion(
      `Formato no permitido: ${datos.formato}. Use: ${EXTENSIONES_PERMITIDAS.join(", ")}`
    );
  }

  const { escuelaId, numeroTomo, numeroFolio } = datos;
  if (![escuelaId, numeroTomo, numeroFolio].every((n) => Number.isInteger(n) && n > 0)) {
    throw new ErrorValidacion(
      "La escuela, el tomo y el folio deben ser números enteros mayores a 0"
    );
  }

  return { extension, clave: construirClave(escuelaId, numeroTomo, numeroFolio, extension) };
}

function errorFolioConArchivo({ numeroTomo, numeroFolio }: DatosFolio) {
  return new ErrorConflicto(
    `El folio ${numeroFolio} del tomo ${numeroTomo} ya tiene un archivo. Revise los números de tomo y folio.`
  );
}

export function crearServicioEscaneos(
  repositorio: RepositorioEscaneos,
  auditor: Auditor,
  almacenamiento: AlmacenamientoEscaneos
): ServicioEscaneos {
  return {
    async listarEscaneos(filtros, ambito) {
      return repositorio.listarEscaneos(filtros, ambito);
    },

    async listarResumenTomos(escuelaId, ambito) {
      return repositorio.listarResumenTomos(escuelaId, ambito);
    },

    async listarConUrlLectura(filtros, ambito) {
      const escaneos = await repositorio.listarEscaneos(filtros, ambito);
      return Promise.all(
        escaneos.map(async (escaneo) => ({
          ...escaneo,
          urlLectura: await almacenamiento.generarUrlLectura(escaneo.url),
        }))
      );
    },

    async obtenerEscaneoPorId(id, ambito) {
      return repositorio.obtenerEscaneoPorId(id, ambito);
    },

    async prepararSubida(datos) {
      const { clave, extension } = resolverArchivoDeFolio(datos);

      const existente = await repositorio.obtenerEscaneoPorEscuelaTomoFolio(
        datos.escuelaId,
        datos.numeroTomo,
        datos.numeroFolio
      );
      if (existente && (await almacenamiento.existeArchivo(existente.url))) {
        throw errorFolioConArchivo(datos);
      }

      const urlSubida = await almacenamiento.generarUrlSubida(
        clave,
        tipoContenidoDeExtension(extension)
      );

      return { urlSubida, clave };
    },

    async confirmarSubida(datos, sesion) {
      const { clave, extension } = resolverArchivoDeFolio(datos);

      if (!(await almacenamiento.existeArchivo(clave))) {
        throw new ErrorValidacion(
          "El archivo del folio no terminó de subirse. Intente de nuevo."
        );
      }

      const existente = await repositorio.obtenerEscaneoPorEscuelaTomoFolio(
        datos.escuelaId,
        datos.numeroTomo,
        datos.numeroFolio
      );
      if (existente?.url === clave) return existente;
      if (existente && (await almacenamiento.existeArchivo(existente.url))) {
        throw errorFolioConArchivo(datos);
      }

      const archivo = {
        url: clave,
        formato: extension,
        uploadedBy: sesion.usuarioId,
      };
      const escaneo = existente
        ? await repositorio.actualizarArchivoEscaneo(existente.id, archivo)
        : await repositorio.crearEscaneo({
            escuelaId: datos.escuelaId,
            numeroTomo: datos.numeroTomo,
            numeroFolio: datos.numeroFolio,
            ...archivo,
          });
      if (!escaneo) throw new ErrorNoEncontrado("Escaneo no encontrado");

      await auditor({
        usuarioId: sesion.usuarioId,
        tabla: "escaneos",
        registroId: escaneo.id,
        accion: "subir",
        escuelaId: escaneo.escuelaId,
        datosAnteriores: existente ? JSON.stringify(existente) : null,
        datosNuevos: JSON.stringify(escaneo),
      });

      return escaneo;
    },

    async generarUrlLectura(id, ambito) {
      const escaneo = await repositorio.obtenerEscaneoPorId(id, ambito);
      if (!escaneo) return undefined;

      return almacenamiento.generarUrlLectura(escaneo.url);
    },

    async eliminarEscaneo(id, sesion) {
      const existente = await repositorio.obtenerEscaneoPorId(
        id,
        derivarAmbitoConsulta(sesion)
      );
      if (!existente) throw new ErrorNoEncontrado("Escaneo no encontrado");

      const escaneo = await repositorio.eliminarEscaneo(id);

      if (escaneo) {
        await auditor({
          usuarioId: sesion.usuarioId,
          tabla: "escaneos",
          registroId: escaneo.id,
          accion: "eliminar",
          escuelaId: existente.escuelaId,
          datosAnteriores: JSON.stringify(escaneo),
          datosNuevos: null,
        });
      }

      return escaneo;
    },
  };
}
