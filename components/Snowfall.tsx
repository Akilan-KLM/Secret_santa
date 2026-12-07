// Pure-CSS snowfall. Deterministic positions so server and client markup match.
const FLAKES = Array.from({ length: 36 }, (_, i) => {
  const r = (n: number) => ((i * 9301 + n * 49297) % 233280) / 233280;
  return {
    left: `${(r(1) * 100).toFixed(2)}%`,
    size: 3 + Math.round(r(2) * 5),
    duration: 9 + r(3) * 12,
    delay: -r(4) * 20,
    drift: `${Math.round((r(5) - 0.5) * 80)}px`,
  };
});

export function Snowfall() {
  return (
    <div className="snow" aria-hidden>
      {FLAKES.map((f, i) => (
        <i
          key={i}
          style={
            {
              left: f.left,
              width: f.size,
              height: f.size,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--drift": f.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
