const STARS = (() => {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  return Array.from({ length: 48 }, (_, id) => ({
    id,
    left: `${(rnd() * 100).toFixed(1)}%`,
    top: `${(rnd() * 100).toFixed(1)}%`,
    opacity: Number((0.25 + rnd() * 0.6).toFixed(2)),
    scale: Number((0.6 + rnd() * 0.9).toFixed(2)),
  }));
})();

export function StarField() {
  return (
    <div className="sky-stars" aria-hidden="true">
      {STARS.map((star) => (
        <i
          key={star.id}
          style={{
            left: star.left,
            top: star.top,
            opacity: star.opacity,
            transform: `scale(${star.scale})`,
          }}
        />
      ))}
    </div>
  );
}
