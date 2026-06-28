import { useState } from 'react';
import { IconWheat } from './Icons';

export default function ProductImage({ src, alt, className = '', rounded = 'rounded-2xl' }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-wheat-deep to-egg/60 text-golden-deep ${rounded} ${className}`}
        aria-hidden="true"
      >
        <IconWheat width="38%" height="38%" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover ${rounded} ${className}`}
    />
  );
}
