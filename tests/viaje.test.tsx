/**
 * Tests de la pantalla, que es donde vive lo que se pidió: que el botón −
 * pida confirmación en vez de restar.
 *
 * Los tests del diálogo aislado no cubren esto: se puede tener un diálogo
 * perfecto y el − cableado directamente a la resta.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { MS_DE_ARMADO } from '@/componentes/DialogoConfirmar';

const USUARIO = '11111111-1111-1111-1111-111111111111';

const viajeBase = {
  id: 1,
  nombre: 'Cangas',
  admin: USUARIO,
  fecha_creacion: '2026-09-01',
  activo: true,
  categorias: ['Gotitas'],
  usuarios: { [USUARIO]: { nombre: 'Dudu', eventos: { cacas: 3, pises: 0 } } },
  codigo: 'ABC-123',
  reporte_llm: null,
};

// jest.mock se iza al principio del fichero, así que su factoría sólo puede
// referenciar variables cuyo nombre empiece por `mock`.
const mockCargarMisViajes = jest.fn();
const mockModificarEvento = jest.fn();
const mockCopiarCodigo = jest.fn();
const mockCompartirCodigo = jest.fn();
const mockCopiarTexto = jest.fn();
const mockFinalizarViaje = jest.fn();

// viaje.tsx hace `e instanceof ConflictoDeConcurrencia`, así que el mock del
// módulo tiene que exportar y lanzar la misma clase o ese `catch` nunca entra.
jest.mock('@/lib/viajes', () => {
  class ConflictoDeConcurrencia extends Error {
    valorEnServidor: number;
    constructor(valorEnServidor: number) {
      super('conflicto');
      this.name = 'ConflictoDeConcurrencia';
      this.valorEnServidor = valorEnServidor;
    }
  }
  return {
    cargarMisViajes: (...args: unknown[]) => mockCargarMisViajes(...args),
    modificarEvento: (...args: unknown[]) => mockModificarEvento(...args),
    finalizarViaje: (...args: unknown[]) => mockFinalizarViaje(...args),
    ConflictoDeConcurrencia,
  };
});

jest.mock('@/lib/compartir', () => ({
  copiarCodigo: (...args: unknown[]) => mockCopiarCodigo(...args),
  compartirCodigo: (...args: unknown[]) => mockCompartirCodigo(...args),
  copiarTexto: (...args: unknown[]) => mockCopiarTexto(...args),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ConflictoDeConcurrencia } = require('@/lib/viajes');

// La sesión es un objeto mutable a propósito: cambiar su identidad es lo que
// hace Supabase al refrescar el token, y es lo que dispara la recarga.
const mockSesion = { valor: { user: { id: USUARIO } } };

jest.mock('@/lib/auth', () => ({
  useAuth: () => ({
    session: mockSesion.valor,
    userId: USUARIO,
    nombreUsuario: 'Dudu',
    salir: jest.fn(),
    cargando: false,
  }),
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
}));

// Se importa después de los mocks, que es como jest los engancha.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const PantallaViaje = require('@/app/(tabs)/viaje').default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ViajesProvider } = require('@/lib/viajesContext');

// La pantalla usa useSafeAreaInsets, que sin proveedor revienta. En un test no
// hay pantalla real de la que medir, así que se le dan métricas fijas.
const METRICAS: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// Un elemento nuevo cada vez: reusar el mismo objeto hace que React se salte
// el re-render por completo, y entonces el rerender del test no prueba nada.
function arbol() {
  return (
    <SafeAreaProvider initialMetrics={METRICAS}>
      <ViajesProvider>
        <PantallaViaje />
      </ViajesProvider>
    </SafeAreaProvider>
  );
}

function renderPantalla() {
  return render(arbol());
}

/**
 * Pulsa y deja que se asiente lo que la pulsación dispara.
 *
 * Las escrituras van encoladas en una promesa (`cola` en viaje.tsx), o sea que
 * `modificarEvento` se llama en un microtask posterior al press. Sin vaciar la
 * cola aquí, cualquier assert sobre la escritura se haría antes de que ocurra.
 */
async function pulsar(elemento: Parameters<typeof fireEvent.press>[0]) {
  await act(async () => {
    fireEvent.press(elemento);
    // Vacía varias vueltas de microtask: el camino de error de
    // alConfirmarResta encadena `await modificarEvento` (rechaza) → catch →
    // `await recargar()` → `await cargarMisViajes`, y una sola vuelta no basta
    // para que el estado de la última vuelta llegue a pintarse.
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

/** Deja pasar la ventana de armado del diálogo. */
async function armar() {
  await act(async () => {
    jest.advanceTimersByTime(MS_DE_ARMADO + 50);
  });
}

/**
 * Servidor de mentira con estado propio, para que `modificarEvento` pueda
 * comprobar el `valorEsperado` contra "lo que hay ahora mismo" en vez de
 * contra una fórmula fija. Es lo único que puede reproducir de verdad el
 * conflicto de concurrencia: el cliente pide restar de 3, pero el servidor ya
 * tiene 5 porque otro dispositivo sumó entre medias.
 */
function servidorDeMentira(cacasIniciales: number) {
  const estado = { cacas: cacasIniciales };
  mockModificarEvento.mockImplementation(
    async (_id: number, _u: string, clave: string, delta: number, valorEsperado?: number) => {
      const actual = estado[clave as keyof typeof estado] ?? 0;
      if (valorEsperado !== undefined && actual !== valorEsperado) {
        throw new ConflictoDeConcurrencia(actual);
      }
      estado[clave as keyof typeof estado] = Math.max(0, actual + delta);
      return {
        ...viajeBase,
        usuarios: {
          [USUARIO]: {
            nombre: 'Dudu',
            eventos: { ...viajeBase.usuarios[USUARIO].eventos, [clave]: estado[clave as keyof typeof estado] },
          },
        },
      };
    }
  );
  return estado;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockSesion.valor = { user: { id: USUARIO } };
  mockCargarMisViajes.mockReset().mockResolvedValue([viajeBase]);
  mockModificarEvento.mockReset();
  mockCopiarCodigo.mockReset().mockResolvedValue(undefined);
  mockCompartirCodigo.mockReset().mockResolvedValue('compartido');
  mockCopiarTexto.mockReset().mockResolvedValue(undefined);
  mockFinalizarViaje.mockReset().mockResolvedValue({
    ...viajeBase,
    activo: false,
    fecha_finalizacion: '2026-09-14T10:00:00.000Z',
  });
  servidorDeMentira(3);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('botón − de la pantalla de viaje', () => {
  it('no resta al pulsarlo: abre el diálogo y no escribe nada', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Cacas'));

    expect(screen.getByText('¿Quitar 1 de cacas?')).toBeTruthy();
    expect(screen.getByText('Pasarías de 3 a 2.')).toBeTruthy();
    expect(mockModificarEvento).not.toHaveBeenCalled();
  });

  it('confirmar sí resta, con delta -1 y el valor esperado que prometió el diálogo', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Cacas'));
    await armar();
    await pulsar(screen.getByLabelText('Sí, quitar'));

    expect(mockModificarEvento).toHaveBeenCalledTimes(1);
    expect(mockModificarEvento).toHaveBeenCalledWith(1, USUARIO, 'cacas', -1, 3);
  });

  it('cancelar no escribe nada y cierra el diálogo', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Cacas'));
    await armar();
    await pulsar(screen.getByLabelText('Cancelar'));

    expect(mockModificarEvento).not.toHaveBeenCalled();
    expect(screen.queryByText('¿Quitar 1 de cacas?')).toBeNull();
  });

  it('un toque nada más abrirse no confirma: es la ventana del doble toque', async () => {
    // react-native-web monta el modal clicable desde el frame 0 mientras se
    // funde durante 250ms (animatedIn no lleva pointerEvents: 'none'). Sin la
    // ventana de armado, el segundo toque de un doble toque en − cae sobre
    // "Sí, quitar" cuando todavía es invisible y resta a ciegas.
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Cacas'));
    await act(async () => {
      jest.advanceTimersByTime(80); // doble toque humano rápido
    });
    await pulsar(screen.getByLabelText('Sí, quitar'));

    expect(mockModificarEvento).not.toHaveBeenCalled();
    // Y el diálogo sigue abierto, para que el usuario lo vea.
    expect(screen.getByText('¿Quitar 1 de cacas?')).toBeTruthy();
  });

  it('cancelar sí funciona dentro de la ventana: cancelar pronto nunca es un problema', async () => {
    // A diferencia de confirmar, cancelar no lleva la espera de armado: no
    // destruye nada, así que no hay doble toque que proteger.
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Cacas'));
    await pulsar(screen.getByLabelText('Cancelar'));

    expect(screen.queryByText('¿Quitar 1 de cacas?')).toBeNull();
    expect(mockModificarEvento).not.toHaveBeenCalled();
  });

  it('pasada la ventana, el mismo toque sí confirma', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Cacas'));
    await armar();
    await pulsar(screen.getByLabelText('Sí, quitar'));

    expect(mockModificarEvento).toHaveBeenCalledTimes(1);
  });

  it('el − está deshabilitado a 0, y no abre nada', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Gotitas')); // está a 0
    expect(screen.queryByText('¿Quitar 1 de pises?')).toBeNull();
    expect(mockModificarEvento).not.toHaveBeenCalled();
  });

  it('sumar sigue siendo un solo toque, sin diálogo', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Sumar uno a Cacas'));

    expect(screen.queryByText(/¿Quitar/)).toBeNull();
    expect(mockModificarEvento).toHaveBeenCalledWith(1, USUARIO, 'cacas', 1);
  });

  it('si otro dispositivo sumó mientras el diálogo estaba abierto, no resta y lo dice', async () => {
    // El caso real que esto protege: no hace falta que la pantalla local se
    // entere de nada (sin ese `recargar` de por medio también tiene que
    // funcionar), basta con que el SERVIDOR ya no tenga el valor que el
    // diálogo prometió. Es `modificarEvento` quien lo descubre al escribir.
    const servidor = servidorDeMentira(3);
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Cacas'));
    await armar();

    servidor.cacas = 5; // alguien sumó 2 desde otro móvil, sin que esta pantalla se entere

    await pulsar(screen.getByLabelText('Sí, quitar'));

    expect(screen.getByText(/La cuenta cambió mientras confirmabas/)).toBeTruthy();
    expect(screen.getByText(/ahora hay 5/)).toBeTruthy();
    expect(servidor.cacas).toBe(5); // no se ha tocado
  });

  it('un error normal de guardado también avisa con el mensaje del servidor', async () => {
    servidorDeMentira(3);
    mockModificarEvento.mockRejectedValueOnce(new Error('Fallo de red simulado'));
    await renderPantalla();

    await pulsar(screen.getByLabelText('Quitar uno de Cacas'));
    await armar();
    await pulsar(screen.getByLabelText('Sí, quitar'));

    expect(screen.getByText('Fallo de red simulado')).toBeTruthy();
  });
});

describe('código del viaje: copiar y compartir', () => {
  it('pulsar el código lo copia y enseña un aviso', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Copiar código del viaje'));

    expect(mockCopiarCodigo).toHaveBeenCalledWith('ABC-123');
    expect(screen.getByText('Código copiado')).toBeTruthy();
  });

  it('el aviso desaparece pasado un tiempo', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Copiar código del viaje'));
    expect(screen.getByText('Código copiado')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(2100);
    });

    expect(screen.queryByText('Código copiado')).toBeNull();
  });

  it('el botón de compartir llama a compartirCodigo con el nombre y el código', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Compartir código del viaje'));

    expect(mockCompartirCodigo).toHaveBeenCalledWith('Cangas', 'ABC-123');
  });

  it('si compartir cae al fallback de copiar (web sin Web Share API), también avisa', async () => {
    mockCompartirCodigo.mockResolvedValue('copiado');
    await renderPantalla();

    await pulsar(screen.getByLabelText('Compartir código del viaje'));

    expect(screen.getByText('Código copiado')).toBeTruthy();
  });

  it('si el usuario cancela el panel de compartir, no hay ningún aviso falso', async () => {
    mockCompartirCodigo.mockResolvedValue('cancelado');
    await renderPantalla();

    await pulsar(screen.getByLabelText('Compartir código del viaje'));

    expect(screen.queryByText('Código copiado')).toBeNull();
  });
});

describe('finalizar viaje', () => {
  const FINALIZADO = { ...viajeBase, activo: false, fecha_finalizacion: '2026-09-14T10:00:00.000Z' };

  it('el admin ve "Finalizar viaje"', async () => {
    await renderPantalla();
    expect(screen.getByLabelText('Finalizar viaje')).toBeTruthy();
  });

  it('quien no es admin no ve el botón', async () => {
    mockCargarMisViajes.mockResolvedValue([{ ...viajeBase, admin: 'OTRO' }]);
    await renderPantalla();
    expect(screen.queryByLabelText('Finalizar viaje')).toBeNull();
  });

  it('pulsarlo pide confirmación y no finaliza todavía', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Finalizar viaje'));

    expect(screen.getByText('¿Finalizar el viaje?')).toBeTruthy();
    expect(mockFinalizarViaje).not.toHaveBeenCalled();
  });

  it('cancelar no finaliza nada', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Finalizar viaje'));
    await pulsar(screen.getByLabelText('Cancelar'));

    expect(mockFinalizarViaje).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Sumar uno a Cacas')).toBeTruthy();
  });

  it('confirmar finaliza, quita +/− y avisa con la fecha', async () => {
    await renderPantalla();

    await pulsar(screen.getByLabelText('Finalizar viaje'));
    await armar();
    await pulsar(screen.getByLabelText('Sí, finalizar'));

    expect(mockFinalizarViaje).toHaveBeenCalledWith(1);
    expect(screen.queryByLabelText('Sumar uno a Cacas')).toBeNull();
    expect(screen.queryByLabelText('Quitar uno de Cacas')).toBeNull();
    expect(screen.queryByLabelText('Finalizar viaje')).toBeNull();
    expect(screen.getByText(/Viaje finalizado el 14 de septiembre de 2026/)).toBeTruthy();
    // Los contadores propios se siguen viendo, sólo que ya no se tocan. El 3
    // sale también en la tabla de clasificación, así que hay varios.
    expect(screen.getAllByText('3').length).toBeGreaterThan(0);
  });

  it('si finalizar falla, lo dice y el viaje sigue abierto', async () => {
    mockFinalizarViaje.mockRejectedValue(new Error('Fallo de red simulado'));
    await renderPantalla();

    await pulsar(screen.getByLabelText('Finalizar viaje'));
    await armar();
    await pulsar(screen.getByLabelText('Sí, finalizar'));

    expect(screen.getByText('Fallo de red simulado')).toBeTruthy();
    expect(screen.getByLabelText('Sumar uno a Cacas')).toBeTruthy();
  });

  it('un viaje ya finalizado es de sólo lectura también para quien no es admin', async () => {
    mockCargarMisViajes.mockResolvedValue([{ ...FINALIZADO, admin: 'OTRO' }]);
    await renderPantalla();

    expect(screen.queryByLabelText('Sumar uno a Cacas')).toBeNull();
    expect(screen.queryByLabelText('Quitar uno de Cacas')).toBeNull();
    expect(screen.queryByLabelText('Copiar clasificación en texto')).toBeNull();
  });

  it('el admin de un viaje finalizado copia la clasificación en texto', async () => {
    mockCargarMisViajes.mockResolvedValue([FINALIZADO]);
    await renderPantalla();

    await pulsar(screen.getByLabelText('Pestaña Clasificación'));

    await pulsar(screen.getByLabelText('Copiar clasificación en texto'));

    expect(mockCopiarTexto).toHaveBeenCalledTimes(1);
    const texto = mockCopiarTexto.mock.calls[0][0] as string;
    expect(texto).toContain('Clasificación final de "Cangas"');
    expect(texto).toContain('Cacas: 1º Dudu (3)');
    expect(screen.getByText('Clasificación copiada')).toBeTruthy();
  });

  it('y copia un prompt para IA que lleva los datos reales', async () => {
    mockCargarMisViajes.mockResolvedValue([FINALIZADO]);
    await renderPantalla();

    await pulsar(screen.getByLabelText('Pestaña Clasificación'));

    await pulsar(screen.getByLabelText('Copiar prompt para IA'));

    const prompt = mockCopiarTexto.mock.calls[0][0] as string;
    expect(prompt).toContain('No inventes datos');
    expect(prompt).toContain('Cacas: 1º Dudu (3)');
    expect(screen.getByText('Prompt copiado: pégalo en tu IA favorita')).toBeTruthy();
  });
});

describe('clasificación en tablas, una por categoría', () => {
  function viajeConDosUsuarios(usuarios: Record<string, unknown>) {
    return [{ ...viajeBase, categorias: ['Gotitas', 'Bebidas'], usuarios }];
  }

  const VIAJE_DOS_USUARIOS = {
    [USUARIO]: {
      nombre: 'Dudu',
      eventos: { cacas: 3, pises: 1, cervezas: 5, vinos: 0, vermouths: 0, copazos: 0 },
    },
    OTRO: {
      nombre: 'Rodri',
      eventos: { cacas: 0, pises: 0, cervezas: 9, vinos: 0, vermouths: 1, copazos: 0 },
    },
  };

  it('se ve de entrada, sin desplegar nada, con una tabla por categoría', async () => {
    mockCargarMisViajes.mockResolvedValue(viajeConDosUsuarios(VIAJE_DOS_USUARIOS));
    await renderPantalla();
    await pulsar(screen.getByLabelText('Pestaña Clasificación'));

    expect(screen.getByLabelText('Clasificación de Gotitas')).toBeTruthy();
    expect(screen.getByLabelText('Clasificación de Bebidas')).toBeTruthy();
    // "9" sólo puede venir de la fila de Rodri: el contador de arriba enseña
    // únicamente los números propios.
    expect(screen.getByText('9')).toBeTruthy();
    // Rodri sale en las dos tablas (Gotitas y Bebidas).
    expect(screen.getAllByText('Rodri')).toHaveLength(2);
  });

  it('tiene una columna por evento y una última con el total', async () => {
    mockCargarMisViajes.mockResolvedValue(viajeConDosUsuarios(VIAJE_DOS_USUARIOS));
    await renderPantalla();
    await pulsar(screen.getByLabelText('Pestaña Clasificación'));

    for (const evento of ['Cacas', 'Gotitas', 'Cerveza', 'Copa de vino', 'Vermouth', 'Copazo']) {
      expect(screen.getByLabelText(`Columna ${evento}`)).toBeTruthy();
    }
    // Una columna "Total" por tabla.
    expect(screen.getAllByLabelText('Columna Total')).toHaveLength(2);
  });

  it('el total suma sólo las columnas de su propia tabla', async () => {
    mockCargarMisViajes.mockResolvedValue(viajeConDosUsuarios(VIAJE_DOS_USUARIOS));
    await renderPantalla();
    await pulsar(screen.getByLabelText('Pestaña Clasificación'));

    // Dudu: Gotitas 3+1 = 4, Bebidas 5. Rodri: Gotitas 0, Bebidas 9+1 = 10.
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
  });

  it('ordena las filas de mayor a menor total', async () => {
    mockCargarMisViajes.mockResolvedValue(viajeConDosUsuarios(VIAJE_DOS_USUARIOS));
    await renderPantalla();
    await pulsar(screen.getByLabelText('Pestaña Clasificación'));

    // Orden de aparición en pantalla: Gotitas (Dudu 4, Rodri 0) y luego
    // Bebidas (Rodri 10, Dudu 5).
    const nombres = screen
      .getAllByText(/^(Dudu|Rodri)$/)
      .map((nodo) => nodo.props.children as string);
    expect(nombres).toEqual(['Dudu', 'Rodri', 'Rodri', 'Dudu']);
  });

  it('enseña la foto de quien la tiene y la inicial de quien no', async () => {
    mockCargarMisViajes.mockResolvedValue(
      viajeConDosUsuarios({
        [USUARIO]: {
          nombre: 'Dudu',
          avatarUrl: 'https://ejemplo.test/dudu.jpg',
          eventos: { cacas: 1, pises: 0 },
        },
        OTRO: { nombre: 'Rodri', eventos: { cacas: 0, pises: 0 } },
      })
    );
    await renderPantalla();
    await pulsar(screen.getByLabelText('Pestaña Clasificación'));

    // Rodri no tiene avatarUrl: cae a la inicial.
    expect(screen.getAllByText('R').length).toBeGreaterThan(0);
    // Dudu sí: se usa un <Image>, no la inicial "D".
    expect(screen.queryByText('D')).toBeNull();
  });

  it('se entra por la pestaña Gotita: contadores sí, tablas no', async () => {
    mockCargarMisViajes.mockResolvedValue(viajeConDosUsuarios(VIAJE_DOS_USUARIOS));
    await renderPantalla();

    expect(screen.getByLabelText('Pestaña Gotita').props.accessibilityState.selected).toBe(true);
    expect(screen.getByLabelText('Sumar uno a Cacas')).toBeTruthy();
    expect(screen.queryByLabelText('Clasificación de Gotitas')).toBeNull();
    // "9" sólo puede venir de la fila de Rodri en una tabla.
    expect(screen.queryByText('9')).toBeNull();
  });

  it('la pestaña Clasificación enseña las tablas y esconde los contadores, y se puede volver', async () => {
    mockCargarMisViajes.mockResolvedValue(viajeConDosUsuarios(VIAJE_DOS_USUARIOS));
    await renderPantalla();

    await pulsar(screen.getByLabelText('Pestaña Clasificación'));
    expect(screen.getByLabelText('Clasificación de Bebidas')).toBeTruthy();
    expect(screen.queryByLabelText('Sumar uno a Cacas')).toBeNull();

    await pulsar(screen.getByLabelText('Pestaña Gotita'));
    expect(screen.getByLabelText('Sumar uno a Cacas')).toBeTruthy();
    expect(screen.queryByLabelText('Clasificación de Bebidas')).toBeNull();
  });
});

describe('bebidas: test del borracho antes de sumar', () => {
  const VIAJE_BEBIDAS = [
    {
      ...viajeBase,
      categorias: ['Gotitas', 'Bebidas'],
      usuarios: { [USUARIO]: { nombre: 'Dudu', eventos: { cacas: 3, cervezas: 2 } } },
    },
  ];

  /** Dibuja un cuadrado grande con el dedo sobre el lienzo. */
  async function dibujar() {
    const lienzo = screen.getByTestId('lienzo-borrachera');
    const puntos = [
      [50, 50],
      [250, 50],
      [250, 250],
      [50, 250],
      [50, 50],
    ];
    const evento = ([x, y]: number[]) => ({ nativeEvent: { locationX: x, locationY: y } });
    await act(async () => {
      fireEvent(lienzo, 'responderGrant', evento(puntos[0]));
    });
    for (const p of puntos.slice(1)) {
      await act(async () => {
        fireEvent(lienzo, 'responderMove', evento(p));
      });
    }
    await act(async () => {
      fireEvent(lienzo, 'responderRelease', evento(puntos[puntos.length - 1]));
    });
  }

  it('el + de una bebida abre el dibujo y todavía no suma', async () => {
    mockCargarMisViajes.mockResolvedValue(VIAJE_BEBIDAS);
    await renderPantalla();

    await pulsar(screen.getByLabelText('Sumar uno a Cerveza'));

    expect(screen.getByTestId('lienzo-borrachera')).toBeTruthy();
    expect(mockModificarEvento).not.toHaveBeenCalled();
    // Sin dibujar nada no se puede aceptar.
    expect(
      screen.getByLabelText('Aceptar y sumar Cerveza').props.accessibilityState.disabled
    ).toBe(true);
  });

  it('cancelar cierra el dibujo sin sumar', async () => {
    mockCargarMisViajes.mockResolvedValue(VIAJE_BEBIDAS);
    await renderPantalla();

    await pulsar(screen.getByLabelText('Sumar uno a Cerveza'));
    await pulsar(screen.getByLabelText('Cancelar'));

    expect(screen.queryByTestId('lienzo-borrachera')).toBeNull();
    expect(mockModificarEvento).not.toHaveBeenCalled();
  });

  it('dibujar enseña un porcentaje y un nivel, y aceptar suma una bebida', async () => {
    mockCargarMisViajes.mockResolvedValue(VIAJE_BEBIDAS);
    await renderPantalla();

    await pulsar(screen.getByLabelText('Sumar uno a Cerveza'));
    await dibujar();

    expect(screen.getByText(/^\d+ %$/)).toBeTruthy();
    expect(
      screen.getByLabelText('Aceptar y sumar Cerveza').props.accessibilityState.disabled
    ).toBe(false);

    await pulsar(screen.getByLabelText('Aceptar y sumar Cerveza'));

    expect(mockModificarEvento).toHaveBeenCalledTimes(1);
    expect(mockModificarEvento).toHaveBeenCalledWith(1, USUARIO, 'cervezas', 1);
    expect(screen.queryByTestId('lienzo-borrachera')).toBeNull();
  });

  it('las gotitas y las cacas siguen sumando de un toque, sin dibujo', async () => {
    mockCargarMisViajes.mockResolvedValue(VIAJE_BEBIDAS);
    await renderPantalla();

    await pulsar(screen.getByLabelText('Sumar uno a Cacas'));

    expect(screen.queryByTestId('lienzo-borrachera')).toBeNull();
    expect(mockModificarEvento).toHaveBeenCalledWith(1, USUARIO, 'cacas', 1);
  });
});

describe('Pota, dentro de Gotitas', () => {
  // Un viaje de antes de que existiera la Pota: no tiene la clave `potas`.
  const VIAJE_SIN_POTAS = [
    {
      ...viajeBase,
      categorias: ['Gotitas'],
      usuarios: {
        [USUARIO]: { nombre: 'Dudu', eventos: { cacas: 3, pises: 1 } },
        OTRO: { nombre: 'Rodri', eventos: { cacas: 0, pises: 0, potas: 4 } },
      },
    },
  ];

  it('sale su contador, a 0 en los viajes que no la tenían', async () => {
    mockCargarMisViajes.mockResolvedValue(VIAJE_SIN_POTAS);
    await renderPantalla();

    expect(screen.getByLabelText('Sumar uno a Pota')).toBeTruthy();
    expect(screen.getByLabelText('Quitar uno de Pota').props.accessibilityState?.disabled).toBe(true);
  });

  it('suma de un toque, sin dibujo (no es bebida)', async () => {
    mockCargarMisViajes.mockResolvedValue(VIAJE_SIN_POTAS);
    await renderPantalla();

    await pulsar(screen.getByLabelText('Sumar uno a Pota'));

    expect(screen.queryByTestId('lienzo-borrachera')).toBeNull();
    expect(mockModificarEvento).toHaveBeenCalledWith(1, USUARIO, 'potas', 1);
  });

  it('cacas, gotitas y pota siguen teniendo cada uno sus botones', async () => {
    mockCargarMisViajes.mockResolvedValue(VIAJE_SIN_POTAS);
    await renderPantalla();

    for (const nombre of ['Cacas', 'Gotitas', 'Pota']) {
      expect(screen.getByLabelText(`Sumar uno a ${nombre}`)).toBeTruthy();
      expect(screen.getByLabelText(`Quitar uno de ${nombre}`)).toBeTruthy();
    }
  });

  it('en la clasificación tiene su columna y cuenta en el total', async () => {
    mockCargarMisViajes.mockResolvedValue(VIAJE_SIN_POTAS);
    await renderPantalla();
    await pulsar(screen.getByLabelText('Pestaña Clasificación'));

    expect(screen.getByLabelText('Columna Pota')).toBeTruthy();
    // Rodri: 0 + 0 + 4 de pota = 4 en total. Dudu: 3 + 1 + 0 = 4.
    expect(screen.getAllByText('4').length).toBeGreaterThanOrEqual(3);
  });
});

describe('tarjetas de contador', () => {
  it('las de ancho completo se estiran (flex: 1), no se encogen a su contenido', async () => {
    mockCargarMisViajes.mockResolvedValue([
      { ...viajeBase, categorias: ['Gotitas', 'Bebidas'] },
    ]);
    await renderPantalla();

    // Sube del botón + hasta la tarjeta (el View con estilo de tarjeta).
    function tarjetaDe(etiqueta: string) {
      let nodo = screen.getByLabelText(etiqueta).parent;
      while (nodo && !StyleSheet.flatten(nodo.props.style)?.borderRadius) nodo = nodo.parent;
      return StyleSheet.flatten(nodo?.props.style);
    }

    // Bebidas y la Pota ocupan su fila entera...
    expect(tarjetaDe('Sumar uno a Cerveza').flex).toBe(1);
    expect(tarjetaDe('Sumar uno a Pota').flex).toBe(1);
    // ...y Cacas y Gotitas, que comparten fila, se reparten el ancho a medias.
    expect(tarjetaDe('Sumar uno a Cacas').flex).toBe(1);
    expect(tarjetaDe('Sumar uno a Gotitas').flex).toBe(1);
  });
});
