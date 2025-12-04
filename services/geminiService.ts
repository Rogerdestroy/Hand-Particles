import { GoogleGenAI, Type } from "@google/genai";

export const generateColorPalette = async (): Promise<string[]> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) return ['#ff0000', '#00ff00', '#0000ff'];

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: "Generate a vibrant, high-contrast 5-color palette for a sci-fi particle system. Return only the hex codes.",
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            colors: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array of hex color codes"
            }
          }
        }
      }
    });

    const json = JSON.parse(response.text || '{"colors": []}');
    return json.colors.length > 0 ? json.colors : ['#00ffff', '#ff00ff', '#ffff00'];
  } catch (error) {
    console.error("Gemini Color Gen Error:", error);
    return ['#ffffff', '#888888', '#222222']; // Fallback
  }
};

export const generateParticleTexture = async (prompt: string = "A glowing magical rune symbol, white on black background"): Promise<string | null> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) return null;

  try {
    const ai = new GoogleGenAI({ apiKey });
    // Using gemini-2.5-flash-image for generation (nano banana)
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        // Nano banana doesn't support responseMimeType/Schema
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Gemini Image Gen Error:", error);
    return null;
  }
};