// Leer lo que hay en la gráfica sin detener el juego: se pide, se sigue dibujando y se recoge cuando ya está listo.
const post = new MessageChannel(), queue = []; post.port1.onmessage = () => queue.shift()?.();
// un respiro entre tandas: el siguiente cuadro o, con la pestaña escondida, cuanto antes
export const tick = () => new Promise(ok => { if (document.hidden) { queue.push(ok); post.port2.postMessage(0); return; } let done = false; const f = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(f); setTimeout(f, 90); });

// rects: [x, y, ancho, alto] · atts: qué lienzos del destino. Devuelve por cada rectángulo un arreglo con sus píxeles RGBA de cada lienzo
export async function read(r, rt, rects, atts = [0]) {
  const gl = r.getContext(), was = r.getRenderTarget(), size = rects.reduce((a, q) => a + q[2] * q[3] * 4, 0) * atts.length, b = gl.createBuffer(); let o = 0;
  r.setRenderTarget(rt); r.state.bindFramebuffer(gl.FRAMEBUFFER, r.properties.get(rt).__webglFramebuffer); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ);
  const at = atts.map(a => { gl.readBuffer(gl.COLOR_ATTACHMENT0 + a); return rects.map(([x, y, w, h]) => { const p = o; gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); o += w * h * 4; return p; }); });
  gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); r.setRenderTarget(was); const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  do { await tick(); if (gl.isContextLost()) throw new Error('Se perdió la gráfica'); } while (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED);
  const all = new Uint8Array(size); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, all); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(b); gl.deleteSync(s);
  return rects.map((q, i) => at.map(l => all.subarray(l[i], l[i] + q[2] * q[3] * 4)));
}
// espera, sin bloquear, a que la gráfica termine todo lo pedido hasta ahora
export async function settle(r, max = 4000) { const gl = r.getContext(), s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); gl.flush(); do await tick(); while (!gl.isContextLost() && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t < max); gl.deleteSync(s); }
