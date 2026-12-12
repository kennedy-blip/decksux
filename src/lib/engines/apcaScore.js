function linearize(channel) {
  return (channel / 255) ** 2.4;
}

export function relativeLuminance(color) {
  const match = String(color).match(/^#([0-9a-f]{6})$/i);
  if (!match) throw new TypeError(`Expected a six-digit hex color, received "${color}"`);
  const hex = match[1];
  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);
  return (
    0.2126729 * linearize(red) +
    0.7151522 * linearize(green) +
    0.072175 * linearize(blue)
  );
}

export function apcaContrast(textColor, backgroundColor) {
  const text = relativeLuminance(textColor);
  const background = relativeLuminance(backgroundColor);
  let textSoft = text;
  let backgroundSoft = background;

  if (text > background) {
    textSoft = text ** 0.56;
    backgroundSoft = background ** 0.65;
    const contrast = (textSoft - backgroundSoft) * 114.14;
    return Math.abs(contrast) < 0.1 ? 0 : contrast;
  }

  textSoft = text ** 0.62;
  backgroundSoft = background ** 0.56;
  const contrast = (textSoft - backgroundSoft) * 114.14;
  return Math.abs(contrast) < 0.1 ? 0 : contrast;
}

export function apcaGrade(score) {
  const magnitude = Math.abs(score);
  if (magnitude >= 75) return 'AAA';
  if (magnitude >= 60) return 'AA';
  if (magnitude >= 45) return 'Header only';
  return 'Fail';
}
