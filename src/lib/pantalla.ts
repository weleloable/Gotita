/**
 * Medidas de la pantalla, para la línea de diagnóstico de Perfil.
 *
 * Existe porque en un iPhone con la app instalada no se puede ver desde fuera
 * qué alto da el navegador a la página, y las capturas sólo enseñan el
 * resultado, no el porqué. Con estos números se ve de un vistazo si
 * `innerHeight` se queda corto respecto a `screen.height`.
 */

export type Medidas = {
  ventana: number;
  pantalla: number;
  app: number | null;
  seguroArriba: number;
  seguroAbajo: number;
};

/** "ventana 793 · pantalla 852 · app 852 · seguro 59/34" */
export function describirMedidas(m: Medidas): string {
  return [
    `ventana ${Math.round(m.ventana)}`,
    `pantalla ${Math.round(m.pantalla)}`,
    `app ${m.app === null ? '?' : Math.round(m.app)}`,
    `seguro ${Math.round(m.seguroArriba)}/${Math.round(m.seguroAbajo)}`,
  ].join(' · ');
}

/** Lee las medidas del navegador, o null fuera de la web. */
export function leerMedidas(seguroArriba: number, seguroAbajo: number): Medidas | null {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !window.screen) return null;
  const raiz = document.getElementById?.('root');
  return {
    ventana: window.innerHeight,
    pantalla: window.screen.height,
    app: raiz ? raiz.getBoundingClientRect().height : null,
    seguroArriba,
    seguroAbajo,
  };
}
