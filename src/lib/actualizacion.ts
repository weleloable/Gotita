/**
 * Aviso de "hay una versión nueva" para la PWA.
 *
 * El problema: el service worker nuevo se activa solo (`skipWaiting`), pero la
 * página que ya está abierta sigue con el JavaScript viejo hasta que alguien
 * la recargue, y una app instalada puede llevar días abierta. Además, un
 * navegador sólo busca un service worker nuevo al navegar, y una PWA abierta
 * en segundo plano casi nunca navega.
 *
 * La solución, en dos mitades:
 *  1. Buscar: pedir al navegador que compruebe si hay service worker nuevo
 *     al volver a la app y cada media hora.
 *  2. Avisar: cuando el sw nuevo se activa, manda un mensaje con su VERSION
 *     (ver `public/sw.js`). La página compara con la suya, que saca del nombre
 *     del bundle (`entry-<hash>.js`; VERSION son los 12 primeros caracteres de
 *     ese mismo hash, ver `scripts/preparar-web.js`). Si difieren, hay que
 *     recargar. Si no, la página ya es la nueva (acaba de abrirse, y el sw la
 *     alcanzó después) y no se molesta a nadie.
 */

export const MS_ENTRE_COMPROBACIONES = 30 * 60 * 1000;

type ServiceWorkerContenedor = {
  getRegistration: () => Promise<{ update: () => Promise<unknown> } | undefined>;
  addEventListener: (tipo: 'message', fn: (e: { data?: unknown }) => void) => void;
  removeEventListener: (tipo: 'message', fn: (e: { data?: unknown }) => void) => void;
};

type DocumentoMinimo = {
  querySelector: (selector: string) => { getAttribute: (n: string) => string | null } | null;
  visibilityState?: string;
  addEventListener: (tipo: 'visibilitychange', fn: () => void) => void;
  removeEventListener: (tipo: 'visibilitychange', fn: () => void) => void;
};

export type EntornoWeb = {
  serviceWorker?: ServiceWorkerContenedor;
  documento?: DocumentoMinimo;
};

/** La versión del build que está ejecutando esta página, o null si no se sabe
 * (servidor de desarrollo: no hay bundle con hash en el nombre). */
export function versionDeLaPagina(documento: DocumentoMinimo | undefined): string | null {
  const src = documento?.querySelector('script[src*="/_expo/static/js/web/entry-"]')?.getAttribute('src');
  const hash = src?.match(/entry-([0-9a-f]+)\.js/)?.[1];
  return hash ? hash.slice(0, 12) : null;
}

/** ¿Es este mensaje el del sw diciendo su versión, y es distinta de la mía? */
export function hayVersionNueva(datos: unknown, miVersion: string | null): boolean {
  if (!miVersion || typeof datos !== 'object' || datos === null) return false;
  const d = datos as { tipo?: unknown; version?: unknown };
  return d.tipo === 'version-del-sw' && typeof d.version === 'string' && d.version !== miVersion;
}

/**
 * Empieza a vigilar. `alHaberNueva` se llama cada vez que el sw avisa de una
 * versión distinta de la de esta página. Devuelve la función que lo para todo.
 */
export function vigilarActualizaciones(
  alHaberNueva: () => void,
  entorno: EntornoWeb
): () => void {
  const { serviceWorker, documento } = entorno;
  if (!serviceWorker) return () => undefined;

  const miVersion = versionDeLaPagina(documento);

  const alRecibirMensaje = (e: { data?: unknown }) => {
    if (hayVersionNueva(e.data, miVersion)) alHaberNueva();
  };
  serviceWorker.addEventListener('message', alRecibirMensaje);

  const buscar = () => {
    serviceWorker
      .getRegistration()
      .then((registro) => registro?.update())
      .catch(() => undefined); // Sin red no pasa nada: ya se intentará luego.
  };
  const alVolver = () => {
    if (documento?.visibilityState !== 'hidden') buscar();
  };
  documento?.addEventListener('visibilitychange', alVolver);
  const temporizador = setInterval(buscar, MS_ENTRE_COMPROBACIONES);

  return () => {
    serviceWorker.removeEventListener('message', alRecibirMensaje);
    documento?.removeEventListener('visibilitychange', alVolver);
    clearInterval(temporizador);
  };
}

/** Recarga la página. Aparte para poder sustituirla en los tests. */
export function recargarPagina(): void {
  if (typeof window !== 'undefined') window.location.reload();
}
