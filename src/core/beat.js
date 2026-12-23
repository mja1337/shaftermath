// Browsers stop drawing a window you cannot see. In co-op the game has to keep going, so this ticks in the background.
setInterval(() => postMessage(0), 40);
