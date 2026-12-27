export function quitarSeparadores(identificacion: string): string {
  return identificacion.replace(/[\s-]/g, "");
}
