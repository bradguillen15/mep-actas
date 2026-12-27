import { auth } from "./auth.config";
import type { SesionUsuario } from "./tipos";
import type { NivelRol } from "./tipos";
import { clienteDb } from "@/db/cliente";
import { estaUsuarioActivo } from "@/server/repositorios/usuarios.repositorio";

export async function obtenerSesion(): Promise<SesionUsuario | null> {
  const sesion = await auth();

  if (!sesion?.user) return null;

  const usuario = sesion.user as unknown as Record<string, unknown>;

  const usuarioId = Number(usuario.usuarioId);

  if (!(await estaUsuarioActivo(clienteDb(), usuarioId))) return null;

  return {
    usuarioId,
    email: String(usuario.email),
    rolId: Number(usuario.rolId),
    nivel: Number(usuario.nivel) as NivelRol,
    funcionarioId: Number(usuario.funcionarioId),
    escuelaId:
      usuario.escuelaId !== undefined ? Number(usuario.escuelaId) : undefined,
    regionId:
      usuario.regionId !== undefined ? Number(usuario.regionId) : undefined,
  };
}
