export const createAirplaneAtlas = (): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Scale 24x24 icon coordinates up to 64x64
    ctx.scale(64 / 24, 64 / 24);
    ctx.fillStyle = "#ffffff";
    const path = new Path2D(
      "M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z",
    );
    ctx.fill(path);
  }
  return canvas;
};
