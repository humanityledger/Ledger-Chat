const noop = () => {};
const toast = Object.assign(noop, { success: noop, error: noop, message: noop, info: noop, warning: noop, loading: noop, dismiss: noop, promise: noop, custom: noop });
module.exports = { toast, Toaster: () => null };
