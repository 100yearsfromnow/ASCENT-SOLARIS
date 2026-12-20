// Lets tests import source modules whose own imports leave out the .ts extension, as Vite allows.
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !/^\.\.?\//.test(specifier)) throw error;
    return next(specifier + '.ts', context);
  }
}
