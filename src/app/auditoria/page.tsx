"use client";

import { useState } from "react";
import useSWR from "swr";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { ChevronRight, ShieldAlert } from "lucide-react";
import {
  Alerta,
  Badge,
  Boton,
  EncabezadoPagina,
  EstadoVacio,
  Esqueleto,
  ListaDefiniciones,
  Modal,
  Paginacion,
  Selector,
  Tabla,
} from "@/components/ui";
import { obtenerJsonEstricto } from "@/lib/api-cliente";
import {
  OPCIONES_ACCION,
  OPCIONES_TABLA,
  analizarJsonSeguro,
  compararDatos,
  esObjetoPlano,
  etiquetaAccion,
  etiquetaTabla,
  varianteAccion,
} from "@/lib/auditoria";
import { formatearFechaCompleta, formatearFechaCorta } from "@/lib/formato-fecha";
import { LIMITE_PAGINA_POR_DEFECTO } from "@/lib/paginacion";
import { cn } from "@/lib/utils";
import { useSesion } from "@/hooks/useSesion";
import { useValorRetenido } from "@/hooks/useValorRetenido";

interface RegistroAuditoria {
  id: number;
  usuarioId: number;
  usuarioEmail: string;
  tabla: string;
  registroId: number;
  accion: string;
  datosAnteriores: string | null;
  datosNuevos: string | null;
  createdAt: string;
}

interface PaginaAuditoria {
  datos: RegistroAuditoria[];
  total: number;
  pagina: number;
  limite: number;
}

const insigniaAccion = (accion: string) => (
  <Badge variante={varianteAccion(accion)}>{etiquetaAccion(accion)}</Badge>
);

const fechaCorta = (valor: string) => (
  <time
    dateTime={valor}
    title={formatearFechaCompleta(valor)}
    className="tabular-nums"
  >
    {formatearFechaCorta(valor)}
  </time>
);

const columnas: ColumnDef<RegistroAuditoria>[] = [
  { header: "Usuario", accessorKey: "usuarioEmail", enableSorting: true },
  {
    header: "Acción",
    accessorKey: "accion",
    enableSorting: true,
    cell: ({ getValue }) => insigniaAccion(getValue() as string),
  },
  {
    header: "Tabla",
    accessorKey: "tabla",
    enableSorting: true,
    cell: ({ getValue }) => etiquetaTabla(getValue() as string),
  },
  {
    header: "ID registro",
    accessorKey: "registroId",
    enableSorting: true,
    meta: { className: "tabular-nums" },
  },
  {
    header: "Fecha",
    accessorKey: "createdAt",
    enableSorting: true,
    cell: ({ getValue }) => fechaCorta(getValue() as string),
  },
  {
    id: "detalle",
    header: "",
    enableSorting: false,
    meta: { className: "w-10" },
    cell: () => <ChevronRight aria-hidden className="size-4 text-texto-suave" />,
  },
];

function DatosCrudos({ titulo, valor }: { titulo: string; valor: unknown }) {
  const texto = typeof valor === "string" ? valor : JSON.stringify(valor, null, 2);
  return (
    <div>
      <p className="text-xs font-medium text-texto-suave">{titulo}</p>
      <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-superficie p-3 text-xs text-texto">
        {texto}
      </pre>
    </div>
  );
}

function DetalleDatos({ registro }: { registro: RegistroAuditoria }) {
  const anteriores = analizarJsonSeguro(registro.datosAnteriores);
  const nuevos = analizarJsonSeguro(registro.datosNuevos);

  if (anteriores === null && nuevos === null) return null;

  const comparables =
    (anteriores === null || esObjetoPlano(anteriores)) &&
    (nuevos === null || esObjetoPlano(nuevos));

  if (!comparables) {
    return (
      <div className="flex flex-col gap-4">
        {anteriores !== null && <DatosCrudos titulo="Datos anteriores" valor={anteriores} />}
        {nuevos !== null && <DatosCrudos titulo="Datos nuevos" valor={nuevos} />}
      </div>
    );
  }

  const filas = compararDatos(
    anteriores as Record<string, unknown> | null,
    nuevos as Record<string, unknown> | null
  );

  return (
    <div className="max-h-72 overflow-auto rounded-lg border border-borde">
      <table aria-label="Comparación de datos" className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-superficie text-texto-suave">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Campo</th>
            <th scope="col" className="px-3 py-2 font-medium">Antes</th>
            <th scope="col" className="px-3 py-2 font-medium">Después</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr
              key={fila.campo}
              className={cn(
                "border-t border-borde",
                fila.estado === "cambiado" && "bg-acento/10"
              )}
            >
              <th scope="row" className="px-3 py-2 font-medium text-texto">
                {fila.campo}
              </th>
              <td
                className={cn(
                  "break-all px-3 py-2 text-texto",
                  fila.estado === "removido" && "text-error line-through"
                )}
              >
                {fila.antes ?? "—"}
              </td>
              <td
                className={cn(
                  "break-all px-3 py-2 text-texto",
                  fila.estado === "agregado" && "text-exito"
                )}
              >
                {fila.despues ?? "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Auditoria() {
  const { usuario, cargando: cargandoSesion } = useSesion();
  const [seleccionado, setSeleccionado] = useState<RegistroAuditoria | null>(null);
  const [filtroAccion, setFiltroAccion] = useState("");
  const [filtroTabla, setFiltroTabla] = useState("");
  const [orden, setOrden] = useState<SortingState>([]);
  const [pagina, setPagina] = useState(1);
  const [limite, setLimite] = useState<number>(LIMITE_PAGINA_POR_DEFECTO);
  const registroDetalle = useValorRetenido(seleccionado);

  const autorizado = usuario !== null;

  const parametros = new URLSearchParams({
    pagina: String(pagina),
    limite: String(limite),
  });
  if (filtroAccion) parametros.set("accion", filtroAccion);
  if (filtroTabla) parametros.set("tabla", filtroTabla);
  const [ordenActual] = orden;
  if (ordenActual) {
    parametros.set("orden", ordenActual.id);
    parametros.set("direccion", ordenActual.desc ? "desc" : "asc");
  }

  const { data: respuesta, isLoading, error, mutate } = useSWR<PaginaAuditoria>(
    autorizado ? `/api/auditoria?${parametros.toString()}` : null,
    obtenerJsonEstricto,
    { keepPreviousData: true }
  );

  if (cargandoSesion) {
    return (
      <div className="flex flex-col gap-6" role="status" aria-label="Cargando">
        <Esqueleto className="h-8 w-48" />
        <Esqueleto className="h-64 w-full" />
      </div>
    );
  }

  if (!autorizado) {
    return (
      <EstadoVacio
        mensaje="Acceso restringido"
        descripcion="Inicie sesión para ver la auditoría."
        icono={<ShieldAlert className="size-6" />}
      />
    );
  }

  const lista = respuesta?.datos ?? [];
  const cargaInicial = isLoading && !respuesta;
  const hayFiltros = filtroAccion !== "" || filtroTabla !== "";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <EncabezadoPagina
        titulo="Auditoría"
        descripcion="Muestra los cambios registrados dentro de su ámbito."
      />

      {error && (
        <Alerta variante="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>No se pudo cargar la auditoría.</span>
            <Boton variante="secundario" tamano="sm" onClick={() => mutate()}>
              Reintentar
            </Boton>
          </div>
        </Alerta>
      )}

      {(lista.length > 0 || hayFiltros) && (
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-end">
          <Selector
            label="Acción"
            opciones={[{ valor: "", etiqueta: "Todas" }, ...OPCIONES_ACCION]}
            value={filtroAccion}
            onChange={(e) => {
              setFiltroAccion(e.target.value);
              setPagina(1);
            }}
            className="w-full sm:w-56"
          />
          <Selector
            label="Tabla"
            opciones={[{ valor: "", etiqueta: "Todas" }, ...OPCIONES_TABLA]}
            value={filtroTabla}
            onChange={(e) => {
              setFiltroTabla(e.target.value);
              setPagina(1);
            }}
            className="w-full sm:w-56"
          />
        </div>
      )}

      {!error && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-borde bg-white">
          <Tabla
            columnas={columnas}
            datos={lista}
            cargando={cargaInicial}
            onFilaClick={setSeleccionado}
            paginacion={false}
            indiceInicio={respuesta ? (respuesta.pagina - 1) * respuesta.limite : 0}
            orden={orden}
            onOrdenChange={(nuevoOrden) => {
              setOrden(nuevoOrden);
              setPagina(1);
            }}
            className="rounded-none border-0"
            vacio={
              <EstadoVacio
                mensaje={
                  hayFiltros
                    ? "Sin resultados para los filtros"
                    : "Sin registros de auditoría"
                }
                descripcion={
                  hayFiltros
                    ? "Pruebe con otra acción o tabla."
                    : "Aún no hay cambios registrados en el sistema."
                }
              />
            }
          />
          {respuesta && lista.length > 0 && (
            <div className="shrink-0">
              <Paginacion
                pagina={respuesta.pagina}
                totalPaginas={Math.max(1, Math.ceil(respuesta.total / respuesta.limite))}
                totalRegistros={respuesta.total}
                limite={respuesta.limite}
                registrosEnPagina={lista.length}
                onChange={setPagina}
                onLimiteChange={(nuevoLimite) => {
                  setLimite(nuevoLimite);
                  setPagina(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      <Modal
        abierto={seleccionado !== null}
        onCerrar={() => setSeleccionado(null)}
        titulo="Detalle de auditoría"
        tamano="xl"
      >
        {registroDetalle && (
          <div className="flex flex-col gap-6">
            <ListaDefiniciones
              elementos={[
                { etiqueta: "Usuario", valor: registroDetalle.usuarioEmail },
                { etiqueta: "Acción", valor: insigniaAccion(registroDetalle.accion) },
                { etiqueta: "Tabla", valor: etiquetaTabla(registroDetalle.tabla) },
                {
                  etiqueta: "ID de registro",
                  valor: <span className="tabular-nums">{registroDetalle.registroId}</span>,
                },
                { etiqueta: "Fecha", valor: fechaCorta(registroDetalle.createdAt) },
              ]}
            />
            <DetalleDatos registro={registroDetalle} />
          </div>
        )}
      </Modal>
    </div>
  );
}
