/* Bounded, local move-quality review. This worker never reports cheating or sends data anywhere. */
importScripts('engine.js');

self.addEventListener('message', function (event) {
  const message = event.data || {};
  if (message.mode !== 'review-move') return;
  try {
    const analysis = self.ChessCore.analyzeMove(message.state, message.move, message.options || {});
    self.postMessage({ id: message.id, mode: message.mode, analysis: analysis });
  } catch (error) {
    self.postMessage({ id: message.id, mode: message.mode, error: String(error && error.message || error) });
  }
});
