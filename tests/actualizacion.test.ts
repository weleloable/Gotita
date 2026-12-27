import {
  hayVersionNueva,
  MS_ENTRE_COMPROBACIONES,
  versionDeLaPagina,
  vigilarActualizaciones,
} from '@/lib/actualizacion';

const HASH = 'b54ae1a8186fc91007c17facc28a0c57';
const MI_VERSION = HASH.slice(0, 12);

function documentoCon(src: string | null) {
  const escuchas: Record<string, (() => void)[]> = {};
  return {
    visibilityState: 'visible' as string,
    querySelector: (selector: string) =>
      src && selector.includes('/_expo/static/js/web/entry-')
        ? { getAttribute: () => src }
        : null,
    addEventListener: (tipo: string, fn: () => void) => (escuchas[tipo] ??= []).push(fn),
    removeEventListener: (tipo: string, fn: () => void) => {
      escuchas[tipo] = (escuchas[tipo] ?? []).filter((f) => f !== fn);
    },
    escuchas,
  };
}

function swFalso() {
  const escuchas: ((e: { data?: unknown }) => void)[] = [];
  const update = jest.fn(async () => undefined);
  return {
    update,
    escuchas,
    getRegistration: jest.fn(async () => ({ update })),
    addEventListener: (_: 'message', fn: (e: { data?: unknown }) => void) => escuchas.push(fn),
    removeEventListener: (_: 'message', fn: (e: { data?: unknown }) => void) => {
      escuchas.splice(escuchas.indexOf(fn), 1);
    },
    mandar: (data: unknown) => escuchas.forEach((fn) => fn({ data })),
  };
}

const SRC = `/Gotita/_expo/static/js/web/entry-${HASH}.js`;

describe('versionDeLaPagina', () => {
  it('saca los 12 primeros caracteres del hash del bundle, igual que el sw', () => {
    expect(versionDeLaPagina(documentoCon(SRC))).toBe(MI_VERSION);
  });

  it('en desarrollo (sin bundle con hash) no hay versión', () => {
    expect(versionDeLaPagina(documentoCon(null))).toBeNull();
    expect(versionDeLaPagina(undefined)).toBeNull();
  });
});

describe('hayVersionNueva', () => {
  const aviso = (version: string) => ({ tipo: 'version-del-sw', version });

  it('sólo si el sw dice una versión distinta de la mía', () => {
    expect(hayVersionNueva(aviso('otra-cosa-1'), MI_VERSION)).toBe(true);
    expect(hayVersionNueva(aviso(MI_VERSION), MI_VERSION)).toBe(false);
  });

  it('ignora mensajes que no son suyos, o mal formados', () => {
    expect(hayVersionNueva({ tipo: 'otro', version: 'x' }, MI_VERSION)).toBe(false);
    expect(hayVersionNueva({ tipo: 'version-del-sw' }, MI_VERSION)).toBe(false);
    expect(hayVersionNueva(null, MI_VERSION)).toBe(false);
    expect(hayVersionNueva('hola', MI_VERSION)).toBe(false);
  });

  it('sin saber mi propia versión nunca avisa (evita falsos avisos en desarrollo)', () => {
    expect(hayVersionNueva(aviso('x'), null)).toBe(false);
  });
});

describe('vigilarActualizaciones', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('avisa cuando el sw anuncia otra versión, y no cuando es la mía', () => {
    const sw = swFalso();
    const alHaber = jest.fn();
    vigilarActualizaciones(alHaber, { serviceWorker: sw, documento: documentoCon(SRC) });

    sw.mandar({ tipo: 'version-del-sw', version: MI_VERSION });
    expect(alHaber).not.toHaveBeenCalled();

    sw.mandar({ tipo: 'version-del-sw', version: 'aaaaaaaaaaaa' });
    expect(alHaber).toHaveBeenCalledTimes(1);
  });

  it('busca versión nueva al volver a la app, pero no al irse', async () => {
    const sw = swFalso();
    const doc = documentoCon(SRC);
    vigilarActualizaciones(jest.fn(), { serviceWorker: sw, documento: doc });

    doc.visibilityState = 'hidden';
    doc.escuchas.visibilitychange.forEach((fn) => fn());
    await Promise.resolve();
    expect(sw.update).not.toHaveBeenCalled();

    doc.visibilityState = 'visible';
    doc.escuchas.visibilitychange.forEach((fn) => fn());
    await Promise.resolve();
    await Promise.resolve();
    expect(sw.update).toHaveBeenCalledTimes(1);
  });

  it('busca también cada media hora', async () => {
    const sw = swFalso();
    vigilarActualizaciones(jest.fn(), { serviceWorker: sw, documento: documentoCon(SRC) });

    jest.advanceTimersByTime(MS_ENTRE_COMPROBACIONES);
    await Promise.resolve();
    await Promise.resolve();
    expect(sw.update).toHaveBeenCalledTimes(1);
  });

  it('si buscar falla (sin red) no rompe nada', async () => {
    const sw = swFalso();
    sw.update.mockRejectedValue(new Error('sin red'));
    vigilarActualizaciones(jest.fn(), { serviceWorker: sw, documento: documentoCon(SRC) });

    jest.advanceTimersByTime(MS_ENTRE_COMPROBACIONES);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(sw.update).toHaveBeenCalled(); // y no hay promesa rechazada sin capturar
  });

  it('al parar deja de escuchar, de buscar y de avisar', () => {
    const sw = swFalso();
    const doc = documentoCon(SRC);
    const alHaber = jest.fn();
    const parar = vigilarActualizaciones(alHaber, { serviceWorker: sw, documento: doc });

    parar();
    sw.mandar({ tipo: 'version-del-sw', version: 'otra' });
    jest.advanceTimersByTime(MS_ENTRE_COMPROBACIONES * 2);

    expect(alHaber).not.toHaveBeenCalled();
    expect(sw.update).not.toHaveBeenCalled();
    expect(doc.escuchas.visibilitychange).toHaveLength(0);
  });

  it('sin service worker (navegador viejo, build nativo) no hace nada', () => {
    const parar = vigilarActualizaciones(jest.fn(), { documento: documentoCon(SRC) });
    expect(() => parar()).not.toThrow();
  });
});
