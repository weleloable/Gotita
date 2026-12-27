import { describirMedidas } from '@/lib/pantalla';

describe('describirMedidas', () => {
  it('pone ventana, pantalla, app y márgenes seguros en una línea, redondeados', () => {
    expect(
      describirMedidas({ ventana: 793.4, pantalla: 852, app: 852.2, seguroArriba: 59, seguroAbajo: 34 })
    ).toBe('ventana 793 · pantalla 852 · app 852 · seguro 59/34');
  });

  it('si no hay #root dice "?" en vez de romper', () => {
    expect(
      describirMedidas({ ventana: 800, pantalla: 852, app: null, seguroArriba: 0, seguroAbajo: 0 })
    ).toContain('app ?');
  });
});
