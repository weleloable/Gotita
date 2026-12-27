import type { UsuarioViaje } from './viajes';

export type FilaClasificacion = {
  clave: string;
  nombre: string;
  avatarUrl: string | null;
  /** Una cuenta por evento, en el mismo orden que `clavesEventos`. */
  cuentas: number[];
  /** Suma de todas las columnas de la fila. */
  total: number;
};

/**
 * Filas de la tabla de una categoría: una por persona, con su cuenta en cada
 * evento y el total, ordenadas de mayor a menor total. Los empates se
 * resuelven por nombre para que el orden no baile entre recargas.
 */
export function filasDeClasificacion(
  usuarios: Record<string, UsuarioViaje>,
  clavesEventos: string[]
): FilaClasificacion[] {
  return Object.entries(usuarios ?? {})
    .map(([clave, usuario]) => {
      const cuentas = clavesEventos.map((claveEvento) => usuario.eventos?.[claveEvento] ?? 0);
      return {
        clave,
        nombre: usuario.nombre,
        avatarUrl: usuario.avatarUrl ?? null,
        cuentas,
        total: cuentas.reduce((suma, cuenta) => suma + cuenta, 0),
      };
    })
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
}
