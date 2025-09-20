'use client'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, Truck, CreditCard, Trees, Leaf, MapPin, Calculator, Calendar, DollarSign } from 'lucide-react'

type Material = { id: string; name: string; pricePerYd: number; type: 'mulch'|'soil'|'gravel' }

const CONFIG = {
  companyName: 'Kuts & Kleans Mulch',
  depot: { lat: 30.2672, lng: -97.7431 },
  serviceRadiusMiles: 45,
  truckCapacityYds: 12,
  delivery: {
    baseFee: 79,
    freeMiles: 5,
    perMile: 3.25,
    weekendSurchargePct: 0.1,
    heavyMaterialSurchargePct: 0.08,
    additionalTripFee: 49,
    handUnloadFee: 35,
  },
  materials: [
    { id: 'mulch-black', name: 'Black Mulch', pricePerYd: 42, type: 'mulch' },
    { id: 'mulch-cedar', name: 'Cedar Mulch', pricePerYd: 46, type: 'mulch' },
    { id: 'topsoil', name: 'Screened Topsoil', pricePerYd: 38, type: 'soil' },
    { id: 'gravel-3/4', name: 'Gravel 3/4"', pricePerYd: 55, type: 'gravel' },
  ] as Material[],
  orderRules: { minYards: 3, maxYardsPerOrder: 36 },
  taxes: { defaultRate: 0.0825 },
  google: { apiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string },
  stripe: {
    publicKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY as string,
    checkoutEndpoint: '/api/create-checkout-session',
  },
}

const loadScript = (src: string) => new Promise<void>((resolve, reject) => {
  const s = document.createElement('script')
  s.src = src
  s.async = true
  s.onload = () => resolve()
  s.onerror = () => reject(new Error('Script load error'))
  document.head.appendChild(s)
})

function milesFromMeters(m: number){ return m / 1609.344 }
function isWeekend(date?: string){ const d = (date ? new Date(date) : new Date()).getDay(); return d===0 || d===6 }
function roundCurrency(n: number){ return Math.round(n*100)/100 }

function computeQuote({ yards, materialId, distanceMiles, handUnload, deliveryDate }:{
  yards: number; materialId: string; distanceMiles: number; handUnload: boolean; deliveryDate: string;
}){
  const mat = CONFIG.materials.find(m => m.id === materialId)
  if (!mat) throw new Error('Material not found')
  const materialSubtotal = yards * mat.pricePerYd
  const trips = Math.ceil(yards / CONFIG.truckCapacityYds)
  const milesBillable = Math.max(0, distanceMiles - CONFIG.delivery.freeMiles)
  const deliveryFirstTrip = CONFIG.delivery.baseFee + (milesBillable * CONFIG.delivery.perMile)
  const extraTripsFee = trips > 1 ? (trips - 1) * CONFIG.delivery.additionalTripFee : 0
  let deliverySubtotal = deliveryFirstTrip + extraTripsFee
  if (['gravel','soil'].includes(mat.type)) deliverySubtotal += deliverySubtotal * CONFIG.delivery.heavyMaterialSurchargePct
  if (isWeekend(deliveryDate)) deliverySubtotal += deliverySubtotal * CONFIG.delivery.weekendSurchargePct
  if (handUnload) deliverySubtotal += CONFIG.delivery.handUnloadFee
  const subtotal = materialSubtotal + deliverySubtotal
  const tax = subtotal * CONFIG.taxes.defaultRate
  const total = subtotal + tax
  return {
    material: mat,
    trips,
    materialSubtotal: roundCurrency(materialSubtotal),
    deliverySubtotal: roundCurrency(deliverySubtotal),
    tax: roundCurrency(tax),
    total: roundCurrency(total),
  }
}

export default function MulchCheckout(){
  const [googleReady, setGoogleReady] = useState(false)
  const [address, setAddress] = useState('')
  const [place, setPlace] = useState<any>(null)
  const [distanceMiles, setDistanceMiles] = useState<number|null>(null)
  const [yards, setYards] = useState(3)
  const [materialId, setMaterialId] = useState(CONFIG.materials[0].id)
  const [handUnload, setHandUnload] = useState(false)
  const [deliveryDate, setDeliveryDate] = useState<string>(() => new Date().toISOString().slice(0,10))
  const [quote, setQuote] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const addrRef = useRef<HTMLInputElement|null>(null)
  const autocomplete = useRef<any>(null)

  useEffect(() => {
    const key = CONFIG.google.apiKey
    if (!key) return
    const src = `https://maps.googleapis.com/maps/api/js?key=${key}&libraries=places`
    loadScript(src).then(()=>setGoogleReady(true)).catch(()=>setError('Failed to load Google Maps'))
  }, [])

  useEffect(() => {
    if (!googleReady || !addrRef.current || !('google' in window)) return
    // @ts-ignore
    autocomplete.current = new window.google.maps.places.Autocomplete(addrRef.current, {
      types: ['address'],
      componentRestrictions: { country: ['us'] },
    })
    autocomplete.current.addListener('place_changed', () => {
      const p = autocomplete.current.getPlace()
      setPlace(p)
      setAddress(p.formatted_address || addrRef.current!.value)
    })
  }, [googleReady])

  async function fetchDistanceMiles(destPlace:any){
    if (!destPlace || !destPlace.geometry) return null
    const { lat, lng } = CONFIG.depot
    const dest = destPlace.geometry.location
    const origin = `${lat},${lng}`
    const destination = `${dest.lat()},${dest.lng()}`
    const url = new URL('https://maps.googleapis.com/maps/api/distancematrix/json')
    url.searchParams.set('origins', origin)
    url.searchParams.set('destinations', destination)
    url.searchParams.set('key', CONFIG.google.apiKey)
    const r = await fetch(url.toString())
    const data = await r.json()
    const element = data?.rows?.[0]?.elements?.[0]
    if (element?.status !== 'OK') return null
    return milesFromMeters(element.distance.value)
  }

  async function handleQuote(){
    try {
      setError(''); setLoading(True as any as boolean)
    } catch(e){}
  }

  async function handleQuote(){
    try {
      setError('')
      setLoading(true)
      if (!place) throw new Error('Please select a valid address from the dropdown')
      const dist = await fetchDistanceMiles(place)
      if (dist == null) throw new Error('Could not compute distance. Try a nearby landmark or check the address.')
      setDistanceMiles(dist)
      if (dist > CONFIG.serviceRadiusMiles) throw new Error(`Outside our service radius of ${CONFIG.serviceRadiusMiles} miles. Contact us for a custom quote.`)
      if (yards < CONFIG.orderRules.minYards) throw new Error(`Minimum order is ${CONFIG.orderRules.minYards} cubic yards.`)
      const q = computeQuote({ yards, materialId, distanceMiles: dist, handUnload, deliveryDate })
      setQuote(q)
    } catch (e:any) {
      setQuote(null)
      setError(e.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  async function handleCheckout(){
    if (!quote || distanceMiles == null || !place) return
    setLoading(true); setError('')
    try {
      const res = await fetch(CONFIG.stripe.checkoutEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address,
          yards,
          materialId,
          handUnload,
          deliveryDate,
          distanceMiles,
          pricing: quote,
        }),
      })
      if (!res.ok) throw new Error('Checkout error')
      const { sessionId, publicKey } = await res.json()
      await loadScript('https://js.stripe.com/v3')
      // @ts-ignore
      const stripe = window.Stripe(publicKey || CONFIG.stripe.publicKey)
      await stripe.redirectToCheckout({ sessionId })
    } catch (e:any) {
      setError(e.message || 'Checkout failed')
    } finally {
      setLoading(false)
    }
  }

  const selectedMaterial = useMemo(()=>CONFIG.materials.find(m=>m.id===materialId), [materialId])

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">{CONFIG.companyName}</h1>
        <p className="text-gray-600">Mulch delivery, brush drop‑off, and transparent pricing.</p>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 bg-gray-50 rounded-2xl p-4 md:p-6 shadow-sm">
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium flex items-center gap-2"><MapPin className="w-4 h-4"/> Delivery Address</label>
              <input ref={addrRef} value={address} onChange={(e)=>setAddress(e.target.value)} placeholder="Start typing and choose your address…" className="mt-1 w-full rounded-xl border border-gray-300 p-3 focus:outline-none" />
              {distanceMiles!=null && (<p className="text-xs text-gray-500 mt-1">Distance from yard: {distanceMiles.toFixed(1)} miles</p>)}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium flex items-center gap-2"><Leaf className="w-4 h-4"/> Material</label>
                <select value={materialId} onChange={(e)=>setMaterialId(e.target.value)} className="mt-1 w-full rounded-xl border border-gray-300 p-3">
                  {CONFIG.materials.map(m => (<option key={m.id} value={m.id}>{m.name} — ${'{'}m.pricePerYd{'}'}/yd³</option>))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium flex items-center gap-2"><Calculator className="w-4 h-4"/> Cubic Yards</label>
                <div className="mt-1 flex items-center gap-2">
                  <button className="px-3 py-2 rounded-lg border" onClick={()=>setYards(v=>Math.max(CONFIG.orderRules.minYards, v-1))}>-</button>
                  <input type="number" min={CONFIG.orderRules.minYards} value={yards} onChange={(e)=>setYards(Math.max(CONFIG.orderRules.minYards, Number(e.target.value)||CONFIG.orderRules.minYards))} className="w-full rounded-xl border border-gray-300 p-3 text-center" />
                  <button className="px-3 py-2 rounded-lg border" onClick={()=>setYards(v=>Math.min(CONFIG.orderRules.maxYardsPerOrder, v+1))}>+</button>
                </div>
                <p className="text-xs text-gray-500 mt-1">Truck capacity: {CONFIG.truckCapacityYds} yd³ / trip.</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium flex items-center gap-2"><Calendar className="w-4 h-4"/> Delivery Date</label>
                <input type="date" value={deliveryDate} onChange={(e)=>setDeliveryDate(e.target.value)} className="mt-1 w-full rounded-xl border border-gray-300 p-3" />
              </div>
              <div className="flex items-end gap-2">
                <input id="handunload" type="checkbox" checked={handUnload} onChange={(e)=>setHandUnload(e.target.checked)} className="w-4 h-4" />
                <label htmlFor="handunload" className="text-sm">Hand unload needed (+${'{'}CONFIG.delivery.handUnloadFee{'}'})</label>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={handleQuote} className="inline-flex items-center gap-2 rounded-2xl px-4 py-3 shadow-sm border bg-white hover:bg-gray-100">
                {loading ? <Loader2 className="w-4 h-4 animate-spin"/> : <DollarSign className="w-4 h-4"/>}
                Get Instant Quote
              </button>
              {quote && (
                <button onClick={handleCheckout} className="inline-flex items-center gap-2 rounded-2xl px-4 py-3 shadow-sm bg-black text-white hover:bg-gray-900">
                  <CreditCard className="w-4 h-4"/> Checkout
                </button>
              )}
            </div>
            {error && (<div className="mt-3 text-sm text-red-600">{error}</div>)}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 md:p-6 border shadow-sm">
          <h3 className="font-semibold flex items-center gap-2 mb-3"><Truck className="w-4 h-4"/> Your Quote</h3>
          {!quote ? (
            <p className="text-sm text-gray-600">Enter your address and details to see pricing.</p>
          ) : (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Material</span><span>{quote.material.name}</span></div>
              <div className="flex justify-between"><span>Yards</span><span>{yards}</span></div>
              <div className="flex justify-between"><span>Estimated Distance</span><span>{distanceMiles?.toFixed(1)} mi</span></div>
              <div className="flex justify-between"><span>Trips</span><span>{quote.trips}</span></div>
              <hr className="my-2"/>
              <div className="flex justify-between"><span>Material Subtotal</span><span>${'{'}quote.materialSubtotal.toFixed(2){'}'}</span></div>
              <div className="flex justify-between"><span>Delivery</span><span>${'{'}quote.deliverySubtotal.toFixed(2){'}'}</span></div>
              <div className="flex justify-between"><span>Tax</span><span>${'{'}quote.tax.toFixed(2){'}'}</span></div>
              <div className="flex justify-between font-semibold text-lg pt-2"><span>Total</span><span>${'{'}quote.total.toFixed(2){'}'}</span></div>
              <p className="text-[11px] text-gray-500 mt-2">Includes base fee, mileage beyond {CONFIG.delivery.freeMiles} mi, and any surcharges.</p>
            </div>
          )}
        </div>
      </div>
      <div className="mt-10 bg-gray-50 rounded-2xl p-4 md:p-6 shadow-sm">
        <h3 className="font-semibold flex items-center gap-2"><Trees className="w-4 h-4"/> Brush Drop‑Off</h3>
        <ul className="text-sm text-gray-700 list-disc ml-5 mt-2 space-y-1">
          <li>Pickup truck bed (level): $35</li>
          <li>8–12 ft open trailer: $60</li>
          <li>Box trucks / large trailers: $90+</li>
          <li>Contamination (trash/dirt) surcharge: +$25</li>
        </ul>
      </div>
    </div>
  )
}
