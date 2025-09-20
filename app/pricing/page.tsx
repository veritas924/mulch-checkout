export default function Pricing() {
  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold mb-2">Pricing</h1>
      <p className="text-gray-600">Per-yard prices; delivery fees are calculated at checkout.</p>
      <ul className="list-disc ml-6 mt-4 space-y-1">
        <li>Black Mulch — $42/yd³</li>
        <li>Cedar Mulch — $46/yd³</li>
        <li>Screened Topsoil — $38/yd³</li>
        <li>Gravel 3/4″ — $55/yd³</li>
      </ul>
      <p className="text-sm text-gray-500 mt-4">Weekend/heavy/extra-trip/hand-unload surcharges may apply.</p>
    </section>
  );
}
