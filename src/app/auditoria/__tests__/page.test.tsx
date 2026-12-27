// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Header } from "@/components/layout/Header";
import { EncabezadoShellProvider } from "@/contextos/EncabezadoShellContext";
import { elegirOpcion } from "../../../../test/elegir-opcion";
import Auditoria from "../page";

vi.mock("next/navigation", () => ({ usePathname: () => "/auditoria" }));

function renderizarAuditoria() {
  return render(
    <EncabezadoShellProvider>
      <Header menuAbierto={false} onAbrirMenu={() => {}} />
      <Auditoria />
    </EncabezadoShellProvider>
  );
}

const { sesion, datos, claveSwr } = vi.hoisted(() => ({
  sesion: {
    usuario: { nivel: 1 } as { nivel: number } | null,
    cargando: false,
  },
  datos: { registros: [] as unknown[], total: undefined as number | undefined },
  claveSwr: { valor: "" },
}));

vi.mock("@/hooks/useSesion", () => ({
  useSesion: () => ({ usuario: sesion.usuario, cargando: sesion.cargando }),
}));

vi.mock("swr", () => ({
  default: (clave: string) => {
    claveSwr.valor = clave;
    const parametros = new URL(clave ?? "/", "http://localhost").searchParams;
    return {
      data: {
        datos: datos.registros,
        total: datos.total ?? datos.registros.length,
        pagina: Number(parametros.get("pagina")),
        limite: Number(parametros.get("limite")),
      },
      isLoading: false,
      error: undefined,
      mutate: vi.fn(),
    };
  },
}));

const registro = (sobrescribir: Record<string, unknown> = {}) => ({
  id: 1,
  usuarioId: 1,
  usuarioEmail: "pais@mep.go.cr",
  tabla: "usuarios",
  registroId: 7,
  accion: "actualizar",
  datosAnteriores: JSON.stringify({ nombre: "Ana", activo: true }),
  datosNuevos: JSON.stringify({ nombre: "Ana María", activo: true }),
  createdAt: "2026-03-05T14:30:00.000Z",
  ...sobrescribir,
});

beforeEach(() => {
  sesion.usuario = { nivel: 1 };
  sesion.cargando = false;
  datos.registros = [registro()];
  datos.total = undefined;
});

describe("Auditoría", () => {
  it("no muestra 'Acceso restringido' mientras la sesión carga", () => {
    sesion.usuario = null;
    sesion.cargando = true;

    render(<Auditoria />);

    expect(screen.queryByText("Acceso restringido")).not.toBeInTheDocument();
  });

  it("muestra 'Acceso restringido' cuando la sesión terminó sin usuario", () => {
    sesion.usuario = null;

    render(<Auditoria />);

    expect(screen.getByText("Acceso restringido")).toBeInTheDocument();
  });

  it.each([1, 2, 3, 4])("muestra la auditoría dentro del ámbito al nivel %i", (nivel) => {
    sesion.usuario = { nivel };

    renderizarAuditoria();

    expect(screen.queryByText("Acceso restringido")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Auditoría" })).toBeInTheDocument();
    expect(screen.getByText("Muestra los cambios registrados dentro de su ámbito.")).toBeInTheDocument();
    expect(screen.getByText("pais@mep.go.cr")).toBeInTheDocument();
  });

  it("muestra la acción y la tabla con etiquetas legibles", () => {
    datos.registros = [registro({ accion: "agregar_estudiante", tabla: "acta_estudiantes" })];

    render(<Auditoria />);

    const fila = screen.getByText("pais@mep.go.cr").closest("tr")!;
    expect(within(fila).getByText("Agregó estudiante")).toBeInTheDocument();
    expect(within(fila).getByText("Estudiantes del acta")).toBeInTheDocument();
  });

  it("no falla al abrir el detalle si los datos no son JSON válido", async () => {
    datos.registros = [registro({ datosAnteriores: "{roto", datosNuevos: null })];

    render(<Auditoria />);
    await userEvent.click(screen.getByText("pais@mep.go.cr"));

    expect(await screen.findByText("{roto")).toBeInTheDocument();
  });

  it("compara campo por campo antes y después", async () => {
    render(<Auditoria />);
    await userEvent.click(screen.getByText("pais@mep.go.cr"));

    const tabla = await screen.findByRole("table", { name: "Comparación de datos" });
    expect(within(tabla).getByText("nombre")).toBeInTheDocument();
    expect(within(tabla).getByText("Ana María")).toBeInTheDocument();
  });

  const parametros = () => new URL(claveSwr.valor, "http://localhost").searchParams;

  it("ofrece todas las tablas y acciones aunque no estén en la página visible", async () => {
    render(<Auditoria />);
    await elegirOpcion("Tabla", "Escuelas");
    await elegirOpcion("Acción", "Desactivó");

    expect(parametros().get("tabla")).toBe("escuelas");
    expect(parametros().get("accion")).toBe("desactivar");
  });

  it("recorre el historial por páginas y vuelve a la primera al filtrar u ordenar", async () => {
    datos.total = 150;
    render(<Auditoria />);
    expect(screen.getByText(/de 150 registros/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /siguiente/i }));
    expect(parametros().get("pagina")).toBe("2");

    await elegirOpcion("Acción", "Creó");
    expect(parametros().get("pagina")).toBe("1");

    await userEvent.click(screen.getByRole("button", { name: /siguiente/i }));
    await userEvent.click(screen.getByRole("button", { name: "Usuario" }));
    expect(parametros().get("pagina")).toBe("1");
    expect(parametros().get("orden")).toBe("usuarioEmail");
  });

  it("distingue un historial vacío de un filtro sin resultados", async () => {
    datos.registros = [];
    const { unmount } = render(<Auditoria />);
    expect(screen.getByText("Sin registros de auditoría")).toBeInTheDocument();
    unmount();

    datos.registros = [registro()];
    render(<Auditoria />);
    datos.registros = [];
    await elegirOpcion("Acción", "Creó");
    expect(screen.getByText("Sin resultados para los filtros")).toBeInTheDocument();
  });
});
