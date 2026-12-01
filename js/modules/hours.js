/* =============================================================================
   HORARIOS
   -----------------------------------------------------------------------------
   Calcula si el local está abierto ahora (incluye turnos que cruzan la
   medianoche) y dibuja la tabla de horarios de la sección "Horarios".
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const DAY = 1440; // minutos en un día
  const WEEK = DAY * 7;
  const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  /* Orden en que se muestran los días (semana argentina: arranca el lunes) */
  const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

  const toMinutes = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };

  /** Turnos como intervalos en minutos desde el domingo 00:00 */
  function weekIntervals(schedule) {
    const out = [];
    for (let day = 0; day < 7; day++) {
      (schedule[day] || []).forEach(([open, close]) => {
        const start = day * DAY + toMinutes(open);
        let end = day * DAY + toMinutes(close);
        if (end <= start) end += DAY; // cierra después de medianoche
        out.push({ day, open, close, start, end });
      });
    }
    return out;
  }

  G.hours = {
    /**
     * @returns {{open:boolean, label:string}}
     */
    status(now = new Date()) {
      const t = now.getDay() * DAY + now.getHours() * 60 + now.getMinutes();
      const intervals = weekIntervals(G.config.schedule);

      /* ¿Abierto? (t + WEEK cubre el turno del sábado que termina el domingo) */
      const current = intervals.find((i) => (t >= i.start && t < i.end) || (t + WEEK >= i.start && t + WEEK < i.end));
      if (current) {
        return { open: true, label: `Abierto ahora, cerramos a las ${current.close}` };
      }

      /* Próxima apertura */
      let next = null;
      let bestDelta = Infinity;
      intervals.forEach((i) => {
        let delta = i.start - t;
        if (delta < 0) delta += WEEK;
        if (delta < bestDelta) {
          bestDelta = delta;
          next = i;
        }
      });
      if (!next) return { open: false, label: 'Cerrado por ahora' };

      const today = now.getDay();
      let when;
      if (next.day === today && bestDelta < DAY) when = 'hoy';
      else if (next.day === (today + 1) % 7) when = 'mañana';
      else when = `el ${DAY_NAMES[next.day]}`;

      return { open: false, label: `Cerrado. Abrimos ${when} a las ${next.open}` };
    },

    /** Pinta el estado (abierto/cerrado) en todos los [data-status] */
    renderStatus() {
      const { open, label } = this.status();
      G.dom.$$('[data-status]').forEach((el) => {
        el.textContent = label;
        el.classList.toggle('is-open', open);
        el.classList.toggle('is-closed', !open);
      });
    },

    /** Tabla de horarios con el día de hoy resaltado */
    renderTable(container) {
      if (!container) return;
      const today = new Date().getDay();
      container.innerHTML = DISPLAY_ORDER.map((day) => {
        const shifts = G.config.schedule[day] || [];
        /* Un turno por renglón (domingo tiene mediodía y noche) */
        const text = shifts.length ? shifts.map(([o, c]) => `<span>${o} a ${c}</span>`).join('') : 'Cerrado';
        const isToday = day === today;
        const name = DAY_NAMES[day];
        return `
          <div class="hours__row${isToday ? ' is-today' : ''}"${isToday ? ' aria-current="date"' : ''}>
            <dt>${name.charAt(0).toUpperCase() + name.slice(1)}${isToday ? ' <span class="hours__today">hoy</span>' : ''}</dt>
            <dd>${text}</dd>
          </div>`;
      }).join('');
    },
  };
})(window.Galpon);
