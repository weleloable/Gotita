import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import type { CategoriaInfo } from '@/lib/categorias';
import { filasDeClasificacion } from '@/lib/clasificacion';
import { IconoDe, ICONOS } from '@/lib/iconos';
import { radio, tema } from '@/lib/tema';
import type { UsuarioViaje } from '@/lib/viajes';

/**
 * Clasificación de una categoría en formato tabla: una fila por persona, una
 * columna por evento (cabecera con su icono) y una última con el total de la
 * fila. Ordenada de mayor a menor total.
 *
 * El total suma los eventos de ESTA tabla, no los de las demás categorías:
 * en Bebidas suma cervezas, vinos, vermús y copazos, nunca cacas.
 */
export function TablaClasificacion({
  nombreCategoria,
  categoria,
  usuarios,
  userId,
}: {
  nombreCategoria: string;
  categoria: CategoriaInfo;
  usuarios: Record<string, UsuarioViaje>;
  userId: string;
}) {
  const eventos = Object.entries(categoria.eventos);
  const filas = filasDeClasificacion(
    usuarios,
    eventos.map(([clave]) => clave)
  );

  return (
    <View style={estilos.tabla} accessibilityLabel={`Clasificación de ${nombreCategoria}`}>
      <View style={estilos.cabeceraTabla}>
        <IconoDe spec={categoria.icono} size={16} color={tema.textoTenue} />
        <Text style={estilos.tituloTabla}>{nombreCategoria}</Text>
      </View>

      <View style={[estilos.fila, estilos.filaCabecera]}>
        <View style={estilos.celdaNombre} />
        {eventos.map(([clave, evento]) => (
          <View
            key={clave}
            style={estilos.celdaNumero}
            accessible
            accessibilityLabel={`Columna ${evento.nombre}`}>
            <IconoDe spec={evento.icono} size={18} color={tema.acento} />
          </View>
        ))}
        <View style={estilos.celdaNumero} accessible accessibilityLabel="Columna Total">
          <IconoDe spec={ICONOS.suma} size={18} color={tema.texto} />
        </View>
      </View>

      {filas.map((fila) => (
        <View key={fila.clave} style={estilos.fila}>
          <View style={estilos.celdaNombre}>
            <View style={estilos.avatarMini}>
              {fila.avatarUrl ? (
                <Image source={{ uri: fila.avatarUrl }} style={estilos.avatarMiniFoto} contentFit="cover" />
              ) : (
                <Text style={estilos.avatarMiniTexto}>
                  {(fila.nombre.trim()[0] || '?').toUpperCase()}
                </Text>
              )}
            </View>
            <Text
              style={[estilos.nombre, fila.clave === userId && estilos.nombreYo]}
              numberOfLines={1}>
              {fila.nombre}
            </Text>
          </View>
          {fila.cuentas.map((cuenta, i) => (
            <View key={eventos[i][0]} style={estilos.celdaNumero}>
              <Text style={estilos.numero}>{cuenta}</Text>
            </View>
          ))}
          <View style={estilos.celdaNumero}>
            <Text style={estilos.numeroTotal}>{fila.total}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  tabla: {
    backgroundColor: tema.fondoElevado,
    borderRadius: radio.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 14,
  },
  cabeceraTabla: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, paddingVertical: 6 },
  tituloTabla: { color: tema.textoTenue, fontSize: 14, fontWeight: '700' },

  fila: { flexDirection: 'row', alignItems: 'center', minHeight: 42 },
  filaCabecera: { borderBottomWidth: 1, borderBottomColor: tema.borde, minHeight: 36 },
  celdaNombre: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  celdaNumero: { width: 42, alignItems: 'center', justifyContent: 'center' },

  avatarMini: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: tema.tarjeta,
    borderWidth: 1,
    borderColor: tema.borde,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarMiniFoto: { width: '100%', height: '100%' },
  avatarMiniTexto: { color: tema.acento, fontSize: 12, fontWeight: '800' },
  nombre: { color: tema.texto, fontSize: 15, flexShrink: 1 },
  nombreYo: { fontWeight: '800', color: tema.acento },
  numero: { color: tema.texto, fontSize: 16, fontWeight: '600' },
  numeroTotal: { color: tema.texto, fontSize: 17, fontWeight: '800' },
});
