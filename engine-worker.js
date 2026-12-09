/* Runs the search away from the UI thread so deeper bot levels do not freeze the board. */
importScripts('engine.js');

self.addEventListener('message', function (event) {
  const message = event.data || {};
  try {
    const move = self.ChessCore.chooseMove(message.state, message.level);
    self.postMessage({ id: message.id, mode: message.mode || 'move', move: move });
  } catch (error) {
    self.postMessage({ id: message.id, mode: message.mode || 'move', error: String(error && error.message || error) });
  }
});
