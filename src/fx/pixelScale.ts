/**
 * Internal pixels per "art pixel": 1 at the original 240-pixel short side. Shaders
 * that dither, halftone or size things in pixels divide by it, so the pixel-art
 * look holds at every internal resolution. One shared uniform object.
 */
export const pixelScale={value:1};
