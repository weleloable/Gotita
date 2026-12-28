import {
  contornoDe,
  FIGURAS,
  figuraAlAzar,
  NOMBRE_DE_FIGURA,
  nivelDeBorrachera,
  remuestrear,
  valorarTrazo,
  type Figura,
  type Punto,
} from '@/lib/borrachera';

const TAM = 300;

/** Un trazo "humano": el contorno exacto con una desviación fija y repetible. */
function trazoConRuido(figura: Figura, amplitud: number): Punto[] {
  return remuestrear(contornoDe(figura, TAM), 4).map((p, i) => ({
    x: p.x + amplitud * Math.sin(i * 1.7),
    y: p.y + amplitud * Math.cos(i * 2.3),
  }));
}

describe('valorarTrazo', () => {
  it.each(FIGURAS)('el contorno exacto del %s saca casi el 100%', (figura) => {
    const trazo = remuestrear(contornoDe(figura, TAM), 3);
    expect(valorarTrazo(figura, trazo, TAM)).toBeGreaterThanOrEqual(97);
  });

  it.each(FIGURAS)('un %s dibujado con pulso normal (unos 4 px de error) sigue siendo "sobrio"', (figura) => {
    expect(valorarTrazo(figura, trazoConRuido(figura, 4), TAM)).toBeGreaterThanOrEqual(80);
  });

  it('cuanto peor pulso, menos nota', () => {
    const bueno = valorarTrazo('circulo', trazoConRuido('circulo', 4), TAM);
    const regular = valorarTrazo('circulo', trazoConRuido('circulo', 22), TAM);
    const malo = valorarTrazo('circulo', trazoConRuido('circulo', 55), TAM);
    expect(bueno).toBeGreaterThan(regular);
    expect(regular).toBeGreaterThan(malo);
  });

  it('dibujar la figura equivocada no vale: un círculo pedido como cuadrado queda bajo', () => {
    const circulo = remuestrear(contornoDe('circulo', TAM), 3);
    expect(valorarTrazo('cuadrado', circulo, TAM)).toBeLessThan(75);
  });

  it('media figura saca menos que la figura entera', () => {
    const entero = remuestrear(contornoDe('circulo', TAM), 3);
    const mitad = entero.slice(0, Math.floor(entero.length / 2));
    expect(valorarTrazo('circulo', mitad, TAM)).toBeLessThan(valorarTrazo('circulo', entero, TAM) - 30);
  });

  it('un toque suelto o un trazo vacío sacan 0', () => {
    expect(valorarTrazo('circulo', [], TAM)).toBe(0);
    expect(valorarTrazo('circulo', [{ x: 150, y: 150 }], TAM)).toBe(0);
    expect(
      valorarTrazo('circulo', [{ x: 150, y: 150 }, { x: 152, y: 151 }, { x: 153, y: 153 }], TAM)
    ).toBe(0);
  });

  it('un garabato lejos de la figura saca poco', () => {
    const garabato: Punto[] = Array.from({ length: 80 }, (_, i) => ({
      x: 20 + (i % 2) * 30,
      y: 20 + i * 1.5,
    }));
    expect(valorarTrazo('circulo', garabato, TAM)).toBeLessThan(30);
  });
});

describe('nivelDeBorrachera', () => {
  it('sube de sobrio a cogorza según baja el porcentaje', () => {
    const titulos = [100, 85, 75, 60, 40, 10, 0].map((p) => nivelDeBorrachera(p).titulo);
    expect(titulos).toEqual([
      'Sobrio',
      'Sobrio',
      'Achispado',
      'Borracho',
      'Muy borracho',
      'Cogorza total',
      'Cogorza total',
    ]);
  });
});

describe('figuraAlAzar', () => {
  it('reparte todas las figuras y nunca se sale de la lista', () => {
    expect(figuraAlAzar(() => 0)).toBe(FIGURAS[0]);
    expect(figuraAlAzar(() => 0.99)).toBe(FIGURAS[FIGURAS.length - 1]);
    expect(figuraAlAzar(() => 1)).toBe(FIGURAS[FIGURAS.length - 1]);
    const vistas = new Set(FIGURAS.map((_, i) => figuraAlAzar(() => (i + 0.5) / FIGURAS.length)));
    expect(vistas.size).toBe(FIGURAS.length);
  });

  it('hay figuras complejas y todas tienen contorno dentro del lienzo y nombre con artículo', () => {
    expect(FIGURAS.length).toBeGreaterThanOrEqual(8);
    for (const figura of FIGURAS) {
      expect(NOMBRE_DE_FIGURA[figura]).toMatch(/^(un|una) /);
      for (const p of contornoDe(figura, TAM)) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(TAM);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(TAM);
      }
    }
  });

  it('las figuras nuevas no son simétricas respecto a ningún eje del lienzo', () => {
    const nuevas: Figura[] = ['estrella', 'rayo', 'casa', 'flecha', 'pez', 'luna'];
    const cerca = (a: Punto, ps: Punto[]) => ps.some((q) => Math.hypot(a.x - q.x, a.y - q.y) < 6);
    for (const figura of nuevas) {
      const c = remuestrear(contornoDe(figura, TAM), 5);
      const espejoH = c.map((p) => ({ x: TAM - p.x, y: p.y }));
      const espejoV = c.map((p) => ({ x: p.x, y: TAM - p.y }));
      expect(espejoH.every((p) => cerca(p, c))).toBe(false);
      expect(espejoV.every((p) => cerca(p, c))).toBe(false);
    }
  });
});

describe('exigencia de la nota', () => {
  it('un dibujo muy malo (unos 35 px de error en 300) no pasa de "muy borracho"', () => {
    for (const figura of FIGURAS) {
      expect(valorarTrazo(figura, trazoConRuido(figura, 35), TAM)).toBeLessThan(45);
    }
  });

  it('un dibujo cuidadoso (unos 6 px) sigue siendo sobrio', () => {
    for (const figura of FIGURAS) {
      expect(valorarTrazo(figura, trazoConRuido(figura, 6), TAM)).toBeGreaterThanOrEqual(85);
    }
  });
});
