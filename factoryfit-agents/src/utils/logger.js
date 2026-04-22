const ts = () => new Date().toISOString();

export const logger = {
  info: (...a) => console.log(`[INFO ${ts()}]`, ...a),
  warn: (...a) => console.warn(`[WARN ${ts()}]`, ...a),
  error: (...a) => console.error(`[ERROR ${ts()}]`, ...a),
  debug: (...a) => {
    if (process.env.DEBUG === 'true') console.log(`[DEBUG ${ts()}]`, ...a);
  }
};
