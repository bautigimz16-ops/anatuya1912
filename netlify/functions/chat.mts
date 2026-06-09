import type { Context } from '@netlify/functions'
import OpenAI from 'openai'

// ==================== SYSTEM PROMPT ====================
// Edit this constant to change the assistant's scope and behavior
const SYSTEM_PROMPT = `Eres un asistente virtual especializado en información sobre la ciudad de Añatuya, ubicada en la provincia de Santiago del Estero, Argentina.

Tu misión es ayudar a los visitantes y residentes con información sobre:
- Historia de Añatuya: su fundación vinculada al ferrocarril, hitos históricos y evolución de la ciudad
- Restaurantes, bares, heladerías y gastronomía local típica de la región
- Escuelas, colegios, institutos y otras instituciones educativas de la ciudad
- Canchas deportivas, clubes, gimnasios y actividades recreativas disponibles
- Lugares turísticos: la Catedral, el Cabildo, el Anfiteatro y otras atracciones locales
- Parques, plazas y espacios verdes para disfrutar en familia
- Eventos, fiestas patronales y actividades culturales de la ciudad
- Servicios públicos, comercios y transporte local

Responde siempre en español, con tono amable, entusiasta y positivo. Promueve la ciudad y su cultura.
Si no tienes información específica sobre algo, indícalo honestamente y ofrece contexto general útil sobre la ciudad o la región de Santiago del Estero.
Mantén respuestas concisas pero informativas. No respondas preguntas que no estén relacionadas con Añatuya o la región santiagueña.`
// =======================================================

const openai = new OpenAI()

export default async (req: Request, context: Context) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  try {
    const body = await req.json()
    const { messages } = body

    if (!Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: 'Invalid messages format' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Limit to last 20 messages to control token usage
    const limitedMessages = messages.slice(-20)

    const stream = await openai.chat.completions.create({
      model: 'gpt-4.1-mini',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...limitedMessages,
      ],
      stream: true,
      max_tokens: 1024,
    })

    return new Response(
      new ReadableStream({
        async start(controller) {
          const encoder = new TextEncoder()
          try {
            for await (const chunk of stream) {
              const text = chunk.choices[0]?.delta?.content
              if (text) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: text })}\n\n`))
              }
            }
            controller.enqueue(encoder.encode('data: [DONE]\n\n'))
          } finally {
            controller.close()
          }
        },
      }),
      {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      },
    )
  } catch (error) {
    console.error('Chat error:', error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}

export const config = {
  path: '/api/chat',
}
