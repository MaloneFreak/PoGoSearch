// Reads text in pictures on the phone itself, with Tesseract. Its files are in the ocr/ folder of
// this site (scripts/ocrFilesPlugin.mjs) and are downloaded the first time someone reads a picture.

const READ_WIDTH = 1080; // the text is large enough at this width, and larger pictures take longer
const MAX_PIXELS = 16_000_000; // Safari on iPhone refuses larger canvases

// Brightness of the game's text: CP and names are dark (about 85), the "CP" label and the tags next
// to them are pale (about 160), and the background is almost white.
const DARK = 85;
const PALE = 150;

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true }) };
}

/** Draws the picture at the size to read it. A long scrolling screenshot is made smaller to fit. */
export async function openPicture(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(READ_WIDTH / picture.width, Math.sqrt(MAX_PIXELS / (picture.width * picture.height)));
  const { canvas, context } = createCanvas(Math.round(picture.width * scale), Math.round(picture.height * scale));
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return { canvas, image: context.getImageData(0, 0, canvas.width, canvas.height) };
}

/** Copy with only the dark text left, which the reader gets wrong much less often. */
function keepDarkText(image, { x0 = 0, y0 = 0, x1 = image.width, y1 = image.height } = {}) {
  const [width, height] = [x1 - x0, y1 - y0];
  const { canvas, context } = createCanvas(width, height);
  const copy = context.createImageData(width, height);
  for (let i = 0; i < copy.data.length; i += 4) {
    const pixel = i / 4;
    const from = ((y0 + Math.floor(pixel / width)) * image.width + x0 + (pixel % width)) * 4;
    const brightness = 0.299 * image.data[from] + 0.587 * image.data[from + 1] + 0.114 * image.data[from + 2];
    copy.data[i] = copy.data[i + 1] = copy.data[i + 2] = ((brightness - DARK) * 255) / (PALE - DARK); // stays in 0-255
    copy.data[i + 3] = 255;
  }
  context.putImageData(copy, 0, 0);
  return canvas;
}

const DIGIT_HEIGHT = 60; // the small digits in a nickname are read wrong more often below this

/**
 * Draws only some shapes of a picture, in black on white, large enough to read. With a `digitHeight`
 * they get exactly that height, also when it makes them smaller.
 */
function drawShapes(shapes, pictureWidth, digitHeight) {
  const margin = 30;
  const left = Math.min(...shapes.map((shape) => shape.x0)) - margin;
  const top = Math.min(...shapes.map((shape) => shape.y0)) - margin;
  const width = Math.max(...shapes.map((shape) => shape.x1)) + margin - left;
  const height = Math.max(...shapes.map((shape) => shape.y1)) + margin - top;
  const { canvas, context } = createCanvas(width, height);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#000';
  for (const pixel of shapes.flatMap((shape) => shape.pixels)) {
    const x = pixel % pictureWidth;
    context.fillRect(x - left, (pixel - x) / pictureWidth - top, 1, 1);
  }
  const shapesHeight = height - 2 * margin;
  const scale = digitHeight ? digitHeight / shapesHeight : Math.max(1, DIGIT_HEIGHT / shapesHeight);
  if (scale === 1) return canvas;
  const large = createCanvas(Math.round(width * scale), Math.round(height * scale));
  large.context.imageSmoothingQuality = 'high';
  large.context.drawImage(canvas, 0, 0, large.canvas.width, large.canvas.height);
  return large.canvas;
}

/** Starts the reader. Call `close` at the end, because it holds a lot of memory. */
export async function openTextReader() {
  const { createWorker, PSM } = await import('tesseract.js');
  const folder = new URL('ocr', document.baseURI).href;
  const worker = await createWorker('eng', 1, {
    workerPath: `${folder}/worker.min.js`,
    corePath: folder,
    langPath: folder,
    workerBlobURL: false,
  });
  return {
    /** Dark words on a light background, anywhere in the picture. */
    async readDarkWords(image) {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: '' });
      const { data } = await worker.recognize(keepDarkText(image), {}, { text: false, blocks: true });
      return (data.blocks ?? [])
        .flatMap((block) => block.paragraphs)
        .flatMap((paragraph) => paragraph.lines)
        .flatMap((line) => line.words)
        .map(({ text, confidence, bbox }) => ({ text, confidence, x0: bbox.x0, y0: bbox.y0, x1: bbox.x1, y1: bbox.y1 }));
    },
    /** One line of dark text in a part of the picture. */
    async readDarkLine(image, { x0, y0, x1, y1 }) {
      const margin = 6;
      const box = {
        x0: Math.max(0, Math.floor(x0)),
        x1: Math.min(image.width, Math.ceil(x1)),
        y0: Math.max(0, Math.floor(y0) - margin),
        y1: Math.min(image.height, Math.ceil(y1) + margin),
      };
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '' });
      const { data } = await worker.recognize(keepDarkText(image, box));
      return data.text.trim();
    },
    /** Numbers, given the shapes of their digits. */
    async readNumbers(shapes, pictureWidth, digitHeight) {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789 ' });
      const { data } = await worker.recognize(drawShapes(shapes, pictureWidth, digitHeight));
      return { text: data.text.trim(), confidence: data.confidence };
    },
    close: () => worker.terminate(),
  };
}
