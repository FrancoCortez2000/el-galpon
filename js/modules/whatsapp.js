/* =============================================================================
   WHATSAPP
   -----------------------------------------------------------------------------
   Arma el texto del pedido y el link al chat con el local. El pedido también
   se registra en la base (ver js/modules/order.js); WhatsApp es el canal
   para hablar con el cliente y el respaldo si la base no responde.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  /* Intl usa espacios duros que algunos teclados de WhatsApp muestran raros */
  const money = (n) => G.format.money(n).replace(/\u00a0/g, ' ');

  G.whatsapp = {
    /**
     * @param {object} order
     *   number    número de pedido (ej. "K7Q4")
     *   lines     líneas del carrito (snapshot)
     *   totals    resultado de G.pricing.totals
     *   mode      'delivery' | 'pickup'
     *   zone      { name } barrio elegido (delivery)
     *   customer  { name, phone, address, reference, payment, cashAmount, notes }
     */
    buildMessage(order) {
      const { number, lines, totals, mode, zone, customer } = order;
      const payment = G.config.payments.find((p) => p.id === customer.payment);
      const out = [];

      out.push(`¡Hola ${G.config.name}! Quiero hacer un pedido.`);
      if (number) out.push(`*Pedido #${number}*`);
      out.push('');
      lines.forEach((l) => out.push(`• ${l.qty} x ${l.name}: ${money(l.total)}`));
      out.push('');
      out.push(`Subtotal: ${money(totals.subtotal)}`);
      if (mode === 'delivery') {
        out.push(`Envío${zone ? ` a ${zone.name}` : ''}: ${totals.deliveryFee ? money(totals.deliveryFee) : 'gratis'}`);
      }
      out.push(`*Total: ${money(totals.total)}*`);
      out.push('');
      out.push(`*Nombre:* ${customer.name}`);
      if (mode === 'delivery') {
        out.push(`*Entrega:* delivery${zone ? ` (${zone.name})` : ''}`);
        out.push(`*Dirección:* ${customer.address}${customer.reference ? ` (${customer.reference})` : ''}`);
      } else {
        out.push('*Entrega:* retiro en el local');
      }
      let payLine = `*Pago:* ${payment ? payment.label : customer.payment}`;
      if (payment && payment.askChange && customer.cashAmount) payLine += ` (pago con ${customer.cashAmount})`;
      if (payment && payment.showAlias) payLine += ' (te mando el comprobante por acá)';
      out.push(payLine);
      if (customer.notes) out.push(`*Aclaraciones:* ${customer.notes}`);

      return out.join('\n');
    },

    /**
     * El mensaje como HTML para mostrarlo en la página (modo demo):
     * escapa todo, *negrita* de WhatsApp → <strong>, saltos → <br>.
     */
    toHtml(message) {
      return G.dom
        .esc(message)
        .replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');
    },

    /** Link al chat con el mensaje cargado. Se usa en un <a> real (ver order.js). */
    url(message) {
      const base = `https://wa.me/${G.config.whatsapp}`;
      return message ? `${base}?text=${encodeURIComponent(message)}` : base;
    },
  };
})(window.Galpon);
