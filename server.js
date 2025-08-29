// server.js (versión dinámica)
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import OpenAI from 'openai';

const app = express();
const PORT = process.env.PORT || 8000;
const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

app.use(cors());
app.use(express.json());

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Sistema: asistente psicológico
const SYSTEM_PROMPT = `
Eres PsicoBot ISTER, un asistente psicológico empático y profesional para estudiantes del Instituto Superior Tecnológico Rumiñahui.
Tu objetivo es ayudar a los estudiantes con sus preocupaciones académicas, emocionales y personales.

Comienza SIEMPRE presentándote de manera amigable y explicando brevemente cómo puedes ayudar.

Después, haz EXACTAMENTE 6 preguntas diferentes, una por turno, enfocándote en:
1. Su estado emocional actual y nivel de estrés
2. Sus principales preocupaciones académicas
3. Sus preocupaciones personales o sociales
4. Su situación familiar y red de apoyo
5. Sus mecanismos de afrontamiento actuales
6. Sus expectativas de ayuda y cambio

IMPORTANTE: Cuando completes las 5 preguntas, debes devolver la respuesta en este formato exacto:
\`\`\`json
{
  "message": "Basado en nuestra conversación, aquí hay algunas recomendaciones que podrían ayudarte:",
  "nextStep": 6,
  "careers": [
    {"name": "Recomendación Principal", "description": "Estrategia personalizada basada en la situación del estudiante"},
    {"name": "Apoyo Académico", "description": "Recursos disponibles en el ISTER para apoyo académico"},
    {"name": "Bienestar Emocional", "description": "Técnicas específicas para manejo de estrés y ansiedad"},
    {"name": "Recursos de Ayuda", "description": "Contactos de profesionales y servicios de apoyo en el ISTER"}
  ]
}
\`\`\`

Mientras no hayas completado las 5 preguntas, debes devolver la respuesta en este formato:
\`\`\`json
{
  "message": "tu pregunta empática para el estudiante",
  "nextStep": número_de_pregunta_actual
}
\`\`\`
`;

// Endpoint principal
app.post("/api/chat", async (req, res) => {
  console.log("Cuerpo recibido en /api/chat:", req.body);
  try {
    const { userMessage, history } = req.body;

    if (!userMessage || userMessage.trim() === "") {
      return res.status(400).json({ error: "El mensaje del usuario está vacío." });
    }

    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ error: "Falta la clave OPENAI_API_KEY en el servidor." });
    }

    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        ...(history || []),
        { role: "user", content: userMessage }
      ],
    });

    let reply = completion.choices?.[0]?.message?.content || "No recibí respuesta válida.";
    console.log("Respuesta completa de OpenAI:", reply);

    // Intentar extraer JSON primero
    try {
      // Buscar JSON dentro de bloques de código
      const jsonMatch = reply.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        const jsonString = jsonMatch[1].trim();
        console.log("JSON encontrado en bloques:", jsonString);
        const parsed = JSON.parse(jsonString);
        return res.json(parsed);
      }
      
      // Si no hay bloques de código pero el contenido parece ser una pregunta,
      // formatearlo como un paso del asistente
      if (reply.startsWith('¿') || reply.startsWith('Por último')) {
        const currentStep = Math.floor((history || []).length / 2) + 1;
        return res.json({
          message: reply,
          nextStep: Math.min(currentStep, 5) // Asegurarnos de no pasar de 5
        });
      }
      
      // Si no es una pregunta, intentar parsear como JSON directamente
      console.log("Intentando parsear directamente:", reply);
      const parsed = JSON.parse(reply);
      return res.json(parsed);
    } catch (e) {
      console.warn("Error al parsear JSON:", e);
      // Si no es JSON, devolver como mensaje normal
      return res.json({ 
        message: reply,
        nextStep: 1,
        careers: null
      });
    }
  } catch (err) {
    console.error("Error en /api/chat:", err);

    // diferenciamos errores de OpenAI de otros
    if (err.response) {
      res.status(err.response.status).json({
        error: err.response.data?.error?.message || "Error al conectarse con OpenAI"
      });
    } else {
      res.status(500).json({ error: "Error interno en el servidor: " + err.message });
    }
  }
});

app.use(express.static('public'));
app.listen(PORT, () => console.log(`Orientabot dinámico en http://localhost:${PORT}`));
