import { NextResponse, NextRequest } from "next/server";
import { hashSync } from "bcryptjs";
import { crearServicioUsuariosDesdeDb } from "@/server/servicios/usuarios.fabrica";
import { derivarAmbitoConsulta } from "@/server/auth/ambito";
import { clienteDb } from "@/db/cliente";
import { obtenerSesion } from "@/server/auth/sesion.servicio";
import { verificarRol } from "@/server/auth/autorizacion.servicio";
import {
  responderErrorDeRecurso,
  respuestaNoAutorizada,
} from "@/server/http/respuestas";
import { validarPassword } from "@/server/auth/politica-password";

const db = clienteDb();

export async function GET() {
  const sesion = await obtenerSesion();
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const verificacion = verificarRol(sesion, 3);
  if (!verificacion.autorizado) {
    return respuestaNoAutorizada(verificacion);
  }

  const servicio = crearServicioUsuariosDesdeDb(db);

  const usuarios = await servicio.listar(derivarAmbitoConsulta(sesion));
  return NextResponse.json(usuarios);
}

export async function POST(request: NextRequest) {
  const sesion = await obtenerSesion();
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const verificacion = verificarRol(sesion, 3);
  if (!verificacion.autorizado) {
    return respuestaNoAutorizada(verificacion);
  }

  const json = await request.json();

  const errorPassword = validarPassword(json.password ?? "");
  if (errorPassword) {
    return NextResponse.json({ error: errorPassword }, { status: 400 });
  }

  const passwordHash = hashSync(json.password, 10);

  const servicio = crearServicioUsuariosDesdeDb(db);

  try {
    const usuario = await servicio.crear(
      {
        funcionarioId: json.funcionarioId,
        rolId: json.rolId,
        email: json.email,
        passwordHash,
      },
      sesion
    );
    const { passwordHash: _hash, ...visible } = usuario;
    return NextResponse.json(visible, { status: 201 });
  } catch (error) {
    return responderErrorDeRecurso(
      error,
      error instanceof Error ? error.message : "Usuario no encontrado"
    );
  }
}
