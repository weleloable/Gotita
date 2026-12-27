import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

const mockRecargar = jest.fn();
let mockAvisar: (() => void) | null = null;

jest.mock('@/lib/actualizacion', () => ({
  recargarPagina: () => mockRecargar(),
  vigilarActualizaciones: (alHaber: () => void) => {
    mockAvisar = alHaber;
    return () => undefined;
  },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AvisoActualizacion } = require('@/componentes/AvisoActualizacion');

const METRICAS: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const original = Platform.OS;
beforeEach(() => {
  mockRecargar.mockClear();
  mockAvisar = null;
  // El aviso sólo existe en web.
  (Platform as { OS: string }).OS = 'web';
  (global as { navigator?: unknown }).navigator = { serviceWorker: {} };
});
afterEach(() => {
  (Platform as { OS: string }).OS = original;
});

async function pintar() {
  await render(
    <SafeAreaProvider initialMetrics={METRICAS}>
      <AvisoActualizacion />
    </SafeAreaProvider>
  );
}

describe('AvisoActualizacion', () => {
  it('no enseña nada mientras no haya versión nueva', async () => {
    await pintar();
    expect(screen.queryByText('Hay una versión nueva de Gotita')).toBeNull();
  });

  it('cuando hay versión nueva lo dice, y Actualizar recarga la página', async () => {
    await pintar();

    await act(async () => mockAvisar?.());
    expect(screen.getByText('Hay una versión nueva de Gotita')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Actualizar la app'));
    });
    expect(mockRecargar).toHaveBeenCalledTimes(1);
  });

  it('Luego lo esconde sin recargar', async () => {
    await pintar();
    await act(async () => mockAvisar?.());

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Ahora no'));
    });

    expect(screen.queryByText('Hay una versión nueva de Gotita')).toBeNull();
    expect(mockRecargar).not.toHaveBeenCalled();
  });
});
