// Typed decimals (weights, measurements). A number input shows "77,8" or "77.8" depending on
// the browser's region, so these fields are text inputs with the decimal keypad instead:
// the app always shows a point, and a typed comma (or Arabic digits) is read as the same value.
const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
export function typedDecimal(raw) {
  const text = String(raw ?? '')
    .replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf)))
    .replace(/[,٫]/g, '.')
    .replace(/[^\d.]/g, '');
  const dot = text.indexOf('.');
  return dot === -1 ? text : text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, '');
}
export const DECIMAL_INPUT = { type: 'text', inputMode: 'decimal', autoComplete: 'off', pattern: '[0-9]*[.]?[0-9]*' };
