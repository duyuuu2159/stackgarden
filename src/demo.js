// Synthetic sample counts. Neither run measures elapsed time.
window.StackDemo = [
  {
    "name": "baseline.folded",
    "text": "renderer;paint;raster;composite;blendTile 640\nrenderer;paint;raster;scanLine;sample 800\nrenderer;paint;raster;stroke 320\nrenderer;paint;fill;gradient;interpolate 320\nrenderer;paint;fill;pattern;sample 560\nrenderer;paint;upload 160\nrenderer;decode;texture;inflate;copy 1280\nrenderer;decode;texture;inflate;readBits 720\nrenderer;decode;texture;palette 320\nrenderer;decode;unpack;sample 400\nrenderer;decode;unpack 160\nrenderer;layout;grid;measure 720\nrenderer;layout;grid;place 400\nrenderer;layout;shape;glyph 320\nrenderer;layout;shape;kern 80\nrenderer;io;read;buffer 400\nrenderer;io;read;cache 240\nrenderer;io;write;flush 160\n"
  },
  {
    "name": "revised.folded",
    "text": "renderer;paint;raster;composite;blendTile 2760\nrenderer;paint;raster;scanLine;sample 720\nrenderer;paint;raster;stroke 840\nrenderer;paint;fill;gradient;interpolate 840\nrenderer;paint;fill;pattern;sample 960\nrenderer;paint;upload 360\nrenderer;decode;texture;inflate;copy 720\nrenderer;decode;texture;inflate;readBits 480\nrenderer;decode;texture;palette 360\nrenderer;decode;unpack;sample 720\nrenderer;decode;unpack 120\nrenderer;layout;grid;measure 720\nrenderer;layout;grid;place 600\nrenderer;layout;shape;glyph 360\nrenderer;layout;shape;kern 240\nrenderer;io;read;buffer 480\nrenderer;io;read;cache 360\nrenderer;io;write;batch 360\n"
  }
];
