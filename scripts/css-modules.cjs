// Unit tests render components without a bundler: a stylesheet answers with its own class names.
require.extensions[".css"] = module => { module.exports = new Proxy({}, { get: (_, name) => name === "__esModule" ? undefined : name }); };
