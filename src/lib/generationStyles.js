// Public, original preview art; no provider request or credit charge.
export const GENERATION_STYLES = [
  {
    "id": "realism",
    "label": "Hyperrealistic",
    "category": "Photo",
    "direction": "ultra-photorealistic, natural optical detail, physically plausible materials, realistic skin texture, restrained color grading",
    "preview": "/studio-styles/realism.svg"
  },
  {
    "id": "cinema",
    "label": "Cinematic",
    "category": "Film",
    "direction": "cinematic composition, atmospheric depth, filmic highlights, controlled contrast, natural cinematic color grading",
    "preview": "/studio-styles/cinema.svg"
  },
  {
    "id": "anime",
    "label": "Anime",
    "category": "Illustration",
    "direction": "hand-drawn anime aesthetic, expressive clean linework, cel-shaded character design, painterly backgrounds",
    "preview": "/studio-styles/anime.svg"
  },
  {
    "id": "cartoon",
    "label": "Cartoon",
    "category": "Illustration",
    "direction": "playful cartoon aesthetic, bold outlines, expressive rounded shapes, vibrant flat colors",
    "preview": "/studio-styles/cartoon.svg"
  },
  {
    "id": "3d",
    "label": "3D animation",
    "category": "3D",
    "direction": "high-quality stylized 3D animation, rounded sculpted forms, realistic soft studio lighting, appealing material textures",
    "preview": "/studio-styles/3d.svg"
  },
  {
    "id": "editorial",
    "label": "Editorial",
    "category": "Photo",
    "direction": "premium editorial photography, sculptural composition, refined styling, soft directional light, restrained palette",
    "preview": "/studio-styles/editorial.svg"
  },
  {
    "id": "watercolor",
    "label": "Watercolor",
    "category": "Illustration",
    "direction": "transparent watercolor washes, textured paper, soft pigment blooms, delicate edges",
    "preview": "/studio-styles/watercolor.svg"
  },
  {
    "id": "noir",
    "label": "Film noir",
    "category": "Film",
    "direction": "black and white noir photography, deep shadows, dramatic directional light, classic film grain",
    "preview": "/studio-styles/noir.svg"
  },
  {
    "id": "cyberpunk",
    "label": "Cyberpunk",
    "category": "Film",
    "direction": "futuristic neon-lit urban atmosphere, reflective surfaces, magenta and cyan lighting, cinematic night photography",
    "preview": "/studio-styles/cyberpunk.svg"
  },
  {
    "id": "vintage",
    "label": "Vintage film",
    "category": "Film",
    "direction": "analog film photography, faded warm colors, subtle grain, nostalgic natural light",
    "preview": "/studio-styles/vintage.svg"
  },
  {
    "id": "product",
    "label": "Product studio",
    "category": "Photo",
    "direction": "premium commercial product photography, clean studio backdrop, sculptural softbox lighting, precise material detail",
    "preview": "/studio-styles/product.svg"
  },
  {
    "id": "ink",
    "label": "Graphic novel",
    "category": "Illustration",
    "direction": "bold ink illustration, high contrast, graphic novel panel aesthetic, crosshatched shadows",
    "preview": "/studio-styles/ink.svg"
  }
];
export function getStyle(id){return GENERATION_STYLES.find(style=>style.id===id)||null;}
export function styleDirection(id,custom=""){return id==="custom"?custom.trim():getStyle(id)?.direction||"";}
