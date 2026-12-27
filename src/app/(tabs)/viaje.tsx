import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvisoInstalar } from '@/componentes/AvisoInstalar';
import { DialogoBorrachera } from '@/componentes/DialogoBorrachera';
import { DialogoConfirmar } from '@/componentes/DialogoConfirmar';
import { TablaClasificacion } from '@/componentes/TablaClasificacion';
import { CATEGORIAS } from '@/lib/categorias';
import { useAuth } from '@/lib/auth';
import { compartirCodigo, copiarCodigo, copiarTexto } from '@/lib/compartir';
import { sePuedeRestar, textosDeConfirmacion } from '@/lib/confirmacion';
import { IconoDe, ICONOS, type IconoSpec } from '@/lib/iconos';
import { formatearFecha, promptNarrativaIA, textoClasificacion } from '@/lib/reporte';
import { radio, tema } from '@/lib/tema';
import { ConflictoDeConcurrencia, finalizarViaje, modificarEvento } from '@/lib/viajes';
import { useViajes } from '@/lib/viajesContext';
import type { TextosConfirmacion } from '@/lib/confirmacion';

/**
 * El viaje activo y sus contadores. Cambiar de viaje o gestionar la lista
 * completa vive en la pestaña "Mis viajes"; esta pantalla siempre muestra
 * el que esté marcado como activo en el contexto compartido.
 */
export default function PantallaViaje() {
  const { userId, nombreUsuario } = useAuth();
  const { viaje, viajes, cargando, error, setError, recargar, setViajes } = useViajes();
  const insets = useSafeAreaInsets();

  const [refrescando, setRefrescando] = useState(false);
  // Dos pestañas dentro de la pantalla: los contadores (Gotita) y las tablas
  // (Clasificación). Se entra siempre por los contadores, que es lo que se usa
  // a cada rato.
  const [pestana, setPestana] = useState<'gotita' | 'clasificacion'>('gotita');
  // Evento pendiente de confirmar al restar. null = no hay diálogo abierto.
  const [porRestar, setPorRestar] = useState<{ clave: string; cuenta: number } | null>(null);
  // Aviso corto tras copiar o compartir el código ("Código copiado"). null =
  // no hay nada que enseñar.
  const [avisoCodigo, setAvisoCodigo] = useState<string | null>(null);
  // Confirmación de "Finalizar viaje" (sólo el admin la ve). Reusa
  // DialogoConfirmar con unos textos propios, no los de restar un evento.
  const [porFinalizar, setPorFinalizar] = useState(false);
  // Bebida pendiente del test del borracho (dibujar una figura) antes de
  // sumarla. null = no hay diálogo abierto. Sólo las Bebidas pasan por aquí.
  const [porBeber, setPorBeber] = useState<{ clave: string; nombre: string } | null>(null);
  const [finalizando, setFinalizando] = useState(false);
  // Aviso corto tras copiar la clasificación o el prompt de IA.
  const [avisoReporte, setAvisoReporte] = useState<string | null>(null);
  const avisoReporteTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Las escrituras van en fila india: si pulsas 💩 cinco veces seguidas, cada
  // guardado espera al anterior en vez de leer todos la misma cuenta vieja.
  const cola = useRef<Promise<unknown>>(Promise.resolve());
  const scroll = useRef<ScrollView>(null);
  const avisoCodigoTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (avisoCodigoTimeout.current) clearTimeout(avisoCodigoTimeout.current);
      if (avisoReporteTimeout.current) clearTimeout(avisoReporteTimeout.current);
    };
  }, []);

  function mostrarAvisoCodigo(texto: string) {
    setAvisoCodigo(texto);
    if (avisoCodigoTimeout.current) clearTimeout(avisoCodigoTimeout.current);
    avisoCodigoTimeout.current = setTimeout(() => setAvisoCodigo(null), 2000);
  }

  async function alPulsarCodigo() {
    if (!viaje) return;
    await copiarCodigo(viaje.codigo);
    mostrarAvisoCodigo('Código copiado');
  }

  async function alCompartirCodigo() {
    if (!viaje) return;
    const resultado = await compartirCodigo(viaje.nombre, viaje.codigo);
    if (resultado === 'copiado') mostrarAvisoCodigo('Código copiado');
  }

  function mostrarAvisoReporte(texto: string) {
    setAvisoReporte(texto);
    if (avisoReporteTimeout.current) clearTimeout(avisoReporteTimeout.current);
    avisoReporteTimeout.current = setTimeout(() => setAvisoReporte(null), 2500);
  }

  async function alCopiarClasificacion() {
    if (!viaje) return;
    await copiarTexto(textoClasificacion(viaje));
    mostrarAvisoReporte('Clasificación copiada');
  }

  async function alCopiarPrompt() {
    if (!viaje) return;
    await copiarTexto(promptNarrativaIA(viaje));
    mostrarAvisoReporte('Prompt copiado: pégalo en tu IA favorita');
  }

  const textosFinalizar: TextosConfirmacion = {
    titulo: '¿Finalizar el viaje?',
    mensaje:
      'Nadie podrá sumar ni restar más, ni tú. La clasificación se queda fija y todos la seguirán viendo.',
    etiquetaConfirmar: 'Sí, finalizar',
    etiquetaCancelar: 'Cancelar',
    icono: ICONOS.trofeo,
  };

  function alPedirFinalizar() {
    setPorFinalizar(true);
  }

  async function alConfirmarFinalizar() {
    setPorFinalizar(false);
    if (!viaje) return;
    setFinalizando(true);
    try {
      const actualizado = await finalizarViaje(viaje.id);
      setViajes((previos) => previos.map((v) => (v.id === actualizado.id ? actualizado : v)));
      setError(null);
    } catch (e) {
      mostrarError(e instanceof Error ? e.message : 'No se ha podido finalizar el viaje.');
    } finally {
      setFinalizando(false);
    }
  }

  /** Sube al principio, que es donde vive el aviso de error. Sin esto, un
   * error al confirmar una resta (el − suele estar lejos del principio, al
   * final de una lista larga de categorías) no lo ve nadie: el diálogo se
   * cierra, no cambia ningún número visible, y parece que no ha pasado nada. */
  function mostrarError(mensaje: string) {
    setError(mensaje);
    scroll.current?.scrollTo({ y: 0, animated: true });
  }

  function alPulsar(claveEvento: string, delta: number) {
    if (!viaje) return;
    const viajeId = viaje.id;

    // Pintamos el número nuevo ya, sin esperar a la red. Esto es lo que hace
    // que se sienta como una app y no como un formulario.
    setViajes((previos) =>
      previos.map((v) => {
        if (v.id !== viajeId) return v;
        const usuario = v.usuarios[userId];
        if (!usuario) return v;
        const valor = Math.max(0, (usuario.eventos?.[claveEvento] ?? 0) + delta);
        return {
          ...v,
          usuarios: {
            ...v.usuarios,
            [userId]: { ...usuario, eventos: { ...usuario.eventos, [claveEvento]: valor } },
          },
        };
      })
    );

    const guardar = async () => {
      try {
        const actualizado = await modificarEvento(viajeId, userId, claveEvento, delta);
        setViajes((previos) => previos.map((v) => (v.id === viajeId ? actualizado : v)));
        setError(null);
      } catch (e) {
        mostrarError(e instanceof Error ? e.message : 'No se ha podido guardar.');
        await recargar(false); // Deshace lo pintado volviendo a lo que dice el servidor.
      }
    };
    cola.current = cola.current.then(guardar, guardar);
  }

  /** El − no resta: abre el diálogo. Restar de verdad es `alConfirmarResta`. */
  // Si el viaje activo cambia con el diálogo abierto (p.ej. desde la pestaña
  // "Mis viajes"), la resta caería en otro viaje. Se cierra y se empieza de
  // nuevo.
  useEffect(() => {
    setPorRestar(null);
    setPorBeber(null);
  }, [viaje?.id]);

  function alPedirResta(claveEvento: string, cuentaActual: number) {
    if (!sePuedeRestar(cuentaActual)) return;
    setPorRestar({ clave: claveEvento, cuenta: cuentaActual });
  }

  /**
   * Confirmar no aplica el delta a ciegas.
   *
   * No basta con comparar contra `viaje` (el estado local del cliente):
   * el escenario real que esto protege es que OTRO dispositivo haya sumado
   * entre que se abrió el diálogo y se confirmó, y el cliente local puede
   * llevar el mismo retraso que el diálogo. `modificarEvento` recibe el valor
   * que el diálogo prometió y lo comprueba contra lo que el servidor tenga en
   * el instante de escribir, no contra lo que hay pintado en pantalla.
   */
  function alConfirmarResta() {
    if (!porRestar) return;
    const { clave, cuenta } = porRestar;
    if (!viaje) {
      setPorRestar(null);
      return;
    }
    const viajeId = viaje.id;
    setPorRestar(null);

    // Optimista igual que alPulsar, pero desde el valor prometido por el
    // diálogo: si el cliente ya iba desfasado, esto puede pintar un número
    // que la respuesta del servidor corrija enseguida, en vez de aplicar el
    // delta sobre lo que haya en pantalla en ese instante.
    setViajes((previos) =>
      previos.map((v) => {
        if (v.id !== viajeId) return v;
        const usuario = v.usuarios[userId];
        if (!usuario) return v;
        return {
          ...v,
          usuarios: {
            ...v.usuarios,
            [userId]: {
              ...usuario,
              eventos: { ...usuario.eventos, [clave]: Math.max(0, cuenta - 1) },
            },
          },
        };
      })
    );

    const guardar = async () => {
      try {
        const actualizado = await modificarEvento(viajeId, userId, clave, -1, cuenta);
        setViajes((previos) => previos.map((v) => (v.id === viajeId ? actualizado : v)));
        setError(null);
      } catch (e) {
        if (e instanceof ConflictoDeConcurrencia) {
          mostrarError(
            `La cuenta cambió mientras confirmabas: ahora hay ${e.valorEnServidor}, no ${cuenta}. No se ha quitado nada, vuelve a intentarlo.`
          );
        } else {
          mostrarError(e instanceof Error ? e.message : 'No se ha podido guardar.');
        }
        await recargar(false); // Deshace lo pintado volviendo a lo que dice el servidor.
      }
    };
    cola.current = cola.current.then(guardar, guardar);
  }

  async function alRefrescar() {
    setRefrescando(true);
    await recargar();
    setRefrescando(false);
  }

  if (cargando) {
    return (
      <View style={estilos.centro}>
        <ActivityIndicator size="large" color={tema.acento} />
      </View>
    );
  }

  const misEventos = viaje?.usuarios?.[userId]?.eventos ?? {};

  /**
   * Un contador (icono, nombre, cuenta, − y +). `compacta` es para cuando
   * comparte fila con otro: nombre arriba y botones abajo, en vez de todo en
   * una línea, para que quepan dos en el ancho de la pantalla.
   */
  function tarjetaContador(
    nombreCategoria: string,
    clave: string,
    nombre: string,
    icono: IconoSpec,
    compacta: boolean
  ) {
    if (!viaje) return null;
    const cuenta = misEventos[clave] ?? 0;
    const botones = viaje.activo ? (
      <View style={estilos.botones}>
        <Pressable
          onPress={() => alPedirResta(clave, cuenta)}
          disabled={cuenta === 0}
          accessibilityRole="button"
          accessibilityLabel={`Quitar uno de ${nombre}`}
          style={({ pressed }) => [
            estilos.botonMenos,
            cuenta === 0 && estilos.botonDeshabilitado,
            pressed && estilos.pulsado,
          ]}
          hitSlop={6}>
          <Text style={estilos.botonMenosTexto}>−</Text>
        </Pressable>
        <Pressable
          onPress={() =>
            nombreCategoria === 'Bebidas' ? setPorBeber({ clave, nombre }) : alPulsar(clave, 1)
          }
          accessibilityRole="button"
          accessibilityLabel={`Sumar uno a ${nombre}`}
          style={({ pressed }) => [estilos.botonMas, pressed && estilos.pulsado]}>
          <Text style={estilos.botonMasTexto}>+</Text>
        </Pressable>
      </View>
    ) : null;
    // Viaje finalizado: sólo lectura para todos, admin incluido. La
    // clasificación se queda fija; no hay "sólo el admin puede seguir
    // sumando", nadie suma.

    if (compacta) {
      return (
        <View key={clave} style={[estilos.tarjeta, estilos.tarjetaCompacta]}>
          <View style={estilos.compactaCabecera}>
            <IconoDe spec={icono} size={18} color={tema.acento} />
            <Text style={estilos.tarjetaNombre} numberOfLines={1}>
              {nombre}
            </Text>
          </View>
          <View style={estilos.compactaPie}>
            <Text style={estilos.tarjetaCuenta}>{cuenta}</Text>
            {botones}
          </View>
        </View>
      );
    }
    return (
      <View key={clave} style={[estilos.tarjeta, estilos.tarjetaAncha]}>
        <View style={estilos.tarjetaIcono}>
          <IconoDe spec={icono} size={22} color={tema.acento} />
        </View>
        <View style={estilos.tarjetaTextos}>
          <Text style={estilos.tarjetaNombre}>{nombre}</Text>
          <Text style={estilos.tarjetaCuenta}>{cuenta}</Text>
        </View>
        {botones}
      </View>
    );
  }
  return (
    <ScrollView
      ref={scroll}
      testID="scroll-viaje"
      style={estilos.pantalla}
      contentContainerStyle={[
        estilos.contenido,
        { paddingTop: insets.top + 16, paddingBottom: 12 },
      ]}
      refreshControl={
        <RefreshControl refreshing={refrescando} onRefresh={alRefrescar} tintColor={tema.acento} />
      }>
      <View style={estilos.cabecera}>
        <View style={estilos.saludoFila}>
          <IconoDe spec={ICONOS.gota} size={16} color={tema.textoTenue} />
          <Text style={estilos.saludo}>Hola, {nombreUsuario.split(' ')[0] || 'tú'}</Text>
          {viaje && pestana === 'gotita' ? (
            <View style={estilos.filaCodigo}>
              <Pressable
                onPress={alPulsarCodigo}
                accessibilityRole="button"
                accessibilityLabel="Copiar código del viaje"
                hitSlop={8}>
                <Text style={avisoCodigo ? estilos.avisoCodigo : estilos.codigo}>
                  {avisoCodigo ?? `Código ${viaje.codigo}`}
                </Text>
              </Pressable>
              <Pressable
                onPress={alCompartirCodigo}
                accessibilityRole="button"
                accessibilityLabel="Compartir código del viaje"
                hitSlop={8}>
                <IconoDe spec={ICONOS.compartir} size={16} color={tema.textoTenue} />
              </Pressable>
            </View>
          ) : null}
        </View>
        {viaje ? (
          <View style={estilos.tituloFila}>
            <Text style={estilos.nombreViaje} numberOfLines={1}>
              {viaje.nombre}
            </Text>
            {viaje.activo && viaje.admin === userId ? (
              <Pressable
                onPress={alPedirFinalizar}
                disabled={finalizando}
                accessibilityRole="button"
                accessibilityLabel="Finalizar viaje"
                hitSlop={6}
                style={({ pressed }) => [
                  estilos.botonFinalizar,
                  pressed && estilos.pulsado,
                  finalizando && estilos.botonDeshabilitado,
                ]}>
                {finalizando ? (
                  <ActivityIndicator size="small" color={tema.peligro} />
                ) : (
                  <Text style={estilos.botonFinalizarTexto}>Finalizar</Text>
                )}
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {viaje && !viaje.activo ? (
        <View style={estilos.avisoFinalizado}>
          <IconoDe spec={ICONOS.trofeo} size={16} color={tema.textoTenue} />
          <Text style={estilos.avisoFinalizadoTexto}>
            Viaje finalizado
            {viaje.fecha_finalizacion ? ` el ${formatearFecha(viaje.fecha_finalizacion)}` : ''}. La
            clasificación se queda fija.
          </Text>
        </View>
      ) : null}

      {error ? <Text style={estilos.error}>{error}</Text> : null}

      {!viaje ? (
        <View style={estilos.vacio}>
          <IconoDe spec={ICONOS.maleta} size={56} color={tema.textoTenue} />
          <Text style={estilos.vacioTitulo}>
            {viajes.length > 0 ? 'Elige un viaje en "Mis viajes"' : 'No estás en ningún viaje'}
          </Text>
          <Text style={estilos.vacioTexto}>
            Crea uno nuevo, o pide el código a quien lo haya creado y únete.
          </Text>
          <Pressable style={estilos.botonPrincipal} onPress={() => router.push('/crear')}>
            <Text style={estilos.botonPrincipalTexto}>Crear un viaje</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/unirme')} hitSlop={10}>
            <Text style={estilos.enlaceVacio}>Unirme con un código</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={estilos.pestanas} accessibilityRole="tablist">
            {([
              ['gotita', 'Gotita', ICONOS.gota],
              ['clasificacion', 'Clasificación', ICONOS.trofeo],
            ] as const).map(([clave, titulo, icono]) => {
              const activa = pestana === clave;
              return (
                <Pressable
                  key={clave}
                  onPress={() => setPestana(clave)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: activa }}
                  accessibilityLabel={`Pestaña ${titulo}`}
                  style={[estilos.pestana, activa && estilos.pestanaActiva]}>
                  <IconoDe spec={icono} size={16} color={activa ? tema.acento : tema.textoTenue} />
                  <Text style={[estilos.pestanaTexto, activa && estilos.pestanaTextoActivo]}>
                    {titulo}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {pestana === 'gotita' ? (
            <>
          {(viaje.categorias ?? []).map((nombreCategoria) => {
            const categoria = CATEGORIAS[nombreCategoria];
            if (!categoria) return null;
            return (
              <View key={nombreCategoria} style={estilos.seccion}>
                <View style={estilos.tituloSeccionFila}>
                  <IconoDe spec={categoria.icono} size={18} color={tema.texto} />
                  <Text style={estilos.tituloSeccion}>{nombreCategoria}</Text>
                </View>
                {(categoria.filas ?? Object.keys(categoria.eventos).map((k) => [k])).map(
                  (fila) => (
                    <View key={fila.join('+')} style={estilos.filaTarjetas}>
                      {fila.map((clave) => {
                        const evento = categoria.eventos[clave];
                        if (!evento) return null;
                        return tarjetaContador(
                          nombreCategoria,
                          clave,
                          evento.nombre,
                          evento.icono,
                          fila.length > 1
                        );
                      })}
                    </View>
                  )
                )}
              </View>
            );
          })}

            </>
          ) : (
            <>
          <View style={estilos.seccion}>
            <View style={estilos.tituloSeccionFila}>
              <IconoDe spec={ICONOS.trofeo} size={18} color={tema.texto} />
              <Text style={estilos.tituloSeccion}>Clasificación</Text>
            </View>
            {(viaje.categorias ?? []).map((nombreCategoria) => {
              const categoria = CATEGORIAS[nombreCategoria];
              if (!categoria) return null;
              return (
                <TablaClasificacion
                  key={nombreCategoria}
                  nombreCategoria={nombreCategoria}
                  categoria={categoria}
                  usuarios={viaje.usuarios ?? {}}
                  userId={userId}
                />
              );
            })}
          </View>

          {!viaje.activo && viaje.admin === userId ? (
            <View style={estilos.seccion}>
              <View style={estilos.tituloSeccionFila}>
                <IconoDe spec={ICONOS.compartir} size={18} color={tema.texto} />
                <Text style={estilos.tituloSeccion}>Compartir el resultado</Text>
              </View>
              <View style={estilos.filaReporte}>
              <Pressable
                onPress={alCopiarClasificacion}
                accessibilityRole="button"
                accessibilityLabel="Copiar clasificación en texto"
                style={({ pressed }) => [estilos.botonReporte, pressed && estilos.pulsado]}>
                <IconoDe spec={ICONOS.copiar} size={16} color={tema.acento} />
                <Text style={estilos.botonReporteTexto}>Copiar clasificación</Text>
              </Pressable>
              <Pressable
                onPress={alCopiarPrompt}
                accessibilityRole="button"
                accessibilityLabel="Copiar prompt para IA"
                style={({ pressed }) => [estilos.botonReporte, pressed && estilos.pulsado]}>
                <IconoDe spec={ICONOS.ia} size={16} color={tema.acento} />
                <Text style={estilos.botonReporteTexto}>Prompt para IA</Text>
              </Pressable>
              </View>
              {avisoReporte ? <Text style={estilos.avisoCodigo}>{avisoReporte}</Text> : null}
            </View>
          ) : null}

            </>
          )}
        </>
      )}

      <AvisoInstalar />

      <DialogoConfirmar
        visible={porRestar !== null}
        textos={porRestar ? textosDeConfirmacion(porRestar.clave, porRestar.cuenta) : null}
        alConfirmar={alConfirmarResta}
        alCancelar={() => setPorRestar(null)}
      />

      <DialogoBorrachera
        visible={porBeber !== null}
        bebida={porBeber?.nombre ?? ''}
        alAceptar={() => {
          if (porBeber) alPulsar(porBeber.clave, 1);
          setPorBeber(null);
        }}
        alCancelar={() => setPorBeber(null)}
      />

      <DialogoConfirmar
        visible={porFinalizar}
        textos={textosFinalizar}
        alConfirmar={alConfirmarFinalizar}
        alCancelar={() => setPorFinalizar(false)}
      />
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: tema.fondo },
  contenido: { paddingHorizontal: 18 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: tema.fondo },

  cabecera: { gap: 2 },
  saludoFila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tituloFila: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  saludo: { color: tema.textoTenue, fontSize: 15, fontWeight: '600' },
  nombreViaje: { color: tema.texto, fontSize: 28, fontWeight: '800', flex: 1 },

  avisoFinalizado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    backgroundColor: tema.fondoElevado,
    borderRadius: radio.sm,
    padding: 12,
  },
  avisoFinalizadoTexto: { color: tema.textoTenue, fontSize: 13, flex: 1, lineHeight: 18 },

  error: {
    color: tema.peligro,
    backgroundColor: 'rgba(242,85,90,0.12)',
    borderRadius: radio.sm,
    padding: 12,
    marginTop: 16,
    fontSize: 14,
  },

  pestanas: {
    flexDirection: 'row',
    backgroundColor: tema.fondoElevado,
    borderRadius: radio.md,
    padding: 4,
    marginTop: 14,
    gap: 4,
  },
  pestana: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radio.sm,
  },
  pestanaActiva: { backgroundColor: tema.tarjeta },
  pestanaTexto: { color: tema.textoTenue, fontSize: 15, fontWeight: '700' },
  pestanaTextoActivo: { color: tema.acento },

  seccion: { marginTop: 18 },
  tituloSeccionFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    marginLeft: 2,
  },
  tituloSeccion: { color: tema.texto, fontSize: 19, fontWeight: '800' },

  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: tema.tarjeta,
    borderWidth: 1,
    borderColor: tema.borde,
    borderRadius: radio.lg,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  tarjetaIcono: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: tema.fondoElevado,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filaTarjetas: { flexDirection: 'row', gap: 8 },
  botones: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Dentro de `filaTarjetas` (flexDirection: row) una tarjeta sin flex se encoge
  // a su contenido; con flex: 1 rellena todo el ancho, como antes de la v1.0.13.
  tarjetaAncha: { flex: 1 },
  tarjetaCompacta: { flex: 1, flexDirection: 'column', alignItems: 'stretch', gap: 2 },
  compactaCabecera: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  compactaPie: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tarjetaTextos: { flex: 1 },
  tarjetaNombre: { color: tema.textoTenue, fontSize: 14, fontWeight: '600' },
  tarjetaCuenta: { color: tema.texto, fontSize: 26, fontWeight: '800', lineHeight: 30 },

  botonMenos: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tema.fondoElevado,
    borderWidth: 1,
    borderColor: tema.borde,
  },
  botonMenosTexto: { color: tema.textoTenue, fontSize: 26, fontWeight: '700', lineHeight: 30 },
  botonDeshabilitado: { opacity: 0.35 },
  botonMas: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tema.acento,
  },
  botonMasTexto: { color: '#04121C', fontSize: 28, fontWeight: '800', lineHeight: 32 },
  pulsado: { opacity: 0.7, transform: [{ scale: 0.94 }] },

  vacio: { alignItems: 'center', paddingTop: 70, paddingHorizontal: 12 },
  vacioTitulo: {
    color: tema.texto,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 18,
    textAlign: 'center',
  },
  vacioTexto: {
    color: tema.textoTenue,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
  },
  botonPrincipal: {
    backgroundColor: tema.acento,
    borderRadius: radio.md,
    paddingVertical: 16,
    paddingHorizontal: 28,
    marginTop: 28,
  },
  botonPrincipalTexto: { color: '#04121C', fontSize: 16, fontWeight: '800' },
  enlaceVacio: { color: tema.acento, fontSize: 15, fontWeight: '700', marginTop: 22 },

  filaCodigo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  codigo: { color: tema.textoTenue, fontSize: 13, letterSpacing: 0.5 },
  avisoCodigo: { color: tema.acento, fontSize: 13, fontWeight: '700' },

  botonFinalizar: {
    borderRadius: radio.sm,
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: tema.peligro,
  },
  botonFinalizarTexto: { color: tema.peligro, fontSize: 13, fontWeight: '800' },
  filaReporte: { flexDirection: 'row', gap: 10 },

  botonReporte: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: tema.tarjeta,
    borderWidth: 1,
    borderColor: tema.borde,
    borderRadius: radio.md,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  botonReporteTexto: { color: tema.texto, fontSize: 14, fontWeight: '700' },
});
