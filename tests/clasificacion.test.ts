import { filasDeClasificacion } from '@/lib/clasificacion';

describe('filasDeClasificacion', () => {
  const usuarios = {
    a: { nombre: 'Ana', eventos: { cervezas: 2, vinos: 1 } },
    b: { nombre: 'Beto', eventos: { cervezas: 5 } },
    c: { nombre: 'Carla', eventos: {} },
  };

  it('saca una cuenta por evento, en el orden pedido, y 0 si falta', () => {
    const filas = filasDeClasificacion(usuarios, ['vinos', 'cervezas']);
    const ana = filas.find((f) => f.clave === 'a');
    expect(ana?.cuentas).toEqual([1, 2]);
    expect(filas.find((f) => f.clave === 'c')?.cuentas).toEqual([0, 0]);
  });

  it('el total es la suma de las columnas de la fila', () => {
    const filas = filasDeClasificacion(usuarios, ['cervezas', 'vinos']);
    expect(filas.map((f) => [f.nombre, f.total])).toEqual([
      ['Beto', 5],
      ['Ana', 3],
      ['Carla', 0],
    ]);
  });

  it('ordena de mayor a menor y desempata por nombre', () => {
    const filas = filasDeClasificacion(
      {
        z: { nombre: 'Zoe', eventos: { cervezas: 2 } },
        m: { nombre: 'Mario', eventos: { cervezas: 2 } },
        g: { nombre: 'Gala', eventos: { cervezas: 7 } },
      },
      ['cervezas']
    );
    expect(filas.map((f) => f.nombre)).toEqual(['Gala', 'Mario', 'Zoe']);
  });

  it('no cuenta eventos que no son columnas de la tabla', () => {
    const filas = filasDeClasificacion(
      { a: { nombre: 'Ana', eventos: { cervezas: 4, cacas: 9 } } },
      ['cervezas']
    );
    expect(filas[0].total).toBe(4);
  });
});
