import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'

export const runtime = 'nodejs'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, { apiVersion: '2024-06-20' })

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { address, yards, materialId, handUnload, deliveryDate, distanceMiles, pricing } = body

    // Basic validation
    if (!pricing || !pricing.material || !pricing.total) {
      return NextResponse.json({ error: 'Invalid pricing payload' }, { status: 400 })
    }

    const line_items = [
      {
        price_data: {
          currency: 'usd',
          product_data: { name: `Material — ${pricing.material.name}` },
          unit_amount: Math.round((pricing.materialSubtotal / yards) * 100),
        },
        quantity: yards,
      },
      {
        price_data: {
          currency: 'usd',
          product_data: { name: 'Delivery & Surcharges' },
          unit_amount: Math.round(pricing.deliverySubtotal * 100),
        },
        quantity: 1,
      },
    ]

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items,
      automatic_tax: { enabled: true },
      success_url: process.env.SUCCESS_URL || 'https://example.com/thank-you?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: process.env.CANCEL_URL || 'https://example.com/cancelled',
      metadata: {
        address,
        yards: String(yards),
        materialId,
        handUnload: handUnload ? 'yes' : 'no',
        deliveryDate,
        distanceMiles: distanceMiles?.toFixed?.(2) || '',
      }
    })

    return NextResponse.json({ sessionId: session.id, publicKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY })
  } catch (e: any) {
    console.error(e)
    return NextResponse.json({ error: 'Unable to create checkout session' }, { status: 400 })
  }
}
