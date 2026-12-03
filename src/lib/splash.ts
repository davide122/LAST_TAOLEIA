/** iPhone launch screens (portrait): CSS width × height at a pixel ratio. iOS shows a blank screen without an exact match. */
export const SPLASH_DEVICES = [
  { width: 440, height: 956, ratio: 3 }, // 16 Pro Max
  { width: 402, height: 874, ratio: 3 }, // 16 Pro
  { width: 430, height: 932, ratio: 3 }, // 14/15 Pro Max, 15/16 Plus
  { width: 393, height: 852, ratio: 3 }, // 14 Pro, 15, 15 Pro, 16
  { width: 428, height: 926, ratio: 3 }, // 12/13 Pro Max, 14 Plus
  { width: 390, height: 844, ratio: 3 }, // 12, 13, 14
  { width: 375, height: 812, ratio: 3 }, // X, XS, 11 Pro, 12/13 mini
  { width: 414, height: 896, ratio: 3 }, // XS Max, 11 Pro Max
  { width: 414, height: 896, ratio: 2 }, // XR, 11
  { width: 375, height: 667, ratio: 2 }, // SE 2nd/3rd, 8
] as const;

export const splashSize = ({ width, height, ratio }: (typeof SPLASH_DEVICES)[number]) => `${width * ratio}x${height * ratio}`;

export const splashStartupImages = () => SPLASH_DEVICES.map((device) => ({
  url: `/splash/${splashSize(device)}`,
  media: `(device-width: ${device.width}px) and (device-height: ${device.height}px) and (-webkit-device-pixel-ratio: ${device.ratio}) and (orientation: portrait)`,
}));
