/* Simulamos un visitante con el reloj en otra zona horaria: el estado
   abierto/cerrado tiene que salir igual con la hora de Argentina. */
process.env.TZ = 'Asia/Tokyo';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGalpon } = require('./helpers/load');

const G = loadGalpon(['js/config.js', 'js/utils/helpers.js', 'js/modules/hours.js']);

test('viernes 20:00 en Argentina: abierto', () => {
  assert.deepEqual(
    { ...G.hours.status(new Date('2026-12-04T23:00:00Z')) },
    { open: true, label: 'Abierto ahora, cerramos a las 01:00' }
  );
});

test('lunes 23:00 en Argentina: cerrado, abre mañana', () => {
  assert.deepEqual(
    { ...G.hours.status(new Date('2026-12-01T02:00:00Z')) },
    { open: false, label: 'Cerrado. Abrimos mañana a las 19:30' }
  );
});

test('lunes 00:15 sigue el turno del domingo (cruza medianoche)', () => {
  assert.equal(G.hours.status(new Date('2026-12-07T03:15:00Z')).open, true);
});

test('domingo 00:30 sigue el turno del sábado (cruza el fin de semana)', () => {
  assert.deepEqual(
    { ...G.hours.status(new Date('2026-12-06T03:30:00Z')) },
    { open: true, label: 'Abierto ahora, cerramos a las 01:00' }
  );
});

test('parts da día y minutos de Argentina', () => {
  assert.deepEqual({ ...G.hours.parts(new Date('2026-12-04T23:00:00Z')) }, { day: 5, minutes: 1200 });
});
