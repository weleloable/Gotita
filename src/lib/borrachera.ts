/**
 * El "test del borracho": al sumar una bebida hay que dibujar con el dedo una
 * figura sencilla (triángulo, cuadrado o círculo). Se valora lo bien que se
 * ha seguido el contorno y, según el porcentaje, se dice lo borracho que
 * estás. Es un chiste: no mide alcohol de verdad.
 *
 * Todo son funciones puras sobre puntos {x, y} dentro de un lienzo cuadrado de
 * lado `tam`, para poder probarlas sin pantalla.
 */

export type Punto = { x: number; y: number };
export type Figura = 'triangulo' | 'cuadrado' | 'circulo';

export const FIGURAS: Figura[] = ['triangulo', 'cuadrado', 'circulo'];

export const NOMBRE_DE_FIGURA: Record<Figura, string> = {
  triangulo: 'triángulo',
  cuadrado: 'cuadrado',
  circulo: 'círculo',
};

export function figuraAlAzar(azar: () => number = Math.random): Figura {
  return FIGURAS[Math.min(FIGURAS.length - 1, Math.floor(azar() * FIGURAS.length))];
}

/** Contorno de la figura como polígono cerrado (el último punto repite el primero). */
export function contornoDe(figura: Figura, tam: number): Punto[] {
  if (figura === 'circulo') {
    const pasos = 96;
    const centro = tam / 2;
    const radio = tam * 0.37;
    return Array.from({ length: pasos + 1 }, (_, i) => {
      const angulo = (2 * Math.PI * i) / pasos;
      return { x: centro + radio * Math.cos(angulo), y: centro + radio * Math.sin(angulo) };
    });
  }
  if (figura === 'cuadrado') {
    const a = tam * 0.17;
    const b = tam - a;
    return [
      { x: a, y: a },
      { x: b, y: a },
      { x: b, y: b },
      { x: a, y: b },
      { x: a, y: a },
    ];
  }
  return [
    { x: tam * 0.5, y: tam * 0.14 },
    { x: tam * 0.89, y: tam * 0.8 },
    { x: tam * 0.11, y: tam * 0.8 },
    { x: tam * 0.5, y: tam * 0.14 },
  ];
}

function distancia(a: Punto, b: Punto): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Longitud total de una poligonal. */
function longitud(puntos: Punto[]): number {
  let total = 0;
  for (let i = 1; i < puntos.length; i++) total += distancia(puntos[i - 1], puntos[i]);
  return total;
}

/** Reparte puntos a distancia fija a lo largo de la poligonal, para que lo
 * lento (muchos puntos juntos) no pese más que lo rápido. */
export function remuestrear(puntos: Punto[], paso: number): Punto[] {
  if (puntos.length === 0) return [];
  const salida: Punto[] = [puntos[0]];
  let pendiente = paso;
  for (let i = 1; i < puntos.length; i++) {
    let desde = puntos[i - 1];
    const hasta = puntos[i];
    let resto = distancia(desde, hasta);
    while (resto >= pendiente && resto > 0) {
      const t = pendiente / resto;
      desde = { x: desde.x + (hasta.x - desde.x) * t, y: desde.y + (hasta.y - desde.y) * t };
      salida.push(desde);
      resto = distancia(desde, hasta);
      pendiente = paso;
    }
    pendiente -= resto;
  }
  return salida;
}

function distanciaASegmento(p: Punto, a: Punto, b: Punto): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const largo2 = dx * dx + dy * dy;
  const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / largo2));
  return distancia(p, { x: a.x + t * dx, y: a.y + t * dy });
}

function distanciaAlContorno(p: Punto, contorno: Punto[]): number {
  let mejor = Infinity;
  for (let i = 1; i < contorno.length; i++) {
    mejor = Math.min(mejor, distanciaASegmento(p, contorno[i - 1], contorno[i]));
  }
  return mejor;
}

/** 1 si está sobre la línea, bajando hasta 0 a `tolerancia` de distancia. */
function acierto(distanciaPx: number, tolerancia: number): number {
  const r = distanciaPx / tolerancia;
  return Math.max(0, 1 - r * r);
}

/**
 * Porcentaje (0-100) de lo bien que el trazo sigue la figura.
 *
 * Mira las dos direcciones y las multiplica (basta con fallar en una):
 * - precisión: cuánto de lo dibujado cae sobre la figura;
 * - cobertura: cuánto de la figura ha quedado dibujado.
 * Sin lo segundo, un garabato diminuto encima de la línea sacaría nota.
 */
export function valorarTrazo(figura: Figura, trazo: Punto[], tam: number): number {
  const paso = tam / 60;
  const dibujo = remuestrear(trazo, paso);
  // Menos de ~un 12% del lado de recorrido es un toque, no una figura.
  if (dibujo.length < 6 || longitud(trazo) < tam * 0.5) return 0;

  const contorno = contornoDe(figura, tam);
  const referencia = remuestrear(contorno, paso);
  const tolerancia = tam * 0.045;

  const precision =
    dibujo.reduce((suma, p) => suma + acierto(distanciaAlContorno(p, contorno), tolerancia), 0) /
    dibujo.length;

  const cobertura =
    referencia.reduce((suma, r) => {
      let mejor = Infinity;
      for (const p of dibujo) mejor = Math.min(mejor, distancia(p, r));
      return suma + acierto(mejor, tolerancia);
    }, 0) / referencia.length;

  return Math.round(100 * precision * cobertura);
}

export type NivelBorrachera = { titulo: string; mensaje: string };

/** Qué se le dice a quien ha sacado ese porcentaje. */
export function nivelDeBorrachera(porcentaje: number): NivelBorrachera {
  if (porcentaje >= 85) return { titulo: 'Sobrio', mensaje: 'Pulso de cirujano. Aquí no ha bebido nadie.' };
  if (porcentaje >= 70) return { titulo: 'Achispado', mensaje: 'Un puntito alegre, pero tirando a bien.' };
  if (porcentaje >= 50) return { titulo: 'Borracho', mensaje: 'La figura se parece... con buena voluntad.' };
  if (porcentaje >= 30) return { titulo: 'Muy borracho', mensaje: 'Eso no era ninguna figura. Ve despacio.' };
  return { titulo: 'Cogorza total', mensaje: 'Hoy no conduces. Ni dibujas.' };
}
