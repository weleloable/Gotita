import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import {
  contornoDe,
  figuraAlAzar,
  NOMBRE_DE_FIGURA,
  nivelDeBorrachera,
  valorarTrazo,
  type Figura,
  type Punto,
} from '@/lib/borrachera';
import { radio, tema } from '@/lib/tema';

type Props = {
  visible: boolean;
  /** Nombre de la bebida que se va a sumar, para el botón y el título. */
  bebida: string;
  alAceptar: () => void;
  alCancelar: () => void;
};

/** Lado máximo del lienzo; en pantallas estrechas se encoge. */
const LADO_MAXIMO = 300;

// `touchAction: none` es de la web: sin él el navegador se come el gesto para
// hacer scroll o recargar y el trazo sale cortado. React Native no lo tiene
// tipado, de ahí el cast.
const SIN_GESTOS_DEL_NAVEGADOR = { touchAction: 'none' } as unknown as ViewStyle;

/**
 * El test del borracho: para sumar una bebida hay que dibujar con el dedo la
 * figura que sale (triángulo, cuadrado o círculo). Al levantar el dedo enseña
 * el porcentaje de acierto y lo borracho que estás; "Sumar" suma la bebida
 * (siempre, saque lo que saque: es un chiste, no una barrera).
 *
 * Cada vez que se apoya el dedo se empieza un trazo nuevo, así que repetir es
 * volver a dibujar encima.
 */
export function DialogoBorrachera({ visible, bebida, alAceptar, alCancelar }: Props) {
  const { width } = useWindowDimensions();
  const lado = Math.max(200, Math.min(LADO_MAXIMO, width - 96));

  const [figura, setFigura] = useState<Figura>('circulo');
  const [trazo, setTrazo] = useState<Punto[]>([]);
  const [porcentaje, setPorcentaje] = useState<number | null>(null);
  // El trazo en curso vive también en una ref: onResponderMove puede llegar
  // varias veces antes de que React repinte, y así no se pierden puntos.
  const trazoActual = useRef<Punto[]>([]);

  useEffect(() => {
    if (!visible) return;
    setFigura(figuraAlAzar());
    setTrazo([]);
    setPorcentaje(null);
    trazoActual.current = [];
  }, [visible]);

  function punto(e: GestureResponderEvent): Punto {
    return { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
  }

  function empezar(e: GestureResponderEvent) {
    trazoActual.current = [punto(e)];
    setTrazo(trazoActual.current);
    setPorcentaje(null);
  }

  function mover(e: GestureResponderEvent) {
    trazoActual.current = [...trazoActual.current, punto(e)];
    setTrazo(trazoActual.current);
  }

  function terminar() {
    setPorcentaje(valorarTrazo(figura, trazoActual.current, lado));
  }

  const guia = contornoDe(figura, lado)
    .map((p) => `${p.x},${p.y}`)
    .join(' ');
  const dibujo = trazo.map((p) => `${p.x},${p.y}`).join(' ');
  const nivel = porcentaje === null ? null : nivelDeBorrachera(porcentaje);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={alCancelar}>
      <View style={estilos.fondo}>
        <View style={estilos.cuadro}>
          <Text style={estilos.titulo} accessibilityRole="header">
            Antes de la {bebida.toLowerCase()}...
          </Text>
          <Text style={estilos.instruccion}>
            Dibuja un {NOMBRE_DE_FIGURA[figura]} siguiendo la línea.
          </Text>

          <View
            testID="lienzo-borrachera"
            accessibilityLabel={`Lienzo: dibuja un ${NOMBRE_DE_FIGURA[figura]}`}
            style={[estilos.lienzo, { width: lado, height: lado }, SIN_GESTOS_DEL_NAVEGADOR]}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={empezar}
            onResponderMove={mover}
            onResponderRelease={terminar}>
            <Svg width={lado} height={lado} pointerEvents="none">
              <Polyline
                points={guia}
                fill="none"
                stroke={tema.textoTenue}
                strokeWidth={3}
                strokeDasharray="8 8"
              />
              {trazo.length > 1 ? (
                <Polyline
                  points={dibujo}
                  fill="none"
                  stroke={tema.acento}
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
            </Svg>
          </View>

          <View style={estilos.resultado} accessibilityLiveRegion="polite">
            {nivel ? (
              <>
                <Text style={estilos.porcentaje}>{porcentaje} %</Text>
                <Text style={estilos.nivel}>{nivel.titulo}</Text>
                <Text style={estilos.mensaje}>{nivel.mensaje}</Text>
              </>
            ) : (
              <Text style={estilos.mensaje}>Dibuja con el dedo y suéltalo para ver cómo vas.</Text>
            )}
          </View>

          <View style={estilos.botones}>
            <Pressable
              onPress={alCancelar}
              accessibilityRole="button"
              accessibilityLabel="Cancelar"
              style={({ pressed }) => [estilos.boton, estilos.cancelar, pressed && estilos.pulsado]}>
              <Text style={estilos.textoCancelar}>Cancelar</Text>
            </Pressable>
            <Pressable
              onPress={alAceptar}
              disabled={porcentaje === null}
              accessibilityRole="button"
              accessibilityState={{ disabled: porcentaje === null }}
              accessibilityLabel={`Aceptar y sumar ${bebida}`}
              style={({ pressed }) => [
                estilos.boton,
                estilos.aceptar,
                porcentaje === null && estilos.desactivado,
                pressed && estilos.pulsado,
              ]}>
              <Text style={estilos.textoAceptar}>Aceptar</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: 'rgba(4,7,16,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  cuadro: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: tema.tarjeta,
    borderWidth: 1,
    borderColor: tema.borde,
    borderRadius: radio.lg,
    padding: 18,
    alignItems: 'center',
  },
  titulo: { color: tema.texto, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  instruccion: { color: tema.textoTenue, fontSize: 15, marginTop: 4, marginBottom: 12 },
  lienzo: {
    backgroundColor: tema.fondoElevado,
    borderRadius: radio.md,
    borderWidth: 1,
    borderColor: tema.borde,
    overflow: 'hidden',
  },
  resultado: { minHeight: 92, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  porcentaje: { color: tema.texto, fontSize: 34, fontWeight: '800' },
  nivel: { color: tema.acento, fontSize: 18, fontWeight: '800' },
  mensaje: { color: tema.textoTenue, fontSize: 14, textAlign: 'center', marginTop: 2 },
  botones: { flexDirection: 'row', gap: 12, marginTop: 8, alignSelf: 'stretch' },
  boton: {
    flex: 1,
    borderRadius: radio.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelar: { borderWidth: 1, borderColor: tema.borde },
  aceptar: { backgroundColor: tema.acento },
  desactivado: { opacity: 0.35 },
  pulsado: { opacity: 0.7 },
  textoCancelar: { color: tema.textoTenue, fontSize: 16, fontWeight: '700' },
  textoAceptar: { color: '#04121C', fontSize: 16, fontWeight: '800' },
});
