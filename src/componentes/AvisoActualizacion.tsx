import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { recargarPagina, vigilarActualizaciones } from '@/lib/actualizacion';
import { IconoDe, ICONOS } from '@/lib/iconos';
import { radio, tema } from '@/lib/tema';

/**
 * Franja arriba que avisa de que hay una versión nueva de la app y ofrece
 * recargar. No recarga sola: podrías estar a mitad de dibujar el test del
 * borracho. Sólo en web; en un build nativo no existe service worker.
 */
export function AvisoActualizacion() {
  const insets = useSafeAreaInsets();
  const [hayNueva, setHayNueva] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
    return vigilarActualizaciones(() => setHayNueva(true), {
      serviceWorker: (navigator as unknown as { serviceWorker?: never }).serviceWorker,
      documento: typeof document === 'undefined' ? undefined : (document as never),
    });
  }, []);

  if (!hayNueva) return null;

  return (
    <View style={[estilos.contenedor, { top: insets.top + 8 }]} pointerEvents="box-none">
      <View style={estilos.franja} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <IconoDe spec={ICONOS.gota} size={18} color={tema.acento} />
        <Text style={estilos.texto}>Hay una versión nueva de Gotita</Text>
        <Pressable
          onPress={recargarPagina}
          accessibilityRole="button"
          accessibilityLabel="Actualizar la app"
          style={({ pressed }) => [estilos.actualizar, pressed && estilos.pulsado]}>
          <Text style={estilos.actualizarTexto}>Actualizar</Text>
        </Pressable>
        <Pressable
          onPress={() => setHayNueva(false)}
          accessibilityRole="button"
          accessibilityLabel="Ahora no"
          hitSlop={8}>
          <Text style={estilos.luego}>Luego</Text>
        </Pressable>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { position: 'absolute', left: 12, right: 12, zIndex: 1000, alignItems: 'center' },
  franja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 420,
    backgroundColor: tema.tarjeta,
    borderWidth: 1,
    borderColor: tema.acento,
    borderRadius: radio.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  texto: { color: tema.texto, fontSize: 14, fontWeight: '600', flex: 1 },
  actualizar: { backgroundColor: tema.acento, borderRadius: radio.sm, paddingVertical: 7, paddingHorizontal: 12 },
  actualizarTexto: { color: '#04121C', fontSize: 14, fontWeight: '800' },
  luego: { color: tema.textoTenue, fontSize: 13, fontWeight: '600' },
  pulsado: { opacity: 0.7 },
});
